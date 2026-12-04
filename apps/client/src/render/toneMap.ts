// The game's tone mapper: Khronos PBR Neutral, as three ships it (neutralToneMapping), with the
// strength of its toe as a uniform (D-polish-12).
//
// Neutral's toe takes 0.04 off every colour and squares what lies under 0.08 (out = 6.25 x²): a
// surface in shade, lit only by the sky fill, sits right there, so a concrete wall at scene value
// 0.05 came out at 0.016, a third of what it was, and read as charcoal next to its sunlit side. The
// toe is right for the night (the night floor of D-polish-1 was tuned on it) and too hard for the
// day, so the environment sets `toneToe` every frame: 1 = three's curve, 0 = no toe (linear to
// black). Black stays black at any setting; only the crush changes. Same instructions as three's
// function plus one multiply; registered in place of it, so `renderer.toneMapping` stays
// NeutralToneMapping and nothing else changes.

import * as THREE from "three/webgpu";
import { float, Fn, If, max, min, mix, renderGroup, select, uniform, vec3 } from "three/tsl";
import { flags } from "../config.ts";

/**
 * `?oldshade` (A/B runs): the day's shade as before D-polish-12: three's own Neutral, bounce 0.3, no
 * low-sun floor, site colours as built.
 */
export const OLD_SHADE = flags.has("oldshade");

/** Toe strength 0..1 (1 = three's Neutral). One float for the whole frame. */
export const toneToe = uniform(1).setGroup(renderGroup);

/** Below this scene value the toe curves; above it, it is a flat offset of TOE_OFFSET. */
const TOE_KNEE = 0.08;
const TOE_OFFSET = 0.04;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

// The toe is an input, never a captured uniform: three caches a function with a layout as text, once
// per backend, with whatever uniform names its first build gave it. A uniform read inside would be
// missing, or bound to something else, in every later build (a tier change, photo mode, a post toggle).
const softToeNeutral = Fn(([colorIn, exposure, toe]: N[]) => {
  const startCompression = float(0.8 - TOE_OFFSET);
  const desaturation = float(0.15);
  const color = colorIn.mul(exposure).toVar();
  const x = min(color.r, min(color.g, color.b));
  const offset = select(x.lessThan(TOE_KNEE), x.sub(x.mul(x).mul(TOE_OFFSET / (TOE_KNEE * TOE_KNEE))), float(TOE_OFFSET)).mul(toe);
  color.subAssign(offset);
  const peak = max(color.r, max(color.g, color.b));
  If(peak.lessThan(startCompression), () => color);
  const d = float(1).sub(startCompression);
  const newPeak = float(1).sub(d.mul(d).div(peak.add(d.sub(startCompression))));
  color.mulAssign(newPeak.div(peak));
  const g = float(1).sub(float(1).div(desaturation.mul(peak.sub(newPeak)).add(1)));
  return mix(color, vec3(newPeak), g);
}).setLayout({
  name: "softToeNeutralToneMapping",
  type: "vec3",
  inputs: [
    { name: "color", type: "vec3" },
    { name: "exposure", type: "float" },
    { name: "toe", type: "float" },
  ],
});

/**
 * Put the soft-toe Neutral in the renderer's node library in place of three's (once per renderer);
 * `oldShade` leaves three's own there. The library's own addToneMapping refuses a type it already
 * has, so the map is set directly.
 */
export function installToneMapping(renderer: THREE.WebGPURenderer, oldShade = OLD_SHADE) {
  if (oldShade) return;
  (renderer as unknown as { library: { toneMappingNodes: Map<THREE.ToneMapping, unknown> } }).library.toneMappingNodes.set(
    THREE.NeutralToneMapping,
    (color: N, exposure: N) => softToeNeutral(color, exposure, toneToe),
  );
}
