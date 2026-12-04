// Day/night cycle and weather on the client (SPEC §6.14 #3/#4). Turns the sky state (the server's
// "sky" messages, or the same deterministic schedule computed locally when offline) into uniform
// values every frame: sky palette and scattering LUT slice, sun/moon key light, fill light, fog,
// exposure, bloom and grade, glow boost for emissive props, wetness, the camera-local rain/dust box,
// lightning and the weather sound bed. Uniforms only: the time of day and the weather never
// recompile a shader, and nothing here allocates per frame.

import * as THREE from "three/webgpu";
import {
  dayT as dayAt, DAY_MS, isWeather, nextStrike, skyBodyPlace, skyState, SKY_PROFILES, sunAngles, weatherAmount,
  type BodyId, type SkyState, type Strike, type Weather,
} from "@firstlight/shared";
import { flags } from "../config.ts";
import { atmo, type SunRig } from "./atmosphere.ts";
import { setCloudWeather } from "./clouds.ts";
import type { BodyLook } from "./looks.ts";
import { MENU_GRADE, postUniforms, setGrade, type GradeParams } from "./post.ts";
import type { ResolvedSettings } from "./quality.ts";
import type { RenderCtx } from "./renderer.ts";
import { sliceFor } from "./skyLut.ts";
import { terrainUniforms } from "./terrainMaterial.ts";
import { OLD_SHADE, toneToe } from "./toneMap.ts";
import { vegetationFx } from "./vegetationAssets.ts";
import { WeatherFx } from "./weather.ts";
import { WORLD_LOOKS } from "./worldLooks.ts";

export interface WeatherLook {
  /** Cloud cover 0..1: dims the sun, greys the sky, hides stars. */
  cloud: number;
  fogMul: number;
  hazeMul: number;
  fogStartMul: number;
  /** Fraction of the tier's drop budget at full intensity (0 = no particles). */
  drops: number;
  /** Fall speed (m/s), streak length and width (m), opacity. */
  fall: number;
  len: number;
  width: number;
  alpha: number;
  /** Wind (m/s) across the box. */
  wind: number;
  /** How wet surfaces get at full intensity. */
  wet: number;
  /** 1 = dust motes and dust-tinted haze. */
  dust: number;
  /** Rain sound and wind sound at full intensity. */
  rainSound: number;
  windSound: number;
  /** Scoria (D-planet-1): motes that glow (embers) in this colour, HDR-scaled by `glow`; and the haze's tint instead of the dust's sand. */
  glow?: number;
  glowColor?: number;
  tint?: number;
}

export const WEATHER_LOOKS: Record<Weather, WeatherLook> = {
  clear: { cloud: 0, fogMul: 1, hazeMul: 1, fogStartMul: 1, drops: 0, fall: 9, len: 0.5, width: 0.012, alpha: 0, wind: 0, wet: 0, dust: 0, rainSound: 0, windSound: 0 },
  rain: { cloud: 0.65, fogMul: 1.8, hazeMul: 1.6, fogStartMul: 0.7, drops: 1, fall: 9, len: 0.55, width: 0.012, alpha: 0.32, wind: 2, wet: 1, dust: 0, rainSound: 0.8, windSound: 0.2 },
  storm: { cloud: 0.9, fogMul: 2.3, hazeMul: 2, fogStartMul: 0.6, drops: 1, fall: 11, len: 0.7, width: 0.014, alpha: 0.38, wind: 5, wet: 1, dust: 0, rainSound: 1, windSound: 0.6 },
  drizzle: { cloud: 0.45, fogMul: 2.6, hazeMul: 2.2, fogStartMul: 0.5, drops: 0.45, fall: 4.5, len: 0.22, width: 0.008, alpha: 0.24, wind: 1, wet: 0.6, dust: 0, rainSound: 0.35, windSound: 0.1 },
  fog: { cloud: 0.4, fogMul: 4.5, hazeMul: 3, fogStartMul: 0.25, drops: 0, fall: 1, len: 0.1, width: 0.01, alpha: 0, wind: 0.5, wet: 0.2, dust: 0, rainSound: 0, windSound: 0.1 },
  dust: { cloud: 0.3, fogMul: 5, hazeMul: 4, fogStartMul: 0.3, drops: 0.8, fall: 0.6, len: 0.09, width: 0.09, alpha: 0.2, wind: 7, wet: 0, dust: 1, rainSound: 0, windSound: 1 },
  // Scoria's ember-fall: glowing sparks drifting down out of a smoky sky (motes, lit from within).
  embers: { cloud: 0.25, fogMul: 1.6, hazeMul: 1.5, fogStartMul: 0.8, drops: 0.55, fall: 1.1, len: 0.05, width: 0.05, alpha: 0.9, wind: 1.5, wet: 0, dust: 1, rainSound: 0, windSound: 0.35, glow: 3.2, glowColor: 0xff7a2a, tint: 0x8a4a34 },
  // Ash haze off Mount Bellows: grey flakes and a thick grey-brown murk.
  ash: { cloud: 0.55, fogMul: 3.4, hazeMul: 2.8, fogStartMul: 0.4, drops: 0.7, fall: 0.7, len: 0.07, width: 0.07, alpha: 0.4, wind: 2.5, wet: 0, dust: 1, rainSound: 0, windSound: 0.6, tint: 0x6a5c54 },
};
const DUST_TINT = new THREE.Color(0xc8925a);

