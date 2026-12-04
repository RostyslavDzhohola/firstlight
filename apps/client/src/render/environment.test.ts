import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three/webgpu";
import { DAY_MS, dayT, nextStrike, skyBodyPlace, SKY_PROFILES, skyState, sunAngles } from "@firstlight/shared";
import { atmo, SKY_BODY_SLOTS, SunRig } from "./atmosphere.ts";
import { bakedSunMatch, Environment, lampLight, lightFactors, referenceDayT } from "./environment.ts";
import { LOOKS } from "./looks.ts";
import { emptyStored, resolveSettings, type Feature } from "./quality.ts";
import { terrainUniforms } from "./terrainMaterial.ts";
import { toneToe } from "./toneMap.ts";
import type { RenderCtx } from "./renderer.ts";

function fakeCtx(kill: Feature[] = []) {
  const scene = new THREE.Scene();
  const settings = resolveSettings("medium", false, true, emptyStored(), new Set(kill));
  const renderer = { toneMappingExposure: 1 };
  return { scene, settings, renderer, onChange: () => () => {} } as unknown as RenderCtx;
}

function setup(body: "arcadia" | "portus" | "meridian" | "hollowmere" = "arcadia", kill: Feature[] = []) {
  const ctx = fakeCtx(kill);
  const thunder: number[] = [];
  const bed: [number, number][] = [];
  const audio = { setWeather: (rain: number, wind: number) => bed.push([rain, wind]), thunder: (d: number) => thunder.push(d) };
  const particles = { moteBoost: 1 };
  const env = new Environment(ctx, audio, particles);
  const look = LOOKS[body];
  const rig = new SunRig(ctx.scene, look);
  env.setBody(body, 0, look, rig);
  return { ctx, env, rig, look, particles, thunder, bed };
}

/** Run `seconds` of frames at 60 fps. */
function run(env: Environment, seconds: number, camera = new THREE.PerspectiveCamera()) {
  camera.position.set(0, 502, 0);
  for (let i = 0; i < seconds * 60; i++) {
    env.update(1 / 60);
    env.afterCamera(camera, 1 / 60);
  }
}

afterEach(() => vi.useRealTimers());

