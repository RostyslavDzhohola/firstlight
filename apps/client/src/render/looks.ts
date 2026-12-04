// Per-body art direction (SPEC §6.1 grades, §7.2 look rules). Colours are sRGB hex (converted to
// linear when loaded into uniforms). Angles: radians unless the name says degrees.
// Film rule 1: each planet is saturated around one key hue plus one accent.

import type { BodyId, OrbitId } from "@firstlight/shared";
import type { GradeParams } from "./post.ts";

/**
 * Another body in this sky. Where it stands is not art direction: it is on its orbit (#5, shared
 * skyBodyPlace), so it rises, sets and drifts. Airless bodies (Lumen) come last: they get no halo.
 */
export interface SkyPlanetSpec {
  body: OrbitId;
  /** Angular radius at a typical distance (degrees); the real distance scales it within readable bounds. */
  sizeDeg: number;
}

export interface BodyLook {
  // Sky
  zenith: number;
  /** Mid-sky colour (about 13° up): keeps warm horizons from turning the whole sky lilac. */
  mid: number;
  horizon: number;
  /** Haze below the mathematical horizon (small planets show a lot of it). */
  ground: number;
  /** Sun-side horizon glow (single-scatter look). */
  glow: number;
  glowStrength: number;
  /** Forward-scatter halo around the sun. */
  mie: number;
  sun: number;
  sunIntensity: number;
  /** HDR multiplier of the sun disc (blooms). */
  sunDisc: number;
  sunSizeDeg: number;
  sunElev: number;
  sunAz: number;
  // Fill light
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /**
   * The fill's ground colour and intensity while the sun is the key light, where they differ from the
   * two above (D-polish-12): they fade out with the sun's key, so the dusk-to-night blend starts from
   * hemiGround and hemiIntensity and the night's light does not depend on these.
   */
  sunFill?: { ground: number; intensity: number };
  // Fog: density(h) = fogDensity * exp(-fogFalloff * (h - 0)) plus a uniform haze term.
  fogDensity: number;
  fogFalloff: number;
  fogStart: number;
  haze: number;
  inscatter: number;
  // Water
  waterShallow: number;
  waterDeep: number;
  foam: number;
  // Grass
  grassRoot: number;
  grassTip: number;
  grassHeight: number;
  // Post
  exposure: number;
  bloomThreshold: number;
  bloomStrength: number;
  grade: GradeParams;
  skyPlanets: SkyPlanetSpec[];
  /** Ambient light-mote tint (HDR-scaled in the particle system). */
  mote: number;
  /**
   * Night (sun below the horizon): sky palette, moonlight key and fill. Night must stay readable,
   * never pitch black: the moon key is bright enough to walk by and exposure rises a little.
   */
  night: NightLook;
  /** Single-scattering sky (Medium+): Rayleigh colour multiplier, Mie (haze/dust) multiplier and
   * how much of it replaces the art gradient (0 = art only, 1 = physics only). */
  scatter: { rayleigh: [number, number, number]; mie: number; mix: number };
}

export interface NightLook {
  zenith: number;
  mid: number;
  horizon: number;
  ground: number;
  moon: number;
  moonIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /** Exposure multiplier at full night. */
  exposure: number;
}

export interface SkyPlanetPalette {
  land: number;
  sea: number;
  atmosphere: number;
}

export const SKY_PLANET_PALETTES: Record<OrbitId, SkyPlanetPalette> = {
  // Arcadia's moon (#6): grey highlands and darker seas; no air, so no halo (additive black).
  lumen: { land: 0xc9c4ba, sea: 0x6c6862, atmosphere: 0x000000 },
  portus: { land: 0xe8cfa0, sea: 0xd9b48a, atmosphere: 0xffd8b0 },
  arcadia: { land: 0x4caf50, sea: 0x26c6da, atmosphere: 0x8fe8ff },
  hollowmere: { land: 0x5b4a7a, sea: 0x1f2a48, atmosphere: 0xc78dff },
  meridian: { land: 0xc0583a, sea: 0x3fa8b0, atmosphere: 0xffc7a0 },
  // The forge-world: black basalt veined with lava, a smoky red air.
  scoria: { land: 0x2a2220, sea: 0xff5a14, atmosphere: 0xff7a40 },
};

