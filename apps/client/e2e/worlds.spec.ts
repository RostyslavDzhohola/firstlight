// Worlds lane (2026-11-23): journeys for the world event banner (JW.1) and the open race board (JW.2),
// and stop-motion films of an event with two players, a race and a duel (skipped unless
// WORLDSFILM_OUT is set: frames go to $WORLDSFILM_OUT/<name>/, ffmpeg makes the clips):
//   pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @JW
//   WORLDSFILM_OUT=/tmp/wf pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @worldsfilm

import { mkdirSync } from "node:fs";
import path from "node:path";
import { Client, type Room } from "@colyseus/sdk";
import { createTerrain } from "@firstlight/shared";
import { DUEL_RING } from "@firstlight/shared/content/duels";
import { raceCourseOn, raceRingDirs } from "@firstlight/shared/content/races";
import { offsetDir } from "@firstlight/shared/content/places";
import { padDirs } from "@firstlight/shared/planet/pads";
import { regionHit } from "@firstlight/shared/planet/regions";
import { prefabPoint, wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import { PROTOCOL_VERSION } from "@firstlight/shared/net/protocol";
import { townDir } from "@firstlight/shared/planet/townFrame";
import { expect, test } from "./fixtures.ts";
import type { Player } from "./player.ts";
import { PORT } from "./stack.ts";

type V = [number, number, number];
const OUT = process.env.WORLDSFILM_OUT ?? "";

/** Collect `fl:worldEvent` / `fl:race` / `fl:duel` details in the page (game/*Client.ts dispatch them). */
async function listen(player: Player) {
  await player.page.evaluate(() => {
    const w = window as unknown as { __worlds?: Record<string, unknown[]> };
    if (w.__worlds) return;
    const box: Record<string, unknown[]> = { event: [], race: [], board: [], duel: [] };
    w.__worlds = box;
    addEventListener("fl:worldEvent", (e) => box.event!.push((e as CustomEvent).detail));
    addEventListener("fl:race", (e) => box.race!.push((e as CustomEvent).detail));
    addEventListener("fl:raceBoard", (e) => box.board!.push((e as CustomEvent).detail));
    addEventListener("fl:duel", (e) => box.duel!.push((e as CustomEvent).detail));
  });
}
const seen = <T>(player: Player, k: string): Promise<T[]> => player.page.evaluate((k) => ((window as unknown as { __worlds: Record<string, unknown[]> }).__worlds[k] ?? []) as never, k);

const ground = (body: Parameters<typeof createTerrain>[0], d: readonly number[]): V => {
  const t = createTerrain(body);
  const r = t.body.radius + Math.max(t.groundHeight(d[0]!, d[1]!, d[2]!), t.body.waterLevel);
  return [d[0]! * r, d[1]! * r, d[2]! * r];
};

const tp = (player: Player, p: readonly number[]) => player.admin("teleport", { x: p[0], y: p[1], z: p[2] });

/** A second player for the films: an SDK client on a dev admin token (local stacks allow them). */
async function sdkPlayer(body: string, name: string): Promise<Room> {
  const token = `dev:${name.toLowerCase()}${Math.random().toString(16).slice(2, 8)}:${name}:admin`;
  const res = await fetch(`http://127.0.0.1:${PORT}/api/play`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ v: PROTOCOL_VERSION, body }) });
  const r = (await res.json()) as { ok: boolean; reservation?: unknown };
  if (!r.ok) throw new Error(`second player refused: ${JSON.stringify(r)}`);
  const room = await new Client(`http://127.0.0.1:${PORT}`).consumeSeatReservation(r.reservation as never);
  const box = new Map<string, unknown>();
  heard.set(room, box);
  room.onMessage("*", (type, m) => box.set(String(type), m));
  return room;
}
const heard = new WeakMap<Room, Map<string, unknown>>();
/** The last message of `type` an SDK player heard. */
const lastHeard = <T>(room: Room, type: string): T | undefined => heard.get(room)?.get(type) as T | undefined;

