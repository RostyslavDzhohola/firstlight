// Per-body terrain colours (linear RGB) chosen from height above water and flatness.
// Film rule 1: each planet is saturated around one key hue plus one accent.

import { chordMetres, type BodyId, type Dir } from "@firstlight/shared";
import { PAD_APRON_RADIUS } from "@firstlight/shared/planet/outpostGround";
import type { Region } from "@firstlight/shared/planet/regionNoise";
import type { RegionLook } from "@firstlight/shared/planet/regions";

type RGB = [number, number, number];

export interface TerrainPalette {
  grass: RGB;
  grass2: RGB;
  /** Regions (#7, regionNoise.ts): the dry end of the ground cover (straw, ash, salt) and the deep end (clover, moss, rust). */
  grassDry: RGB;
  grassDeep: RGB;
  /** Worn earth: under steep ground, round the landing pads and along an outpost's paths. */
  dirt: RGB;
  /** Added to the region's dryness (Arcadia is mostly lush). */
  dryBias?: number;
  rock: RGB;
  rock2: RGB;
  sand: RGB;
  bed: RGB;
  snow: RGB;
  snowLine: number;
  /** Banded rock by height (Meridian canyons). */
  bands?: RGB[];
  bandHeight?: number;
  /** Body-wide grass density factor (0..1): Meridian is sparse dry scrub. */
  grassDensity: number;
}

const srgb = (hex: number): RGB => {
  const c = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return [c((hex >> 16) & 255), c((hex >> 8) & 255), c(hex & 255)];
};