/** Night grade: cooler, slightly desaturated, lifted shadows (blended in by the night factor). */
const NIGHT_GRADE: GradeParams = { slope: [0.94, 1.0, 1.12], offset: [0.01, 0.016, 0.03], power: [0.94, 0.92, 0.9], saturation: 0.9, hue: 0 };
/**
 * The night floor (D-polish-1, play-test: "ground, sky and creatures all merge into dark blue"): at
 * full night the moon key and the sky fill are this much stronger than the looks' own numbers, and
 * the ground bounce takes this share of the sky fill's colour, so shaded ground never crushes to black.
 */
const NIGHT_MOON = 1.9;
const NIGHT_FILL = 1.75;
const NIGHT_BOUNCE = 0.45;
const NIGHT_EXPOSURE = 1.12;
/**
 * The day's ground bounce (D-polish-3, D-polish-12; play-tests: "walls look dark in shade", "shade
 * walls still read charcoal"): sunlit ground lights what faces it, so the sky fill's ground colour
 * gains the key's colour × its strength × the sun's height × this (a ground albedo, over the true
 * one: stylised shade). Without it a wall turned from the sun got only the looks' dim fixed ground
 * colour, about a tenth of the sunlit side's light. Faces turned up see the sky and keep their
 * light; a sunlit wall gains about a quarter.
 */
export const DAY_BOUNCE = 0.42;
/**
 * The bounce's sun height (the sine of its elevation) never counts as lower than this while the sun
 * is up: with the sun low the ground gets little, but haze and every lit upright (trunks, hills,
 * walls) scatter it sideways, so shade keeps a warm fill at dusk and on Hollowmere, whose sun is
 * low all day. The key's own dusk fade still takes it to nothing at sunset.
 */
export const LOW_SUN_BOUNCE = 0.3;
/**
 * The tone mapper's toe by day (render/toneMap.ts; 1 = three's Neutral, which the night keeps):
 * shade lit by the fill alone sits in the toe, and at full strength it came out a third as bright
 * as it was lit (a concrete wall at sRGB 34 beside a sunlit side at 118).
 */
export const DAY_TOE = 0.45;
/** The orbit clock while the time of day is held (photo mode, ?time, admin staging, the bench): any fixed value. */
const HELD_ORBIT_MS = 0;
/** The night key light never comes from lower than this (radians, 18°), so night stays readable. */
const MOON_MIN_ELEV = THREE.MathUtils.degToRad(18);
const DUSK_SUN = new THREE.Color(0xff9a5a);
const OVERCAST = new THREE.Color(0x8a94a4);
const RAIN_DAY = new THREE.Color(0.62, 0.66, 0.74);
const RAIN_NIGHT = new THREE.Color(0.1, 0.12, 0.18);

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** A server clock jump bigger than this is taken at once instead of smoothed. */
const CLOCK_SNAP_MS = 5000;
/** Exponential approach factor for a time constant (s). */
const approach = (dt: number, tau: number) => 1 - Math.exp(-dt / Math.max(1e-3, tau));

/** Time of day where the sun first reaches `elev` in the morning (the body's reference look). */
export function referenceDayT(body: BodyId, elev: number): number {
  const p = SKY_PROFILES[body];
  const s = Math.min(1, Math.max(0, (elev - p.minElev) / (p.maxElev - p.minElev)));
  return 0.25 + Math.asin(2 * s - 1) / (2 * Math.PI);
}

export interface LightFactors {
  night: number;
  dusk: number;
  sunUp: number;
}

/** Lamplight from the light factors: full at night, rising through late dusk (dusk 0.55 → 0.95). */
export function lampLight(night: number, dusk: number): number {
  return Math.max(night, Math.min(1, Math.max(0, (dusk - 0.55) / 0.4)));
}