test.describe("worlds lane journeys", () => {
  test("JW.1 · a world event is announced: banner, status strip, compass marker; stepping in starts it", { tag: ["@JW", "@JW.1"] }, async ({ player, page }) => {
    test.setTimeout(6 * 60_000);
    await player.joinAsDevAdmin({ starter: "Unit 7", body: "arcadia" });
    await player.waitInWorld(240_000, "arcadia");
    await listen(player);
    await player.admin("worldEvent", { start: "surge" });
    const strip = page.locator('[data-e2e="event-hud"]');
    await expect(strip, "the event strip shows").toBeVisible({ timeout: 15_000 });
    await expect(strip).toContainText("step into the ring");
    await expect(page.locator(".fl-moment.is-event").first(), "the start banner").toBeVisible({ timeout: 10_000 });
    await expect(page.locator('[data-e2e="compass-guide"]').first(), "a compass marker").toBeAttached();
    await player.shot("event-announced");
    const ev = (await seen<{ pos: V; name: string; state: string }>(player, "event")).at(-1)!;
    expect(ev.state).toBe("waiting");
    await tp(player, ev.pos);
    await expect(strip, "stepping in starts the waves").toContainText("wave 1/4", { timeout: 15_000 });
    await player.shot("event-live");
  });

  test("JW.2 · the open race board: shown at the start line; a run is timed; a person's run posts to the board for everyone", { tag: ["@JW", "@JW.2"] }, async ({ player, page }) => {
    test.setTimeout(8 * 60_000);
    const me = await player.joinAsDevAdmin({ starter: "Unit 7", body: "arcadia" });
    await player.waitInWorld(240_000, "arcadia");
    await player.lock();
    await listen(player);
    const course = raceCourseOn("arcadia")!;
    const rings = raceRingDirs(course).map((d) => ground("arcadia", d));
    // Stand short of the start line: the board shows.
    const pad = ground("arcadia", raceRingDirs({ ...course, rings: [{ east: course.rings[0]!.east * 0.7, north: course.rings[0]!.north * 0.7 }] })[0]!);
    await tp(player, pad);
    const board = page.locator('[data-e2e="race-board"]');
    await expect(board, "the board at the start line").toBeVisible({ timeout: 15_000 });
    await player.shot("race-board-before");
    await player.admin("heal");
    // Run it on foot: a teleport during a run voids it (the server judges the path, D-worlds review).
    const ran = await runOnFoot(player, rings, 150_000);
    const strip = page.locator('[data-e2e="race-hud"]');
    await expect(strip, "the finish").toContainText("Race finished", { timeout: 15_000 });
    expect(ran, "ran the course to the finish").toBe(true);
    const done = (await seen<{ state: string; ms: number; ranked: boolean; best: boolean }>(player, "race")).at(-1)!;
    expect(done.state).toBe("done");
    expect(done.ms).toBeGreaterThan(0);
    await tp(player, pad);
    // A ranked run (a dev guest is a person here; a flagged test account is timed but never listed).
    if (done.ranked) await expect(board, "the board lists our run").toContainText(me.name, { timeout: 15_000 });
    // A person (an SDK client without the test marker) runs it: the board updates for everyone here.
    const mate = await sdkPlayer("arcadia", "Rook");
    try {
      await sdkRun(mate, pad, rings);
      expect(lastHeard<{ state: string }>(mate, "race")?.state, "the person's run finished").toBe("done");
      await expect(board, "the board lists the person's run").toContainText("Rook", { timeout: 15_000 });
      await player.shot("race-board-after");
    } finally {
      await mate.leave();
    }
  });
});

/**
 * Run a ring course in the browser the way a person does: sprint held down, steering at the next ring
 * (the server's `race` message says which), hopping and side-stepping when something holds us up.
 * True once the run is done.
 */
