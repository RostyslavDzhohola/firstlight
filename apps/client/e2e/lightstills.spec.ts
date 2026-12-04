// Evidence stills for light on walls (lane light, 2026-12-04): building and site walls in shade and in
// sun, by day, from fixed camera spots, with ?nohints so nothing covers the scene; and the Weeping
// Crypt from inside, looking up at its roof. Skipped unless LIGHTSTILLS_OUT is set; files are
// $LIGHTSTILLS_OUT/light-<shot>-<tag>.png (LIGHTSTILLS_TAG, default "after"; LIGHTSTILLS_BODIES=a,b
// limits the bodies; LIGHTSTILLS_TIME, default 0.40, is the time of day; LIGHTSTILLS_TIER, default medium;
// LIGHTSTILLS_OLD=1 adds ?oldshade, the shade as it was before D-polish-12, for A/B;
// LIGHTSTILLS_REBUILD=1: at each body's first shot, after the still, change the tier and back, enter
// photo mode (a still, `-photo`), leave it and take the shot again (`-rebuilt`): the post pipeline has
// then been rebuilt four times in the session, and every later still on that body is after that.
// Each body also writes light-<body>-<tag>-session.json: the backend, the tier, the tone mapper's toe
// and whatever the page logged as an error or a shader warning):
//   LIGHTSTILLS_OUT=/tmp/ls LIGHTSTILLS_TAG=before pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @lightstills

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createTerrain, type BodyId, type Terrain } from "@firstlight/shared";
import { outpostAnchor, POLE_ANCHOR, siteDir } from "@firstlight/shared/planet/sites";
import { prefabPoint, wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import { test } from "./fixtures.ts";

type V = [number, number, number];
const OUT = process.env.LIGHTSTILLS_OUT ?? "";
const TAG = process.env.LIGHTSTILLS_TAG ?? "after";
const ONLY = (process.env.LIGHTSTILLS_BODIES ?? "").split(",").filter(Boolean);
const TIME = process.env.LIGHTSTILLS_TIME ?? "0.40";
const TIER = process.env.LIGHTSTILLS_TIER ?? "medium";
const REBUILD = !!process.env.LIGHTSTILLS_REBUILD;
const OLD: Record<string, true> = process.env.LIGHTSTILLS_OLD ? { oldshade: true } : {};
/** The day film: $LIGHTFILM_OUT/<shot>/NNNN.jpg, one frame per step of the time of day at each shot marked `film`. */
const FILM = process.env.LIGHTFILM_OUT ?? "";
const FILM_DAY = { from: 0.2, to: 0.92, step: 0.006 } as const;

/**
 * One still. A wild site's shot is in its prefab frame (x right, z front, y up): stand at `from`
 * [x, z], look at `at` [x, z, y]. A town's (no `site`) is in the town frame of the body's main pad
 * (Portus: the plaza): `from` [east, north], `at` [east, north, height]. `up`: tip the camera to
 * this pitch (rad) instead of at the point's height (the roof from inside).
 */
interface Shot { name: string; site?: string; from: [number, number]; at: [number, number, number]; up?: number; film?: true }

const SHOTS: Partial<Record<BodyId, Shot[]>> = {
  meridian: [
    { name: "shelter-front", site: "shelter_seventeen", from: [6, 17], at: [0, 0, 2.5] },
    { name: "shelter-corner-a", site: "shelter_seventeen", from: [15, -14], at: [0, 0, 2.2], film: true },
    { name: "shelter-corner-b", site: "shelter_seventeen", from: [-15, 14], at: [0, 0, 2.2] },
  ],
  arcadia: [
    { name: "tollhall-front", site: "old_toll_hall", from: [2.5, 13.5], at: [0, 0, 2.2] },
    { name: "tollhall-corner-a", site: "old_toll_hall", from: [15, -14], at: [0, 0, 2.2], film: true },
    { name: "tollhall-corner-b", site: "old_toll_hall", from: [-15, 14], at: [0, 0, 2.2] },
  ],
  hollowmere: [
    { name: "hollowmere-chapel", from: [9, 10], at: [-0.5, 22.5, 5], film: true },
    { name: "hollowmere-house", from: [-7, 9], at: [-19, 19, 4] },
    { name: "hollowmere-cottage", from: [6, 2], at: [17.5, 9, 3] },
    { name: "hollowmere-wall", from: [24, -4], at: [41.9, -2.4, 1.5] },
    { name: "crypt-front", site: "weeping_crypt", from: [2.5, 13.5], at: [0, 0, 2.2] },
    { name: "crypt-corner", site: "weeping_crypt", from: [15, -14], at: [0, 0, 2.2], film: true },
    { name: "crypt-roof-back", site: "weeping_crypt", from: [0, 3], at: [0, -6, 1], up: 0.75 },
    { name: "crypt-roof-front", site: "weeping_crypt", from: [0, -3], at: [0, 6, 1], up: 0.75 },
    { name: "crypt-roof-right", site: "weeping_crypt", from: [-1.5, 0], at: [4, 0, 1], up: 0.8 },
    { name: "crypt-roof-left", site: "weeping_crypt", from: [1.5, 0], at: [-4, 0, 1], up: 0.8 },
    { name: "crypt-roof-ridge", site: "weeping_crypt", from: [0, 4.5], at: [0, -6, 1], up: 1.15 },
  ],
  portus: [
    { name: "portus-west-n", from: [-30, 0.5], at: [-33.3, 6.8, 4], film: true },
    { name: "portus-west-s", from: [-30, 0.5], at: [-26.6, -5.1, 4] },
    { name: "portus-east-n", from: [30, 0.5], at: [26.2, 6.1, 4] },
    { name: "portus-east-s", from: [30, 0.5], at: [26.9, -6.2, 4] },
    { name: "portus-wall", from: [-30, -10], at: [-39.8, -19, 4] },
  ],
  lumen: [
    { name: "observatory-front", site: "stillwater_observatory", from: [4, 19], at: [0, 0, 2.5] },
    { name: "observatory-corner", site: "stillwater_observatory", from: [-14, 13], at: [0, 0, 2.5] },
  ],
  scoria: [
    { name: "foundry-front", site: "dead_foundry", from: [3, 17], at: [0, 0, 3] },
    { name: "foundry-corner", site: "dead_foundry", from: [-15, 13], at: [0, 0, 3] },
    { name: "spireshrine", site: "spire_shrine", from: [8, 13], at: [0, 0, 3] },
  ],
};

/** A planet-space point of a shot: [a, b] on the ground, or `y` metres over it. */
function pointOf(t: Terrain, s: Shot, a: number, b: number, y: number | null): V {
  if (s.site) {
    const ws = wildSitePlacements(t).find((p) => p.site.id === s.site)!;
    const p = prefabPoint(ws.frame, a, b, y ?? 0) as V;
    if (y !== null) return p;
    const l = Math.hypot(...p);
    const d: V = [p[0] / l, p[1] / l, p[2] / l];
    const r = t.body.radius + Math.max(t.groundHeight(d[0], d[1], d[2]), t.body.waterLevel);
    return [d[0] * r, d[1] * r, d[2] * r];
  }
  const d = siteDir(t.body.id === "portus" ? POLE_ANCHOR : outpostAnchor(t), a, b, t.body.radius) as V;
  const r = t.body.radius + Math.max(t.groundHeight(d[0], d[1], d[2]), t.body.waterLevel) + (y ?? 0);
  return [d[0] * r, d[1] * r, d[2] * r];
}

for (const [body, shots] of Object.entries(SHOTS) as [BodyId, Shot[]][]) {
  test(`lightstills · ${body}`, { tag: ["@lightstills"] }, async ({ player, page }) => {
    test.skip((!OUT && !FILM) || (ONLY.length > 0 && !ONLY.includes(body)), "set LIGHTSTILLS_OUT for the stills (LIGHTFILM_OUT for the day film)");
    test.setTimeout(15 * 60_000);
    if (OUT) mkdirSync(OUT, { recursive: true });
    const t = createTerrain(body);
    const logged: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" || /THREE|TSL|shader|WGSL|GLSL/i.test(m.text())) logged.push(`${m.type()}: ${m.text().slice(0, 400)}`);
    });
    page.on("pageerror", (e) => logged.push(`pageerror: ${e.message.slice(0, 400)}`));
    type GameHandle = { ctx: { webgpu: boolean; tier: string; camera: unknown; setTier(t: string, o: { persist: boolean }): void }; photo: { enter(c: unknown): void; exit(c: unknown): void } };
    const session = () => page.evaluate(() => {
      const g = (window as unknown as { __game: GameHandle & { env: { night: number } } }).__game;
      return { backend: g.ctx.webgpu ? "webgpu" : "webgl2", tier: g.ctx.tier, night: g.env.night };
    });
    const rebuilds: string[] = [];
    let rebuilt = !REBUILD;
    await player.joinAsDevAdmin({ starter: "Unit 7", body, extra: { tier: TIER, time: TIME, weather: "clear", nohints: true, ...OLD } });
    await player.waitInWorld(240_000, body);
    await player.lock();
    await player.admin("level", { level: 20 });
    const quiet = async (c: V) => {
      await player.npc("clear");
      for (const m of await player.npcList()) {
        if (!m.boss && m.hp > 0 && Math.hypot(m.x - c[0], m.y - c[1], m.z - c[2]) < 60) await player.npc("hurt", { id: m.id, amount: 100_000 });
      }
      await player.admin("heal");
    };
    for (const s of shots) {
      if (FILM && !s.film) continue;
      const stand = pointOf(t, s, s.from[0], s.from[1], null);
      const at = pointOf(t, s, s.at[0], s.at[1], s.at[2]);
      await quiet(stand);
      await player.admin("teleport", { x: stand[0], y: stand[1], z: stand[2] });
      // The site's pack comes back on its own timer once a player is near: keep the frame quiet while the world settles.
      for (let i = 0; i < 3; i++) {
        await page.waitForTimeout(900);
        await quiet(stand);
      }
      await page.evaluate(([x, y, z, up]) => {
        const pc = (window as unknown as { __game: { player: { pos: { x: number; y: number; z: number; length(): number }; camForward: { set(x: number, y: number, z: number): void }; camPitch: number } } }).__game.player;
        const l = pc.pos.length(), ux = pc.pos.x / l, uy = pc.pos.y / l, uz = pc.pos.z / l;
        let dx = x! - pc.pos.x, dy = y! - pc.pos.y, dz = z! - pc.pos.z;
        const k = dx * ux + dy * uy + dz * uz;
        dx -= k * ux; dy -= k * uy; dz -= k * uz;
        const d = Math.hypot(dx, dy, dz);
        if (d > 1e-6) pc.camForward.set(dx / d, dy / d, dz / d);
        pc.camPitch = up! > -9 ? up! : Math.atan2(k - 1.6, Math.max(d, 1));
      }, [at[0], at[1], at[2], s.up ?? -10] as const);
      await page.waitForTimeout(1400);
      if (OUT) await page.screenshot({ path: path.join(OUT, `light-${s.name}-${TAG}.png`) });
      if (OUT && !rebuilt) {
        rebuilt = true;
        const other = TIER === "medium" ? "high" : "medium";
        for (const tier of [other, TIER]) {
          await page.evaluate((tier) => (window as unknown as { __game: GameHandle }).__game.ctx.setTier(tier, { persist: false }), tier);
          await page.waitForTimeout(2500);
          rebuilds.push(`tier ${(await session()).tier}`);
        }
        await page.evaluate(() => {
          const g = (window as unknown as { __game: GameHandle }).__game;
          g.photo.enter(g.ctx.camera);
        });
        await quiet(stand);
        await page.waitForTimeout(2500);
        rebuilds.push("photo on");
        await page.screenshot({ path: path.join(OUT, `light-${s.name}-${TAG}-photo.png`) });
        await page.evaluate(() => {
          const g = (window as unknown as { __game: GameHandle }).__game;
          g.photo.exit(g.ctx.camera);
        });
        await quiet(stand);
        await page.waitForTimeout(2500);
        rebuilds.push("photo off");
        await page.screenshot({ path: path.join(OUT, `light-${s.name}-${TAG}-rebuilt.png`) });
      }
      if (!FILM) continue;
      // The day at this spot, stop-motion: the time of day steps, the camera stays.
      const dir = path.join(FILM, s.name);
      mkdirSync(dir, { recursive: true });
      const setTime = (v: number) => page.evaluate((v) => void ((window as unknown as { __game: { env: { timeOverride: number | null } } }).__game.env.timeOverride = v), v);
      let n = 0;
      for (let v: number = FILM_DAY.from; v <= FILM_DAY.to + 1e-9; v += FILM_DAY.step) {
        await setTime(v);
        if (n % 10 === 0) await quiet(stand);
        await page.waitForTimeout(160);
        await page.screenshot({ path: path.join(dir, `${String(n++).padStart(4, "0")}.jpg`), type: "jpeg", quality: 88 });
      }
      await setTime(Number(TIME));
    }
    if (OUT) writeFileSync(path.join(OUT, `light-${body}-${TAG}-session.json`), JSON.stringify({ ...(await session()), rebuilds, logged }, null, 1));
  });
}
