// One body's world: streamed terrain chunks (worker), water patches, grass, props, sky, fog, sky
// planets, sun and fill light. The sun follows the player so every place keeps the body's best
// time of day (R4 Q10 extra #4). Every system re-applies itself when the graphics settings change.

import * as THREE from "three/webgpu";
import { BODIES, CHUNK_QUADS, createTerrain, gridDir, padDirs, SKY_PROFILES, type BodyDef, type BodyId, type Face, type Terrain } from "@firstlight/shared";
import { OUTPOSTS } from "@firstlight/shared/content/padOutposts";
import type { BakeResult, ChunkRequest, ChunkResult, WaterMeshData } from "./terrain.worker.ts";
import { applyLook, applyWorldAir, atmo, fogNodeFor, skyBackgroundNode, sunRigFor, type SunRig } from "../render/atmosphere.ts";
import { applyCloudLook, withClouds } from "../render/clouds.ts";
import { Landmarks } from "../render/landmarks.ts";
import { applyMeadowLook } from "../render/meadow.ts";
import { WORLD_LOOKS, type WorldLook } from "../render/worldLooks.ts";
import { applyGrassLook, GrassSystem, type GrassChunk } from "../render/grass.ts";
import { LOOKS, type BodyLook } from "../render/looks.ts";
import { postUniforms, setGrade } from "../render/post.ts";
import { PropSystem } from "../render/props.ts";
import type { RenderCtx, ResolvedSettings } from "../render/renderer.ts";
import { applySkyLut } from "../render/skyLut.ts";
import { skyPlanetsFor, type SkyPlanets } from "../render/skyPlanets.ts";
import { localFrame, type V3 } from "../render/sunFrame.ts";
import { applyGroundLook, applyTerrainSettings, terrainMaterialFor, terrainUniforms } from "../render/terrainMaterial.ts";
import { applyWaterLook, createWaterMesh, mergeWaterPatches, waterMaterialFor } from "../render/water.ts";
import { lavaChannelMesh, lavaMaterialFor } from "../render/lava.ts";
import type { WorldBuild } from "../game/worldReady.ts";
import { SiteTown } from "./SiteTown.ts";
import { WildSites } from "./WildSites.ts";
import { siteGrassMask } from "./siteGrass.ts";

export { LOOKS, type BodyLook };

interface ChunkInfo {
  key: string;
  face: Face;
  cx: number;
  cy: number;
  dir: [number, number, number];
}

interface LoadedChunk {
  key: string;
  face: Face;
  cx: number;
  cy: number;
  mesh: THREE.Mesh | null;
  /** The bake attribute includes sun visibility (Low tier). */
  sunBaked: boolean;
  rebaking: boolean;
  waterData: WaterMeshData | null;
  pending: boolean;
  grass: GrassChunk | null;
  /** Unit centre direction, angular radius (rad) and max radius from the planet centre. */
  dir: THREE.Vector3;
  angle: number;
  topR: number;
}

/** Grass build budget per update behind the loading screen (ms; play keeps 2 ms a frame). */
const EAGER_GRASS_MS = 8;

// Scene-level nodes are built once and shared by every body (all inputs are shared uniforms),
// so arriving on a new planet never invalidates material caches.
/** The sky per cloud level (quality.ts `clouds`: 0 none, 1 one tap, 2 lit): a tier change picks another, a travel never does. */
const skyNodes = new Map<number, THREE.Node>();
function skyNodeFor(level: 0 | 1 | 2): THREE.Node {
  let n = skyNodes.get(level);
  if (!n) skyNodes.set(level, (n = level === 0 ? skyBackgroundNode() : skyBackgroundNode((dir, sky) => withClouds(dir, sky, level))));
  return n;
}

