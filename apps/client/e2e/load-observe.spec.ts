// @load-observe (online readiness, 2026-12-01): one real browser player inside a load-test room while
// `tools/bots/src/load.ts` fills it, to see what a person sees there: frame times, console errors, and
// whether the other players are drawn. Skipped unless LOAD_OBSERVE_OUT is set. Load bots only ever share
// load-test rooms ("no fake players, ever"), so this page joins as a load-test dev guest (local stacks:
// ALLOW_DEV_GUESTS=1): its dev token says `loadtest` and its /api/play asks for a load-test room.
//   LOAD_OBSERVE_OUT=/tmp/obs.json LOAD_OBSERVE_BODY=scoria LOAD_OBSERVE_SECONDS=60 E2E_REUSE=1 \
//     pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @load-observe

import { writeFileSync } from "node:fs";
import { expect, test } from "./fixtures.ts";
import { API_ORIGIN } from "./stack.ts";

const OUT = process.env.LOAD_OBSERVE_OUT ?? "";
const BODY = process.env.LOAD_OBSERVE_BODY ?? "scoria";
const SECONDS = Number(process.env.LOAD_OBSERVE_SECONDS ?? 60);
const BENIGN = [/requestFullscreen/i, /user gesture/i];

test("load-observe · a person in a loaded room: frame time, console errors, the others drawn", { tag: ["@load-observe"] }, async ({ player, page, consoleErrors }) => {
  test.skip(!OUT, "set LOAD_OBSERVE_OUT");
  test.setTimeout((SECONDS + 300) * 1000);
  // The load-test room, like the bots: the body asks for it and the token says so.
  await page.route(`${API_ORIGIN}/api/play`, (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}") as Record<string, unknown>;
    return route.fallback({ postData: JSON.stringify({ ...body, loadtest: true }) });
  });
  const id = `obs${Math.random().toString(16).slice(2, 10)}`;
  await page.addInitScript((id) => {
    if (!localStorage.getItem("firstlight.devGuest")) localStorage.setItem("firstlight.devGuest", `${id}:Observer:loadtest`);
  }, id);
  await player.open({ devguest: true, autoplay: true, tier: "medium", body: BODY });
  await player.waitInWorld(240_000, BODY);
  await player.lock();
  await page.waitForTimeout(5000); // the arrival's warm-up is the load journeys' business, not this one's
  const t0 = await player.now();
  const counts: { others: number; drawn: number }[] = [];
  const until = Date.now() + SECONDS * 1000;
  while (Date.now() < until) {
    const s = await player.snap();
    counts.push({ others: s.players?.length ?? 0, drawn: s.players?.filter((p) => p.drawn).length ?? 0 });
    await player.turn(30); // look round: everyone near comes into view in turn
    await page.waitForTimeout(2000);
  }
  const frames = await page.evaluate((t) => (window as unknown as { __fl: { frames: { stats(t: number): unknown } } }).__fl.frames.stats(t), t0);
  const s = await player.snap();
  await player.shot("loaded-room");
  const errors = consoleErrors.filter((e) => !BENIGN.some((re) => re.test(e)));
  const max = (k: "others" | "drawn") => Math.max(0, ...counts.map((c) => c[k]));
  const result = { body: BODY, room: s.net?.roomId ?? null, seconds: SECONDS, gfx: s.gfx, frames, others: { max: max("others"), last: counts.at(-1)?.others ?? 0 }, drawn: { max: max("drawn"), last: counts.at(-1)?.drawn ?? 0 }, consoleErrors: errors };
  writeFileSync(OUT, JSON.stringify(result, null, 2));
  await player.note("load-observe", result);
  expect(s.stage, "still in the world").toBe("playing");
});
