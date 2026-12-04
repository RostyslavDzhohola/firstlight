// Headless shader-generation check: builds every render material variant into WGSL (WebGPU backend)
// and GLSL (WebGL2 fallback backend) with three's node builders, without a GPU or a browser.
// It can't prove the shaders look right, but it catches TSL graph/type errors that would otherwise
// only show up at runtime as a black material.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three/webgpu";
import { mrt, output, velocity } from "three/tsl";
import { emptyStored, TIER_TABLE, resolveSettings, type StoredGfx, type Tier } from "./quality.ts";
import { atmo, fogNodeFor, radialFogNode, skyBackgroundNode } from "./atmosphere.ts";
import { terrainMaterialFor } from "./terrainMaterial.ts";
import { waterMaterialFor } from "./water.ts";
import { withClouds } from "./clouds.ts";
import { Landmarks } from "./landmarks.ts";
import { GrassSystem } from "./grass.ts";
import { testVegetationAssets } from "./vegetationAsset.testutil.ts";
import { PropSystem } from "./props.ts";
import { ParticleSystem } from "./particles.ts";
import { BlobShadows } from "./blobShadows.ts";
import { SkyPlanets } from "./skyPlanets.ts";
import { LOOKS } from "./looks.ts";
import { buildPost } from "./post.ts";
import { WeatherFx } from "./weather.ts";
import { SpellFx } from "./spellFx.ts";
import { stripTexture } from "./townAssets.ts";
import { townMaterial } from "./townMaterial.ts";
import { installToneMapping, toneToe } from "./toneMap.ts";
import { SITE_ALBEDO_POWER, siteGlowMaterial, siteMaterial } from "../world/WildSites.ts";
import { SunLight } from "three/addons/lights/SunLight.js";
import { SunLightNode } from "three/addons/lights/SunLightNode.js";

const fakeCanvas = () =>
  ({ style: {}, width: 800, height: 600, addEventListener() {}, removeEventListener() {}, getContext() { return null; } }) as unknown as HTMLCanvasElement;

const stored: StoredGfx = emptyStored();
const settingsFor = (t: Tier, webgpu = true) => resolveSettings(t, false, webgpu, stored, new Set());

interface Built {
  vertex: string;
  fragment: string;
  /** The uniform nodes the fragment stage reads. */
  uniforms: Set<unknown>;
  /** Each of those nodes' name in the fragment shader. */
  uniformNames: Map<unknown, string>;
}

function build(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera, mesh: THREE.Object3D): Built {
  const backend = renderer.backend as unknown as { createNodeBuilder(o: THREE.Object3D, r: THREE.WebGPURenderer): any };
  const material = (mesh as THREE.Mesh).material as THREE.Material;
  const b = backend.createNodeBuilder(mesh, renderer);
  b.scene = scene;
  b.material = material;
  b.camera = camera;
  b.context.material = material;
  // The renderer normally collects lights from the render list; do it here so lighting and
  // shadow-receiving code is generated too.
  const lights: THREE.Light[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight) lights.push(o as THREE.Light);
  });
  b.lightsNode = (renderer as any).lighting.getNode(scene, camera);
  b.lightsNode.setLights(lights);
  b.fogNode = scene.fogNode ?? null;
  b.environmentNode = null;
  b.build();
  const uniformNames = new Map((b.uniforms.fragment as { node: unknown; name: string }[]).map((u) => [u.node, u.name]));
  return { vertex: b.vertexShader, fragment: b.fragmentShader, uniforms: new Set(uniformNames.keys()), uniformNames };
}

