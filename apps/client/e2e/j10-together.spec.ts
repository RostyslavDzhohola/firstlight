// J10 (online readiness, 2026-12-01): two people playing together. Two browser contexts, two real
// guests through the Play button and the starter pick, land in the same Portus copy. Each sees the
// other's avatar and nameplate; one says a phrase from the wheel and the other sees the bubble; they
// walk into the duel ring, and while the duel's offer stands one invites the other to a party and Y
// accepts the invite only (never the duel); both accept the duel with ], and it is fought to a
// knock-out with hits the server confirms; then both walk through the ember portal to Scoria and still
// see each other there (the party lands them in the same copy).
//   pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @J10

import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page, TestInfo } from "@playwright/test";
import { createTerrain } from "@firstlight/shared";
import { DUEL_RING } from "@firstlight/shared/content/duels";
import { PHRASES, type DuelMsg } from "@firstlight/shared/net/protocol";
import { townDir } from "@firstlight/shared/planet/townFrame";
import { expect, test } from "./fixtures.ts";
import { Player, type Gfx, type Snap, type StarterName } from "./player.ts";
import { BASE_URL, markToolRequests } from "./stack.ts";

type V = [number, number, number];

/** Console noise that isn't a defect (smoke.spec.ts): fullscreen and audio need a user gesture. */
const BENIGN = [/requestFullscreen/i, /user gesture/i];