describe("day/night", () => {
  it("reference time reproduces each body's reference sun", () => {
    for (const b of ["arcadia", "hollowmere", "meridian", "portus"] as const) {
      const t = referenceDayT(b, LOOKS[b].sunElev);
      expect(sunAngles(b, t).elev).toBeCloseTo(Math.min(LOOKS[b].sunElev, SKY_PROFILES[b].maxElev), 5);
    }
  });

  it("the reference time, ?nodaynight and the bench light each body with its look's own sun", () => {
    const expectLookSun = (rig: SunRig, look: (typeof LOOKS)[keyof typeof LOOKS], label: string) => {
      const want = new THREE.Color(look.sun);
      expect(rig.sky.keyIsMoon, label).toBe(false);
      expect(rig.sun.intensity, label).toBeCloseTo(look.sunIntensity, 3);
      for (const c of ["r", "g", "b"] as const) {
        expect(rig.sun.color[c], `${label} key ${c}`).toBeCloseTo(want[c], 3);
        expect(atmo.sunColor.value[c], `${label} sky sun ${c}`).toBeCloseTo(want[c], 3);
      }
    };
    for (const b of ["arcadia", "hollowmere", "meridian", "portus"] as const) {
      const live = setup(b);
      live.env.timeOverride = referenceDayT(b, live.look.sunElev);
      live.env.weatherOverride = { weather: "clear", intensity: 0 };
      run(live.env, 0.1);
      expectLookSun(live.rig, live.look, `${b} reference time`);

      const fixed = setup(b, ["daynight"]);
      fixed.env.weatherOverride = { weather: "clear", intensity: 0 };
      run(fixed.env, 0.1);
      expectLookSun(fixed.rig, fixed.look, `${b} ?nodaynight`);

      const bench = setup(b);
      bench.env.setBenchMode(b, bench.look);
      run(bench.env, 0.1);
      expectLookSun(bench.rig, bench.look, `${b} bench`);
    }
    // Hollowmere's low violet sun is its daylight, not a dusk.
    const f = lightFactors(LOOKS.hollowmere.sunElev, LOOKS.hollowmere.sunElev);
    expect(f.dusk).toBe(0);
    expect(f.sunUp).toBe(1);
    expect(lightFactors(0.06, LOOKS.hollowmere.sunElev).dusk).toBeGreaterThan(0.3);
  });

  it("the bench puts the sun where each look puts it (elevation and azimuth), as before day/night", () => {
    for (const b of ["arcadia", "hollowmere", "meridian", "portus"] as const) {
      const { env, rig, look } = setup(b);
      env.setBenchMode(b, look);
      run(env, 0.1);
      expect(rig.sky.sunElev).toBe(look.sunElev);
      expect(rig.sky.sunAz).toBe(look.sunAz);
      expect(env.dayT).toBeCloseTo(referenceDayT(b, look.sunElev), 9);
    }
  });

  it("night is readable: moon key, bright fill, raised exposure, stars, glowing pads", () => {
    const { env, rig, look, particles, ctx } = setup("arcadia");
    env.timeOverride = 0; // midnight
    env.weatherOverride = { weather: "clear", intensity: 0 };
    run(env, 2);
    expect(env.night).toBeGreaterThan(0.9);
    expect(rig.sky.keyIsMoon).toBe(true);
    expect(rig.sun.intensity).toBeGreaterThan(0.5);
    expect(rig.hemi.intensity).toBeGreaterThan(0.8);
    expect(ctx.renderer.toneMappingExposure).toBeGreaterThan(look.exposure * 1.3);
    expect(atmo.stars.value).toBeGreaterThan(0.8);
    expect(atmo.glowBoost.value).toBeGreaterThan(1.5);
    expect(particles.moteBoost).toBeGreaterThan(2);
    // Sky never goes black.
    const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    expect(lum(atmo.horizon.value)).toBeGreaterThan(0.005);
  });

  it("Portus' windows light up in its evening, never by day or for rain (lamps, round 1 item 3)", () => {
    const { env, rig } = setup("portus");
    env.weatherOverride = { weather: "clear", intensity: 0 };
    env.timeOverride = 0.95; // Portus' late evening: the sun is low but never sets
    run(env, 2);
    expect(env.night).toBe(0);
    expect(rig.sky.sunElev).toBeLessThan(0.1);
    expect(atmo.lamps.value).toBeGreaterThan(0.8);
    let maxDay = 0;
    for (const w of ["clear", "drizzle"] as const) {
      env.weatherOverride = { weather: w, intensity: w === "clear" ? 0 : 1 };
      for (const t of [0.3, 0.4, 0.5, 0.6]) {
        env.timeOverride = t;
        run(env, 3);
        if (rig.sky.sunElev > 0.4) maxDay = Math.max(maxDay, atmo.lamps.value);
      }
    }
    expect(maxDay).toBe(0);
    expect(lampLight(0, 0.5)).toBe(0);
    expect(lampLight(1, 0)).toBe(1);
  });

  it("the key light hands over between sun and moon without a jump", () => {
    for (const b of ["arcadia", "hollowmere", "meridian"] as const) {
      const { env, rig } = setup(b);
      env.weatherOverride = { weather: "clear", intensity: 0 };
      let prev: number | null = null;
      let moon: boolean | null = null;
      let maxStep = 0;
      let switches = 0;
      for (let i = 0; i <= 3000; i++) {
        env.timeOverride = (0.7 + i * 0.0002) % 1; // sunset … midnight … sunrise
        env.update(1 / 60);
        if (prev !== null) maxStep = Math.max(maxStep, Math.abs(rig.sun.intensity - prev));
        if (moon !== null && moon !== rig.sky.keyIsMoon) switches++;
        prev = rig.sun.intensity;
        moon = rig.sky.keyIsMoon;
      }
      expect(switches, b).toBe(2);
      expect(maxStep, b).toBeLessThan(0.03);
    }
  });

  it("noon is daylight: sun key, no stars", () => {
    const { env, rig, look } = setup("arcadia");
    env.timeOverride = 0.5;
    env.weatherOverride = { weather: "clear", intensity: 0 };
    run(env, 1);
    expect(env.night).toBe(0);
    expect(rig.sky.keyIsMoon).toBe(false);
    expect(rig.sun.intensity).toBeGreaterThan(look.sunIntensity * 0.8);
    expect(atmo.stars.value).toBe(0);
  });

  // D-polish-3, D-polish-12: a wall turned from the sun is lit by the fill alone; these keep it readable.
  const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  /** A vertical face in shade (the mean of the fill's two colours) against one square to the sun's bearing. */
  const shadeToLit = (rig: SunRig, sunElev: number) => {
    const shade = ((lum(rig.hemi.color) + lum(rig.hemi.groundColor)) / 2) * rig.hemi.intensity;
    return shade / (shade + rig.sun.intensity * lum(rig.sun.color) * Math.cos(sunElev));
  };

  it("by day the sunlit ground bounces into the fill's ground colour, and only there; the night has no sun in it", () => {
    const { env, rig, look } = setup("meridian");
    env.weatherOverride = { weather: "clear", intensity: 0 };
    env.timeOverride = 0.5;
    run(env, 1);
    // The ground colour is the look's own plus a share of the sun: several times brighter.
    const base = new THREE.Color(look.hemiGround);
    expect(lum(rig.hemi.groundColor)).toBeGreaterThan(lum(base) * 3);
    // Up-facing surfaces see the sky colour only: the bounce does not touch it.
    const sky = new THREE.Color(look.hemiSky);
    for (const c of ["r", "g", "b"] as const) expect(rig.hemi.color[c], c).toBeCloseTo(sky[c], 3);
    env.timeOverride = 0;
    run(env, 2);
    expect(rig.sky.keyIsMoon).toBe(true);
    expect(lum(rig.hemi.groundColor)).toBeLessThan(lum(rig.hemi.color));
  });

  it("a wall in shade gets at least a fifth of the light of one facing a mid-height sun", () => {
    for (const b of ["arcadia", "meridian", "portus"] as const) {
      const { env, rig } = setup(b);
      env.weatherOverride = { weather: "clear", intensity: 0 };
      env.timeOverride = referenceDayT(b, 0.6);
      run(env, 1);
      expect(env.sunElev, b).toBeCloseTo(0.6, 3);
      expect(shadeToLit(rig, env.sunElev), b).toBeGreaterThan(0.2);
      expect(shadeToLit(rig, env.sunElev), b).toBeLessThan(0.45); // and shade stays shade
    }
  });

  it("a low sun still bounces: Hollowmere's all-day low sun leaves its shade a quarter of the lit side", () => {
    const { env, rig, look } = setup("hollowmere");
    env.weatherOverride = { weather: "clear", intensity: 0 };
    env.timeOverride = referenceDayT("hollowmere", look.sunElev);
    run(env, 1);
    expect(Math.sin(env.sunElev)).toBeLessThan(0.3); // lower than the bounce's floor: the floor is what fills
    expect(shadeToLit(rig, env.sunElev)).toBeGreaterThan(0.25);
    expect(shadeToLit(rig, env.sunElev)).toBeLessThan(0.5);
  });

  it("the fill has no jump from afternoon through sunset to midnight and back (the low-sun bounce fades with the key)", () => {
    for (const b of ["arcadia", "hollowmere", "meridian"] as const) {
      const { env, rig } = setup(b);
      env.weatherOverride = { weather: "clear", intensity: 0 };
      let prev: { ground: THREE.Color; intensity: number; toe: number; moon: boolean } | null = null;
      let maxGround = 0, maxIntensity = 0, maxToe = 0, atHandover = 0, switches = 0;
      for (let i = 0; i <= 4000; i++) {
        env.timeOverride = (0.6 + i * 0.0002) % 1;
        env.update(1 / 60);
        const now = { ground: rig.hemi.groundColor.clone(), intensity: rig.hemi.intensity, toe: toneToe.value as number, moon: rig.sky.keyIsMoon };
        if (prev) {
          const step = Math.max(Math.abs(now.ground.r - prev.ground.r), Math.abs(now.ground.g - prev.ground.g), Math.abs(now.ground.b - prev.ground.b));
          maxGround = Math.max(maxGround, step);
          maxIntensity = Math.max(maxIntensity, Math.abs(now.intensity - prev.intensity));
          maxToe = Math.max(maxToe, Math.abs(now.toe - prev.toe));
          if (now.moon !== prev.moon) {
            switches++;
            atHandover = Math.max(atHandover, step);
          }
        }
        prev = now;
      }
      expect(switches, b).toBe(2);
      // By day the ground colour is around 0.3–1.2 a channel: a step of a hundredth is invisible.
      expect(maxGround, b).toBeLessThan(0.012);
      expect(atHandover, b).toBeLessThan(0.004); // the bounce has reached nothing where the moon takes the key
      expect(maxIntensity, b).toBeLessThan(0.01);
      expect(maxToe, b).toBeLessThan(0.01);
    }
  });

  it("Hollowmere's night does not see its sunlit fill: with it, without it or far brighter, the same night light", () => {
    const nightLight = (dayLook: (typeof LOOKS)["hollowmere"]) => {
      const ctx = fakeCtx();
      const env = new Environment(ctx, { setWeather() {}, thunder() {} }, { moteBoost: 1 });
      const rig = new SunRig(ctx.scene, dayLook);
      env.setBody("hollowmere", 0, dayLook, rig);
      env.weatherOverride = { weather: "clear", intensity: 0 };
      env.timeOverride = 0;
      run(env, 2);
      // Hollowmere's sun never goes far under: its deepest night is short of full night, so the
      // night blend still holds a few percent of the look's plain day numbers (as it always did).
      expect(env.night).toBeGreaterThan(0.9);
      expect(rig.sky.keyIsMoon).toBe(true);
      return { toe: toneToe.value, sky: rig.hemi.color.getHex(), ground: rig.hemi.groundColor.getHex(), fill: rig.hemi.intensity, key: rig.sun.intensity, exposure: (ctx.renderer as { toneMappingExposure: number }).toneMappingExposure };
    };
    const look = LOOKS.hollowmere;
    expect(look.sunFill).toBeTruthy();
    const { sunFill: _, ...plain } = look;
    // Without the day's own fill (as it was before D-polish-12), and with a far brighter one.
    const before = nightLight(plain);
    expect(nightLight(look)).toEqual(before);
    expect(nightLight({ ...look, sunFill: { ground: 0xffffff, intensity: 3 } })).toEqual(before);
    expect(before.fill).toBeGreaterThan(0);
  });

  it("the tone mapper's toe is soft by day and three's own at night", () => {
    const { env } = setup("arcadia");
    env.weatherOverride = { weather: "clear", intensity: 0 };
    env.timeOverride = 0.5;
    run(env, 1);
    expect(toneToe.value).toBeGreaterThan(0.2);
    expect(toneToe.value).toBeLessThan(0.6);
    env.timeOverride = 0;
    run(env, 1);
    expect(env.night).toBe(1);
    expect(toneToe.value).toBe(1);
  });

  it("follows a time of day the server holds, also past the state's slot end", () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 9, 12, 12), toFake: ["Date"] });
    const { env } = setup("hollowmere");
    env.setServerSky(skyState("hollowmere", 0, Date.now(), 0, null, 0.81));
    run(env, 0.1);
    expect(env.dayT).toBe(0.81);
    vi.setSystemTime(Date.now() + 10 * 60_000);
    run(env, 0.1);
    expect(env.dayT).toBe(0.81);
  });

  it("snaps the server clock offset on a big jump and smooths small ones", () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 9, 12, 12), toFake: ["Date"] });
    const { env } = setup("arcadia");
    const offsetSeen = () => {
      env.update(1 / 60);
      return Math.round(((env.dayT - dayT("arcadia", Date.now())) * 40 * 60_000) / 10) * 10; // ms, 10 ms grid
    };
    env.setServerSky(skyState("arcadia", 0, Date.now() + 60_000));
    expect(offsetSeen()).toBe(60_000);
    env.setServerSky(skyState("arcadia", 0, Date.now())); // the server clock jumped back 60 s
    expect(offsetSeen()).toBe(0);
    env.setServerSky(skyState("arcadia", 0, Date.now() + 1000)); // 1 s of drift: smoothed (0.3)
    expect(offsetSeen()).toBe(300);
  });

  it("Low's baked terrain sun only darkens while the live sun is near the direction it was baked for", () => {
    expect(bakedSunMatch(0.55, 0.9, 0.55, 0.9)).toBe(1);
    expect(bakedSunMatch(0.6, 1.0, 0.55, 0.9)).toBe(1); // within ~20°
    expect(bakedSunMatch(0.55, 0.9 + Math.PI, 0.55, 0.9)).toBe(0);
    const sunMatchAt = (t: number | "bench") => {
      const { env, look } = setup("arcadia");
      env.weatherOverride = { weather: "clear", intensity: 0 };
      if (t === "bench") env.setBenchMode("arcadia", look);
      else env.timeOverride = t;
      run(env, 0.1);
      return terrainUniforms.sunMatch.value;
    };
    expect(sunMatchAt("bench")).toBe(1); // the reference sun the chunks were baked with
    expect(sunMatchAt(0.5)).toBeGreaterThan(0.6); // noon: same azimuth, higher sun
    expect(sunMatchAt(0.8)).toBe(0); // evening: the sun is on the other side
    expect(sunMatchAt(0)).toBe(0); // night
  });

  it("Portus never gets a night", () => {
    for (let i = 0; i < 48; i++) expect(lightFactors(sunAngles("portus", i / 48).elev).night).toBe(0);
  });

  it("?nodaynight keeps the body's reference sun", () => {
    const { env, rig, look } = setup("hollowmere", ["daynight"]);
    run(env, 0.2);
    expect(rig.sky.sunElev).toBe(look.sunElev);
    expect(env.night).toBe(0);
  });
});