function expectBilateralTaps(fragment: string, webgpu: boolean) {
  const samples = webgpu
    ? /textureSampleLevel\(\s*\w+,\s*\w+,\s*(\w+),\s*0\.0\s*\)/g
    : /textureLod\(\s*nodeUniform\d+,\s*(\w+),\s*0\.0\s*\)/g;
  const gathers = webgpu
    ? /textureGather\(\s*\w+,\s*\w+,\s*(\w+)\s*\)/g
    : /tsl_textureGather\(\s*0,\s*nodeUniform\d+,\s*(\w+),/g;
  // GLSL's generated Y-flip copies the input into temporaries. Trace the unflipped
  // assignment back to the original tap so its coordinate can be compared to the gather.
  const input = (coord: string): string => {
    const alias = fragment.match(new RegExp(`\\b${coord} = (\\w+);`))?.[1];
    return alias ? input(alias) : coord;
  };
  const tapCoords = [...fragment.matchAll(samples)].map(([, coord]) => input(coord!));
  expect(tapCoords).toEqual([...fragment.matchAll(gathers)].map(([, coord]) => input(coord!)));
  expect(tapCoords).toHaveLength(7);
  expect(tapCoords[0]).toMatch(/^nodeVarying\d+$/);
  expect(new Set(tapCoords).size).toBe(7);
  for (const [i, offset] of [-3, -2, -1, 1, 2, 3].entries()) {
    expect(fragment).toMatch(new RegExp(`\\b${tapCoords[i + 1]} = clamp\\( \\( ${tapCoords[0]} \\+ .*\\( ${offset}\\.0 \\)`));
  }
}

function expectGatherSamplers(wgsl: string) {
  for (const [, sampler] of wgsl.matchAll(/textureGather\(\s*\w+,\s*(\w+),/g)) {
    expect(wgsl).toContain(`var ${sampler} : sampler;`);
  }
}

/**
 * Derivatives (dpdx/dpdy/fwidth) inside if/else/loops are undefined in divergent quads (three turns
 * the WGSL uniformity error off on Chrome/Safari, so it would compile but shimmer). Returns offending lines.
 */
function derivativesInBranches(wgsl: string): string[] {
  const bad: string[] = [];
  const stack: boolean[] = []; // true = control-flow block
  for (const raw of wgsl.split("\n")) {
    const line = raw.trim();
    const opens = (line.match(/{/g) ?? []).length;
    const closes = (line.match(/}/g) ?? []).length;
    for (let i = 0; i < closes; i++) stack.pop();
    const inBranch = stack.some(Boolean);
    if (inBranch && /\b(dpdx|dpdy|fwidth|dpdxFine|dpdyFine|dpdxCoarse|dpdyCoarse)\s*\(/.test(line)) bad.push(line);
    const isFlow = /^(}\s*else|if\s*\(|else\b|for\s*\(|loop\b|while\b|switch\b)/.test(line);
    for (let i = 0; i < opens; i++) stack.push(isFlow);
  }
  return bad;
}

/** A branch on one component of a direction against a constant (`if (abs(up.y) < 0.95)`): a tangent frame's reference axis being picked. */
const AXIS_SWITCH = /\(\s*abs\(\s*\w+\.[xyz]\s*\)\s*[<>]=?\s*[0-9.]+\s*\)/;

const errors: string[] = [];
beforeEach(() => {
  errors.length = 0;
  for (const k of ["error", "warn"] as const) {
    vi.spyOn(console, k).mockImplementation((...a: unknown[]) => {
      errors.push(a.map(String).join(" "));
    });
  }
});
afterEach(() => vi.restoreAllMocks());

function sceneWithLights() {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0x8899ff, 0x443322, 1));
  scene.fogNode = radialFogNode();
  return scene;
}

function terrainGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9).fill(1), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(9).fill(0.5), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(9).fill(0.5), 3));
  g.setAttribute("bake", new THREE.BufferAttribute(new Float32Array(6).fill(1), 2));
  return g;
}

