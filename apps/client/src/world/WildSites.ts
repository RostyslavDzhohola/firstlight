// The wild sites on a planet (content/wildSites.ts, planet/wildSites.ts): the Blender-built prefabs of
// tools/blender/sites, drawn exactly where the shared placement puts their colliders.
//
// Draw budget: one planet's GLB (sites_<body>.glb, 115–340 KB, meshopt with 16-bit positions: D-perf-3)
// holds each prefab twice (LOD0 and a decimated LOD1, both vertex-coloured, no textures) plus its
// emissive bits. Each site is one mesh (one draw, one shadow draw) and, where it has lamps or
// crystals, one small glow mesh. A site is drawn within SITE_DRAW_DISTANCE (its landmark further: they
// are meant to be seen from afar), LOD0 within the tier's SITE_LOD_DISTANCE, LOD1 beyond, and three's
// frustum culling does the rest. Every site on a
// body shares two materials, and a hidden one-triangle mesh of each sits in the group from the start
// so the loading screen's warm-up compiles both before play.
//
// Lane sitefix (2026-11-23): each prefab's draped part (`<prefab>_floor`: its paved floor, the chest,
// loose rubble) is laid on the terrain per site, every vertex lifted by the ground's height above the
// site's base at its x, z, and merged into both LODs (no extra draw). The vertex colours' alpha is light
// baked in Blender from the site's lamps and fills; the lit material adds colour × alpha as emission, so
// the halls read inside by day and by night with no light in the scene.
//
// Fallback: if the GLB can't load, the collider solids are drawn as plain boxes and cylinders (two
// instanced draws), so nothing blocks the player invisibly.

import * as THREE from "three/webgpu";
import { float, mix, vertexColor } from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { Terrain } from "@firstlight/shared";
import { wildSitePlacements, wildSiteSolids, type WildSitePlacement } from "@firstlight/shared/planet/wildSites";
import { config, flags } from "../config.ts";
import { atmo } from "../render/atmosphere.ts";
import { footGrass, siteFootprints } from "./siteGrass.ts";
import type { ResolvedSettings } from "../render/quality.ts";

/** Camera distance (m) within which a site is drawn; landmarks reach further. */
export const SITE_DRAW_DISTANCE = { site: 520, landmark: 1100 } as const;
/** Camera distance (m) within which a site shows LOD0 (per tier; Low always LOD1). */
export const SITE_LOD_DISTANCE: Record<ResolvedSettings["tier"], number> = { low: 0, medium: 70, high: 110, ultra: 160 };
/** Shadows: a site casts within this distance of the camera (Medium and up). */
const SHADOW_DISTANCE = 140;
const LOD_HYSTERESIS = 5;

interface SiteMeshes {
  place: WildSitePlacement;
  lod: [THREE.Mesh, THREE.Mesh];
  glow: THREE.Mesh | null;
  centre: THREE.Vector3;
  far: number;
  shown: 0 | 1 | -1;
}

let litMaterial: THREE.MeshStandardNodeMaterial | null = null;
let glowMaterial: THREE.MeshBasicNodeMaterial | null = null;

/** Baked light (vertex alpha) as emission: colour × alpha × this, by day and at lamplight (atmo.lamps). */
export const SITE_BAKED_LIGHT = { day: 0.8, night: 1.0 } as const;
/**
 * The prefabs' colours are lifted once at load: colour ^ this (D-polish-7). The build's palette is
 * display colours (concrete 0.60 grey, slate 0.27), which reach the GLB as albedos of 0.32 and 0.06:
 * right for a surface in full sun, but our sun gives a facing wall about 0.9 of its albedo and shade
 * a quarter of that, so concrete read as asphalt and Hollowmere's slate as black. The power lifts the
 * dark end most (slate 0.06 → 0.13, concrete 0.32 → 0.44, limestone 0.51 → 0.61) and leaves white white.
 */
export const SITE_ALBEDO_POWER = 0.72;
/** Draped vertices sit this far over the terrain (the terrain mesh matches groundHeight within 1 mm). */
export const DRAPE_LIFT = 0.04;

