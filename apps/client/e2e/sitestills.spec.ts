// Evidence stills of the wild sites (lane sitefix, 2026-11-23): each walk-in site from outside and from
// inside, by day and by night, with ?nohints so no toast or banner covers the scene. Skipped unless
// SITESTILLS_OUT is set; files are $SITESTILLS_OUT/sitefix-<tag>-<site>-<outside|inside>-<day|night>.png
// (SITESTILLS_TAG, default "after"; SITESTILLS_BODIES=a,b limits the bodies):
//   SITESTILLS_OUT=/tmp/ss SITESTILLS_TAG=before pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @sitestills

import { mkdirSync } from "node:fs";
import path from "node:path";
import { createTerrain, type BodyId } from "@firstlight/shared";
import { prefabPoint, wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import { test } from "./fixtures.ts";

type V = [number, number, number];
const OUT = process.env.SITESTILLS_OUT ?? "";
const TAG = process.env.SITESTILLS_TAG ?? "after";
const ONLY = (process.env.SITESTILLS_BODIES ?? "").split(",").filter(Boolean);

/** Where to stand and what to look at, in the prefab frame (x right, z front, y up). */
interface Shot { from: [number, number]; at: [number, number, number] }
/** Deep inside: the camera (3–4 m behind the player) inside too. */
const DEEP: Record<string, Shot> = {
  old_toll_hall: { from: [0, 0.5], at: [0, -6.5, 1.0] },
  weeping_crypt: { from: [0, 0.5], at: [0, -6, 1.0] },
  shelter_seventeen: { from: [0, 0.5], at: [0, -6.5, 1.0] },
  sunken_barrow: { from: [0, 0.5], at: [0, -4.5, 0.6] },
  stillwater_observatory: { from: [0, 1.0], at: [0, -4.5, 1.2] },
};
const SITES: Partial<Record<BodyId, { id: string; outside: Shot; inside?: Shot }[]>> = {
  arcadia: [
    { id: "old_toll_hall", outside: { from: [5, 17], at: [0, 0, 2.5] }, inside: { from: [0, 5.2], at: [0, -6, 1.2] } },
  ],
  hollowmere: [
    { id: "weeping_crypt", outside: { from: [5, 16], at: [0, 0, 2.5] }, inside: { from: [0, 4.8], at: [0, -6, 1.2] } },
    { id: "sunken_barrow", outside: { from: [4, 19], at: [0, 0, 2.5] }, inside: { from: [0, 3.5], at: [0, -4.5, 0.8] } },
  ],
  meridian: [
    { id: "shelter_seventeen", outside: { from: [6, 17], at: [0, 0, 2.5] }, inside: { from: [0, 5.2], at: [0, -6, 1.2] } },
    { id: "pumpworks_nine", outside: { from: [6, 18], at: [0, 0, 2.5] } },
  ],
  lumen: [
    { id: "stillwater_observatory", outside: { from: [5, 16], at: [0, 0, 2.5] }, inside: { from: [0, 4.2], at: [0, -4.5, 1.5] } },
  ],
};
const TIMES = { day: "0.40", night: "0.02" } as const;

for (const [body, sites] of Object.entries(SITES) as [BodyId, NonNullable<(typeof SITES)[BodyId]>][]) {
  for (const [when, time] of Object.entries(TIMES)) {
    test(`sitestills · ${body} ${when}`, { tag: ["@sitestills"] }, async ({ player, page }) => {
      test.skip(!OUT || (ONLY.length > 0 && !ONLY.includes(body)), "set SITESTILLS_OUT for the stills");
      test.setTimeout(12 * 60_000);
      mkdirSync(OUT, { recursive: true });
      const t = createTerrain(body);
      await player.joinAsDevAdmin({ starter: "Unit 7", body, extra: { tier: "medium", time, weather: "clear", nohints: true } });
      await player.waitInWorld(240_000, body);
      await player.lock();
      await player.admin("level", { level: 20 });
      // Point the camera at planet point `p` from where the player stands (pitch from the height difference).
      const look = (p: V) =>
        page.evaluate(([x, y, z]) => {
          const pc = (window as unknown as { __game: { player: { pos: { x: number; y: number; z: number; length(): number }; camForward: { set(x: number, y: number, z: number): void }; camPitch: number } } }).__game.player;
          const l = pc.pos.length(), ux = pc.pos.x / l, uy = pc.pos.y / l, uz = pc.pos.z / l;
          let dx = x! - pc.pos.x, dy = y! - pc.pos.y, dz = z! - pc.pos.z;
          const k = dx * ux + dy * uy + dz * uz;
          dx -= k * ux; dy -= k * uy; dz -= k * uz;
          const d = Math.hypot(dx, dy, dz);
          if (d > 1e-6) pc.camForward.set(dx / d, dy / d, dz / d);
          pc.camPitch = Math.atan2(k - 1.6, Math.max(d, 1));
        }, [p[0], p[1], p[2]] as const);
      const stand = async (p: V) => {
        const l = Math.hypot(...p);
        const d: V = [p[0] / l, p[1] / l, p[2] / l];
        const r = t.body.radius + Math.max(t.groundHeight(d[0], d[1], d[2]), t.body.waterLevel);
        await player.admin("teleport", { x: d[0] * r, y: d[1] * r, z: d[2] * r });
        // Heal through the wait: a site's pack comes back on its own timer and can kill a standing player.
        for (let i = 0; i < 4; i++) {
          await player.admin("heal");
          await page.waitForTimeout(900);
        }
      };
      for (const s of sites) {
        const ws = wildSitePlacements(t).find((p) => p.site.id === s.id)!;
        const at = (x: number, z: number, y = 0): V => prefabPoint(ws.frame, x, z, y) as V;
        const take = async (shot: Shot, where: string) => {
          // A quiet still: the site's pack (it comes back on its own timer) and anything else near.
          await player.npc("clear");
          const c = at(0, 0);
          for (const m of await player.npcList()) {
            if (!m.boss && m.hp > 0 && Math.hypot(m.x - c[0], m.y - c[1], m.z - c[2]) < 60) await player.npc("hurt", { id: m.id, amount: 100_000 });
          }
          await stand(at(...shot.from));
          await look(at(shot.at[0], shot.at[1], shot.at[2]));
          for (const m of await player.npcList()) {
            if (!m.boss && m.hp > 0 && Math.hypot(m.x - c[0], m.y - c[1], m.z - c[2]) < 60) await player.npc("hurt", { id: m.id, amount: 100_000 });
          }
          await player.admin("heal");
          await page.waitForTimeout(900);
          await page.screenshot({ path: path.join(OUT, `sitefix-${TAG}-${s.id}-${where}-${when}.png`) });
        };
        await take(s.outside, "outside");
        if (s.inside) await take(s.inside, "inside");
        if (TAG !== "before") {
          // Closer and square on: the before stills' outside framing put a rise or a tree in the way at some sites.
          await take({ from: [2.5, 13.5], at: [0, 0, 2.2] }, "front");
          if (DEEP[s.id]) await take(DEEP[s.id]!, "deep");
        }
      }
    });
  }
}

// A walk-in clip per site (stop-motion like sitefilm.spec.ts: a step, then a frame): from the front,
// through the door, down the hall to the chest, then a slow look round. Frames go to
// $SITEFILM_OUT/<site>-<when>/; ffmpeg makes the clip. SITEFILM_SITES=id:body:time,… picks them.
const FILM = process.env.SITEFILM_OUT ?? "";
const FILM_SITES = (process.env.SITEFILM_SITES ?? "old_toll_hall:arcadia:0.02,shelter_seventeen:meridian:0.40").split(",").map((s) => s.split(":") as [string, BodyId, string]);
for (const [id, body, time] of FILM_SITES) {
  test(`sitefixfilm · ${id} ${time}`, { tag: ["@sitefixfilm"] }, async ({ player, page }) => {
    test.skip(!FILM, "set SITEFILM_OUT to film");
    test.setTimeout(20 * 60_000);
    const t = createTerrain(body);
    const ws = wildSitePlacements(t).find((p) => p.site.id === id)!;
    const at = (x: number, z: number, y = 0): V => prefabPoint(ws.frame, x, z, y) as V;
    const dir = path.join(FILM, `${id}-${time}`);
    mkdirSync(dir, { recursive: true });
    let n = 0;
    const shot = () => page.screenshot({ path: path.join(dir, `${String(n++).padStart(4, "0")}.jpg`), type: "jpeg", quality: 85 });
    await player.joinAsDevAdmin({ starter: "Unit 7", body, extra: { tier: "medium", time, weather: "clear", nohints: true } });
    await player.waitInWorld(240_000, body);
    await player.lock();
    await player.admin("level", { level: 20 });
    const quiet = async () => {
      const c = at(0, 0);
      for (const m of await player.npcList()) {
        if (!m.boss && m.hp > 0 && Math.hypot(m.x - c[0], m.y - c[1], m.z - c[2]) < 60) await player.npc("hurt", { id: m.id, amount: 100_000 });
      }
    };
    const steer = (p: V, pitch: number) =>
      page.evaluate(([x, y, z, pitch]) => {
        const pc = (window as unknown as { __game: { player: { pos: { x: number; y: number; z: number; length(): number }; camForward: { set(x: number, y: number, z: number): void }; camPitch: number } } }).__game.player;
        const l = pc.pos.length(), ux = pc.pos.x / l, uy = pc.pos.y / l, uz = pc.pos.z / l;
        let dx = x! - pc.pos.x, dy = y! - pc.pos.y, dz = z! - pc.pos.z;
        const k = dx * ux + dy * uy + dz * uz;
        dx -= k * ux; dy -= k * uy; dz -= k * uz;
        const d = Math.hypot(dx, dy, dz);
        if (d > 1e-6) pc.camForward.set(dx / d, dy / d, dz / d);
        pc.camPitch = pitch!;
        return d;
      }, [p[0], p[1], p[2], pitch] as const);
    await quiet();
    const start = at(0, 17);
    const l = Math.hypot(...start);
    const d0: V = [start[0] / l, start[1] / l, start[2] / l];
    const r = t.body.radius + Math.max(t.groundHeight(...d0), t.body.waterLevel);
    await player.admin("teleport", { x: d0[0] * r, y: d0[1] * r, z: d0[2] * r });
    await page.waitForTimeout(4000);
    await steer(at(0, 0), 0.05);
    await page.waitForTimeout(600);
    for (let i = 0; i < 12; i++) await shot();
    // Walk in: to the door, then down the nave to the chest.
    for (const [x, z] of [[0, 9], [0, 4], [0, -2.5]] as const) {
      for (let k = 0; k < 60; k++) {
        const dist = await steer(at(x, z), -0.05);
        if (dist < 0.6) break;
        if (k % 6 === 0) { await quiet(); await player.admin("heal"); }
        await player.hold(["KeyW"], dist > 2 ? 220 : 110);
        await shot();
      }
    }
    // Look round the hall: the camera turns 10° a frame.
    for (let i = 0; i < 36; i++) {
      await page.evaluate(() => {
        const pc = (window as unknown as { __game: { player: { pos: { x: number; y: number; z: number; length(): number }; camForward: { x: number; y: number; z: number; set(x: number, y: number, z: number): void }; camPitch: number } } }).__game.player;
        const l = pc.pos.length(), u = [pc.pos.x / l, pc.pos.y / l, pc.pos.z / l], f = pc.camForward;
        const rr = [f.y * u[2]! - f.z * u[1]!, f.z * u[0]! - f.x * u[2]!, f.x * u[1]! - f.y * u[0]!];
        const c = Math.cos(0.175), sn = Math.sin(0.175);
        pc.camForward.set(f.x * c + rr[0]! * sn, f.y * c + rr[1]! * sn, f.z * c + rr[2]! * sn);
        pc.camPitch = 0.08;
      });
      await page.waitForTimeout(60);
      await shot();
    }
    console.log(`[sitefixfilm] ${id}: ${n} frames`);
  });
}