for (const backendName of ["webgpu", "webgl2"] as const) {
  describe(`shader generation (${backendName})`, () => {
    const renderer = new THREE.WebGPURenderer({ canvas: fakeCanvas(), forceWebGL: backendName === "webgl2" });
    // Minimal stand-ins for what init() would provide (no GPU here): feature queries and limits.
    renderer.shadowMap.enabled = true;
    // As createRenderer does: Neutral, with the game's soft-toe version of it in the node library.
    renderer.toneMapping = THREE.NeutralToneMapping;
    installToneMapping(renderer, false);
    const be = renderer.backend as any;
    (renderer as any)._initialized = true;
    if (backendName === "webgpu") {
      be.device = { features: new Set<string>(["float32-filterable"]), limits: { maxUniformBufferBindingSize: 65536 } };
    } else {
      be.extensions = { has: () => false, get: () => null };
      be.capabilities = { getUniformBufferLimit: () => 16384, getMaxAnisotropy: () => 8 };
    }
    const camera = new THREE.PerspectiveCamera(75, 1, 0.3, 6000);

    const expectClean = (b: Built, checkUniformity = true) => {
      expect(b.vertex.length).toBeGreaterThan(50);
      expect(b.fragment.length).toBeGreaterThan(50);
      expect(errors.filter((e) => /TSL|NodeBuilder|not found|undefined/i.test(e))).toEqual([]);
      if (checkUniformity && backendName === "webgpu") expect(derivativesInBranches(b.fragment)).toEqual([]);
    };

    it("terrain: every tier variant, with fog and shadows", () => {
      for (const t of ["low", "medium", "high", "ultra"] as const) {
        const scene = sceneWithLights();
        const mesh = new THREE.Mesh(terrainGeometry(), terrainMaterialFor(settingsFor(t)));
        mesh.receiveShadow = true;
        scene.add(mesh);
        expectClean(build(renderer, scene, camera, mesh));
      }
    });

    it("terrain lit by the cascaded SunLight (High/Ultra opt-in)", () => {
      const scene = new THREE.Scene();
      (renderer as any).library.addLight(SunLightNode, SunLight);
      const sun = new SunLight(0xffffff, 3);
      sun.castShadow = true;
      sun.position.set(0.3, 0.8, 0.2);
      scene.add(sun, new THREE.HemisphereLight(0x8899ff, 0x443322, 1));
      scene.fogNode = radialFogNode();
      const mesh = new THREE.Mesh(terrainGeometry(), terrainMaterialFor(settingsFor("high")));
      mesh.receiveShadow = true;
      scene.add(mesh);
      expectClean(build(renderer, scene, camera, mesh));
    });

    it("fog: with the far haze off, fogged shaders are built from the plain graph, without the aerial tint (review finding 3)", () => {
      const fogged = (aerial: boolean) => {
        const scene = sceneWithLights();
        scene.fogNode = fogNodeFor(resolveSettings("medium", false, true, stored, new Set(aerial ? [] : (["aerial"] as const))).on);
        const mesh = new THREE.Mesh(terrainGeometry(), terrainMaterialFor(settingsFor("medium")));
        mesh.receiveShadow = true;
        scene.add(mesh);
        const b = build(renderer, scene, camera, mesh);
        expectClean(b);
        return b;
      };
      const tinted = fogged(true);
      const plain = fogged(false);
      expect(tinted.uniforms.has(atmo.aerialAmt)).toBe(true);
      expect(tinted.uniforms.has(atmo.aerial)).toBe(true);
      // `?noaerial` used to zero the amount and leave the tint's luminance, colour, distance ramp and mix in every fogged shader.
      expect(plain.uniforms.has(atmo.aerialAmt)).toBe(false);
      expect(plain.uniforms.has(atmo.aerial)).toBe(false);
      expect(plain.fragment.length).toBeLessThan(tinted.fragment.length);
      // The rest of the fog is all there: the height fog and the mist layer.
      for (const u of [atmo.fogDensity, atmo.fogHeight, atmo.mist, atmo.mistTop]) expect(plain.uniforms.has(u)).toBe(true);
    });

    it("water: levels 0–3", () => {
      for (let l = 0; l <= 3; l++) {
        const scene = sceneWithLights();
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9).fill(1), 3));
        g.setAttribute("depth", new THREE.BufferAttribute(new Float32Array(3).fill(1), 1));
        const mesh = new THREE.Mesh(g, waterMaterialFor(l));
        scene.add(mesh);
        const b = build(renderer, scene, camera, mesh);
        expectClean(b);
        // No tangent frame from a reference axis picked by a threshold: the ripples' normal jumped
        // across the latitude where the axis switched (planet graphics review, finding 2).
        expect(b.fragment.match(AXIS_SWITCH)?.[0], `water-L${l}`).toBeUndefined();
      }
    });

    it("grass cells", () => {
      const scene = sceneWithLights();
      const grass = new GrassSystem(500, 256);
      grass.applySettings(settingsFor("medium"));
      const cell = (grass as any).acquire();
      cell.mesh.receiveShadow = true;
      scene.add(cell.mesh);
      expectClean(build(renderer, scene, camera, cell.mesh));
    });

    it("props (loaded atlas meshes and impostors, instanced, both LODs)", async () => {
      const scene = sceneWithLights();
      const assets = await testVegetationAssets();
      for (const body of ["portus", "arcadia", "hollowmere", "meridian"] as const) {
        const props = new PropSystem(body, assets);
        await props.ready;
        for (const m of props.group.children) {
          (m as THREE.InstancedMesh).count = 1;
          expectClean(build(renderer, scene, camera, m));
        }
        props.dispose();
      }
    });

    it("Portus town: opaque and cutout, with and without normal maps, casting and receiving shadows", () => {
      const layers = 16;
      const color = stripTexture(new Uint8Array(4 * layers).fill(200), 1, layers, true);
      const normal = stripTexture(new Uint8Array(4 * layers).fill(128), 1, layers, false);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 150, 0, 1, 150, 0, 0, 150, 1]), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
      g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(12).fill(255), 4, true));
      g.setAttribute("townMat", new THREE.BufferAttribute(new Uint8Array([3, 200, 0, 2, 3, 200, 0, 2, 3, 200, 0, 2]), 4, true));
      g.setIndex([0, 1, 2]);
      for (const kind of ["opaque", "cutout"] as const) {
        for (const normals of [true, false]) {
          const scene = sceneWithLights();
          const mesh = new THREE.Mesh(g, townMaterial(kind, normals, color, normal));
          mesh.receiveShadow = true;
          mesh.castShadow = true;
          scene.add(mesh);
          const b = build(renderer, scene, camera, mesh);
          expectClean(b);
          // Both kit-texture lookups go through the layer arrays.
          expect(b.fragment).toMatch(backendName === "webgpu" ? /texture_2d_array/ : /sampler2DArray/);
        }
      }
    });

    it("pad outposts: the albedo floor and glow mode, as cell meshes and as the instanced pad models", () => {
      const layers = 9;
      const color = stripTexture(new Uint8Array(4 * layers).fill(200), 1, layers, true);
      const normal = stripTexture(new Uint8Array(4 * layers).fill(128), 1, layers, false);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 150, 0, 1, 150, 0, 0, 150, 1]), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
      g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array([30, 255, 160, 255, 30, 255, 160, 255, 30, 255, 160, 255]), 4, true));
      // Emissive mode 3 (glow) on layer 8.
      g.setAttribute("townMat", new THREE.BufferAttribute(new Uint8Array([8, 128, 0, 3, 8, 128, 0, 3, 8, 128, 0, 3]), 4, true));
      g.setIndex([0, 1, 2]);
      for (const kind of ["opaque", "cutout"] as const) {
        for (const floor of [0, 0.045]) {
          for (const instanced of [false, true]) {
            const scene = sceneWithLights();
            const mat = townMaterial(kind, true, color, normal, floor);
            const mesh = instanced ? new THREE.InstancedMesh(g, mat, 3) : new THREE.Mesh(g, mat);
            mesh.receiveShadow = true;
            mesh.castShadow = true;
            scene.add(mesh);
            expectClean(build(renderer, scene, camera, mesh));
          }
        }
      }
      expect(townMaterial("opaque", true, color, normal, 0.045).name).toBe("town:opaque:floor");
      expect(townMaterial("opaque", true, color, normal, 0.045)).not.toBe(townMaterial("opaque", true, color, normal, 0));
    });

    it("particles and blob shadows", () => {
      const scene = sceneWithLights();
      const p = new ParticleSystem(scene);
      p.applySettings(settingsFor("medium"));
      expectClean(build(renderer, scene, camera, p.mesh));
      const blobs = new BlobShadows(scene);
      expectClean(build(renderer, scene, camera, blobs.mesh));
    });

    it("the planets' pass: single blades (Low), full clumps (High), the clouded sky, the landmarks, plain variants", () => {
      const scene = sceneWithLights();
      for (const t of ["low", "high"] as const) {
        const grass = new GrassSystem(500, 256);
        grass.applySettings(settingsFor(t));
        const cell = (grass as any).acquire();
        expect(cell.mesh.material.name).toBe(t === "low" ? "grass" : "grass-meadow");
        expect(!!cell.geoLite).toBe(t === "high");
        expectClean(build(renderer, scene, camera, cell.mesh));
      }
      for (const level of [1, 2] as const) {
        const bgMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false });
        bgMat.colorNode = skyBackgroundNode((dir, sky) => withClouds(dir, sky, level)) as any;
        expectClean(build(renderer, scene, camera, new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), bgMat)));
      }
      const lm = new Landmarks("arcadia", 500);
      expectClean(build(renderer, scene, camera, lm.mesh!));
      // The kill switches' variants (`?noterrainfx`, `?nowaterfx` draws water level 0).
      const plain = resolveSettings("high", false, true, stored, new Set(["terrainfx"] as const));
      const terrain = terrainMaterialFor(plain);
      expect(terrain).not.toBe(terrainMaterialFor(settingsFor("high")));
      expectClean(build(renderer, scene, camera, new THREE.Mesh(terrainGeometry(), terrain)));
    });

    it("spell effects: decals, beams, glows, ice shards and the ward shell", () => {
      const scene = sceneWithLights();
      const fx = new SpellFx(scene, () => ({ body: { radius: 500, waterLevel: 0 }, groundHeight: () => 1 }) as never, () => {});
      expect(fx.samples.map((m) => (m.material as THREE.Material).name)).toEqual(["spellDecal", "spellBeam", "spellGlow", "spellShard", "spellWard"]);
      for (const m of fx.samples) expectClean(build(renderer, scene, camera, m));
      fx.dispose();
    });

    it("weather: rain/dust box and lightning bolt", () => {
      const scene = sceneWithLights();
      const fx = new WeatherFx(scene);
      fx.setCapacity(64);
      expectClean(build(renderer, scene, camera, fx.drops));
      expectClean(build(renderer, scene, camera, fx.bolt));
      // The second pass: fireflies and spores (one more instanced draw, at night).
      fx.setFireflies(64);
      expect((fx.flies.material as THREE.Material).name).toBe("fireflies");
      expectClean(build(renderer, scene, camera, fx.flies));
    });

    it("sky planets, halos and the sky background", () => {
      const scene = sceneWithLights();
      const sp = new SkyPlanets(scene, LOOKS.portus.skyPlanets);
      expectClean(build(renderer, scene, camera, sp.planets));
      expectClean(build(renderer, scene, camera, sp.halos));
      const bgMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false });
      bgMat.colorNode = skyBackgroundNode() as any;
      const bg = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), bgMat);
      expectClean(build(renderer, scene, camera, bg));
    });

    it("materials with the TRAA velocity MRT", () => {
      const scene = sceneWithLights();
      renderer.setMRT(mrt({ output, velocity }));
      try {
        const grass = new GrassSystem(500, 256);
        grass.applySettings(settingsFor("high"));
        const cell = (grass as any).acquire();
        expectClean(build(renderer, scene, camera, cell.mesh));
        const mesh = new THREE.Mesh(terrainGeometry(), terrainMaterialFor(settingsFor("high")));
        expectClean(build(renderer, scene, camera, mesh));
      } finally {
        renderer.setMRT(null);
      }
    });

    /**
     * The post chain's shaders as the game builds them: through one RenderPipeline for the renderer's
     * life (it hands the tone mapping to renderOutput in the build context), the output quad first and
     * then each render-to-texture stage inside it (FXAA's input holds the tone-mapped image on Medium and High).
     */
    const pipeline = new THREE.RenderPipeline(renderer);
    pipeline.outputColorTransform = false;
    const buildPostShaders = (t: Tier, photo: boolean): Built[] => {
      const post = buildPost(sceneWithLights(), camera, settingsFor(t, backendName === "webgpu"), photo);
      pipeline.outputNode = post.outputNode;
      pipeline.needsUpdate = true;
      (pipeline as any)._update();
      const quad = (pipeline as any)._quadMesh as THREE.Mesh;
      const built = [build(renderer, new THREE.Scene(), camera, quad)];
      const stages = new Set<THREE.Mesh>();
      (post.outputNode as any).traverse((n: any) => {
        if (n.isRTTNode && n._quadMesh.material.fragmentNode) stages.add(n._quadMesh);
      });
      for (const m of stages) built.push(build(renderer, new THREE.Scene(), camera, m));
      // three's own FXAA samples with a bias inside branches by design: skip the uniformity check.
      for (const b of built) expectClean(b, false);
      post.dispose();
      return built;
    };
    const TONE_CALL = /softToeNeutralToneMapping\s*\(([^()]*)\)/g;
    /** Every call of the tone mapper in these shaders passes the toe uniform under the name this build gave it. */
    const expectToeBound = (built: Built[], label: string) => {
      let calls = 0;
      for (const b of built) {
        // The function's own definition has typed parameters; calls have none.
        const found = [...b.fragment.matchAll(TONE_CALL)].filter((m) => !/\b(vec3|float|f32)\b/.test(m[1]!));
        if (!found.length) continue;
        const name = b.uniformNames.get(toneToe);
        expect(name, `${label}: the toe is a uniform of the shader that tone-maps`).toBeTruthy();
        for (const m of found) {
          calls++;
          expect(m[1]!.split(",").pop()!, `${label}: ${m[0]}`).toMatch(new RegExp(`\\b${name}\\b`));
        }
        // And the function reads its argument, no uniform by a name from an earlier build.
        const body = b.fragment.slice(b.fragment.search(/\bsoftToeNeutralToneMapping\s*\(\s*(vec3\s+)?color\b/));
        expect(body.slice(0, body.indexOf("\n}")), label).not.toMatch(/nodeUniform\d/);
      }
      expect(calls, `${label}: the tone mapper runs once`).toBe(1);
    };

    it("post pipeline output for every tier", () => {
      for (const t of ["low", "medium", "high", "ultra"] as const) expectToeBound(buildPostShaders(t, false), t);
    });

    it("builds the two bilateral AO quads and disposes both depthless R8 targets", () => {
      // Force the graph on for the offline GLSL builder as well. The fallback gates it off in play.
      const s = settingsFor("high");
      s.on.fxaa = false;
      s.on.bloom = false;
      const post = buildPost(sceneWithLights(), camera, s);
      const scene = new THREE.Scene();
      const mat = new THREE.NodeMaterial();
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      mat.fragmentNode = post.outputNode;
      const outputShader = build(renderer, scene, camera, quad);
      expectClean(outputShader);
      expect(outputShader.fragment).toMatch(/if\s*\(.*<\s*1\.0\s*\)/);
      expect(outputShader.fragment).toMatch(/<=\s*3\.0/);
      const gatherCalls = backendName === "webgpu" ? /\btextureGather\(/g : /\btsl_textureGather\(\s*0,/g;
      expect(outputShader.fragment.match(gatherCalls)).toHaveLength(4);
      expect(outputShader.fragment).toMatch(backendName === "webgpu" ? /\btextureLoad\(/ : /\btexelFetch\(/);
      if (backendName === "webgpu") expectGatherSamplers(outputShader.fragment);
      const disposed: THREE.RenderTarget[] = [];
      expect(post.aoBlurPasses).toHaveLength(2);
      const frame = { renderer: { getDrawingBufferSize: (v: THREE.Vector2) => v.set(1802, 1165) } } as unknown as THREE.NodeFrame;
      vi.spyOn(THREE.RTTNode.prototype, "updateBefore").mockReturnValue(undefined);
      for (const blur of post.aoBlurPasses) {
        mat.fragmentNode = blur;
        expectClean(build(renderer, scene, camera, quad));
        const inner = (blur as unknown as { _quadMesh: THREE.QuadMesh })._quadMesh;
        const target = blur.renderTarget!;
        expect(target.depthBuffer).toBe(false);
        expect(target.texture.type).toBe(THREE.UnsignedByteType);
        blur.updateBefore(frame);
        expect([target.width, target.height]).toEqual([901, 583]);
        target.addEventListener("dispose", () => disposed.push(target));
        const shader = build(renderer, scene, inner.camera, inner);
        expectClean(shader);
        expectBilateralTaps(shader.fragment, backendName === "webgpu");
        if (backendName === "webgpu") {
          expect(shader.fragment).not.toMatch(/\btextureSample\(/);
          expectGatherSamplers(shader.fragment);
        }
      }
      post.dispose();
      expect(disposed).toHaveLength(2);
    });

    it("photo mode post (depth of field) for every tier", () => {
      for (const t of ["low", "medium", "high", "ultra"] as const) expectToeBound(buildPostShaders(t, true), `${t} photo`);
    });

    // Review blocker (2026-12-04): three caches a tone-mapping function with a layout as text per
    // backend, so a uniform it captured was unbound in every post build after the renderer's first.
    it("the tone mapper's toe stays bound across rebuilds on one renderer: tier changes, photo mode in and out", () => {
      const session: [Tier, boolean][] = [["medium", false], ["high", false], ["high", true], ["high", false], ["ultra", true], ["low", false], ["medium", false]];
      for (const [t, photo] of session) expectToeBound(buildPostShaders(t, photo), `${t}${photo ? " photo" : ""}`);
    });

    // D-polish-12: the sites' colours are lifted for the lit surface only. The baked lamplight reads
    // the colours as built (lifted, the lamplit halls were about three times as bright at night),
    // and so do the glow meshes; the geometry itself is never rewritten.
    it("wild sites: the albedo lift is one pow in the vertex stage; emission and glow keep the built colours", () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Uint16Array(12).fill(30000), 4, true));
      const scene = sceneWithLights();
      const power = new RegExp(`pow\\s*\\([^;]*${String(SITE_ALBEDO_POWER).replace(".", "\\.")}`);
      const lit = build(renderer, scene, camera, new THREE.Mesh(g, siteMaterial(false)));
      expectClean(lit);
      expect(lit.vertex).toMatch(power);
      expect(lit.fragment).not.toMatch(power);
      // The emission is colour × alpha straight from the attribute's varying, not from the lifted one.
      const emissive = lit.fragment.split("\n").filter((l) => /EmissiveColor|emissive/i.test(l) && /vSiteAlbedo/.test(l));
      expect(emissive).toEqual([]);
      const old = build(renderer, scene, camera, new THREE.Mesh(g, siteMaterial(true)));
      expectClean(old);
      expect(old.vertex + old.fragment).not.toMatch(power);
      const glow = build(renderer, scene, camera, new THREE.Mesh(g, siteGlowMaterial()));
      expectClean(glow);
      expect(glow.vertex + glow.fragment).not.toMatch(power);
    });
  });
}

