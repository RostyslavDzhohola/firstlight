// Evidence stills of the world map (issue #71): M on each body as it opens and zoomed out to the whole
// globe, plus one phone-sized still. Skipped unless MAPSTILLS_OUT is set; files are
// $MAPSTILLS_OUT/map-<tag>-<body>[-minimap|-globe|-explored|-explored-globe|-phone].png (MAPSTILLS_TAG, default "after";
// MAPSTILLS_BODIES=a,b limits the bodies):
//   MAPSTILLS_OUT=/tmp/ms MAPSTILLS_TAG=before pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @mapstills

import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "./fixtures.ts";

const OUT = process.env.MAPSTILLS_OUT ?? "";
const TAG = process.env.MAPSTILLS_TAG ?? "after";
const ONLY = (process.env.MAPSTILLS_BODIES ?? "").split(",").filter(Boolean);
const BODIES = ["portus", "arcadia", "hollowmere", "meridian", "scoria"];
/** The phone still is taken on this body. */
const PHONE_BODY = "arcadia";

for (const body of BODIES) {
  test(`mapstills · ${body}`, { tag: ["@mapstills"] }, async ({ player, page }) => {
    test.skip(!OUT || (ONLY.length > 0 && !ONLY.includes(body)), "set MAPSTILLS_OUT for the stills");
    test.setTimeout(8 * 60_000);
    mkdirSync(OUT, { recursive: true });
    const file = (what: string) => path.join(OUT, `map-${TAG}-${body}${what}.png`);
    await player.joinAsDevAdmin({ starter: "Hexwick", body, extra: { tier: "medium", time: "0.40", weather: "clear", nohints: true } });
    await player.waitInWorld(240_000, body);
    await player.lock();
    const map = page.locator('[data-e2e="world-map"]');
    const settle = async () => {
      // The atlas bakes in a worker and the view sharpens once it stops moving.
      await page.waitForFunction(() => ((window as unknown as { __flMap?: { ready(): boolean } }).__flMap?.ready() ?? true), null, { timeout: 60_000 }).catch(() => null);
      await page.waitForTimeout(2500);
    };
    const zoomOut = async () => {
      for (let i = 0; i < 12; i++) await page.keyboard.press("Minus");
      await settle();
    };
    await settle();
    await page.screenshot({ path: file("-minimap"), clip: { x: 1280 - 260, y: 0, width: 260, height: 220 } });
    await player.tap("KeyM");
    await expect(map, "M opens the world map").toBeVisible();
    await settle();
    await page.screenshot({ path: file("") });
    await zoomOut();
    await page.screenshot({ path: file("-globe") });

    // The map once the whole body has been walked (the fog lifted), where the build has fog: the
    // globe, then back in to about the opening scale (the closest zoom, then out two or three steps).
    const lifted = await page.evaluate(() => {
      const hook = (window as unknown as { __flMap?: { revealAll?(): void } }).__flMap;
      hook?.revealAll?.();
      return !!hook?.revealAll;
    });
    if (lifted) {
      await settle();
      await page.screenshot({ path: file("-explored-globe") });
      for (let i = 0; i < 14; i++) await page.keyboard.press("Equal");
      for (let i = 0; i < (body === "portus" ? 3 : 2); i++) await page.keyboard.press("Minus");
      await settle();
      await page.screenshot({ path: file("-explored") });
    }
    await player.tap("KeyM");

    if (body === PHONE_BODY) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(800);
      await player.tap("KeyM");
      await expect(map).toBeVisible();
      await settle();
      await page.screenshot({ path: file("-phone") });
    }
  });
}