export class Planet {
  readonly body: BodyDef;
  readonly terrain: Terrain;
  readonly group = new THREE.Group();
  readonly look: BodyLook;
  /** The planets' graphics pass: ground cover, clouds, ground layers, water, far haze, stars. */
  readonly world: WorldLook;
  readonly landmarks: Landmarks;
  readonly rig: SunRig;
  readonly skyPlanets: SkyPlanets;
  readonly grass: GrassSystem;
  readonly props: PropSystem;
  /** The body's structure site: the Portus castle town (D38) or the planet's pad-0 outpost (D42). */
  readonly town: SiteTown | null;
  /** The planet's wild sites (content/wildSites.ts): Blender-built ruins, towers, caves and landmarks. */
  readonly wildSites: WildSites | null;
  readonly waterGroup = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly chunkInfos: ChunkInfo[] = [];
  private readonly loaded = new Map<string, LoadedChunk>();
  private readonly workers: Worker[] = [];
  private nextWorker = 0;
  private reqId = 0;
  private material: THREE.MeshStandardNodeMaterial;
  private waterMaterial: THREE.MeshBasicNodeMaterial;
  /** The Crucible Hearth's lava channel (Scoria), or null. */
  private readonly lavaChannel: THREE.Mesh | null;
  private readonly waterDummy: THREE.Mesh;
  /** Streamed chunks' water patches merged into one mesh per cube face (cuts ~35-40 draws on Hollowmere). */
  private readonly waterFaces: (THREE.Mesh | null)[] = [null, null, null, null, null, null];
  private readonly waterFaceDirty: boolean[] = [false, false, false, false, false, false];
  private settings: ResolvedSettings;
  private lastStream = 0;
  private readonly unsubscribe: () => void;
  private readonly focus = new THREE.Vector3();
  private readonly east: V3 = [1, 0, 0];
  private readonly wind = new THREE.Vector3();
  private readonly north: V3 = [0, 0, 1];
  /** Reused list of visible grass chunks (avoids allocating a generator every frame). */
  private readonly grassChunkList: GrassChunk[] = [];
  loadRadius: number;
  /** Chunks drawn after horizon culling (stats). */
  visibleChunks = 0;
  /**
   * Behind the arrival's loading screen (D-load-6): stream without the 200 ms pause between requests
   * and give the grass a bigger time budget per update, so the full world builds sooner.
   */
  eager = false;

