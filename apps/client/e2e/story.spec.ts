// The writer's story (2026-11-23, lane story-build). J-story: a player takes the main quest's first
// step from Bramwell Holt by the Hall of Firsts (E, the offer, Accept), walks through the Arcadia
// portal, finds the Brass Survey Pin by the lone oak (E), sees the step's moment name the next giver
// (Tomas Kerr on Lumen), and the journal's Story tab shows step 2 open. With STORY_OUT set it also
// keeps a stop-motion frame at each beat ($STORY_OUT/chain/, ffmpeg makes the clip), and the
// @storyfilm tests take a still of every story character where they stand ($STORY_OUT/story-<id>.png):
//   STORY_OUT=/tmp/story pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @story

import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "./fixtures.ts";
import type { Player } from "./player.ts";
import { BODIES, createTerrain, type BodyId } from "@firstlight/shared";
import { placeDir, towardDir } from "@firstlight/shared/content/places";
import { objectPos, WORLD_OBJECT_BY_ID, WORLD_OBJECTS } from "@firstlight/shared/content/world";

const OUT = process.env.STORY_OUT ?? "";
type V = [number, number, number];

const terrains = new Map<BodyId, ReturnType<typeof createTerrain>>();
const terrain = (b: BodyId) => terrains.get(b) ?? (terrains.set(b, createTerrain(b)), terrains.get(b)!);
const objAt = (id: string): V => {
  const o = WORLD_OBJECT_BY_ID.get(id)!;
  return objectPos(o, (x, y, z) => terrain(o.body).groundHeight(x, y, z)) as V;
};

/** A ground point `metres` from object `id` toward what it faces (its place's centre: the pad, the plaza). */
function inFront(id: string, metres: number): V {
  const o = WORLD_OBJECT_BY_ID.get(id)!;
  const p = objAt(id);
  const l = Math.hypot(...p);
  const anchor = o.body === "portus" ? ([0, 1, 0] as const) : placeDir(o.place);
  const d = towardDir([p[0] / l, p[1] / l, p[2] / l], anchor, metres, BODIES[o.body].radius);
  const r = BODIES[o.body].radius + terrain(o.body).groundHeight(d[0], d[1], d[2]) + 0.05;
  return [d[0] * r, d[1] * r, d[2] * r];
}

async function teleport(player: Player, p: V) {
  await player.admin("teleport", { x: p[0], y: p[1], z: p[2] });
  await player.until((x) => !!x.player && Math.hypot(x.player.pos[0]! - p[0], x.player.pos[1]! - p[1], x.player.pos[2]! - p[2]) < 2.5, "teleported", 15_000);
}

/** Turn to face a world point, then look a little up or down. */
async function face(player: Player, p: V, pitch = -0.05) {
  for (let i = 0; i < 3; i++) {
    const t = await player.targetOf(p);
    if (!t || Math.abs(t.bearing) < 3) break;
    await player.turn(t.bearing);
  }
  const s = await player.snap();
  await player.lookUp(pitch - (s.player?.pitch ?? 0));
}

const missions = (player: Player) =>
  player.page.evaluate(() => ((window as unknown as { __game: { hud: { you: { missions: { id: string; done: boolean }[] } | null } } }).__game.hud.you?.missions ?? []).map((m) => ({ ...m })));