export const LOOKS: Record<BodyId, BodyLook> = {
  portus: {
    zenith: 0x4a7fe0, mid: 0x93c0f2, horizon: 0xffdcc0, ground: 0xe9c3a6, glow: 0xffc28a, glowStrength: 0.55, mie: 0.5,
    sun: 0xfff1d6, sunIntensity: 3.2, sunDisc: 22, sunSizeDeg: 1.3, sunElev: 0.85, sunAz: 0.6,
    hemiSky: 0x9fb8ff, hemiGround: 0x6a5644, hemiIntensity: 1.4,
    fogDensity: 0.0025, fogFalloff: 0.04, fogStart: 40, haze: 0.0006, inscatter: 0.6,
    waterShallow: 0x5fd8d0, waterDeep: 0x1a6a88, foam: 0xf4fffc,
    grassRoot: 0x3f7a35, grassTip: 0x9ccc6a, grassHeight: 0.38,
    exposure: 1.0, bloomThreshold: 1.25, bloomStrength: 0.35,
    grade: { slope: [1.04, 1.0, 0.95], offset: [0, 0, 0], power: [1, 1, 1], saturation: 1.08, hue: 0 },
    mote: 0xffe2b0,
    night: { zenith: 0x14204a, mid: 0x26386a, horizon: 0x5a4a6a, ground: 0x3a3048, moon: 0xa8bcff, moonIntensity: 0.7, hemiSky: 0x5a6aa8, hemiGround: 0x2a2228, hemiIntensity: 1.0, exposure: 1.35 },
    scatter: { rayleigh: [1, 1, 1], mie: 1.0, mix: 0.7 },
    skyPlanets: [
      { body: "arcadia", sizeDeg: 7 },
      { body: "hollowmere", sizeDeg: 5.5 },
      { body: "meridian", sizeDeg: 8 },
      { body: "scoria", sizeDeg: 2.6 },
      { body: "lumen", sizeDeg: 2.2 },
    ],
  },
  arcadia: {
    zenith: 0x2f7ff0, mid: 0x6fb8f2, horizon: 0xc4f4ec, ground: 0xa8d8cc, glow: 0xffd27a, glowStrength: 0.65, mie: 0.6,
    sun: 0xffe2a8, sunIntensity: 3.4, sunDisc: 24, sunSizeDeg: 1.2, sunElev: 0.55, sunAz: 0.9,
    hemiSky: 0x9fe8ff, hemiGround: 0x3f5a2a, hemiIntensity: 1.4,
    fogDensity: 0.003, fogFalloff: 0.05, fogStart: 50, haze: 0.0008, inscatter: 0.7,
    waterShallow: 0x3fe0c8, waterDeep: 0x0d5a78, foam: 0xeafffa,
    grassRoot: 0x2c7a34, grassTip: 0x9fdc58, grassHeight: 0.45,
    exposure: 1.0, bloomThreshold: 1.25, bloomStrength: 0.35,
    grade: { slope: [0.97, 1.03, 1.02], offset: [0, 0.004, 0.006], power: [1, 1, 1], saturation: 1.18, hue: 0 },
    mote: 0xffe08a,
    night: { zenith: 0x0b1636, mid: 0x15284f, horizon: 0x2a3f6a, ground: 0x1c2a44, moon: 0x9fb6ff, moonIntensity: 0.8, hemiSky: 0x3a5a9a, hemiGround: 0x141c26, hemiIntensity: 1.0, exposure: 1.45 },
    scatter: { rayleigh: [0.92, 1.0, 1.05], mie: 1.0, mix: 0.7 },
    skyPlanets: [
      { body: "portus", sizeDeg: 3 },
      { body: "hollowmere", sizeDeg: 6 },
      { body: "meridian", sizeDeg: 9 },
      { body: "scoria", sizeDeg: 3.2 },
      { body: "lumen", sizeDeg: 4.5 },
    ],
  },
  hollowmere: {
    zenith: 0x1a1240, mid: 0x5b3c8e, horizon: 0xc77dc8, ground: 0x7a5a90, glow: 0xff9ad0, glowStrength: 0.9, mie: 0.8,
    sun: 0xffb0d8, sunIntensity: 1.8, sunDisc: 16, sunSizeDeg: 1.6, sunElev: 0.12, sunAz: 2.2,
    // Its sun is low all day and its fog scatters it: by day the fill lights from all round (ground near the sky colour).
    hemiSky: 0x8a6ad0, hemiGround: 0x2a2030, hemiIntensity: 1.3, sunFill: { ground: 0x7c62b8, intensity: 1.5 },
    fogDensity: 0.009, fogFalloff: 0.09, fogStart: 25, haze: 0.0016, inscatter: 0.9,
    waterShallow: 0x2f8a80, waterDeep: 0x101a30, foam: 0x9effd8,
    grassRoot: 0x2a3324, grassTip: 0x6e7a4a, grassHeight: 0.5,
    exposure: 1.05, bloomThreshold: 1.1, bloomStrength: 0.4,
    grade: { slope: [1.0, 0.95, 1.08], offset: [0.006, 0, 0.016], power: [1.04, 1.02, 1.0], saturation: 1.06, hue: -0.02 },
    mote: 0x9effd8,
    night: { zenith: 0x0d0920, mid: 0x1c1238, horizon: 0x3a2456, ground: 0x24183a, moon: 0xb59fff, moonIntensity: 0.75, hemiSky: 0x4a3a8a, hemiGround: 0x14101c, hemiIntensity: 1.0, exposure: 1.45 },
    scatter: { rayleigh: [1.35, 0.85, 1.2], mie: 1.7, mix: 0.75 },
    skyPlanets: [
      { body: "portus", sizeDeg: 3 },
      { body: "arcadia", sizeDeg: 10 },
      { body: "meridian", sizeDeg: 7 },
      { body: "scoria", sizeDeg: 4 },
      { body: "lumen", sizeDeg: 2.6 },
    ],
  },
  meridian: {
    zenith: 0x2a62c8, mid: 0x86b2ec, horizon: 0xffd2b0, ground: 0xd8a88a, glow: 0xffe0c0, glowStrength: 0.4, mie: 0.45,
    sun: 0xffffff, sunIntensity: 4.0, sunDisc: 28, sunSizeDeg: 1.0, sunElev: 0.95, sunAz: 1.4,
    hemiSky: 0xa8c8ff, hemiGround: 0x6a2a18, hemiIntensity: 1.2,
    fogDensity: 0.0022, fogFalloff: 0.035, fogStart: 60, haze: 0.001, inscatter: 0.55,
    waterShallow: 0x4fd0c8, waterDeep: 0x135c6a, foam: 0xf0fffc,
    grassRoot: 0x7a5a30, grassTip: 0xc8a060, grassHeight: 0.3,
    exposure: 1.0, bloomThreshold: 1.4, bloomStrength: 0.3,
    grade: { slope: [1.06, 0.99, 0.95], offset: [0, 0.004, 0.012], power: [1, 1, 1], saturation: 1.12, hue: 0 },
    mote: 0x8ff0ea,
    night: { zenith: 0x0a1430, mid: 0x16254a, horizon: 0x3a3446, ground: 0x2a2230, moon: 0xaabfff, moonIntensity: 0.85, hemiSky: 0x405a8a, hemiGround: 0x24140e, hemiIntensity: 1.0, exposure: 1.4 },
    scatter: { rayleigh: [1.0, 1.0, 1.0], mie: 2.2, mix: 0.7 },
    skyPlanets: [
      { body: "portus", sizeDeg: 2.5 },
      { body: "arcadia", sizeDeg: 8 },
      { body: "hollowmere", sizeDeg: 6.5 },
      { body: "scoria", sizeDeg: 6 },
      { body: "lumen", sizeDeg: 2.0 },
    ],
  },
  // Lumen (#6): an airless moon. A black sky even by day with a hard white sun, no haze, and
  // Arcadia hanging huge and still over it (its phases come from the sun moving round).
  lumen: {
    zenith: 0x03050c, mid: 0x070b18, horizon: 0x141a2a, ground: 0x2a2c30, glow: 0xfff4e0, glowStrength: 0.12, mie: 0.15,
    sun: 0xffffff, sunIntensity: 4.2, sunDisc: 30, sunSizeDeg: 1.0, sunElev: 0.6, sunAz: 2.6,
    hemiSky: 0x5a6a90, hemiGround: 0x3a3a3c, hemiIntensity: 0.9,
    fogDensity: 0.0002, fogFalloff: 0.02, fogStart: 200, haze: 0.00005, inscatter: 0.05,
    waterShallow: 0x5fd8d0, waterDeep: 0x1a6a88, foam: 0xf4fffc,
    grassRoot: 0x5a5852, grassTip: 0x8a8880, grassHeight: 0.1,
    exposure: 1.0, bloomThreshold: 1.3, bloomStrength: 0.3,
    grade: { slope: [1.0, 1.0, 1.04], offset: [0, 0, 0.01], power: [1.02, 1.02, 1], saturation: 0.9, hue: 0 },
    mote: 0xd8e4ff,
    night: { zenith: 0x020308, mid: 0x050812, horizon: 0x0c1220, ground: 0x1e2026, moon: 0xb8e0ff, moonIntensity: 1.0, hemiSky: 0x3a5a8a, hemiGround: 0x18181c, hemiIntensity: 0.9, exposure: 1.35 },
    scatter: { rayleigh: [1, 1, 1], mie: 0, mix: 0 },
    skyPlanets: [
      { body: "arcadia", sizeDeg: 10 },
      { body: "portus", sizeDeg: 2.2 },
      { body: "hollowmere", sizeDeg: 4 },
      { body: "meridian", sizeDeg: 4.5 },
      { body: "scoria", sizeDeg: 2.2 },
    ],
  },
  // Scoria (D-planet-1): the forge-world. A low, swollen red sun in a smoky rust sky; the lava lights
  // the land from below (the fill's ground colour), and at night the sky glows red from beneath.
  scoria: {
    zenith: 0x3a1a1a, mid: 0x7a3424, horizon: 0xe8703a, ground: 0x4a2418, glow: 0xff6a2a, glowStrength: 0.95, mie: 0.95,
    sun: 0xffa868, sunIntensity: 2.7, sunDisc: 16, sunSizeDeg: 2.4, sunElev: 0.3, sunAz: 1.9,
    hemiSky: 0xb87060, hemiGround: 0x7a2a10, hemiIntensity: 1.3,
    fogDensity: 0.0032, fogFalloff: 0.06, fogStart: 50, haze: 0.0004, inscatter: 0.8,
    waterShallow: 0xffb030, waterDeep: 0xe0300a, foam: 0xfff0a0,
    grassRoot: 0x34302e, grassTip: 0x5e5854, grassHeight: 0.12,
    exposure: 1.0, bloomThreshold: 1.05, bloomStrength: 0.45,
    grade: { slope: [1.08, 0.98, 0.9], offset: [0.01, 0, 0], power: [1, 1.02, 1.04], saturation: 1.06, hue: 0 },
    mote: 0xff8a3a,
    night: { zenith: 0x0c0505, mid: 0x1e0a08, horizon: 0x6a200c, ground: 0x4a160a, moon: 0xffa070, moonIntensity: 0.55, hemiSky: 0x4a2420, hemiGround: 0x9a3410, hemiIntensity: 1.25, exposure: 1.4 },
    scatter: { rayleigh: [1.6, 0.85, 0.6], mie: 2.2, mix: 0.6 },
    skyPlanets: [
      { body: "meridian", sizeDeg: 4 },
      { body: "hollowmere", sizeDeg: 2.6 },
      { body: "arcadia", sizeDeg: 2.2 },
      { body: "portus", sizeDeg: 1.6 },
      { body: "lumen", sizeDeg: 0.9 },
    ],
  },
};