/** The sites' lit material: vertex colours, matte, plus the baked lamplight in the alpha as emission. */
function siteMaterial(): THREE.MeshStandardNodeMaterial {
  if (!litMaterial) {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 });
    const c = vertexColor();
    m.colorNode = c.rgb;
    m.emissiveNode = c.rgb.mul(c.a).mul(mix(float(SITE_BAKED_LIGHT.day), float(SITE_BAKED_LIGHT.night), atmo.lamps));
    m.name = "wildSites:lit";
    litMaterial = m;
  }
  return litMaterial;
}

/** Lamps, crystals, beacons: their own colour, bright enough to bloom (above every body's threshold). */
function siteGlowMaterial(): THREE.MeshBasicNodeMaterial {
  if (!glowMaterial) {
    const m = new THREE.MeshBasicNodeMaterial();
    m.colorNode = vertexColor().rgb.mul(2.4);
    m.name = "wildSites:glow";
    glowMaterial = m;
  }
  return glowMaterial;
}

/** Float positions in prefab space: the GLB's quantised ones through their node's dequantising transform. */
function prefabPositions(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, m: THREE.Matrix4): THREE.BufferAttribute {
  const out = new THREE.Float32BufferAttribute(new Float32Array(a.count * 3), 3);
  for (let i = 0; i < a.count; i++) out.setXYZ(i, a.getX(i), a.getY(i), a.getZ(i));
  return out.applyMatrix4(m);
}

/** Flat-shaded copy of a GLB geometry in prefab space (the build ships no normals: every face is flat). */
function flat(g: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  out.setAttribute("position", prefabPositions(out.getAttribute("position"), m));
  out.deleteAttribute("normal");
  out.computeVertexNormals();
  out.computeBoundingSphere();
  return out;
}

/** Lift a lit geometry's vertex colours in place (SITE_ALBEDO_POWER); the alpha (baked light) stays. */
export function liftSiteAlbedo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.getAttribute("color");
  if (!c) return g;
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) ** SITE_ALBEDO_POWER, c.getY(i) ** SITE_ALBEDO_POWER, c.getZ(i) ** SITE_ALBEDO_POWER);
  c.needsUpdate = true;
  return g;
}

const glbCache = new Map<string, Promise<Map<string, THREE.BufferGeometry> | null>>();

/** One planet's site geometries by node name (`<prefab>`, `<prefab>_lod1`, `<prefab>_glow`), or null if it failed. */
export function loadSiteGeometry(body: string, fetchUrl = `${config.assetBase}/sites/sites_${body}.glb`): Promise<Map<string, THREE.BufferGeometry> | null> {
  let p = glbCache.get(fetchUrl);
  if (!p) {
    p = new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync(fetchUrl)
      .then((gltf) => {
        const out = new Map<string, THREE.BufferGeometry>();
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          // Glow meshes keep their own colour (the glow material scales it to bloom).
          const g = flat(m.geometry, m.matrixWorld);
          out.set(m.name, m.name.endsWith("_glow") || flags.has("oldshade") ? g : liftSiteAlbedo(g));
        });
        return out;
      })
      .catch((err) => {
        console.warn(`[sites] sites_${body}.glb failed to load; drawing the colliders`, err);
        glbCache.delete(fetchUrl);
        return null;
      });
    glbCache.set(fetchUrl, p);
  }
  return p;
}

function frameMatrix(p: WildSitePlacement, out = new THREE.Matrix4()): THREE.Matrix4 {
  const f = p.frame;
  return out.set(f.rx, f.ux, f.fx, f.px, f.ry, f.uy, f.fy, f.py, f.rz, f.uz, f.fz, f.pz, 0, 0, 0, 1);
}

export class WildSites {
  readonly group = new THREE.Group();
  readonly sites: SiteMeshes[] = [];
  /** Resolves once the meshes (or the fallback) are in the group. */
  readonly ready: Promise<void>;
  private fallback: THREE.InstancedMesh[] = [];
  /**
   * Geometry and materials this instance made (draped copies, LODs merged with their floor, the
   * warm-up triangle, the fallback's shapes): disposed with it. The GLB's own geometries are the
   * shared cache (loadSiteGeometry) and the lit and glow materials are shared too: never disposed here.
   */
  private readonly owned = new Set<{ dispose(): void }>();
  private lodDistance: number;
  private shadows: boolean;
  private disposed = false;