test("J-story · the main quest's first step: taken from Bramwell Holt, done on Arcadia, the next step opens", { tag: ["@story", "@J-story"] }, async ({ player, page }) => {
  test.setTimeout(20 * 60_000);
  let n = 0;
  const dir = OUT ? path.join(OUT, "chain") : "";
  if (dir) mkdirSync(dir, { recursive: true });
  const frame = async (k = 1) => {
    if (!dir) return;
    for (let i = 0; i < k; i++) await page.screenshot({ path: path.join(dir, `${String(n++).padStart(4, "0")}.jpg`), type: "jpeg", quality: 82 }).catch(() => {});
  };

  await player.joinAsDevAdmin({ starter: "Hexwick", body: "portus", extra: { time: "0.42" } });
  await player.waitInWorld(240_000, "portus");
  await player.lock();
  await player.admin("level", { level: 4 });
  // Up the plaza toward Bramwell: a few steps, then E at him.
  const holt = objAt("bramwell_holt");
  await teleport(player, inFront("bramwell_holt", 9));
  await face(player, holt, -0.1);
  await page.waitForTimeout(1200);
  await frame(4);
  // On foot round whatever stands between (the Hall's planters since the Scoria portal moved him), then face him.
  const near = (s: { player?: { pos: number[] } | null }) => !!s.player && Math.hypot(s.player.pos[0]! - holt[0], s.player.pos[1]! - holt[1], s.player.pos[2]! - holt[2]) < 2.4;
  if (!dir) await player.walkTo(() => player.targetOf(holt), near, { timeoutMs: 40_000, sprint: false });
  else
    for (let i = 0; i < 40 && !near(await player.snap()); i++) {
      await player.walkTo(() => player.targetOf(holt), near, { timeoutMs: 400, sprint: false });
      await frame();
    }
  await face(player, holt, -0.1);
  await player.tap("KeyE");
  const accept = page.locator('[data-e2e="accept-XW1"]');
  await expect(accept, "Bramwell's panel offers the main quest's first step").toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".fl-panel.fl-q")).toContainText("The Draft of First Light · 1 of 7");
  await frame(8);
  await accept.click();
  await expect.poll(async () => (await missions(player)).some((m) => m.id === "XW1" && !m.done), { message: "XW1 taken" }).toBe(true);
  await frame(6);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await player.lock();
  // The tracker names the chain step.
  await expect.soft(page.locator("body")).toContainText("The Draft of First Light · 1 of 7");
  await frame(3);

  // Through the Arcadia portal, then (admin) on to the lone oak and the last steps to the pin on foot.
  await player.walkThroughPortal("arcadia", 120_000);
  await player.lock();
  const pin = objAt("xw1_pin");
  const R = BODIES.arcadia.radius;
  const pl = Math.hypot(...pin);
  const away = towardDir([pin[0] / pl, pin[1] / pl, pin[2] / pl], placeDir("dawnpad"), 7, R);
  const ar = R + terrain("arcadia").groundHeight(away[0], away[1], away[2]) + 0.05;
  await teleport(player, [away[0] * ar, away[1] * ar, away[2] * ar]);
  await player.admin("heal");
  await face(player, pin, -0.25);
  await page.waitForTimeout(1500);
  await frame(4);
  for (let i = 0; i < 10; i++) {
    const t = await player.targetOf(pin);
    if (!t || t.surface < 1.6) break;
    await player.hold(["KeyW"], 260);
    await face(player, pin, -0.25);
    await frame();
  }
  const since = await player.now();
  await player.tap("KeyE");
  await expect.poll(async () => (await missions(player)).some((m) => m.id === "XW1" && m.done), { message: "XW1 done", timeout: 15_000 }).toBe(true);
  // The step's moment: its completion line, and who gives the next step where.
  const moment = page.locator('[data-e2e="moment"].is-story');
  await expect(moment, "the story moment").toBeVisible({ timeout: 20_000 });
  await expect(moment).toContainText("Next: Tomas Kerr on Lumen");
  for (let i = 0; i < 10; i++) {
    await frame();
    await page.waitForTimeout(350);
  }
  void since;
  // The journal's Story tab: step 1 done, step 2 open with Tomas Kerr on Lumen.
  await page.keyboard.press("KeyJ");
  await page.locator(".fl-panel.fl-q .tab", { hasText: "Story" }).click();
  const step2 = page.locator('[data-e2e="step-XW2"]');
  await expect(step2).toHaveClass(/open/);
  await expect(step2).toContainText("Tomas Kerr on Lumen");
  await expect(page.locator('[data-e2e="step-XW1"]')).toHaveClass(/done/);
  await frame(12);
  await player.shot("story-journal");
});

// Stills of the cast where they stand (one test per body: each loads its world once).
for (const body of ["portus", "arcadia", "hollowmere", "lumen", "meridian", "scoria"] as const) {
  test(`storyfilm · the story cast on ${body}`, { tag: ["@storyfilm"] }, async ({ player, page }) => {
    test.skip(!OUT, "set STORY_OUT for the stills");
    test.setTimeout(15 * 60_000);
    mkdirSync(OUT, { recursive: true });
    await player.joinAsDevAdmin({ starter: "Unit 7", body, extra: { time: "0.42" } });
    await player.waitInWorld(300_000, body);
    await player.lock();
    await player.tap("KeyV"); // first person: our own figure isn't in the picture
    await page.waitForTimeout(800);
    for (const o of WORLD_OBJECTS.filter((x) => x.body === body && x.look === "character")) {
      const at = objAt(o.id);
      await teleport(player, inFront(o.id, 3.6));
      await player.admin("heal");
      const l = Math.hypot(...at);
      await face(player, [at[0] + (at[0] / l) * 1.2, at[1] + (at[1] / l) * 1.2, at[2] + (at[2] / l) * 1.2] as V, 0.04);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(OUT, `story-${o.id}.png`) });
    }
  });
}
