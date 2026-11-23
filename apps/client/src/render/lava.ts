// Lava (Scoria, D-planet-1): what a lava body draws in its water patches instead of water. The same
// patches (terrain.worker.ts: a cap at the water radius with the depth under it per vertex), a
// self-lit material: dark cooling crust plates drifting slowly over a molten glow that shows through
// the cracks between them, hotter (fewer plates) where it is deep and a crusted rim at the shore. Over
// the bloom threshold, so it lights the haze; brighter at night like every lamp (atmo.glowBoost).
// Uses only the detail-noise texture the water uses: no new texture, one program per quality level.

import * as THREE from "three/webgpu";
import { attribute, clamp, float, max, mix, normalize, positionWorld, sin, smoothstep, time, vec3 } from "three/tsl";
import { atmo } from "./atmosphere.ts";
import { detailNoiseTexture } from "./noiseTexture.ts";
import { biplanar } from "./terrainMaterial.ts";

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
  const molten = mix(vec3(1.0, 0.32, 0.04), vec3(1.0, 0.75, 0.2), churn.r.mul(crack.add(0.2)).min(1.0)).mul(pulse);
  const crustCol = mix(vec3(0.05, 0.025, 0.02), vec3(0.16, 0.07, 0.04), plates.g);
  // Glowing under the plates where they're thin, hot through the cracks; a dark crusted rim at the shore.
  const rim = smoothstep(0.6, 0.0, depth);
  const glowAmt = clamp(float(1).sub(crust).add(crack.mul(1.4)), 0.0, 1.0).mul(float(1).sub(rim.mul(0.6)));
  const col = mix(crustCol.mul(float(1).add(glowAmt.mul(2.0))), molten.mul(3.2), glowAmt).mul(atmo.glowBoost);
  m.colorNode = col;
  // Soft shoreline, like the water's.
  m.opacityNode = smoothstep(-0.05, 0.12, depth);
  return m;
}

/** A lava patch draws before the water would (it's opaque in its middle) and casts its glow into the bloom. */
export const LAVA_RENDER_ORDER = 1;