  constructor(private readonly terrain: Terrain, settings: ResolvedSettings, source = loadSiteGeometry(terrain.body.id)) {
    this.group.name = "wildSites";
    this.lodDistance = SITE_LOD_DISTANCE[settings.tier];
    this.shadows = settings.tier !== "low";
    // Warm-up meshes: hidden, one triangle each, so both pipelines compile on the loading screen.
    const tri = new THREE.BufferGeometry();
    tri.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
    tri.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    tri.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    this.owned.add(tri);
    for (const mat of [siteMaterial(), siteGlowMaterial()]) {
      const m = new THREE.Mesh(tri, mat);
      m.visible = false;
      m.frustumCulled = false;
      m.name = "wildSites:warmup";
      this.group.add(m);
    }
    const places = wildSitePlacements(terrain);
    this.ready = places.length === 0 ? Promise.resolve() : source.then((geo) => {
      if (this.disposed) return;
      if (geo) this.build(places, geo);
      else this.buildFallback();
    });
  }

  private build(places: readonly WildSitePlacement[], geo: Map<string, THREE.BufferGeometry>) {
    for (const place of places) {
      const name = place.prefab.name;
      const g0 = geo.get(name), g1 = geo.get(`${name}_lod1`) ?? g0;
      if (!g0 || !g1) {
        console.warn(`[sites] ${name} missing from the GLB`);
        continue;
      }
      const m = frameMatrix(place);
      // The draped part, laid on this site's ground, joins both LODs; the glow's low bits on a floor follow it.
      const gf = geo.get(`${name}_floor`);
      const floor = gf ? this.drape(place, gf, () => true) : null;
      const both = (g: THREE.BufferGeometry) => {
        const merged = floor ? mergeGeometries([g, floor]) : null;
        if (merged) this.owned.add(merged);
        return merged ?? g;
      };
      const feet = siteFootprints(place).filter((_, i) => i < (place.prefab.floors?.length ?? 0));
      const glowOnFloor = (x: number, y: number, z: number) => y < 1.0 && feet.length > 0 && footGrass(feet, x, z) < 1;
      const mk = (g: THREE.BufferGeometry, mat: THREE.Material, label: string) => {
        const mesh = new THREE.Mesh(g, mat);
        mesh.name = `wildSite:${place.site.id}:${label}`;
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(m);
        mesh.matrixWorldNeedsUpdate = true;
        mesh.visible = false;
        mesh.receiveShadow = true;
        this.group.add(mesh);
        return mesh;
      };
      const lod: [THREE.Mesh, THREE.Mesh] = [mk(both(g0), siteMaterial(), "lod0"), mk(both(g1), siteMaterial(), "lod1")];
      const gg = geo.get(`${name}_glow`);
      const glow = gg ? mk(feet.length ? this.own(this.drape(place, gg, glowOnFloor)) : gg, siteGlowMaterial(), "glow") : null;
      floor?.dispose(); // merged into both LODs: the draped copy itself isn't drawn
      if (glow) glow.receiveShadow = false;
      const centre = new THREE.Vector3(place.frame.px, place.frame.py, place.frame.pz).addScaledVector(
        new THREE.Vector3(place.frame.ux, place.frame.uy, place.frame.uz), place.prefab.height * 0.4);
      const far = place.site.kind === "landmark" ? SITE_DRAW_DISTANCE.landmark : SITE_DRAW_DISTANCE.site;
      this.sites.push({ place, lod, glow, centre, far, shown: -1 });
    }
  }

  private own<T extends { dispose(): void }>(x: T): T {
    this.owned.add(x);
    return x;
  }