async function runOnFoot(player: Player, rings: V[], timeoutMs: number): Promise<boolean> {
  const page = player.page;
  const until = Date.now() + timeoutMs;
  const last = async () => (await seen<{ state: string; next: number }>(player, "race")).at(-1);
  await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("KeyW");
  let mark = { at: Date.now(), pos: (await player.snap()).player!.pos };
  try {
    while (Date.now() < until) {
      const r = await last();
      if (r?.state === "done") return true;
      const k = r?.state === "running" ? r.next : 0;
      const t = await player.targetOf(rings[Math.min(k, rings.length - 1)]!);
      if (t && Math.abs(t.bearing) > 6) await player.turn(t.bearing);
      await page.waitForTimeout(120);
      if (Date.now() - mark.at > 1500) {
        const pos = (await player.snap()).player!.pos;
        if (Math.hypot(pos[0]! - mark.pos[0]!, pos[1]! - mark.pos[1]!, pos[2]! - mark.pos[2]!) < 2) {
          // Held up (a stone, a bush): back off a step, hop and go on.
          await page.keyboard.up("KeyW");
          await player.hold(["KeyS"], 300);
          await page.keyboard.down("KeyW");
          await player.tap("Space");
        }
        mark = { at: Date.now(), pos };
      }
    }
    return (await last())?.state === "done";
  } finally {
    await page.keyboard.up("KeyW");
    await page.keyboard.up("ShiftLeft");
  }
}

/**
 * An SDK player runs the course with validated movement: 20 Hz inputs along the rings at 6 m/s. A
 * refused step (`correct`: a tree, a rock) puts it back where the server has it, and it side-steps a
 * few metres, alternating sides, before heading on.
 */
async function sdkRun(room: Room, from: V, rings: V[]) {
  room.send("admin", { cmd: "teleport", args: { x: from[0], y: from[1], z: from[2] } });
  await new Promise((ok) => setTimeout(ok, 800)); // a room tick takes the teleport before the run starts
  const t = createTerrain("arcadia");
  const R = t.body.radius;
  const unit = (v: readonly number[]): V => {
    const l = Math.hypot(v[0]!, v[1]!, v[2]!);
    return [v[0]! / l, v[1]! / l, v[2]! / l];
  };
  let at: V = from;
  let refusedAt = 0;
  room.onMessage("correct", (m: { x: number; y: number; z: number }) => {
    at = [m.x, m.y, m.z];
    refusedAt = Date.now();
  });
  let seq = 1000, detour = 0, side = 1;
  for (const goal of rings) {
    for (let i = 0; i < 3000; i++) {
      const d = [goal[0] - at[0], goal[1] - at[1], goal[2] - at[2]];
      const l = Math.hypot(d[0]!, d[1]!, d[2]!);
      if (l < 1.5) break;
      if (Date.now() - refusedAt < 60 && detour <= 0) {
        detour = 12;
        side = -side;
      }
      let dir = unit(d);
      if (detour > 0) {
        detour--;
        const u = unit(at);
        const s = [u[1] * dir[2] - u[2] * dir[1], u[2] * dir[0] - u[0] * dir[2], u[0] * dir[1] - u[1] * dir[0]];
        dir = unit(dir.map((v, k) => v * 0.3 + s[k]! * side));
      }
      const u = unit(at.map((v, k) => v + dir[k]! * Math.min(l, 0.3)));
      const r = R + Math.max(t.groundHeight(u[0], u[1], u[2]), t.body.waterLevel - 1.05);
      at = [u[0] * r, u[1] * r, u[2] * r];
      room.send("input", { seq: ++seq, x: at[0], y: at[1], z: at[2], fx: dir[0], fy: dir[1], fz: dir[2], anim: 2, t: Date.now() });
      await new Promise((ok) => setTimeout(ok, 50));
    }
  }
}

// ------------------------------------------------------------------------------------------- films