/**
 * Derived per-frame factors from a sun elevation (exported for tests). Dusk warmth and the sun's
 * ramp-up are measured against the body's reference sun `refElev` when that is low: Hollowmere's
 * violet sun sits at 0.12 rad all day long, and at its reference elevation it must light the scene
 * with the look's own colour and intensity, not a dimmed dusk orange.
 */
export function lightFactors(elev: number, refElev = Infinity, out: LightFactors = { night: 0, dusk: 0, sunUp: 0 }): LightFactors {
  const ref = Math.max(0.08, refElev);
  out.night = smooth(0.06, -0.1, elev);
  out.dusk = smooth(Math.min(0.45, ref), 0.02, elev) * (1 - out.night);
  out.sunUp = smooth(-0.02, Math.min(0.22, ref), elev);
  return out;
}

/**
 * How well the live sun matches the direction the Low tier's terrain sun visibility was baked for
 * (the look's reference sun), 1 within ~20°, 0 beyond ~57°. Baking follows the chunk, not the
 * clock, so wrong-way shadows fade out instead of showing all day.
 */
export function bakedSunMatch(elev: number, az: number, refElev: number, refAz: number): number {
  const cosD = Math.sin(elev) * Math.sin(refElev) + Math.cos(elev) * Math.cos(refElev) * Math.cos(az - refAz);
  return smooth(BAKE_MATCH_COS_ZERO, BAKE_MATCH_COS_FULL, cosD);
}
const BAKE_MATCH_COS_FULL = Math.cos(0.35);
const BAKE_MATCH_COS_ZERO = Math.cos(1.0);

export interface EnvAudio {
  setWeather(rain: number, wind: number): void;
  /** The night factor, for the music's night variant (optional: older callers don't have it). */
  setNight?(night: number): void;
  thunder(delaySec: number, distance: number): void;
}

export interface EnvParticles {
  moteBoost: number;
}