  /**
   * A copy of `g` (prefab space) with every vertex that `which` picks lifted by the ground's height above
   * the site's base under it (and DRAPE_LIFT), flat-shaded again. Heights are sampled once per x, z.
   */
  private drape(place: WildSitePlacement, g: THREE.BufferGeometry, which: (x: number, y: number, z: number) => boolean): THREE.BufferGeometry {
    const out = g.clone();
    const pos = out.getAttribute("position") as THREE.BufferAttribute;
    const f = place.frame;
    const t = this.terrain;
    const memo = new Map<string, number>();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (!which(x, y, z)) continue;
      const key = `${x.toFixed(3)},${z.toFixed(3)}`;
      let lift = memo.get(key);
      if (lift === undefined) {
        const px = f.px + f.rx * x + f.fx * z, py = f.py + f.ry * x + f.fy * z, pz = f.pz + f.rz * x + f.fz * z;
        const l = Math.hypot(px, py, pz);
        lift = t.groundHeight(px / l, py / l, pz / l) - place.base + DRAPE_LIFT;
        memo.set(key, lift);
      }
      pos.setY(i, y + lift);
    }
    pos.needsUpdate = true;
    out.computeVertexNormals();
    out.computeBoundingSphere();
    return out;
  }

  /** The colliders as plain stone (boxes and cylinders, two instanced draws). */
  private buildFallback() {
    const solids = wildSiteSolids(this.terrain);
    const mat = this.own(new THREE.MeshStandardNodeMaterial({ color: 0x8a8378, roughness: 0.9 }));
    const box = this.own(new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0));
    const cyl = this.own(new THREE.CylinderGeometry(1, 1, 1, 12).translate(0, 0.5, 0));
    for (const shape of [0, 1] as const) {
      const list = solids.filter((s) => s.shape === shape);
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(shape ? cyl : box, mat, list.length);
      const m = new THREE.Matrix4();
      list.forEach((s, i) => {
        m.set(s.rx * s.hx, s.ux * s.h, s.fx * s.hz, s.px, s.ry * s.hx, s.uy * s.h, s.fy * s.hz, s.py, s.rz * s.hx, s.uz * s.h, s.fz * s.hz, s.pz, 0, 0, 0, 1);
        im.setMatrixAt(i, m);
      });
      im.computeBoundingSphere();
      im.name = "wildSites:fallback";
      this.group.add(im);
      this.fallback.push(im);
    }
  }

  applySettings(s: ResolvedSettings) {
    this.lodDistance = SITE_LOD_DISTANCE[s.tier];
    this.shadows = s.tier !== "low";
    for (const x of this.sites) x.shown = -1;
  }

  /** Per frame: which sites show, at which detail level, and which cast shadows. */
  update(camera: THREE.Camera) {
    const cam = camera.position;
    for (const x of this.sites) {
      const d = cam.distanceTo(x.centre);
      if (d > x.far) {
        if (x.shown !== -1) {
          x.lod[0].visible = x.lod[1].visible = false;
          if (x.glow) x.glow.visible = false;
          x.shown = -1;
        }
        continue;
      }
      const lim = this.lodDistance + (x.shown === 0 ? LOD_HYSTERESIS : 0);
      const want: 0 | 1 = d < lim ? 0 : 1;
      if (want !== x.shown) {
        x.lod[0].visible = want === 0;
        x.lod[1].visible = want === 1;
        if (x.glow) x.glow.visible = true;
        x.shown = want;
      }
      const cast = this.shadows && d < SHADOW_DISTANCE;
      const mesh = x.lod[want];
      if (mesh.castShadow !== cast) mesh.castShadow = cast;
      x.lod[want ? 0 : 1].castShadow = false;
    }
  }

  /** Draw calls and triangles the sites add this frame (bench and the report). */
  stats(): { draws: number; triangles: number } {
    let draws = 0, triangles = 0;
    for (const x of this.sites) {
      if (x.shown === -1) continue;
      for (const m of [x.lod[x.shown], x.glow]) {
        if (!m) continue;
        draws++;
        triangles += (m.geometry.getAttribute("position")!.count / 3) | 0;
      }
    }
    return { draws, triangles };
  }

  dispose() {
    this.disposed = true;
    for (const x of this.sites) for (const m of [...x.lod, x.glow]) m?.removeFromParent();
    for (const f of this.fallback) {
      f.removeFromParent();
      f.dispose();
    }
    for (const x of this.owned) x.dispose();
    this.owned.clear();
    this.group.clear();
  }
}
