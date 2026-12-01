// A body's own natural scatter (D-planet-7): Scoria's petrified trees, basalt columns, obsidian shards and
// slag heaps (tools/blender/scoria/build_scatter.py), drawn by the PropSystem in place of the shared
// vegetation pack's trees and rocks. Same placements, scales, yaws and colliders (the shared chunkProps
// is untouched); only the model each instance draws changes, so the server and PROPS_VERSION don't.
//
// One meshopt GLB per body (`scatter/scatter_<body>.glb`, ~125 KB), each model twice (`<name>_L0`, the
// decimated `<name>_L1`), vertex-coloured, no textures: COLOR_0 rgb is the paint (linear) and its alpha
// the glow (ember cracks, hot seams). Each model variant and level is one InstancedMesh (props.ts), so
// a body with its own scatter costs the same draws as one drawing the pack.

import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { attribute, float, mix, vec4 } from "three/tsl";
import { PROP_KINDS, type BodyId, type PropKind } from "@firstlight/shared";
import { config } from "../config.ts";
import { atmo } from "./atmosphere.ts";
import { applyLodFade } from "./lodFade.ts";
import { applyOccluderFade } from "./occluderFade.ts";
import { vegetationGeometry } from "./vegetationAssets.ts";
import { scatterModels } from "./vegetationModels.ts";

/** A body's scatter geometries by node name (`<model>_L0`, `<model>_L1`). */
export type ScatterAssets = Map<string, THREE.BufferGeometry>;

const cache = new Map<string, Promise<ScatterAssets>>();

/** Load (once) and validate `body`'s scatter GLB; rejects if it can't load or misses a model. */
export function loadScatter(body: BodyId, url = `${config.assetBase}/scatter/scatter_${body}.glb`): Promise<ScatterAssets> {
  let p = cache.get(url);
  if (!p) {
    p = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then((gltf) => scatterFromGltf(body, gltf.scene));
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

/** The validated geometries of a parsed scatter GLB (node transforms baked, positions dequantised). */
export function scatterFromGltf(body: BodyId, scene: THREE.Object3D): ScatterAssets {
  const out: ScatterAssets = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = vegetationGeometry(mesh.geometry, mesh.matrixWorld);
    g.computeBoundingSphere();
    out.set(mesh.name, g);
  });
  validateScatter(body, out);
  return out;
}

/** Every model the body maps, both levels, with finite positions, normals and an RGBA colour. */
export function validateScatter(body: BodyId, assets: ScatterAssets): void {
  for (const kind of PROP_KINDS) for (const name of scatterModels(body, kind) ?? []) {
    for (const lod of [0, 1]) {
      const key = `${name}_L${lod}`;
      const g = assets.get(key);
      if (!g) throw new Error(`scatter model missing: ${key}`);
      const count = g.getAttribute("position")?.count;
      for (const [attr, size] of [["position", 3], ["normal", 3], ["color", 4]] as const) {
        const a = g.getAttribute(attr);
        if (!a || !count || a.count !== count || a.itemSize !== size) throw new Error(`scatter attribute invalid: ${key}.${attr}`);
        for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) {
          if (!Number.isFinite(a.getComponent(i, c))) throw new Error(`scatter attribute non-finite: ${key}.${attr}`);
        }
      }
    }
  }
}

/** Glow gain: cracks and seams sit above every body's bloom threshold, like the wild sites' lamps. */
const GLOW = 2.6;
/** Surface per kind: obsidian is glass (glossy, a little metal for the sheen), the rest stone and ash. */
const SURFACE: Partial<Record<PropKind, { roughness: number; metalness: number }>> = {
  spire: { roughness: 0.14, metalness: 0.35 },
  boulder: { roughness: 0.82, metalness: 0 },
  rock: { roughness: 0.7, metalness: 0 },
  deadtree: { roughness: 0.9, metalness: 0 },
};

const materials = new Map<PropKind, THREE.MeshStandardNodeMaterial>();

/** One opaque vertex-colour material per kind, shared by both levels and every body with a scatter. */
export function scatterMaterial(kind: PropKind): THREE.MeshStandardNodeMaterial {
  let m = materials.get(kind);
  if (m) return m;
  const s = SURFACE[kind] ?? { roughness: 0.85, metalness: 0 };
  m = new THREE.MeshStandardNodeMaterial({ roughness: s.roughness, metalness: s.metalness });
  m.name = `scatter:${kind}`;
  const col = attribute("color", "vec4");
  // Rain darkens stone and ash and wets it to a sheen (instance colours still multiply in).
  m.colorNode = vec4(col.rgb.mul(mix(float(1), float(0.78), atmo.wet)), 1);
  m.roughnessNode = mix(float(s.roughness), float(Math.min(s.roughness, 0.4)), atmo.wet);
  m.emissiveNode = col.rgb.mul(col.a).mul(GLOW);
  applyOccluderFade(m);
  applyLodFade(m);
  materials.set(kind, m);
  return m;
}