describe("the second pass's air (D-gfx-worlds-6)", () => {
  const at = (body: "arcadia" | "meridian" | "hollowmere", time: number, kill: Feature[] = [], weather: "clear" | "rain" = "clear") => {
    const { env } = setup(body, kill);
    env.timeOverride = time;
    env.weatherOverride = { weather, intensity: weather === "clear" ? 0 : 1 };
    run(env, weather === "clear" ? 2 : 30);
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(0, 502, 0);
    env.afterCamera(cam, 1 / 60);
    return { shafts: atmo.shafts.value, mist: atmo.mist.value, flies: env.fx.flies.visible };
  };

  it("sun shafts and mist belong to the low sun; noon has neither on Arcadia", () => {
    const noon = at("arcadia", 0.5);
    expect(noon.shafts).toBeLessThan(0.05);
    expect(noon.mist).toBeLessThan(0.1);
    const dawn = at("arcadia", 0.17); // the sun 8° up, rising
    expect(dawn.shafts).toBeGreaterThan(0.3);
    expect(dawn.mist).toBeGreaterThan(noon.mist + 0.2);
    const dusk = at("arcadia", 0.83);
    expect(dusk.shafts).toBeGreaterThan(0.3);
    expect(dusk.mist, "the mist is the morning's").toBeLessThan(dawn.mist);
    expect(at("arcadia", 0).shafts, "no sun, no shafts").toBe(0);
  });

  it("Hollowmere's mist never lifts", () => {
    expect(at("hollowmere", 0.5).mist).toBeGreaterThan(0.4);
    expect(at("hollowmere", 0).mist).toBeGreaterThan(0.4);
  });

  it("fireflies come out at night on Arcadia and Hollowmere, not by day, not in rain, never on Meridian", () => {
    expect(at("arcadia", 0).flies).toBe(true);
    expect(at("hollowmere", 0).flies).toBe(true);
    expect(at("arcadia", 0.5).flies).toBe(false);
    expect(at("meridian", 0).flies).toBe(false);
    expect(at("arcadia", 0, [], "rain").flies).toBe(false);
  });

  it("each has a kill switch that zeroes it", () => {
    expect(at("arcadia", 0.17, ["shafts"]).shafts).toBe(0);
    expect(at("hollowmere", 0.5, ["mist"]).mist).toBe(0);
    expect(at("arcadia", 0, ["fireflies"]).flies).toBe(false);
  });
});