export class Environment {
  readonly fx: WeatherFx;
  private body: BodyId = "portus";
  private copy = 0;
  private look: BodyLook | null = null;
  private rig: SunRig | null = null;
  private settings: ResolvedSettings;
  // Clock.
  private server: SkyState | null = null;
  private serverDelta = 0;
  private haveDelta = false;
  private local: SkyState | null = null;
  private readonly t0 = performance.now();
  private readonly speed = Math.max(0, Number(flags.get("dayspeed")) || 1);
  // Overrides (URL dev flags, photo mode, bench).
  timeOverride: number | null = null;
  /** Bench: the look's own sun (elevation and azimuth), like ?nodaynight; a ?time flag wins. */
  private referenceSun = false;
  weatherOverride: { weather: Weather; intensity: number } | null = null;
  private overrideSince = 0;
  /** Menu grade (look rule 1) while a menu is open. */
  menu = false;
  /** Photo mode look: a fixed grade (null = the living sky grade) and an exposure multiplier. */
  photoGrade: GradeParams | null = null;
  photoExposure = 1;
  // Smoothed state.
  private kind: Weather = "clear";
  private amount = 0;
  private wetness = 0;
  /**
   * The next update takes the sky's weather as it is instead of easing toward it (#46): set by a new
   * body and by the first server sync on it, so the world is already settled when the loader hides
   * (it used to darken and cool for ~4 s after arrival). Changes during play still ease.
   */
  private settle = true;
  private strike: Strike | null = null;
  private fired = -1;
  private flashAt = -1e9;
  private flashDist = 400;
  private pendingStrike: Strike | null = null;
  // Outputs (read by HUD/photo/bench).
  dayT = 0.3;
  sunElev = 0.5;
  night = 0;
  // Scratch (no per-frame allocation).
  private readonly grade: GradeParams = { slope: [1, 1, 1], offset: [0, 0, 0], power: [1, 1, 1], saturation: 1, hue: 0 };
  private readonly c1 = new THREE.Color();
  private readonly c2 = new THREE.Color();
  private readonly c3 = new THREE.Color();
  private readonly rainColor = new THREE.Color();
  private readonly cols = {
    dayZenith: new THREE.Color(), dayMid: new THREE.Color(), dayHorizon: new THREE.Color(), dayGround: new THREE.Color(),
    nightZenith: new THREE.Color(), nightMid: new THREE.Color(), nightHorizon: new THREE.Color(), nightGround: new THREE.Color(),
    glow: new THREE.Color(), sun: new THREE.Color(), moon: new THREE.Color(),
    hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), sunFillGround: new THREE.Color(), nightHemiSky: new THREE.Color(), nightHemiGround: new THREE.Color(),
  };
  private drops = { amount: 0, kind: 0, fall: 9, wind: 0, len: 0.5, width: 0.012, alpha: 0 };
  /** Fireflies showing now 0..1 (night × the planet's own amount, none in rain). */
  private glowAmount = 0;
  private readonly angles = { elev: 0, az: 0 };
  /** The body's sun elevation range (scattering LUT slices). */
  private readonly lutRange: [number, number] = [0, 1];
  private readonly factors: LightFactors = { night: 0, dusk: 0, sunUp: 0 };

  constructor(private readonly ctx: RenderCtx, private readonly audio: EnvAudio | null = null, private readonly particles: EnvParticles | null = null) {
    this.fx = new WeatherFx(ctx.scene);
    this.settings = ctx.settings;
    this.applySettings(ctx.settings);
    ctx.onChange((s) => this.applySettings(s));
    // Dev/check flags: ?time=0..1, ?weather=rain|storm|drizzle|fog|dust|clear (&weatherint=0..1), ?dayspeed=N.
    const t = Number(flags.get("time"));
    if (flags.get("time") !== null && Number.isFinite(t)) this.timeOverride = ((t % 1) + 1) % 1;
    const w = flags.get("weather");
    if (isWeather(w)) {
      this.weatherOverride = { weather: w, intensity: Math.max(0, Math.min(1, Number(flags.get("weatherint")) || 0.9)) };
      this.overrideSince = Date.now();
    }
  }

  applySettings(s: ResolvedSettings) {
    this.settings = s;
    this.fx.setCapacity(s.weatherDrops);
    this.fx.setFireflies(s.on.fireflies ? s.fireflies : 0);
    vegetationFx.value = s.on.foliagefx ? 1 : 0;
  }

  /** A new body (or copy): the look and lights to drive. */
  setBody(body: BodyId, copy: number, look: BodyLook, rig: SunRig) {
    this.body = body;
    this.copy = copy;
    this.look = look;
    this.rig = rig;
    this.server = null;
    this.local = null;
    this.strike = null;
    this.pendingStrike = null;
    this.flashAt = -1e9;
    this.kind = "clear";
    this.amount = 0;
    this.wetness = 0;
    this.settle = true;
    const p = SKY_PROFILES[body];
    this.lutRange[0] = p.minElev;
    this.lutRange[1] = p.maxElev;
    this.loadPalette();
  }

  /**
   * The sky bodies for this frame (#5, #6): each on its orbit for this sun and orbit clock, into the
   * rig's `sky.bodies` (SkyPlanets draws them there); and the night key light from Lumen while it is
   * up, else the highest of them, never lower than 18° so night stays readable.
   */
  private placeSkyBodies(look: BodyLook, rig: SunRig, sunElev: number, sunAz: number, orbitMs: number) {
    const bodies = rig.sky.bodies;
    let best = -1, moon = -1;
    for (let i = 0; i < look.skyPlanets.length && i < bodies.length; i++) {
      const sp = look.skyPlanets[i]!;
      const b = skyBodyPlace(this.body, sp.body, sunElev, sunAz, orbitMs, bodies[i]);
      if (best < 0 || b.elev > bodies[best]!.elev) best = i;
      if (sp.body === "lumen") moon = i;
    }
    if (moon >= 0 && bodies[moon]!.elev > 0) best = moon;
    if (best < 0) return;
    rig.sky.moonElev = Math.max(MOON_MIN_ELEV, bodies[best]!.elev);
    rig.sky.moonAz = bodies[best]!.az;
  }

  /**
   * Bench: a fixed, repeatable sky: the look's reference sun (the same light as before day/night,
   * so runs stay comparable), clear unless the URL says otherwise. The schedule reaches the
   * reference elevation at another azimuth, so this doesn't go through the time of day.
   */
  setBenchMode(_body: BodyId, _look: BodyLook) {
    this.referenceSun = true;
    if (!this.weatherOverride) this.weatherOverride = { weather: "clear", intensity: 0 };
  }

  /** Authoritative sky from the server ("sky" message). */
  setServerSky(s: SkyState) {
    if (s.body !== this.body) return;
    const delta = s.serverTime - Date.now();
    // Smooth small drift; snap a big jump (a laptop waking up, a changed system clock).
    const snap = !this.haveDelta || Math.abs(delta - this.serverDelta) > CLOCK_SNAP_MS;
    this.serverDelta = snap ? delta : this.serverDelta + (delta - this.serverDelta) * 0.3;
    this.haveDelta = true;
    // A clock snap (either way) or a new storm (slot or admin override) reschedules the lightning:
    // drop the cached strike, a pending bolt and a flash from the old timeline.
    if (snap || s.slotStart !== this.server?.slotStart || s.weather !== this.server?.weather) {
      this.strike = null;
      this.pendingStrike = null;
      this.fired = -1;
      if (snap) this.flashAt = -1e9;
    }
    this.copy = s.copy;
    if (!this.server) this.settle = true; // the first sync on this body: no easing in from the local guess
    this.server = s;
    this.local = null; // the fallback schedule takes this state's day offset/hold
  }

  /** Photo mode overrides (local only; null = back to the URL/bench/live sky). */
  photoTime: number | null = null;
  photoWeather: { weather: Weather; intensity: number } | null = null;

  setOverrides(time: number | null, weather: { weather: Weather; intensity: number } | null) {
    this.photoTime = time;
    if (weather?.weather !== this.photoWeather?.weather) {
      this.overrideSince = this.serverNow();
      this.strike = null;
    }
    this.photoWeather = weather;
  }

  private get timeOv(): number | null {
    return this.photoTime ?? this.timeOverride;
  }

  private get weatherOv(): { weather: Weather; intensity: number } | null {
    return this.photoWeather ?? this.weatherOverride;
  }

  private serverNow(): number {
    const live = Date.now() + (this.haveDelta ? this.serverDelta : 0);
    return this.speed !== 1 ? live + (this.speed - 1) * (performance.now() - this.t0) : live;
  }

  /** The sky state to show now (server's, else the local deterministic schedule). */
  private state(now: number): SkyState {
    const s = this.server;
    if (s && now < s.nextChangeAt + 2000) return s;
    if (!this.local || now >= this.local.nextChangeAt || this.local.copy !== this.copy) {
      this.local = skyState(this.body, this.copy, now, s?.dayOffset ?? 0, null, s?.dayHold ?? null);
    }
    return this.local;
  }

  /** Per frame, before the planet updates (sets the sun angles the rig uses). */
  update(dt: number) {
    const look = this.look;
    const rig = this.rig;
    if (!look || !rig) return;
    const on = this.settings.on;
    const now = this.serverNow();
    const st = this.state(now);

    // ---- time of day
    let elev: number, az: number;
    const fixedSky = (!on.daynight || this.referenceSun) && this.timeOv === null;
    if (fixedSky) {
      elev = look.sunElev;
      az = look.sunAz;
      this.dayT = referenceDayT(this.body, elev);
    } else {
      this.dayT = this.timeOv ?? st.dayHold ?? dayAt(this.body, now, st.dayOffset);
      const a = sunAngles(this.body, this.dayT, this.angles);
      elev = a.elev;
      az = a.az;
    }
    // A held time of day holds the bodies too (a fixed orbit clock): where they stand then depends on
    // the held time alone, the same for every client and still while it is held.
    const held = fixedSky || this.timeOv !== null || st.dayHold !== undefined;
    this.placeSkyBodies(look, rig, elev, az, held ? HELD_ORBIT_MS : now);
    this.sunElev = elev;
    const { night, dusk, sunUp } = lightFactors(elev, look.sunElev, this.factors);
    this.night = night;

    // ---- weather (target → smoothed kind/amount)
    let wKind: Weather = "clear";
    let wAmt = 0;
    if (this.weatherOv) {
      wKind = this.weatherOv.weather;
      wAmt = wKind === "clear" ? 0 : this.weatherOv.intensity;
    } else if (on.weather) {
      wKind = st.weather;
      wAmt = weatherAmount(st, now);
    }
    if (this.settle) {
      this.settle = false;
      // A URL or photo override keeps easing in from clear (a dev flag's weather is a change, not an arrival).
      if (!this.weatherOv) {
        this.kind = wKind;
        this.amount = wAmt;
        this.wetness = WEATHER_LOOKS[wKind].wet * wAmt;
      }
    }
    if (wKind === this.kind || this.amount < 0.01) {
      if (wKind !== this.kind) this.kind = wKind;
      this.amount += (wAmt - this.amount) * approach(dt, 2.5);
    } else {
      this.amount += (0 - this.amount) * approach(dt, 1.5); // fade the old weather out first
    }
    const wl = WEATHER_LOOKS[this.kind];
    const a = this.amount;
    const cloud = wl.cloud * a;
    const wetTarget = wl.wet * a;
    this.wetness += (wetTarget - this.wetness) * approach(dt, wetTarget > this.wetness ? 15 : 90);

    // ---- lightning (deterministic per copy; local overrides use their own clock)
    let flash = 0;
    if (this.kind === "storm" && a > 0.2) {
      const src = this.weatherOv ? this.overrideStorm(st) : st;
      if (!this.strike || this.strike.at < now - 2000) this.strike = nextStrike(src, now);
      const s = this.strike;
      if (s && now >= s.at && this.fired !== s.at) {
        this.fired = s.at;
        this.flashAt = s.at;
        this.flashDist = s.distance;
        this.pendingStrike = s;
        this.audio?.thunder(s.distance / 343, s.distance);
      }
      const t = (now - this.flashAt) / 1000;
      if (t >= 0 && t < 1.2) flash = (Math.exp(-t * 9) + (t > 0.13 ? 0.65 * Math.exp(-(t - 0.13) * 11) : 0)) * Math.min(1, 500 / this.flashDist);
    }

    // ---- sky palette (day ↔ night, dusk warmth, overcast)
    const C = this.cols;
    this.sky(C.dayZenith, C.nightZenith, night, cloud, atmo.zenith.value);
    this.sky(C.dayMid, C.nightMid, night, cloud, atmo.mid.value);
    this.sky(C.dayHorizon, C.nightHorizon, night, cloud, this.c1);
    atmo.horizon.value.copy(this.c1).lerp(C.glow, dusk * 0.35);
    this.sky(C.dayGround, C.nightGround, night, cloud, atmo.ground.value);
    atmo.glow.value.copy(C.glow);
    atmo.glowStrength.value = look.glowStrength * (1 + dusk * 0.8) * (1 - cloud) * (1 - night * 0.6);
    atmo.mie.value = look.mie * (1 - cloud * 0.8) * (1 - night);
    atmo.sunColor.value.copy(C.sun).lerp(DUSK_SUN, dusk * 0.7);
    atmo.sunDisc.value = look.sunDisc * sunUp * (1 - cloud) * (1 - cloud);
    atmo.lutSlice.value = sliceFor(elev, this.lutRange);
    const baseMix = this.settings.sky.scatterSteps[0] > 0 ? look.scatter.mix : 0;
    atmo.scatterMix.value = baseMix * (1 - night * 0.85) * (1 - cloud * 0.6);
    atmo.stars.value = on.sky ? night * (1 - Math.min(1, cloud * 1.4)) : 0;
    atmo.flash.value = flash;
    atmo.wet.value = this.wetness;
    atmo.rain.value = wl.dust ? 0 : Math.min(1, a * wl.drops * 1.2);
    atmo.glowBoost.value = 1 + 0.75 * night + 0.25 * cloud;
    setCloudWeather(cloud);
    atmo.lamps.value = lampLight(night, dusk);
    // ---- the second pass: low-sun shafts and glow, ground mist, fireflies (uniforms; zero = the shader skips them)
    const air = WORLD_LOOKS[this.body].air;
    // Dawn and dusk both: the sun low and up. Hollowmere's sun is low all day, so it always has a little.
    const lowSun = smooth(0.5, 0.1, elev) * smooth(-0.07, 0.03, elev);
    atmo.shafts.value = on.shafts ? lowSun * air.shafts * (1 - cloud) * (1 - a * wl.dust) : 0;
    // Mist: what the planet always carries, more in the cool of dawn (the morning half of the low sun) and in rain.
    const morning = this.dayT < 0.5 ? smooth(0.42, 0.06, elev) * smooth(-0.12, 0.0, elev) : 0;
    atmo.mist.value = on.mist ? Math.min(1.5, air.mist + air.mistDawn * morning + 0.12 * a * wl.wet) : 0;
    atmo.mistColor.value.setHex(air.mistColor);
    atmo.mistTop.value = air.mistTop;
    this.glowAmount = on.fireflies ? night * air.fireflies * (1 - Math.min(1, a * wl.drops * 1.5)) : 0;

    // ---- fog / haze
    atmo.fogDensity.value = look.fogDensity * lerp(1, wl.fogMul, a) * (1 + night * 0.25);
    atmo.haze.value = look.haze * lerp(1, wl.hazeMul, a);
    atmo.fogStart.value = look.fogStart * lerp(1, wl.fogStartMul, a);
    atmo.fogTintAmt.value = wl.dust * a * 0.8;
    atmo.fogTint.value.set(wl.tint ?? DUST_TINT.getHex());

    // ---- lights: sun by day, moon at night, fill from the sky
    const sk = rig.sky;
    sk.sunElev = elev;
    sk.sunAz = az;
    sk.keyIsMoon = night > 0.4;
    this.c1.copy(C.sun).lerp(DUSK_SUN, dusk * 0.8);
    // The key switches to the moon at night 0.4: the sun has faded to zero by then and the moon
    // ramps in from there, so the key light never jumps at sunset or sunrise.
    const sunI = look.sunIntensity * sunUp * (1 - cloud * 0.75) * (1 - smooth(0.2, 0.4, night));
    const moonI = look.night.moonIntensity * NIGHT_MOON * smooth(0.4, 0.9, night) * (1 - cloud * 0.5);
    if (sk.keyIsMoon) rig.setKey(C.moon, moonI);
    else rig.setKey(this.c1, sunI);
    terrainUniforms.sunMatch.value = bakedSunMatch(elev, az, look.sunElev, look.sunAz) * (sunI / look.sunIntensity);
    this.c1.copy(C.hemiSky).lerp(C.nightHemiSky, night);
    if (cloud > 0) this.c1.lerp(OVERCAST, cloud * 0.4);
    // A look's own sunlit fill (sunFill) is there while the sun is the key and gone with it, like the
    // bounce: from night 0.4 on, the fill is the blend of the look's plain numbers and its night's.
    const sunFill = OLD_SHADE || !look.sunFill ? 0 : sunUp * (1 - smooth(0.2, 0.4, night));
    this.c2.copy(C.hemiGround).lerp(C.sunFillGround, sunFill).lerp(C.nightHemiGround, night).lerp(this.c1, night * NIGHT_BOUNCE);
    if (!sk.keyIsMoon && sunI > 0) this.c2.add(this.c3.copy(atmo.sunColor.value).multiplyScalar(sunI * (OLD_SHADE ? Math.max(0, Math.sin(elev)) * 0.3 : Math.max(LOW_SUN_BOUNCE, Math.sin(elev)) * DAY_BOUNCE)));
    const dayFill = lerp(look.hemiIntensity, look.sunFill?.intensity ?? look.hemiIntensity, sunFill);
    rig.setFill(this.c1, this.c2, lerp(dayFill, look.night.hemiIntensity * NIGHT_FILL, night) * (1 + cloud * 0.15) + flash * 2.2);
    atmo.nightRim.value = night;

    // ---- post: exposure, the tone mapper's toe, bloom, grade
    toneToe.value = OLD_SHADE ? 1 : lerp(DAY_TOE, 1, night);
    this.ctx.renderer.toneMappingExposure = look.exposure * lerp(1, look.night.exposure * NIGHT_EXPOSURE, night) * (1 + flash * 0.45) * this.photoExposure;
    postUniforms.bloomThreshold.value = lerp(look.bloomThreshold, 0.85, night);
    postUniforms.bloomStrength.value = look.bloomStrength * (1 + 0.6 * night);
    if (this.menu) setGrade(MENU_GRADE);
    else if (this.photoGrade) setGrade(this.photoGrade);
    else setGrade(this.currentGrade());

    // ---- particles: motes brighter at night
    if (this.particles) this.particles.moteBoost = 1 + 1.4 * night;

    // ---- weather box parameters (applied after the camera moves)
    const d = this.drops;
    d.amount = on.weather || this.weatherOv ? wl.drops * a : 0;
    d.kind = wl.dust;
    d.fall = wl.fall;
    d.wind = wl.wind;
    d.len = wl.len;
    d.width = wl.width;
    d.alpha = wl.alpha;
    if (wl.glow) this.rainColor.setHex(wl.glowColor ?? 0xff7a2a).multiplyScalar(wl.glow * (1 + night));
    else if (wl.dust) this.rainColor.copy(atmo.fogTint.value).multiplyScalar(lerp(1.1, 0.18, night));
    else this.rainColor.copy(RAIN_DAY).lerp(RAIN_NIGHT, night).multiplyScalar(1 + flash * 3);
    this.audio?.setWeather(wl.rainSound * a, wl.windSound * a);
    this.audio?.setNight?.(night);
  }

  /** No frames are running (loading, travel, menus that stop the loop): the weather bed goes quiet. */
  silence() {
    this.audio?.setWeather(0, 0);
  }

  /** Day ↔ night colour, greyed and dimmed under cloud cover. */
  private sky(day: THREE.Color, nightC: THREE.Color, night: number, cloud: number, out: THREE.Color) {
    out.copy(day).lerp(nightC, night);
    if (cloud > 0) {
      const lum = out.r * 0.2126 + out.g * 0.7152 + out.b * 0.0722;
      this.c2.copy(OVERCAST).multiplyScalar(lum * 1.4 + 0.02);
      out.lerp(this.c2, cloud * 0.75).multiplyScalar(1 - 0.3 * cloud);
    }
  }

  private stormState: SkyState | null = null;

  /** A storm on the override's own clock (photo/URL storms get lightning too, for as long as they last). */
  private overrideStorm(st: SkyState): SkyState {
    const s = this.stormState;
    if (s && s.slotStart === this.overrideSince && s.body === st.body && s.copy === st.copy) return s;
    this.stormState = { ...st, weather: "storm", slotStart: this.overrideSince, nextChangeAt: Number.MAX_SAFE_INTEGER, override: true };
    return this.stormState;
  }

  /** The planet's grade at this time of day and weather (photo mode's "Planet" filter). */
  currentGrade(): GradeParams {
    const look = this.look;
    const g = this.grade;
    if (!look) return MENU_GRADE;
    const n = this.night * 0.8;
    for (let i = 0; i < 3; i++) {
      g.slope[i] = lerp(look.grade.slope[i]!, NIGHT_GRADE.slope[i]!, n);
      g.offset[i] = lerp(look.grade.offset[i]!, NIGHT_GRADE.offset[i]!, n);
      g.power[i] = lerp(look.grade.power[i]!, NIGHT_GRADE.power[i]!, n);
    }
    const cloud = WEATHER_LOOKS[this.kind].cloud * this.amount;
    g.saturation = lerp(look.grade.saturation, NIGHT_GRADE.saturation, n) * (1 - 0.25 * cloud);
    g.hue = look.grade.hue;
    if (this.kind === "dust") {
      g.slope[0] *= 1 + 0.06 * this.amount;
      g.slope[2] *= 1 - 0.08 * this.amount;
    }
    return g;
  }

  /** Per frame, after the camera is placed: the rain box and lightning bolt follow it. */
  afterCamera(camera: THREE.Camera, dt: number) {
    const d = this.drops;
    // Wind across the box: mostly along local east, a little north.
    this.fx.update(dt, camera, d.amount, d.kind, d.fall, d.wind * 0.85, d.wind * 0.5, d.len, d.width, d.alpha, this.rainColor);
    if (this.pendingStrike) {
      const s = this.pendingStrike;
      this.pendingStrike = null;
      if (this.settings.on.weather || this.weatherOv) this.fx.strike(camera, s.az, s.distance, s.seed);
    }
    this.fx.updateBolt(camera, atmo.flash.value * 1.6);
    this.fx.updateFireflies(camera, dt, this.glowAmount, WORLD_LOOKS[this.body].air);
  }

  private readonly describedFor = { body: "", mins: -1, kind: "", pct: -1 };
  private described = "";

  /** "arcadia · 14:05 rain 70%" for the F3 overlay / photo panel (rebuilt only when it changes). */
  describe(): string {
    const mins = Math.floor(this.dayT * 24 * 60);
    const pct = this.amount > 0.01 ? Math.round(this.amount * 20) * 5 : 0;
    const k = this.describedFor;
    if (k.body !== this.body || k.mins !== mins || k.kind !== this.kind || k.pct !== pct) {
      k.body = this.body;
      k.mins = mins;
      k.kind = this.kind;
      k.pct = pct;
      const h = Math.floor(mins / 60), m = mins % 60;
      this.described = `${this.body} · ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} ${this.kind}${pct ? ` ${pct}%` : ""}`;
    }
    return this.described;
  }

  get weather(): Weather {
    return this.kind;
  }

  get weatherIntensity(): number {
    return this.amount;
  }

  /** Load the body's palette into the scratch colours (call after setBody). */
  loadPalette() {
    const look = this.look;
    if (!look) return;
    const C = this.cols;
    C.dayZenith.setHex(look.zenith);
    C.dayMid.setHex(look.mid);
    C.dayHorizon.setHex(look.horizon);
    C.dayGround.setHex(look.ground);
    C.nightZenith.setHex(look.night.zenith);
    C.nightMid.setHex(look.night.mid);
    C.nightHorizon.setHex(look.night.horizon);
    C.nightGround.setHex(look.night.ground);
    C.glow.setHex(look.glow);
    C.sun.setHex(look.sun);
    C.moon.setHex(look.night.moon);
    C.hemiSky.setHex(look.hemiSky);
    C.hemiGround.setHex(look.hemiGround);
    C.sunFillGround.setHex(look.sunFill?.ground ?? look.hemiGround);
    C.nightHemiSky.setHex(look.night.hemiSky);
    C.nightHemiGround.setHex(look.night.hemiGround);
  }

  dispose() {
    this.fx.dispose();
  }
}

/** A full day takes this long (re-exported for UI text). */
export const DAY_LENGTH_MS = DAY_MS;
