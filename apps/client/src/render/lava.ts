// Lava (Scoria, D-planet-1): what a lava body draws in its water patches instead of water. The same
// patches (terrain.worker.ts: a cap at the water radius with the depth under it per vertex), a
// self-lit material: dark cooling crust plates drifting slowly over a molten glow that shows through
// the cracks between them, hotter (fewer plates) where it is deep and a crusted rim at the shore. Over
// the bloom threshold, so it lights the haze; steady day and night (the night's exposure lift is enough).
// Uses only the detail-noise texture the water uses: no new texture, one program per quality level.

import * as THREE from "three/webgpu";
import { attribute, clamp, float, max, mix, normalize, positionWorld, sin, smoothstep, time, vec3 } from "three/tsl";
import { detailNoiseTexture } from "./noiseTexture.ts";
import { biplanar } from "./terrainMaterial.ts";
import { CHANNEL_INNER, CHANNEL_OUTER, lavaCrater, type Terrain } from "@firstlight/shared";

const cache = new Map<number, THREE.MeshBasicNodeMaterial>();

export function lavaMaterialFor(level: number): THREE.MeshBasicNodeMaterial {
  const l = level >= 1 ? 1 : 0;
  let m = cache.get(l);
  if (!m) {
    m = build(l);
    cache.set(l, m);
  }
  return m;
}

function build(level: number): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true, fog: true });
  m.name = `lava-L${level}`;
  const depth = attribute("depth", "float");
  const wp = positionWorld;
  const up = normalize(wp);
  const tex = detailNoiseTexture();
  const t = time;
  // Two drifting taps: the plates (coarse) and the churn under them (finer, faster).
  const plates = biplanar(tex, wp.mul(0.045).add(vec3(t.mul(0.006), t.mul(-0.004), t.mul(0.005))), up);
  const churn = level >= 1 ? biplanar(tex, wp.mul(0.16).add(vec3(t.mul(-0.03), t.mul(0.022), t.mul(0.026))), up) : plates;
  const hotDepth = smoothstep(0.2, 3.5, max(depth, 0.0));
  // Cracks: the ridged channel's lines; wider where it's deep and hot.
  const crack = smoothstep(float(0.8).sub(hotDepth.mul(0.25)), 0.97, plates.b);
  const crust = smoothstep(0.42, 0.62, plates.r.add(churn.g.sub(0.5).mul(0.35))).mul(float(1).sub(hotDepth.mul(0.55)));
  const pulse = sin(t.mul(1.3).add(plates.a.mul(12.0))).mul(0.15).add(0.85);
  const molten = mix(vec3(1.0, 0.28, 0.03), vec3(1.0, 0.62, 0.15), churn.r.mul(crack.add(0.2)).min(1.0)).mul(pulse);
  const crustCol = mix(vec3(0.05, 0.025, 0.02), vec3(0.16, 0.07, 0.04), plates.g);
  // Glowing under the plates where they're thin, hot through the cracks; a dark crusted rim at the shore.
  const rim = smoothstep(0.6, 0.0, depth);
  const glowAmt = clamp(float(1).sub(crust).add(crack.mul(1.4)), 0.0, 1.0).mul(float(1).sub(rim.mul(0.6)));
  // Self-lit and steady day and night (no glowBoost: the night's exposure lift already brightens it).
  const col = mix(crustCol.mul(float(1).add(glowAmt.mul(1.5))), molten.mul(2.0), glowAmt.mul(0.85));
  m.colorNode = col;
  // Soft shoreline, like the water's.
  m.opacityNode = smoothstep(-0.05, 0.12, depth);
  return m;
}

/** A lava patch draws before the water would (it's opaque in its middle) and casts its glow into the bloom. */
export const LAVA_RENDER_ORDER = 1;

/**
 * The Crucible Hearth's lava channel (Scoria, D-planet-1): a glowing ring draped on the crater floor's
 * groove where planet/lava.ts burns (CHANNEL_INNER..OUTER of the crater's radius). One mesh, one draw;
 * null on bodies without a lava crater. The caller adds it to the scene and disposes it.
 */
export function lavaChannelMesh(terrain: Terrain): THREE.Mesh | null {
  const c = lavaCrater(terrain.body);
  if (!c) return null;
  const R = terrain.body.radius;
  const up = new THREE.Vector3(...c.dir);
  const ref = Math.abs(up.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  const t1 = ref.clone().sub(up.clone().multiplyScalar(ref.dot(up))).normalize();
  const t2 = new THREE.Vector3().crossVectors(up, t1);
  const N = 96, pos: number[] = [], idx: number[] = [];
  const d = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    for (const k of [CHANNEL_INNER, CHANNEL_OUTER]) {
      const m = (c.radius * k) / R;
      d.copy(up).addScaledVector(t1, Math.cos(a) * m).addScaledVector(t2, Math.sin(a) * m).normalize();
      const r = R + terrain.groundHeight(d.x, d.y, d.z) + 0.12;
      pos.push(d.x * r, d.y * r, d.z * r);
    }
    if (i < N) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("depth", new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(2), 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, lavaMaterialFor(1));
  mesh.name = "lavaChannel";
  mesh.renderOrder = LAVA_RENDER_ORDER;
  return mesh;
}