describe("weather", () => {
  it("rain fills the box, wets surfaces over time and ripples water", () => {
    const { env } = setup("arcadia");
    env.timeOverride = 0.5;
    env.weatherOverride = { weather: "rain", intensity: 1 };
    run(env, 8); // weather eases in with a 2.5 s time constant
    const n = (env.fx.drops.geometry as THREE.InstancedBufferGeometry).instanceCount;
    expect(n).toBeGreaterThan(3000); // Medium budget 4000 × amount
    expect(n).toBeLessThanOrEqual(4000);
    expect(env.fx.drops.visible).toBe(true);
    expect(atmo.rain.value).toBeGreaterThan(0.5);
    const early = atmo.wet.value;
    run(env, 20);
    expect(atmo.wet.value).toBeGreaterThan(early);
    expect(atmo.wet.value).toBeGreaterThan(0.6);
    // Clearing up: drops fade, surfaces dry slowly.
    env.weatherOverride = { weather: "clear", intensity: 0 };
    run(env, 10);
    expect((env.fx.drops.geometry as THREE.InstancedBufferGeometry).instanceCount).toBeLessThan(200);
    expect(atmo.wet.value).toBeGreaterThan(0.3);
  });

  it("the first sky sync on a body takes the weather as it is; later changes ease (#46)", () => {
    const t0 = Date.UTC(2026, 9, 12, 12);
    vi.useFakeTimers({ now: t0, toFake: ["Date"] });
    const { env, rig } = setup("arcadia");
    env.timeOverride = 0.5;
    // Rain that has been falling for ten minutes when the player arrives.
    const rain = { weather: "rain" as const, intensity: 1, since: t0 - 10 * 60_000, until: t0 + 3_600_000 };
    env.setServerSky(skyState("arcadia", 0, t0, 0, rain));
    env.update(1 / 60);
    // One frame in, the world is already as dark, wet and rainy as it will be: nothing eases in after the loader hides.
    expect(env.weather).toBe("rain");
    expect(env.weatherIntensity).toBeGreaterThan(0.95);
    expect(atmo.wet.value).toBeGreaterThan(0.95);
    const settled = rig.sun.intensity;
    run(env, 4);
    expect(rig.sun.intensity).toBeCloseTo(settled, 3);
    // A change during play still eases: the rain stops, and a second later most of it is still there.
    env.setServerSky(skyState("arcadia", 0, t0, 0, { weather: "clear", intensity: 0, since: t0 - 10 * 60_000, until: t0 + 3_600_000 }));
    run(env, 0.5);
    expect(env.weatherIntensity).toBeGreaterThan(0.5);
    expect(env.weatherIntensity).toBeLessThan(0.95);
    // The next body settles at once too.
    const look = LOOKS.hollowmere;
    env.setBody("hollowmere", 0, look, rig);
    env.setServerSky(skyState("hollowmere", 0, t0, 0, { weather: "fog", intensity: 0.8, since: t0 - 10 * 60_000, until: t0 + 3_600_000 }));
    env.update(1 / 60);
    expect(env.weather).toBe("fog");
    expect(env.weatherIntensity).toBeGreaterThan(0.75);
  });

  it("a new body starts dry", () => {
    const { env, ctx } = setup("arcadia");
    env.timeOverride = 0.5;
    env.weatherOverride = { weather: "rain", intensity: 1 };
    run(env, 30);
    expect(atmo.wet.value).toBeGreaterThan(0.6);
    const look = LOOKS.meridian;
    env.setBody("meridian", 0, look, new SunRig(ctx.scene, look));
    env.weatherOverride = { weather: "clear", intensity: 0 };
    run(env, 0.1);
    expect(atmo.wet.value).toBe(0);
  });

  it("silence() stops the rain and wind bed while no frames run", () => {
    const { env, bed } = setup("arcadia");
    env.timeOverride = 0.5;
    env.weatherOverride = { weather: "storm", intensity: 1 };
    run(env, 4);
    expect(bed.at(-1)![0]).toBeGreaterThan(0.5);
    env.silence();
    expect(bed.at(-1)).toEqual([0, 0]);
  });

  it("Meridian dust: motes, dust-tinted haze, more fog, no wetness", () => {
    const { env, look } = setup("meridian");
    env.timeOverride = 0.5;
    env.weatherOverride = { weather: "dust", intensity: 1 };
    run(env, 4);
    expect(atmo.fogTintAmt.value).toBeGreaterThan(0.6);
    expect(atmo.fogDensity.value).toBeGreaterThan(look.fogDensity * 3);
    expect(atmo.wet.value).toBe(0);
    expect((env.fx.drops.geometry as THREE.InstancedBufferGeometry).instanceCount).toBeGreaterThan(2000);
  });

  it("?noweather keeps the live sky clear", () => {
    const { env } = setup("hollowmere", ["weather"]);
    run(env, 2);
    expect(env.weather === "clear" || env.weatherIntensity < 0.01).toBe(true);
    expect((env.fx.drops.geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(0);
  });

  it("storms flash and thunder", () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 9, 12, 12), toFake: ["Date"] });
    const { env, thunder } = setup("arcadia");
    env.timeOverride = 0.5;
    env.setOverrides(null, { weather: "storm", intensity: 1 });
    let flashes = 0;
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(0, 502, 0);
    for (let s = 0; s < 60 * 60; s++) {
      vi.setSystemTime(Date.now() + 1000 / 60);
      env.update(1 / 60);
      env.afterCamera(cam, 1 / 60);
      if (atmo.flash.value > 0.5) flashes++;
    }
    expect(thunder.length).toBeGreaterThan(1);
    expect(flashes).toBeGreaterThan(0);
    // Thunder delay = distance / 343 m/s.
    for (const d of thunder) expect(d).toBeGreaterThanOrEqual(250 / 343 - 1e-9);
  });

  it("a backward clock correction mid-storm reschedules lightning at once", () => {
    const t0 = Date.UTC(2026, 9, 12, 12);
    vi.useFakeTimers({ now: t0, toFake: ["Date"] });
    const { env, thunder } = setup("arcadia");
    env.timeOverride = 0.5;
    const storm = { weather: "storm" as const, intensity: 1, since: t0 - 10 * 60_000, until: t0 + 3_600_000 };
    // The first sync claims the server is 60 s ahead; frames run and a strike ~60 s out is cached.
    env.setServerSky(skyState("arcadia", 0, t0 + 60_000, 0, storm));
    for (let i = 0; i < 300; i++) env.update(1 / 60);
    expect(thunder).toHaveLength(0);
    // The next sync puts the clock back 60 s (same storm, same slot): the strikes in between count.
    const fixed = skyState("arcadia", 0, t0, 0, storm);
    env.setServerSky(fixed);
    const expected = new Set<number>();
    for (let st = nextStrike(fixed, t0 + 100); st && st.at <= t0 + 50_000; st = nextStrike(fixed, st.at + 1)) expected.add(Math.round((st.distance / 343) * 1e6));
    expect(expected.size).toBeGreaterThan(0);
    for (let i = 0; i < 500; i++) {
      vi.setSystemTime(Date.now() + 100);
      env.update(0.1);
    }
    expect(thunder.length).toBe(expected.size);
    for (const d of thunder) expect(expected.has(Math.round(d * 1e6))).toBe(true);
  });

  it("photo-mode storms keep flashing after an hour", () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 9, 12, 12), toFake: ["Date"] });
    const { env, thunder } = setup("arcadia");
    env.timeOverride = 0.5;
    env.setOverrides(null, { weather: "storm", intensity: 1 });
    vi.setSystemTime(Date.now() + 61 * 60_000);
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(0, 502, 0);
    for (let s = 0; s < 90; s++) {
      vi.setSystemTime(Date.now() + 1000);
      env.update(1);
      env.afterCamera(cam, 1);
    }
    expect(thunder.length).toBeGreaterThan(1);
  });

  it("a new server storm drops the strike scheduled from the old one", () => {
    const t0 = Date.UTC(2026, 9, 12, 12);
    vi.useFakeTimers({ now: t0, toFake: ["Date"] });
    const { env, thunder } = setup("arcadia");
    env.timeOverride = 0.5;
    const storm = (since: number) => skyState("arcadia", 0, Date.now(), 0, { weather: "storm", intensity: 1, since, until: t0 + 3_600_000 });
    env.setServerSky(storm(t0 - 4000)); // its first strike is 2–21 s away
    for (let i = 0; i < 300; i++) env.update(1 / 60); // storm fades in; the strike is cached
    expect(thunder).toHaveLength(0);
    vi.setSystemTime(t0 + 1000);
    const b = storm(t0 + 1000);
    env.setServerSky(b);
    const expected = new Set<number>();
    for (let st = nextStrike(b, t0); st && st.at < t0 + 60_000; st = nextStrike(b, st.at + 1)) expected.add(Math.round((st.distance / 343) * 1e6));
    for (let i = 0; i < 590; i++) {
      vi.setSystemTime(Date.now() + 100);
      env.update(0.1);
    }
    expect(thunder.length).toBeGreaterThan(0);
    for (const d of thunder) expect(expected.has(Math.round(d * 1e6))).toBe(true);
  });
});