export const PALETTES: Record<BodyId, TerrainPalette> = {
  portus: {
    grass: srgb(0x6fb85a), grass2: srgb(0x9ccc6a), grassDry: srgb(0xa9b860), grassDeep: srgb(0x4f9a4a), dirt: srgb(0x8a6f52),
    rock: srgb(0xc9b8a0), rock2: srgb(0xe8d9c0),
    sand: srgb(0xe6d2a8), bed: srgb(0x7a6b55), snow: srgb(0xf4f0ff), snowLine: 999, grassDensity: 0.7,
  },
  arcadia: {
    // Olive rather than lime: the meadow's clumps cover the ground, so it reads as shade under them.
    grass: srgb(0x2f7030), grass2: srgb(0x5c923a), grassDry: srgb(0x8f9044), grassDeep: srgb(0x245a30), dirt: srgb(0x6b5238), dryBias: -0.18,
    rock: srgb(0x6f7d74), rock2: srgb(0x9aa39c),
    sand: srgb(0xf2d58a), bed: srgb(0x2e7f78), snow: srgb(0xf6fbff), snowLine: 70, grassDensity: 1,
  },
  hollowmere: {
    grass: srgb(0x4f5a3c), grass2: srgb(0x6e6a4a), grassDry: srgb(0x7d7262), grassDeep: srgb(0x2c4a42), dirt: srgb(0x33283a),
    rock: srgb(0x4a4258), rock2: srgb(0x6c6080),
    sand: srgb(0x6b5f55), bed: srgb(0x2b2633), snow: srgb(0xd8d2ea), snowLine: 65, grassDensity: 0.8,
  },
  meridian: {
    grass: srgb(0x9a6a3c), grass2: srgb(0xb8854a), grassDry: srgb(0xd9bc92), grassDeep: srgb(0x7c4a32), dirt: srgb(0x7a3d28),
    rock: srgb(0xa8452c), rock2: srgb(0xc9663a),
    sand: srgb(0xf0e6d8), bed: srgb(0xd8d0c4), snow: srgb(0xf0e6d8), snowLine: 999,
    bands: [srgb(0xb24a2c), srgb(0xd27a44), srgb(0x8e3524), srgb(0xe09a5a), srgb(0xa5402a)],
    bandHeight: 6,
    grassDensity: 0.18,
  },
  // Lumen (#6): grey highlands, darker basin dust, pale ejecta.
  lumen: {
    grass: srgb(0x8e8b85), grass2: srgb(0x9c9992), grassDry: srgb(0xb0ada6), grassDeep: srgb(0x6e6c68), dirt: srgb(0x5e5c58),
    rock: srgb(0x7c7a76), rock2: srgb(0x9a9792),
    sand: srgb(0xc4c0b8), bed: srgb(0x4e4c4a), snow: srgb(0xe0ded8), snowLine: 999,
    bands: [srgb(0x8a8782), srgb(0x77746f), srgb(0x9c9893)],
    bandHeight: 5,
    grassDensity: 0,
  },
  // Scoria (D-planet-1): ash-grey flats over black basalt, scorched rust where it slopes, dark slag
  // at the lava's edge and a bed of glowing rock under it; basalt strata in the cliffs.
  scoria: {
    grass: srgb(0x5a5654), grass2: srgb(0x6e6a66), grassDry: srgb(0x7a7470), grassDeep: srgb(0x3e3a38), dirt: srgb(0x4a3a32),
    rock: srgb(0x262322), rock2: srgb(0x3a3532),
    sand: srgb(0x1c1816), bed: srgb(0x8a2a08), snow: srgb(0x8a8480), snowLine: 999,
    bands: [srgb(0x24201e), srgb(0x34302c), srgb(0x2a2422), srgb(0x4a2a1e)],
    bandHeight: 4,
    grassDensity: 0,
  },
};

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function smooth(e0: number, e1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Colour for one vertex. `n` is a cheap per-vertex noise in [-1,1] for variation. `region` (the
 * planet's regions at this point, regionNoise.ts) moves the ground cover between lush, dry and deep,
 * so a field is never one flat colour and a walk crosses visibly different ground (#7); without it
 * (the map) the ground is the plain two-tone mix. `wear` 0..1 turns the ground to worn earth.
 */
export function terrainColor(p: TerrainPalette, height: number, water: number, flatness: number, n: number, out: Float32Array, o: number, region: Region | RegionLook | null = null, wear = 0) {
  const h = height - water;
  let rock = mix(p.rock, p.rock2, 0.5 + 0.5 * n);
  if (p.bands && p.bandHeight) {
    const bi = Math.floor((height + 50) / p.bandHeight);
    const band = p.bands[((bi % p.bands.length) + p.bands.length) % p.bands.length]!;
    rock = mix(band, rock, 0.25);
  }
  let grass = mix(p.grass, p.grass2, 0.5 + 0.5 * n);
  if (region) {
    grass = mix(grass, p.grassDeep, region.deep * 0.75);
    grass = mix(grass, p.grassDry, Math.min(1, Math.max(0, (region.dry + (p.dryBias ?? 0)) * 0.85 + region.patch * 0.18)));
    // Patches a few metres across: a little lighter or darker than the field round them.
    const k = 1 + region.patch * 0.14;
    grass = [grass[0] * k, grass[1] * k, grass[2] * k];
    // The named region's own ground (regions.ts): marsh teal, heath straw, salt white.
    if ("gAmt" in region && region.gAmt > 0) grass = mix(grass, [region.gr * k, region.gg * k, region.gb * k], region.gAmt);
  }
  const rockiness = 1 - smooth(0.72, 0.9, flatness);
  // Worn earth where the turf thins on steepening ground, and wherever feet wore it away.
  grass = mix(grass, p.dirt, Math.max(wear, smooth(0.93, 0.8, flatness) * 0.6));
  let c = mix(grass, rock, rockiness);
  // Beach and lake bed.
  const sandT = 1 - smooth(0.6, 1.8, h);
  c = mix(c, p.sand, sandT * (1 - rockiness * 0.6));
  if (h < -0.4) c = mix(p.sand, p.bed, smooth(-0.4, -4, h));
  // Snow caps.
  if (h > p.snowLine - 15) c = mix(c, p.snow, smooth(p.snowLine - 15, p.snowLine, h) * smooth(0.6, 0.85, flatness));
  out[o] = c[0];
  out[o + 1] = c[1];
  out[o + 2] = c[2];
}

/** Grass density weight (0..1) for one vertex: flat, above the beach, below the snow. */
export function grassWeight(p: TerrainPalette, height: number, water: number, flatness: number, n: number): number {
  const h = height - water;
  if (h < 0.15) return 0;
  const rockiness = 1 - smooth(0.74, 0.9, flatness);
  const sand = 1 - smooth(0.6, 1.8, h);
  let w = (1 - rockiness) * (1 - sand);
  if (h > p.snowLine - 15) w *= 1 - smooth(p.snowLine - 15, p.snowLine - 5, h);
  return Math.max(0, Math.min(1, w * p.grassDensity * (0.75 + 0.25 * n)));
}

/** The landing platforms' paved aprons reach PAD_APRON_RADIUS (10.4 m, D42): no grass on them, back to full 2 m past the edge. */
export const PAD_GRASS_RADIUS = PAD_APRON_RADIUS + 0.2;
export function padGrassMask(pads: readonly Dir[], x: number, y: number, z: number, radius: number): number {
  let m = 1;
  for (const pad of pads) m *= Math.max(0, Math.min(1, (chordMetres(pad, x, y, z, radius) - PAD_GRASS_RADIUS) / 2));
  return m;
}