  constructor(private readonly ctx: RenderCtx, bodyId: BodyId) {
    this.scene = ctx.scene;
    this.body = BODIES[bodyId];
    this.terrain = createTerrain(this.body);
    this.look = LOOKS[bodyId];
    this.world = WORLD_LOOKS[bodyId];
    this.loadRadius = Math.min(520, this.body.radius * 1.2);
    this.settings = ctx.settings;
    this.group.name = `planet:${bodyId}`;
    this.waterGroup.name = "water";
    this.scene.add(this.group);
    this.group.add(this.waterGroup);

    const n = this.terrain.n;
    const d: [number, number, number] = [0, 0, 0];
    for (let f = 0; f < 6; f++) {
      for (let cy = 0; cy < this.body.chunksPerFace; cy++) {
        for (let cx = 0; cx < this.body.chunksPerFace; cx++) {
          gridDir(f as Face, cx * CHUNK_QUADS + CHUNK_QUADS / 2, cy * CHUNK_QUADS + CHUNK_QUADS / 2, n, d);
          this.chunkInfos.push({ key: `${f}:${cx}:${cy}`, face: f as Face, cx, cy, dir: [d[0], d[1], d[2]] });
        }
      }
    }

    const workerCount = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    for (let i = 0; i < workerCount; i++) {
      const w = new Worker(new URL("./terrain.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<ChunkResult | BakeResult>) => {
        if (e.data.kind === "bake") this.onBake(e.data);
        else this.onChunk(e.data);
      };
      w.onerror = (e) => console.error("[planet] terrain worker error", e.message);
      this.workers.push(w);
    }

    // Look: shared uniforms, scene nodes, post parameters.
    applyLook(this.look, this.body.radius, this.body.waterLevel, this.settings);
    // Scattering LUT slices span the body's sun elevations over the day (day/night cycle).
    applySkyLut(bodyId, this.look, [SKY_PROFILES[bodyId].minElev, SKY_PROFILES[bodyId].maxElev]);
    applyWaterLook(this.look, this.world.water);
    applyGrassLook(this.look);
    applyMeadowLook(bodyId);
    applyCloudLook(this.world.clouds);
    applyGroundLook(this.world.ground);
    applyWorldAir(this.world, this.settings);
    ctx.renderer.toneMappingExposure = this.look.exposure;
    postUniforms.bloomThreshold.value = this.look.bloomThreshold;
    postUniforms.bloomStrength.value = this.look.bloomStrength;
    setGrade(this.look.grade);

    // Lights and sky planets live as long as the renderer (light ids are in three's lighting
    // cache key; new ones per planet would rebuild every lit material on each travel).
    this.rig = sunRigFor(this.scene, this.look, ctx.renderer);
    this.skyPlanets = skyPlanetsFor(this.scene, this.look.skyPlanets);
    const hub = this.body.terrain.kind === "hub";
    // No blade roots on the site's paving, paths or footprints (townGround.ts, outpostGround.ts).
    const grassMask = siteGrassMask(this.terrain);
    // The hub's lawns stay single blades: its look is the castle town's, and it is the busiest scene.
    this.grass = new GrassSystem(this.body.radius, n, hub ? [] : padDirs(this.body), grassMask, !hub);
    this.group.add(this.grass.group);
    this.landmarks = new Landmarks(bodyId, this.body.radius);
    this.lavaChannel = lavaChannelMesh(this.terrain);
    if (this.lavaChannel) this.group.add(this.lavaChannel);
    this.group.add(this.landmarks.group);
    this.props = new PropSystem(bodyId);
    this.group.add(this.props.group);
    this.town = hub || bodyId in OUTPOSTS ? new SiteTown(this.terrain, this.settings) : null;
    if (this.town) this.group.add(this.town.group);
    this.wildSites = hub ? null : new WildSites(this.terrain, this.settings);
    if (this.wildSites) this.group.add(this.wildSites.group);
    this.material = terrainMaterialFor(this.settings);
    this.waterMaterial = this.liquidFor(this.settings);
    // A hidden one-triangle water patch at the planet centre: the warm-up protocol shows hidden
    // objects, so the water shader compiles even when no lake is in range yet.
    this.waterDummy = createWaterMesh(
      { positions: new Float32Array([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0]), depth: new Float32Array([1, 1, 1]), indices: new Uint16Array([0, 1, 2]) },
      this.waterMaterial,
    );
    this.waterDummy.name = "waterWarmupDummy";
    this.waterDummy.visible = false;
    this.waterDummy.frustumCulled = false;
    this.waterGroup.add(this.waterDummy);

    this.applySettings(this.settings);
    this.unsubscribe = ctx.onChange((s) => this.applySettings(s));
  }

  /** Back-compat accessors. */
  get sun(): THREE.DirectionalLight {
    return this.rig.sun;
  }
  get hemi(): THREE.HemisphereLight {
    return this.rig.hemi;
  }

  /** The body's water patches: water, or lava on a lava body (Scoria, D-planet-1; always drawn: it's the danger). */
  private liquidFor(s: ResolvedSettings): THREE.MeshBasicNodeMaterial {
    if (this.body.lava) return lavaMaterialFor(s.on.waterfx ? s.water : 0);
    return waterMaterialFor(s.on.waterfx ? s.water : 0);
  }

  applySettings(s: ResolvedSettings) {
    this.settings = s;
    if (s.on.sky) {
      this.scene.background = null;
      this.scene.backgroundNode = skyNodeFor(s.on.clouds ? s.clouds : 0);
    } else {
      this.scene.backgroundNode = null;
      this.scene.background = new THREE.Color(this.look.horizon);
    }
    // The plain or the aerial fog graph (atmosphere.ts fogNodeFor): a graphics change warms the one picked.
    this.scene.fogNode = fogNodeFor(s.on);
    atmo.fogHeight.value = s.fog.height ? 1 : 0;
    atmo.scatterMix.value = s.sky.scatterSteps[0] > 0 ? this.look.scatter.mix : 0;
    applyWorldAir(this.world, s);
    this.landmarks.applySettings(s);
    applyTerrainSettings(s);
    if (terrainUniforms.bakedSun.value > 0) this.rebakeSun();
    const mat = terrainMaterialFor(s);
    if (mat !== this.material) {
      this.material = mat;
      for (const c of this.loaded.values()) if (c.mesh) c.mesh.material = mat;
    }
    const wm = this.liquidFor(s);
    if (wm !== this.waterMaterial) {
      this.waterMaterial = wm;
      for (const m of this.waterFaces) if (m) m.material = wm;
      this.waterDummy.material = wm;
    }
    this.waterGroup.visible = s.on.water || !!this.body.lava;
    this.rig.applySettings(s);
    this.skyPlanets.applySettings(s);
    this.grass.applySettings(s);
    this.props.applySettings(s);
    this.town?.applySettings(s);
    this.wildSites?.applySettings(s);
  }

  /**
   * Per frame: sun, sky planets, streaming, culling, grass and props. `px,py,pz` is the focus
   * (player); vegetation follows the camera. Returns how many chunks near the focus are loading.
   */
  update(px: number, py: number, pz: number, camera: THREE.Camera, now: number, dt = 1 / 60): number {
    const l = Math.hypot(px, py, pz);
    const ux = px / l, uy = py / l, uz = pz / l;
    this.focus.set(px, py, pz);
    this.rig.update(this.focus, dt);
    this.skyPlanets.update(camera, this.rig.sky.bodies);
    localFrame(ux, uy, uz, this.east, this.north);
    this.grass.setWind(this.wind.set(this.east[0] * 0.8 + this.north[0] * 0.6, this.east[1] * 0.8 + this.north[1] * 0.6, this.east[2] * 0.8 + this.north[2] * 0.6).normalize());
    this.cullHorizon(camera.position);
    this.rebuildDirtyWaterFaces();
    this.grass.update(camera.position, this.grassChunkList, now, this.eager ? EAGER_GRASS_MS : undefined);
    this.props.update(camera.position, now);
    this.landmarks.update(camera);
    this.town?.update(camera);
    this.wildSites?.update(camera);

    if (!this.eager && now - this.lastStream < 200) return this.pendingNear(ux, uy, uz);
    this.lastStream = now;
    const R = this.body.radius;
    const cosLimit = Math.cos(Math.min(Math.PI, this.loadRadius / R));
    const cosUnload = Math.cos(Math.min(Math.PI, (this.loadRadius + 80) / R));
    const wanted: { info: ChunkInfo; dot: number }[] = [];
    for (const info of this.chunkInfos) {
      const dtp = info.dir[0] * ux + info.dir[1] * uy + info.dir[2] * uz;
      const key = info.key;
      if (dtp >= cosLimit) {
        if (!this.loaded.has(key)) wanted.push({ info, dot: dtp });
      } else if (dtp < cosUnload) {
        const c = this.loaded.get(key);
        if (c && !c.pending) this.unload(c);
      }
    }
    wanted.sort((a, b) => b.dot - a.dot);
    let inflight = 0;
    for (const c of this.loaded.values()) if (c.pending) inflight++;
    for (const w of wanted) {
      if (inflight >= this.workers.length * 3) break;
      this.request(w.info);
      inflight++;
    }
    return this.pendingNear(ux, uy, uz);
  }

  /** Hide chunks entirely below the horizon (the planet itself occludes them). */
  private cullHorizon(cam: THREE.Vector3) {
    const R = this.body.radius;
    const rMin = R - 25;
    const rc = Math.max(cam.length(), rMin + 0.01);
    const thetaC = Math.acos(Math.min(1, rMin / rc));
    const cdx = cam.x / rc, cdy = cam.y / rc, cdz = cam.z / rc;
    let vis = 0;
    this.grassChunkList.length = 0;
    for (const c of this.loaded.values()) {
      if (!c.mesh) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, c.dir.x * cdx + c.dir.y * cdy + c.dir.z * cdz)));
      const thetaT = Math.acos(Math.min(1, rMin / c.topR));
      const visible = ang - c.angle <= thetaC + thetaT;
      c.mesh.visible = visible;
      if (visible) {
        vis++;
        if (c.grass) this.grassChunkList.push(c.grass);
      }
    }
    this.visibleChunks = vis;
  }

  /** Rebuild any cube face whose loaded chunks' water patches changed since the last frame. */
  private rebuildDirtyWaterFaces() {
    for (let f = 0; f < 6; f++) {
      if (!this.waterFaceDirty[f]) continue;
      this.waterFaceDirty[f] = false;
      const old = this.waterFaces[f];
      if (old) {
        this.waterGroup.remove(old);
        old.geometry.dispose();
        this.waterFaces[f] = null;
      }
      const patches: WaterMeshData[] = [];
      for (const c of this.loaded.values()) if (c.face === f && c.waterData) patches.push(c.waterData);
      const geo = mergeWaterPatches(patches);
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, this.waterMaterial);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 2;
      mesh.name = `water:face${f}`;
      (mesh as unknown as { static: boolean }).static = true;
      this.waterGroup.add(mesh);
      this.waterFaces[f] = mesh;
    }
  }

  private unload(c: LoadedChunk) {
    if (c.mesh) {
      this.group.remove(c.mesh);
      c.mesh.geometry.dispose();
    }
    if (c.waterData) {
      c.waterData = null;
      this.waterFaceDirty[c.face] = true;
    }
    this.grass.dropChunk(c.key);
    this.props.removeChunk(c.key);
    this.loaded.delete(c.key);
  }

  /**
   * How far the world round the focus is built (D-load-6, the arrival's "Building the world"): the
   * chunks the streaming wants (centres within loadRadius, the set update() requests) and how many
   * are built, and the grass cells round the camera still to fill.
   */
  buildState(px: number, py: number, pz: number): WorldBuild {
    const l = Math.hypot(px, py, pz);
    const ux = px / l, uy = py / l, uz = pz / l;
    const cos = Math.cos(Math.min(Math.PI, this.loadRadius / this.body.radius));
    let chunks = 0, loaded = 0;
    for (const info of this.chunkInfos) {
      if (info.dir[0] * ux + info.dir[1] * uy + info.dir[2] * uz < cos) continue;
      chunks++;
      const c = this.loaded.get(info.key);
      if (c && !c.pending) loaded++;
    }
    return { chunks, loaded, grass: this.grass.backlog() };
  }

  private pendingNear(ux: number, uy: number, uz: number): number {
    const cos = Math.cos(Math.min(Math.PI, 160 / this.body.radius));
    let n = 0;
    for (const info of this.chunkInfos) {
      if (info.dir[0] * ux + info.dir[1] * uy + info.dir[2] * uz < cos) continue;
      const c = this.loaded.get(info.key);
      if (!c || c.pending) n++;
    }
    return n;
  }

  private request(info: ChunkInfo) {
    const key = info.key;
    this.loaded.set(key, {
      key, face: info.face, cx: info.cx, cy: info.cy, mesh: null, waterData: null, pending: true, grass: null,
      sunBaked: false, rebaking: false, dir: new THREE.Vector3(...info.dir), angle: 0, topR: this.body.radius,
    });
    const req: ChunkRequest = {
      kind: "full", id: ++this.reqId, body: this.body.id, face: info.face, cx: info.cx, cy: info.cy,
      bakeSun: this.settings.terrain.bakedSun,
    };
    this.workers[this.nextWorker++ % this.workers.length]!.postMessage(req);
  }

  /**
   * The Low tier darkens terrain by baked sun visibility. Chunks built on another tier don't
   * have it: ask the workers for just the bake attribute (cheap; heights are cached there).
   */
  private rebakeSun() {
    for (const c of this.loaded.values()) this.requestBake(c);
  }

  private requestBake(c: LoadedChunk) {
    if (c.pending || c.sunBaked || c.rebaking || !c.mesh) return;
    c.rebaking = true;
    const req: ChunkRequest = { kind: "bake", id: ++this.reqId, body: this.body.id, face: c.face, cx: c.cx, cy: c.cy, bakeSun: true };
    this.workers[this.nextWorker++ % this.workers.length]!.postMessage(req);
  }

  private onBake(r: BakeResult) {
    if (r.body !== this.body.id) return;
    const c = this.loaded.get(`${r.face}:${r.cx}:${r.cy}`);
    if (!c) return;
    c.rebaking = false;
    const attr = c.mesh?.geometry.getAttribute("bake") as THREE.BufferAttribute | undefined;
    if (!attr || attr.array.length !== r.bake.length) return;
    (attr.array as Float32Array).set(r.bake);
    attr.needsUpdate = true;
    c.sunBaked = r.bakedSun;
  }

  private onChunk(r: ChunkResult) {
    if (r.body !== this.body.id) return;
    const key = `${r.face}:${r.cx}:${r.cy}`;
    const entry = this.loaded.get(key);
    if (!entry || !entry.pending) return; // unloaded while in flight
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(r.positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(r.normals, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(r.colors, 3));
    geo.setAttribute("bake", new THREE.BufferAttribute(r.bake, 2));
    geo.setIndex(new THREE.BufferAttribute(r.indices, 1));
    const c = r.center;
    const R = this.body.radius;
    const mid = R + (r.minHeight + r.maxHeight) / 2;
    const center = new THREE.Vector3(c[0] * mid, c[1] * mid, c[2] * mid);
    geo.boundingSphere = new THREE.Sphere(center.clone(), r.boundRadius + 1);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.name = `chunk:${key}`;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.matrixAutoUpdate = false;
    (mesh as unknown as { static: boolean }).static = true;
    this.group.add(mesh);
    entry.mesh = mesh;
    entry.pending = false;
    entry.sunBaked = r.bakedSun;
    // Requested before a switch to Low: fetch the sun bake now.
    if (!r.bakedSun && terrainUniforms.bakedSun.value > 0) this.requestBake(entry);
    entry.dir.set(c[0], c[1], c[2]);
    entry.angle = (r.boundRadius + 2) / R;
    entry.topR = R + r.maxHeight + 2;

    if (r.water) {
      entry.waterData = r.water;
      this.waterFaceDirty[r.face] = true;
    }
    entry.grass = { key, face: r.face, cx: r.cx, cy: r.cy, positions: r.positions, grass: r.grass, center, radius: r.boundRadius };
    this.grass.chunksChanged();
    this.props.addChunk(key, r.props, center, r.boundRadius);
  }

  /** Counts for the perf overlay and bench. */
  stats() {
    let chunks = 0, water = 0;
    for (const c of this.loaded.values()) {
      if (c.mesh) chunks++;
      if (c.waterData) water++;
    }
    return { chunks, visibleChunks: this.visibleChunks, water, grassBlades: this.grass.blades, props: this.props.instances };
  }

  /** Local east/north at the focus (for camera paths and wind). */
  frame(): { east: THREE.Vector3; north: THREE.Vector3 } {
    return { east: new THREE.Vector3(...this.east), north: new THREE.Vector3(...this.north) };
  }

  dispose() {
    this.unsubscribe();
    for (const w of this.workers) w.terminate();
    for (const c of [...this.loaded.values()]) this.unload(c);
    for (let f = 0; f < 6; f++) {
      const m = this.waterFaces[f];
      if (m) {
        this.waterGroup.remove(m);
        m.geometry.dispose();
        this.waterFaces[f] = null;
      }
      this.waterFaceDirty[f] = false;
    }
    this.grass.dispose();
    this.landmarks.dispose();
    this.lavaChannel?.geometry.dispose();
    this.props.dispose();
    this.town?.dispose();
    this.wildSites?.dispose();
    // The sun rig and sky planets are shared across bodies (re-skinned by the next Planet).
    this.waterDummy.geometry.dispose();
    this.scene.remove(this.group);
  }
}