describe("sky bodies on their orbits (#5, #6)", () => {
  const T = Date.UTC(2026, 10, 14, 3);
  const angles = (rig: SunRig, n: number) => rig.sky.bodies.slice(0, n).map((b) => [b.elev, b.az]);

  it("cross the sky while the player stands still, the same for every client at a server time", () => {
    vi.useFakeTimers({ now: T, toFake: ["Date"] });
    const a = setup("arcadia"), b = setup("arcadia");
    for (const s of [a, b]) {
      s.env.setServerSky(skyState("arcadia", 0, T));
      s.env.update(1 / 60);
    }
    const n = a.look.skyPlanets.length;
    expect(angles(a.rig, n)).toEqual(angles(b.rig, n));
    const before = angles(a.rig, n);
    vi.setSystemTime(T + DAY_MS / 8); // three hours of game time
    a.env.update(1 / 60);
    const after = angles(a.rig, n);
    for (let i = 0; i < n; i++) expect(Math.hypot(after[i]![0]! - before[i]![0]!, Math.sin(after[i]![1]! - before[i]![1]!)), `body ${i}`).toBeGreaterThan(0.2);
    // Where the shared orbits put them.
    const sun = sunAngles("arcadia", a.env.dayT);
    a.look.skyPlanets.forEach((sp, i) => {
      const want = skyBodyPlace("arcadia", sp.body, sun.elev, sun.az, T + DAY_MS / 8);
      expect(a.rig.sky.bodies[i]!.elev).toBeCloseTo(want.elev, 6);
      expect(a.rig.sky.bodies[i]!.az).toBeCloseTo(want.az, 6);
    });
  });

  it("every sky holds Lumen, last (no halo), within the slots SkyPlanets draws", () => {
    for (const body of ["portus", "arcadia", "hollowmere", "meridian"] as const) {
      const sky = LOOKS[body].skyPlanets;
      expect(sky.at(-1)?.body, body).toBe("lumen");
      expect(sky.length, body).toBeLessThanOrEqual(SKY_BODY_SLOTS);
    }
  });

  it("the night key comes from Lumen while it is up, else the highest body, never lower than 18°", () => {
    vi.useFakeTimers({ now: T, toFake: ["Date"] });
    let fromMoon = 0, fromOther = 0;
    for (const body of ["arcadia", "meridian"] as const) {
      const { env, rig, look } = setup(body);
      const n = look.skyPlanets.length, m = n - 1;
      for (let i = 0; i < 300; i++) {
        vi.setSystemTime(T + i * 23_000);
        env.update(1 / 60);
        const bodies = rig.sky.bodies.slice(0, n);
        const moonUp = bodies[m]!.elev > 0;
        const want = moonUp ? bodies[m]! : bodies.reduce((a, b) => (b.elev > a.elev ? b : a));
        expect(rig.sky.moonAz, `${body} ${i}`).toBe(want.az);
        expect(rig.sky.moonElev, `${body} ${i}`).toBeCloseTo(Math.max((18 * Math.PI) / 180, want.elev), 9);
        if (moonUp) fromMoon++;
        else fromOther++;
      }
    }
    expect(fromMoon).toBeGreaterThan(0);
    expect(fromOther).toBeGreaterThan(0);
  });

  it("a fixed sky (the bench, ?nodaynight) and a held time of day hold the bodies still", () => {
    vi.useFakeTimers({ now: T, toFake: ["Date"] });
    const fixed = setup("meridian", ["daynight"]), held = setup("arcadia");
    held.env.timeOverride = 0.8;
    for (const s of [fixed, held]) s.env.update(1 / 60);
    const a = [angles(fixed.rig, 4), angles(held.rig, 4)];
    vi.setSystemTime(T + 3 * DAY_MS);
    for (const s of [fixed, held]) s.env.update(1 / 60);
    expect([angles(fixed.rig, 4), angles(held.rig, 4)]).toEqual(a);
  });

  it("the night key eases when another body takes over: no jump in the light", () => {
    vi.useFakeTimers({ now: T, toFake: ["Date"] });
    const { env, rig } = setup("arcadia");
    const focus = new THREE.Vector3(0, 500, 0);
    let prev: THREE.Vector3 | null = null, maxStep = 0;
    for (let i = 0; i < 4000; i++) {
      vi.setSystemTime(T + i * 2_400); // four game days, two and a half game minutes a frame
      env.update(1 / 60);
      rig.update(focus, 1 / 60);
      if (!rig.sky.keyIsMoon) {
        prev = null;
        continue;
      }
      const d = rig.sun.position.clone().sub(focus).normalize();
      if (prev) maxStep = Math.max(maxStep, d.angleTo(prev));
      prev = d;
    }
    expect(maxStep).toBeLessThan(0.1);
  });
});