test.describe("worlds lane films", () => {
  test.skip(!OUT, "set WORLDSFILM_OUT to film");
  let dir = "";
  let n = 0;
  const film = (name: string) => {
    dir = path.join(OUT, name);
    mkdirSync(dir, { recursive: true });
    n = 0;
  };

  test("worldsfilm · event: announcement to payout with two players", { tag: ["@worldsfilm", "@wf-event"] }, async ({ player, page }) => {
    test.setTimeout(20 * 60_000);
    const shot = () => page.screenshot({ path: path.join(dir, `${String(n++).padStart(4, "0")}.jpg`), type: "jpeg", quality: 82 });
    await player.joinAsDevAdmin({ starter: "Unit 7", body: "arcadia", extra: { tier: "medium", time: "0.42" } });
    await player.waitInWorld(240_000, "arcadia");
    await player.lock();
    await player.admin("level", { level: 9 });
    await listen(player);
    const mate = await sdkPlayer("arcadia", "Rook");
    film("event");
    for (let i = 0; i < 4; i++) await shot();
    await player.admin("worldEvent", { start: "surge" });
    for (let i = 0; i < 24; i++) await shot(); // the banner and the strip
    const ev = (await seen<{ pos: V }>(player, "event")).at(-1)!;
    // Walk-in: teleport 22 m short, face the ring's beam, then step in.
    const t = createTerrain("arcadia");
    const up = ev.pos.map((v) => v / Math.hypot(...ev.pos)) as V;
    const R = t.body.radius;
    const off = townish(up, 24, R);
    await tp(player, ground("arcadia", off));
    await page.waitForTimeout(2500);
    const face = async (p: readonly number[]) => {
      const tg = await player.targetOf(p);
      if (tg && Math.abs(tg.bearing) > 4) await player.turn(tg.bearing);
    };
    await face(ev.pos);
    for (let i = 0; i < 12; i++) await shot();
    mate.send("admin", { cmd: "teleport", args: { x: ev.pos[0], y: ev.pos[1], z: ev.pos[2] } });
    for (let i = 0; i < 10; i++) {
      await player.hold(["KeyW"], 260);
      await shot();
    }
    await tp(player, ev.pos);
    // Fight the waves: aim at the nearest, shoot, help the shot along (stop-motion is slow).
    const me = await page.evaluate(() => (window as unknown as { __game: { net: { room: { sessionId: string } } } }).__game.net.room.sessionId);
    for (let i = 0; i < 260; i++) {
      await player.admin("heal");
      const s = await player.snap();
      const foes = (s.npcs ?? []).filter((x) => x.hostile && !x.dead && x.dist < 40).sort((a, b) => a.dist - b.dist);
      const last = (await seen<{ state: string; xp?: number }>(player, "event")).at(-1);
      if (last?.state === "done" || last?.state === "failed") break;
      const foe = foes[0];
      if (foe) {
        if (Math.abs(foe.bearing) > 5) await player.turn(foe.bearing);
        await player.attack(80);
        if (i % 2 === 0) await player.npc("hurt", { id: foe.id, amount: 60, as: me });
      }
      await shot();
    }
    for (let i = 0; i < 30; i++) await shot(); // the payout banner
    mate.leave();
  });

  test("worldsfilm · race with the board updating", { tag: ["@worldsfilm", "@wf-race"] }, async ({ player, page }) => {
    test.setTimeout(15 * 60_000);
    const shot = () => page.screenshot({ path: path.join(dir, `${String(n++).padStart(4, "0")}.jpg`), type: "jpeg", quality: 82 });
    await player.joinAsDevAdmin({ starter: "Unit 7", body: "arcadia", extra: { tier: "medium", time: "0.40" } });
    await player.waitInWorld(240_000, "arcadia");
    await player.lock();
    await listen(player);
    const course = raceCourseOn("arcadia")!;
    const rings = raceRingDirs(course).map((d) => ground("arcadia", d));
    const pad = ground("arcadia", raceRingDirs({ ...course, rings: [{ east: course.rings[0]!.east * 0.55, north: course.rings[0]!.north * 0.55 }] })[0]!);
    await tp(player, pad);
    await page.waitForTimeout(3000);
    const face = async (p: readonly number[]) => {
      const tg = await player.targetOf(p);
      if (tg && Math.abs(tg.bearing) > 3) await player.turn(tg.bearing);
    };
    await face(rings[0]!);
    film("race");
    for (let i = 0; i < 16; i++) await shot(); // the board and the start ring
    // Run it: steer at each ring and sprint, a frame per step; a teleport helps a stuck step along.
    for (let k = 0; k < rings.length; k++) {
      for (let i = 0; i < 40; i++) {
        const tg = await player.targetOf(rings[k]!);
        if (!tg || tg.dist < 3.5) break;
        if (Math.abs(tg.bearing) > 6) await player.turn(tg.bearing);
        await player.hold(["ShiftLeft", "KeyW"], 260);
        await shot();
        if (i === 39) await tp(player, rings[k]!);
      }
    }
    for (let i = 0; i < 12; i++) await shot(); // the finish (a test account: timed, not ranked)
    await tp(player, pad);
    await page.waitForTimeout(1500);
    await face(rings[0]!);
    for (let i = 0; i < 8; i++) await shot();
    // A person runs it too: the board updates for everyone at the start line.
    const mate = await sdkPlayer("arcadia", "Rook");
    for (const r of rings) {
      mate.send("admin", { cmd: "teleport", args: { x: r[0], y: r[1], z: r[2] } });
      await page.waitForTimeout(350);
      await shot();
    }
    for (let i = 0; i < 20; i++) await shot(); // the board with the new time
    await mate.leave();
  });

  test("worldsfilm · a duel in Portus' ring", { tag: ["@worldsfilm", "@wf-duel"] }, async ({ player, page }) => {
    test.setTimeout(15 * 60_000);
    const shot = () => page.screenshot({ path: path.join(dir, `${String(n++).padStart(4, "0")}.jpg`), type: "jpeg", quality: 82 });
    await player.joinAsDevAdmin({ starter: "Brother Ash", body: "portus", extra: { tier: "medium", skipTutorial: true } });
    await player.waitInWorld(240_000, "portus");
    await player.lock();
    await listen(player);
    const t = createTerrain("portus");
    const R = t.body.radius;
    const at = (e: number, nn: number) => ground("portus", townDir(DUEL_RING.east + e, DUEL_RING.north + nn, R));
    await tp(player, at(0, -12));
    await page.waitForTimeout(2500);
    const face = async (p: readonly number[]) => {
      const tg = await player.targetOf(p);
      if (tg && Math.abs(tg.bearing) > 3) await player.turn(tg.bearing);
    };
    await face(at(0, 0));
    film("duel");
    for (let i = 0; i < 10; i++) await shot();
    const mate = await sdkPlayer("portus", "Rook");
    const mp = at(0, 0.5);
    mate.send("admin", { cmd: "teleport", args: { x: mp[0], y: mp[1], z: mp[2] } });
    for (let i = 0; i < 6; i++) {
      await player.hold(["KeyW"], 300);
      await shot();
    }
    await tp(player, at(0, -1.2));
    await page.waitForTimeout(800);
    await face(mp);
    for (let i = 0; i < 10; i++) await shot(); // the offer
    await player.tap("BracketRight"); // ] accepts a duel (Y / N are the party invites')
    mate.send("duel", { action: "accept", offer: lastHeard<{ offer?: number }>(mate, "duel")?.offer ?? 0 });
    for (let i = 0; i < 14; i++) await shot(); // the countdown
    for (let i = 0; i < 220; i++) {
      const d = (await seen<{ state: string }>(player, "duel")).at(-1);
      if (d?.state === "over") break;
      await face(mp);
      await player.attack(i % 3 === 2 ? 700 : 120); // swings, and now and then a heavy
      await shot();
    }
    for (let i = 0; i < 24; i++) await shot(); // the result and the board
    mate.leave();
  });
});