describe("tier table", () => {
  it("matches SPEC §7.3 headline numbers", () => {
    expect(TIER_TABLE.low.grass).toMatchObject({ count: 25_000, radius: 25 });
    expect(TIER_TABLE.medium.grass).toMatchObject({ count: 80_000, radius: 40 });
    expect(TIER_TABLE.high.grass).toMatchObject({ count: 200_000, radius: 60 });
    expect(TIER_TABLE.ultra.grass.count).toBe(500_000);
    expect([TIER_TABLE.low.dprCap, TIER_TABLE.low.renderScale]).toEqual([1, 0.67]);
    expect([TIER_TABLE.medium.dprCap, TIER_TABLE.medium.renderScale]).toEqual([1.25, 0.85]);
    expect([TIER_TABLE.high.dprCap, TIER_TABLE.high.renderScale]).toEqual([1.5, 1]);
    expect([TIER_TABLE.ultra.dprCap, TIER_TABLE.ultra.renderScale]).toEqual([2, 1]);
    expect([TIER_TABLE.low.particles, TIER_TABLE.medium.particles, TIER_TABLE.high.particles, TIER_TABLE.ultra.particles]).toEqual([2000, 5000, 15000, 30000]);
    expect([TIER_TABLE.low.fullAvatars, TIER_TABLE.medium.fullAvatars, TIER_TABLE.high.fullAvatars, TIER_TABLE.ultra.fullAvatars]).toEqual([8, 16, 24, 40]);
    expect([TIER_TABLE.low.props.fullTo, TIER_TABLE.medium.props.fullTo, TIER_TABLE.high.props.fullTo, TIER_TABLE.ultra.props.fullTo]).toEqual([0, 30, 40, 60]);
  });

  it("never enables WebGPU-only extras on the WebGL2 fallback", () => {
    for (const t of ["low", "medium", "high", "ultra"] as const) {
      const s = resolveSettings(t, false, false, { ...stored, features: { traa: true, ao: true } }, new Set());
      expect(s.on.ao).toBe(false);
      expect(s.on.traa).toBe(false);
    }
    const hi = resolveSettings("high", false, true, stored, new Set());
    expect(hi.on.ao).toBe(true);
    expect(hi.on.traa).toBe(false); // opt-in until verified
  });

  it("kill switches win over user toggles", () => {
    const s = resolveSettings("medium", false, true, { ...stored, features: { bloom: true } }, new Set(["bloom", "post"]));
    expect(s.on.bloom).toBe(false);
    expect(s.on.fxaa).toBe(false);
  });
});