/** A second person: their own browser context (own storage, own guest), set up like the fixtures' one. */
async function secondPerson(browser: Browser, info: TestInfo, gfx: Gfx) {
  const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1280, height: 720 } });
  await markToolRequests(context);
  await context.addInitScript(() => {
    try {
      localStorage.setItem("datafast_ignore", "true");
    } catch {}
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 400)));
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message.slice(0, 400)}`));
  return { context, page, errors, player: new Player(page, info, gfx) };
}

/** Collect the duel ring's messages and the speech bubbles that appear on this page. */
async function listen(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __j10?: { duel: unknown[]; bubbles: string[] } };
    if (w.__j10) return;
    const box = { duel: [] as unknown[], bubbles: [] as string[] };
    w.__j10 = box;
    addEventListener("fl:duel", (e) => box.duel.push((e as CustomEvent).detail));
    new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) if (n instanceof HTMLElement && n.classList.contains("fl-bubble")) box.bubbles.push(n.textContent ?? "");
    }).observe(document.body, { childList: true, subtree: true });
  });
}
const duelOf = (page: Page): Promise<DuelMsg | undefined> => page.evaluate(() => (window as unknown as { __j10: { duel: DuelMsg[] } }).__j10.duel.at(-1));
const bubbles = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __j10: { bubbles: string[] } }).__j10.bubbles);

const other = (s: Snap, name: string) => s.players?.find((p) => p.name === name) ?? null;
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

/** Turn to face the other person, looking level (a fight's aim can leave the camera pitched down). */
async function faceOther(p: Player, name: string) {
  for (let i = 0; i < 3; i++) {
    const o = other(await p.snap(), name);
    if (!o || Math.abs(o.bearing) < 4) break;
    await p.turn(o.bearing);
  }
  const s = await p.snap();
  if (s.player && Math.abs(s.player.pitch + 0.1) > 0.05) await p.lookUp(-0.1 - s.player.pitch);
}

/** Facing the other person: their avatar drawn where the server has them, and their nameplate up. */
async function seesOther(p: Player, name: string, what: string, timeoutMs = 10_000) {
  await faceOther(p, name);
  return p.until((s) => {
    const o = other(s, name);
    return !!o && o.drawn && o.plate;
  }, what, timeoutMs);
}

/**
 * One pair in the duel ring at a time across this run's workers: copies of this journey running side
 * by side share the Portus copy, and the ring shuts outsiders out of a fight and offers nothing to
 * four. The lock is a directory (mkdir is atomic) beside the run's results holding its owner's pid. A
 * lock whose worker is gone (killed or crashed) is taken over at once, and one held past a whole
 * journey is too; a stale lock is moved aside with an atomic rename first, so two waiters can't both
 * clear it, and a fresh lock moved aside by mistake goes back. Returns the release.
 */
async function takeRing(info: TestInfo, timeoutMs: number): Promise<() => void> {
  const lock = join(info.project.outputDir, "..", "duel-ring.lock");
  const owner = join(lock, "pid");
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch (e) {
      return (e as NodeJS.ErrnoException).code === "EPERM";
    }
  };
  mkdirSync(join(lock, ".."), { recursive: true });
  const until = Date.now() + timeoutMs;
  for (;;) {
    try {
      mkdirSync(lock);
      writeFileSync(owner, String(process.pid));
      let held = true;
      return () => {
        if (held) rmSync(lock, { recursive: true, force: true });
        held = false;
      };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err; // a setup error, not a taken ring
      try {
        const pid = Number(readFileSync(owner, "utf8"));
        if ((pid && !alive(pid)) || Date.now() - statSync(lock).mtimeMs > 8 * 60_000) {
          const aside = `${lock}.stale-${process.pid}-${Date.now()}`;
          renameSync(lock, aside); // only one waiter wins this
          // Between the read and the rename another waiter may have cleared it and taken it fresh: a
          // live owner's lock goes back.
          const moved = Number(readFileSync(join(aside, "pid"), "utf8"));
          if (moved !== pid && alive(moved)) renameSync(aside, lock);
          else rmSync(aside, { recursive: true, force: true });
          continue;
        }
      } catch {} // no pid yet (the owner is between mkdir and write), or another waiter moved it first
    }
    if (Date.now() > until) throw new Error("the duel ring stayed taken by another copy of this journey");
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/** A ground point in the duel ring, `n` metres north of its centre (Portus' town frame). */
function inRing(n: number): V {
  const t = createTerrain("portus");
  const R = t.body.radius;
  const d = townDir(DUEL_RING.east, DUEL_RING.north + n, R);
  const r = R + t.groundHeight(d[0], d[1], d[2]);
  return [d[0] * r, d[1] * r, d[2] * r];
}

async function walkInto(p: Player, at: V) {
  const ok = await p.walkTo(() => p.targetOf(at), (s) => !!s.player && dist(s.player.pos, at) < 1.3, { timeoutMs: 60_000, sprint: false });
  expect(ok, "walked into the duel ring").toBe(true);
}

test.describe("J10 together", () => {
  test("J10.1 · two guests in Portus: see each other, a phrase, a party, a duel to a knock-out, and on to Scoria together", { tag: ["@J10", "@J10.1"] }, async ({ player, page, browser, gfx, consoleErrors }, info) => {
    test.setTimeout(14 * 60_000); // up to 6 of them waiting for the ring (takeRing)
    const t0 = Date.now();
    const b = await secondPerson(browser, info, gfx);
    let releaseRing = () => {};
    try {
      const A = player;
      const B = b.player;
      // Both through the real Play button and the starter pick, at the same time.
      const pick = async (p: Player, starter: StarterName) => {
        await p.playAsNewGuest({ starter, extra: { tier: "low" } });
        return p.waitInWorld(240_000, "portus");
      };
      const [sa, sb] = await Promise.all([pick(A, "Brother Ash"), pick(B, "Kappa")]);
      await Promise.all([listen(page), listen(b.page)]);
      const nameA = sa.player!.name!, nameB = sb.player!.name!;
      expect(sa.net!.roomId, "both in the same Portus copy").toBe(sb.net!.roomId);
      await A.lock();
      await B.lock();
      await A.note("joined", { s: Math.round((Date.now() - t0) / 1000), nameA, nameB, room: sa.net!.roomId });

      // 1. Each sees the other: the avatar and the nameplate, within a few seconds of looking.
      const tSee = Date.now();
      await Promise.all([seesOther(A, nameB, "A sees B's avatar and nameplate"), seesOther(B, nameA, "B sees A's avatar and nameplate")]);
      await A.note("seen", { ms: Date.now() - tSee });
      await A.shot("a-sees-b");
      await B.shot("b-sees-a");

      // 2. A says a phrase (G opens the wheel, 1 says the first); B sees the bubble with A's name.
      await A.tap("KeyG");
      await page.waitForTimeout(250);
      await A.tap("Digit1");
      await expect.poll(async () => (await bubbles(b.page)).some((t) => t.includes(PHRASES[0]!) && t.includes(nameA)), { message: "B sees A's phrase over A", timeout: 10_000 }).toBe(true);
      await B.shot("b-hears-a");

      // 3. Into the duel ring, a step apart: the ring offers them the duel.
      const atA = inRing(-1), atB = inRing(1);
      releaseRing = await takeRing(info, 6 * 60_000);
      await Promise.all([walkInto(A, atA), walkInto(B, atB)]);
      // The offer to these two (another pair from a journey running alongside may hold the ring a while).
      const sidA = sa.net!.sessionId, sidB = sb.net!.sessionId;
      const ours = (d: DuelMsg | undefined) => !!d && [d.a?.id, d.b?.id].sort().join() === [sidA, sidB].sort().join();
      await expect.poll(async () => { const d = await duelOf(b.page); return ours(d) ? d!.state : "not ours"; }, { message: "the ring offers the two of them the duel", timeout: 60_000 }).toBe("offer");
      await Promise.all([faceOther(A, nameB), faceOther(B, nameA)]);
      await expect(b.page.locator('[data-e2e="duel-hud"]'), "B's duel strip names the keys").toContainText("] accept");

      // 4. While the duel offer stands, A invites B to a party from the player list (Tab).
      // A tap opens it with the mouse free (a press held past 250 ms only peeks: a loaded machine can stretch one).
      const list = page.locator(".fl-plist:not(.peek)");
      for (let i = 0; i < 3 && !(await list.isVisible()); i++) {
        await A.tap("Tab");
        await list.waitFor({ state: "visible", timeout: 2000 }).catch(() => {});
      }
      await expect(list, "Tab opens the player list").toBeVisible({ timeout: 3000 });
      await list.locator("tr", { hasText: nameB }).getByRole("button", { name: "Invite" }).click();
      await page.keyboard.press("Escape");
      await expect(b.page.locator(".fl-invite"), "B gets the invite card").toBeVisible({ timeout: 10_000 });
      // 5. B answers the invite with Y: the party forms, and the duel is still unanswered.
      const sessionB = sidB;
      await B.tap("KeyY");
      await expect(page.locator(".fl-mate__name", { hasText: nameB }), "A's party frames show B").toBeVisible({ timeout: 10_000 });
      await expect(b.page.locator(".fl-mate__name", { hasText: nameA }), "B's party frames show A").toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(600);
      const afterY = await duelOf(page);
      expect(afterY?.state, "Y on the invite leaves the duel offer standing").toBe("offer");
      expect(afterY?.accepted ?? [], "Y on the invite doesn't accept the duel").not.toContain(sessionB);
      await A.shot("party-duel-pending");

      // 6. Both accept the duel with ]: the countdown, then the fight.
      await A.lock();
      await B.tap("BracketRight");
      await A.tap("BracketRight");
      await expect.poll(async () => (await duelOf(page))?.state, { message: "both accepted: the countdown", timeout: 10_000 }).toMatch(/countdown|fight/);
      await expect.poll(async () => (await duelOf(page))?.state, { message: "the fight starts", timeout: 10_000 }).toBe("fight");
      // A fights B to a knock-out (B stands) in first person, where the sword follows the crosshair
      // (in third person it swings along the body's facing, which a turn of the camera alone leaves
      // where the last step pointed): aim at B, close in to the sword's reach, swing.
      await A.tap("KeyV");
      await A.until((s) => s.player?.view === "first", "first person for the fight", 5000);
      const since = await A.now();
      const fightUntil = Date.now() + 60_000;
      while (Date.now() < fightUntil) {
        const d = await duelOf(page);
        if (d?.state === "over") break;
        const o = other(await A.snap(), nameB);
        if (!o) break;
        await A.aimOnce(o);
        if (o.surface > 1.6) await A.hold(["KeyW"], 150);
        await A.attack(80);
        await page.waitForTimeout(250);
      }
      await A.tap("KeyV");
      const over = await duelOf(page);
      const hits = (await A.events(since)).filter((e) => e.kind === "in" && e.type === "hit" && e.mine === true && e.targetPlayer === true);
      await A.note("duel", { reason: over?.reason, winner: over?.winner, hits: hits.length });
      await A.shot("duel-over");
      expect(over?.state, "the duel ends").toBe("over");
      expect(over?.reason, "by a knock-out").toBe("ko");
      expect(over?.winner, "A won it").toBe(sa.net!.sessionId);
      expect(hits.length, "hits on B the server confirmed").toBeGreaterThan(0);
      await expect(b.page.locator('[data-e2e="duel-hud"]'), "B's strip names the winner").toContainText(`${nameA} won`, { timeout: 5000 });

      // 7. Both walk through the ember portal to Scoria, and see each other there.
      await Promise.all([A.walkThroughPortal("scoria", 120_000), B.walkThroughPortal("scoria", 120_000)]);
      releaseRing(); // both have left Portus
      await Promise.all([A.lock(), B.lock()]);
      const [ta, tb] = [await A.snap(), await B.snap()];
      expect(ta.net!.roomId, "the party lands in the same Scoria copy").toBe(tb.net!.roomId);
      await Promise.all([seesOther(A, nameB, "A sees B on Scoria", 15_000), seesOther(B, nameA, "B sees A on Scoria", 15_000)]);
      await A.shot("scoria-a-sees-b");
      await B.shot("scoria-b-sees-a");
      await A.note("done", { s: Math.round((Date.now() - t0) / 1000) });

      const errors = [...consoleErrors, ...b.errors].filter((e) => !BENIGN.some((re) => re.test(e)));
      expect.soft(errors, "no console errors in either browser").toEqual([]);
    } finally {
      releaseRing();
      await b.context.close();
    }
  });
});