test("worldsfilm · a region crossing with wildlife", { tag: ["@worldsfilm", "@wf-region"] }, async ({ player, page }) => {
  test.skip(!OUT, "set WORLDSFILM_OUT to film");
  test.setTimeout(15 * 60_000);
  const dir = path.join(OUT, "region");
  mkdirSync(dir, { recursive: true });
  let n = 0;
  const shot = () => page.screenshot({ path: path.join(dir, `${String(n++).padStart(4, "0")}.jpg`), type: "jpeg", quality: 82 });
  // A straight dry walk off pad 2 that crosses a region border 30-50 m in.
  const t = createTerrain("arcadia");
  const R = t.body.radius;
  const pad = padDirs(t.body)[2]!;
  let from: V | null = null, to: V | null = null;
  search: for (let b = 0; b < 360; b += 15) for (let start = 40; start < 200; start += 20) {
    const at = (m: number) => offsetDir(pad, Math.sin((b * Math.PI) / 180) * m, Math.cos((b * Math.PI) / 180) * m, R) as V;
    const a = regionHit("arcadia", ...at(start)), c = regionHit("arcadia", ...at(start + 45));
    let dry = true;
    for (let m = start; m <= start + 80; m += 5) {
      const d = at(m);
      if (t.groundHeight(d[0], d[1], d[2]) < t.body.waterLevel + 1) dry = false;
    }
    if (a && c && a.kind !== c.kind && dry) {
      from = ground("arcadia", at(start));
      to = ground("arcadia", at(start + 80));
      break search;
    }
  }
  if (!from || !to) throw new Error("no region border on a dry walk");
  await player.joinAsDevAdmin({ starter: "Unit 7", body: "arcadia", extra: { tier: "medium", time: "0.38" } });
  await player.waitInWorld(240_000, "arcadia");
  await player.lock();
  await tp(player, from);
  await page.waitForTimeout(4000);
  for (let i = 0; i < 80; i++) {
    const tg = await player.targetOf(to);
    if (!tg || tg.dist < 4) break;
    if (Math.abs(tg.bearing) > 5) await player.turn(tg.bearing);
    await player.hold(["KeyW"], 320);
    await player.admin("heal");
    await shot();
  }
  for (let i = 0; i < 10; i++) await shot();
});


