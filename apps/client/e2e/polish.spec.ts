// Evidence stills for the polish pass (2026-12-02): a creature on its own, from the front,
// three-quarters and the side at gameplay distance, by day, from a safe zone. Skipped unless POLISH_OUT
// is set; files are $POLISH_OUT/polish-<tag>-<kind>-<view>.png (POLISH_TAG, default "after";
// POLISH_KINDS=a,b picks them):
//   POLISH_OUT=/tmp/p POLISH_TAG=before pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @polish

import { mkdirSync } from "node:fs";
import path from "node:path";
import { createTerrain, type BodyId } from "@firstlight/shared";
import { NPC_DEFS } from "@firstlight/shared/content/npcs";
import { prefabPoint, wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import { test } from "./fixtures.ts";
import { awayFromPortals } from "./player.ts";

type V = [number, number, number];
const OUT = process.env.POLISH_OUT ?? "";
const TAG = process.env.POLISH_TAG ?? "after";
const KINDS = (process.env.POLISH_KINDS ?? "glassback").split(",").filter(Boolean);
/** The stills come from one project (POLISH_PROJECT, default webgl) and one at a time: each capture
 *  clears its room's creatures, so captures side by side would empty each other's frames, and two
 *  projects would write the same file names. */
const PROJECT = process.env.POLISH_PROJECT ?? "webgl";
test.describe.configure({ mode: "serial" });
test.skip(!OUT, "set POLISH_OUT for the stills");
test.beforeEach(({}, info) => test.skip(info.project.name !== PROJECT, `stills come from ${PROJECT} only`));

/** View: the creature's facing, turned this far (rad) from straight at the camera; and the distance (m). */
const VIEWS: [string, number, number][] = [["front", 0, 9], ["three-quarter", 0.75, 9], ["side", Math.PI / 2, 9], ["far", 0.5, 18]];

for (const kind of KINDS) {
  test(`polish · ${kind}`, { tag: ["@polish"] }, async ({ player, page }) => {
    test.setTimeout(10 * 60_000);
    mkdirSync(OUT, { recursive: true });
    const body = (NPC_DEFS.find((d) => d.id === kind)?.planet ?? "arcadia") as BodyId;
    const t = createTerrain(body);
    await player.joinAsDevAdmin({ starter: "Unit 7", body, extra: { tier: "medium", time: "0.40", weather: "clear", nohints: true } });
    await player.waitInWorld(240_000, body);
    await player.lock();
    await player.admin("level", { level: 20 });
    const onGround = (p: V): V => {
      const l = Math.hypot(...p);
      const d: V = [p[0] / l, p[1] / l, p[2] / l];
      const r = t.body.radius + Math.max(t.groundHeight(d[0], d[1], d[2]), t.body.waterLevel);
      return [d[0] * r, d[1] * r, d[2] * r];
    };
    // Stay in the arrival town: a player in a safe zone is no target, so the creature keeps the
    // facing it was spawned with instead of turning its front to us. Turned round, away from the
    // arrival portal (its glow hides what stands before it): the bearing furthest from every portal
    // near, not a blind half-turn (a spawn already facing away turned straight into the portal).
    await player.face((s) => awayFromPortals(s, 40) ?? 0);
    const { p, f } = await page.evaluate(() => {
      const pc = (window as unknown as { __game: { player: { pos: { x: number; y: number; z: number }; camForward: { x: number; y: number; z: number }; camPitch: number } } }).__game.player;
      pc.camPitch = -0.12;
      return { p: [pc.pos.x, pc.pos.y, pc.pos.z] as V, f: [pc.camForward.x, pc.camForward.y, pc.camForward.z] as V };
    });
    const l = Math.hypot(...p);
    const u: V = [p[0] / l, p[1] / l, p[2] / l];
    const r: V = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
    for (const [view, turn, dist] of VIEWS) {
      await player.npc("clear");
      // A little right of the line of sight, so our own player doesn't hide it.
      const at = onGround([0, 1, 2].map((i) => p[i]! + f[i]! * dist + r[i]! * 2.5) as V);
      // Facing: back at the camera (−f), turned `turn` toward the right.
      const facing = [0, 1, 2].map((i) => -f[i]! * Math.cos(turn) + r[i]! * Math.sin(turn));
      await player.npc("spawn", { kind, level: 12, roam: 0, x: at[0], y: at[1], z: at[2], facing, instant: true });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(OUT, `polish-${TAG}-${kind}-${view}.png`) });
    }
  });
}

// A walk-in site from inside: the player in the middle of the chamber, the camera turned to the four
// sides and tipped up at the ceiling, so a hole to the sky shows (POLISH_SITES=id:body,…), by day.
// Files: $POLISH_OUT/polish-<tag>-<site>-look-<0|90|180|270>.png.
const SITES = (process.env.POLISH_SITES ?? "").split(",").filter(Boolean).map((s) => s.split(":") as [string, BodyId]);
for (const [id, body] of SITES) {
  test(`polish · inside ${id}`, { tag: ["@polish"] }, async ({ player, page }) => {
    test.setTimeout(10 * 60_000);
    mkdirSync(OUT, { recursive: true });
    const t = createTerrain(body);
    const ws = wildSitePlacements(t).find((p) => p.site.id === id)!;
    await player.joinAsDevAdmin({ starter: "Unit 7", body, extra: { tier: "medium", time: "0.40", weather: "clear", nohints: true } });
    await player.waitInWorld(240_000, body);
    await player.lock();
    await player.admin("level", { level: 20 });
    const p = prefabPoint(ws.frame, 0, 1, 0) as V;
    const l = Math.hypot(...p);
    const d: V = [p[0] / l, p[1] / l, p[2] / l];
    const rr = t.body.radius + t.groundHeight(...d);
    await player.admin("teleport", { x: d[0] * rr, y: d[1] * rr, z: d[2] * rr });
    const f = ws.frame;
    // A quiet chamber: the site's pack comes back on its own timer once a player is near.
    const quiet = async () => {
      await player.npc("clear");
      for (const m of await player.npcList()) {
        if (!m.boss && m.hp > 0 && Math.hypot(m.x - p[0], m.y - p[1], m.z - p[2]) < 60) await player.npc("hurt", { id: m.id, amount: 100_000 });
      }
      await player.admin("heal");
    };
    for (let i = 0; i < 3; i++) {
      await quiet();
      await page.waitForTimeout(1000);
    }
    for (const deg of [0, 90, 180, 270]) {
      await quiet();
      // The prefab's back (−z) turned `deg` toward its right, the camera tipped up.
      const a = (deg * Math.PI) / 180;
      const dir: V = [0, 1, 2].map((i) => -[f.fx, f.fy, f.fz][i]! * Math.cos(a) + [f.rx, f.ry, f.rz][i]! * Math.sin(a)) as V;
      await page.evaluate(([x, y, z]) => {
        const pc = (window as unknown as { __game: { player: { camForward: { set(x: number, y: number, z: number): void }; camPitch: number } } }).__game.player;
        pc.camForward.set(x!, y!, z!);
        pc.camPitch = 0.35;
      }, dir);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(OUT, `polish-${TAG}-${id}-look-${deg}.png`) });
    }
  });
}