/** The sites the worlds lane added (content/wildSites.ts, 2026-11-23), by body. */
const NEW_SITES: Record<string, string[]> = {
  arcadia: ["thistledown_mill", "old_toll_hall"],
  hollowmere: ["nine_stones", "weeping_crypt"],
  meridian: ["pumpworks_nine", "shelter_seventeen"],
  lumen: ["stillwater_observatory"],
};
/** Halls you walk into: the film walks through the door to the chest. */
const INTERIOR = new Set(["old_toll_hall", "weeping_crypt", "shelter_seventeen", "stillwater_observatory"]);

for (const body of Object.keys(NEW_SITES)) {
  test(`worldsfilm · new sites on ${body}`, { tag: ["@worldsfilm", "@wf-sites"] }, async ({ player, page }) => {
    test.skip(!OUT, "set WORLDSFILM_OUT to film");
    test.setTimeout(20 * 60_000);
    const t = createTerrain(body as Parameters<typeof createTerrain>[0]);
    await player.joinAsDevAdmin({ starter: "Unit 7", body, extra: { tier: "medium", time: "0.36" } });
    await player.waitInWorld(240_000, body);
    await player.lock();
    await player.admin("level", { level: 20 });
    for (const id of NEW_SITES[body]!) {
      const ws = wildSitePlacements(t).find((p) => p.site.id === id)!;
      const at = (x: number, z: number, y = 0): V => prefabPoint(ws.frame, x, z, y) as V;
      const dir = path.join(OUT, `site-${id}`);
      mkdirSync(dir, { recursive: true });
      let n = 0;
      const shot = () => page.screenshot({ path: path.join(dir, `${String(n++).padStart(4, "0")}.jpg`), type: "jpeg", quality: 82 });
      const face = async (p: readonly number[]) => {
        const tg = await player.targetOf(p);
        if (tg && Math.abs(tg.bearing) > 3) await player.turn(tg.bearing);
      };
      const start = at(0, 24);
      const l = Math.hypot(...start);
      await tp(player, ground(body as Parameters<typeof createTerrain>[0], [start[0] / l, start[1] / l, start[2] / l]));
      await page.waitForTimeout(3500);
      await face(at(0, 0, 3));
      for (let i = 0; i < 10; i++) await shot();
      // Walk up to it (and in, through the door, for a hall), healing: the guards are awake.
      const goal = INTERIOR.has(id) ? at(0, -3) : at(0, 8);
      for (let i = 0; i < 70; i++) {
        await player.admin("heal");
        const tg = await player.targetOf(goal);
        if (!tg || tg.dist < 2.5) break;
        if (Math.abs(tg.bearing) > 6) await player.turn(tg.bearing);
        await player.hold(["KeyW"], 300);
        await shot();
      }
      for (let i = 0; i < 8; i++) {
        await player.turn(40);
        await shot();
      }
    }
  });
}


/** Stills of the new sites (and the halls from inside), straight to $WORLDSSTILLS_OUT/worlds-site-<id>[-inside].png. */
const STILLS = process.env.WORLDSSTILLS_OUT ?? "";
for (const body of Object.keys(NEW_SITES)) {
  test(`worldsstills · new sites on ${body}`, { tag: ["@worldsstills"] }, async ({ player, page }) => {
    test.skip(!STILLS, "set WORLDSSTILLS_OUT for the stills");
    test.setTimeout(10 * 60_000);
    mkdirSync(STILLS, { recursive: true });
    const t = createTerrain(body as Parameters<typeof createTerrain>[0]);
    await player.joinAsDevAdmin({ starter: "Unit 7", body, extra: { tier: "medium", time: "0.40" } });
    await player.waitInWorld(240_000, body);
    await player.lock();
    await player.admin("level", { level: 20 });
    const face = async (p: readonly number[]) => {
      for (let i = 0; i < 3; i++) {
        const tg = await player.targetOf(p);
        if (!tg || Math.abs(tg.bearing) <= 3) return;
        await player.turn(tg.bearing);
      }
    };
    const stand = async (p: V) => {
      const l = Math.hypot(...p);
      await tp(player, ground(body as Parameters<typeof createTerrain>[0], [p[0] / l, p[1] / l, p[2] / l]));
      await page.waitForTimeout(3500);
    };
    for (const id of NEW_SITES[body]!) {
      const ws = wildSitePlacements(t).find((p) => p.site.id === id)!;
      const at = (x: number, z: number, y = 0): V => prefabPoint(ws.frame, x, z, y) as V;
      await player.npc("clear"); // a quiet still: the site's pack comes back on its own timer
      await stand(at(2, 15));
      await face(at(0, 0, 3));
      await player.admin("heal");
      await page.screenshot({ path: path.join(STILLS, `worlds-site-${id}.png`) });
      if (INTERIOR.has(id)) {
        // Inside, by the door, looking down the hall to the chest at the back.
        await player.npc("clear");
        await stand(at(0, 4));
        await face(at(0, -6, 1));
        await player.admin("heal");
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(STILLS, `worlds-site-${id}-inside.png`) });
      }
    }
  });
}

/** A ground direction `m` metres off `up` (due "east" of its tangent frame). */
function townish(up: V, m: number, R: number): V {
  const a: V = Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e: V = [a[1] * up[2] - a[2] * up[1], a[2] * up[0] - a[0] * up[2], a[0] * up[1] - a[1] * up[0]];
  const l = Math.hypot(...e);
  const d: V = [up[0] + (e[0] / l) * (m / R), up[1] + (e[1] / l) * (m / R), up[2] + (e[2] / l) * (m / R)];
  const k = Math.hypot(...d);
  return [d[0] / k, d[1] / k, d[2] / k];
}
