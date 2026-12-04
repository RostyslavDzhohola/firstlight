// Evidence stills of the world map (issue #71): M on each body as it opens and zoomed out to the whole
// globe, the same once the whole body is charted, plus one phone-sized still taken with the fog in
// place. Along the way it checks what the stills depend on: the atlas is baked and the picture on
// screen is drawn from all of it, a name under the fog can't be hovered or clicked until its ground
// is seen, and (on the phone) a finger drags, two pinch and the Close button closes.
// Skipped unless MAPSTILLS_OUT is set; files are
// $MAPSTILLS_OUT/map-<tag>-<body>[-minimap|-globe|-explored|-explored-globe|-phone].png (MAPSTILLS_TAG, default "after";
// MAPSTILLS_BODIES=a,b limits the bodies):
//   MAPSTILLS_OUT=/tmp/ms MAPSTILLS_TAG=before pnpm exec playwright test -c e2e/playwright.config.ts --project webgl --grep @mapstills

import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

const OUT = process.env.MAPSTILLS_OUT ?? "";
const TAG = process.env.MAPSTILLS_TAG ?? "after";
const ONLY = (process.env.MAPSTILLS_BODIES ?? "").split(",").filter(Boolean);
const BODIES = ["portus", "arcadia", "hollowmere", "meridian", "scoria"];
/** The phone still is taken on this body. */
const PHONE_BODY = "arcadia";
/** Marker kinds the fog hides (ui/mapMarkers.ts FOGGED_KINDS). */
const FOGGED = ["place", "town", "peak", "lake", "lair"];

interface MapHook {
  ready(): boolean;
  revealAll(): void;
  share(): number;
  markers(): { id: string; kind: string; label: string; shown: boolean }[];
  centreOn(id: string): { x: number; y: number } | null;
  view(): { c: number[]; mpp: number } | null;
  drawn(): boolean;
}
/** Call the page's map hook (window.__flMap: game/MapClient.ts and ui/map.ts); `arg` is passed through. */
const hook = <T, A = undefined>(page: Page, fn: (h: MapHook, arg: A) => T, arg?: A) => page.evaluate(`(${fn.toString()})(window.__flMap, ${JSON.stringify(arg ?? null)})`) as Promise<T>;

/** Synthetic touch pointers on the map's canvas (Playwright's touchscreen only taps). */
async function touch(page: Page, type: "down" | "move" | "up", id: number, x: number, y: number) {
  await page.evaluate(([t, i, cx, cy]) => {
    const canvas = document.querySelector('[data-e2e="world-map"] canvas')!;
    canvas.dispatchEvent(new PointerEvent(`pointer${t}`, { pointerId: i as number, pointerType: "touch", isPrimary: i === 11, clientX: cx as number, clientY: cy as number, button: 0, buttons: t === "up" ? 0 : 1, bubbles: true, cancelable: true }));
  }, [type, id, x, y] as const);
}

test("mapstills · no test hook on an ordinary page", { tag: ["@mapstills"] }, async ({ page }) => {
  test.skip(!OUT, "set MAPSTILLS_OUT for the stills");
  test.setTimeout(4 * 60_000);
  // The game without ?e2e, in the world (offline, so nothing joins the server): the map client is up
  // (its minimap is on the HUD) and neither hook exists.
  await page.goto("/?offline&autoplay&webgl&tier=low&nohints");
  await expect(page.locator('[data-e2e="minimap"]'), "in the world: the minimap is on the HUD").toBeVisible({ timeout: 180_000 });
  expect(await page.evaluate(() => ({ fl: "__fl" in window, map: "__flMap" in window }))).toEqual({ fl: false, map: false });
});

for (const body of BODIES) {
  test(`mapstills · ${body}`, { tag: ["@mapstills"] }, async ({ player, page }) => {
    test.skip(!OUT || (ONLY.length > 0 && !ONLY.includes(body)), "set MAPSTILLS_OUT for the stills");
    test.setTimeout(10 * 60_000);
    mkdirSync(OUT, { recursive: true });
    const file = (what: string) => path.join(OUT, `map-${TAG}-${body}${what}.png`);
    const fogged = body !== "portus";
    await player.joinAsDevAdmin({ starter: "Hexwick", body, extra: { tier: "medium", time: "0.40", weather: "clear", nohints: true } });
    await player.waitInWorld(240_000, body);
    await player.lock();
    const map = page.locator('[data-e2e="world-map"]');
    const tip = map.locator(".tip");
    /** The atlas is baked; with the map open, the picture on screen is drawn from all of it and has sharpened. */
    const settle = async (open: boolean) => {
      await expect.poll(() => hook(page, (h) => !!h && h.ready()), { message: "the map atlas is baked", timeout: 120_000 }).toBe(true);
      if (open) await expect.poll(() => hook(page, (h) => h.drawn()), { message: "the map shows the whole atlas", timeout: 60_000 }).toBe(true);
      await page.waitForTimeout(2500); // the view sharpens once it stops moving
    };
    const zoomOut = async () => {
      for (let i = 0; i < 12; i++) await page.keyboard.press("Minus");
      await settle(true);
    };
    const openMap = async () => {
      await player.tap("KeyM");
      await expect(map, "M opens the world map").toBeVisible();
      await settle(true);
    };
    await settle(false);
    const share = await hook(page, (h) => h.share());
    if (fogged) {
      expect(share, "a new arrival has charted something").toBeGreaterThan(0);
      expect(share, "a new arrival has charted little").toBeLessThan(0.2);
    } else expect(share, "the hub has no fog").toBe(1);
    await page.screenshot({ path: file("-minimap"), clip: { x: 1280 - 260, y: 0, width: 260, height: 220 } });
    await openMap();
    await page.screenshot({ path: file("") });

    // The phone still, with the fog in place; a finger drags, two pinch, and the Close button closes.
    if (body === PHONE_BODY) {
      await player.tap("KeyM");
      await expect(map).toBeHidden();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(800);
      await openMap();
      expect(await hook(page, (h) => h.share()), "the phone still keeps its fog").toBeLessThan(0.2);
      await page.screenshot({ path: file("-phone") });
      const box = (await map.locator("canvas").boundingBox())!;
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      const before = (await hook(page, (h) => h.view()))!;
      await touch(page, "down", 11, cx, cy);
      for (let i = 1; i <= 6; i++) await touch(page, "move", 11, cx - i * 12, cy + i * 6);
      await touch(page, "up", 11, cx - 72, cy + 36);
      const dragged = (await hook(page, (h) => h.view()))!;
      expect(Math.hypot(...dragged.c.map((v, i) => v - before.c[i]!)), "one finger drags the chart").toBeGreaterThan(1e-3);
      expect(dragged.mpp, "a drag doesn't zoom").toBeCloseTo(before.mpp, 6);
      await expect(page.locator('[data-e2e="map-waypoint"]'), "a drag is not a tap: no waypoint").toBeHidden();
      // Two fingers spreading from 60 px apart to 180: about three times closer.
      await touch(page, "down", 11, cx - 30, cy);
      await touch(page, "down", 12, cx + 30, cy);
      for (let i = 1; i <= 6; i++) {
        await touch(page, "move", 11, cx - 30 - i * 10, cy);
        await touch(page, "move", 12, cx + 30 + i * 10, cy);
      }
      await touch(page, "up", 12, cx + 90, cy);
      await touch(page, "up", 11, cx - 90, cy);
      const pinched = (await hook(page, (h) => h.view()))!;
      expect(dragged.mpp / pinched.mpp, "two fingers pinch to zoom").toBeGreaterThan(1.5);
      await expect(page.locator('[data-e2e="map-waypoint"]'), "a pinch is not a tap either").toBeHidden();
      const close = page.locator('[data-e2e="map-close"]');
      await expect(close, "a Close button on the map").toBeVisible();
      expect(await close.getAttribute("aria-label")).toBe("Close the map");
      await close.click();
      await expect(map, "the Close button closes the map").toBeHidden();
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(800);
      await player.lock();
      await openMap();
    }

    await zoomOut();
    await page.screenshot({ path: file("-globe") });
    if (fogged) await foggedName();
    else await hook(page, (h) => h.revealAll()); // nothing to lift on the hub

    // The explored chart: the globe, then back at the player and in to about the opening scale
    // (the closest zoom, then out two or three steps).
    await page.keyboard.press("KeyC");
    await settle(true);
    await page.screenshot({ path: file("-explored-globe") });
    for (let i = 0; i < 14; i++) await page.keyboard.press("Equal");
    for (let i = 0; i < (fogged ? 2 : 3); i++) await page.keyboard.press("Minus");
    await settle(true);
    await page.screenshot({ path: file("-explored") });
    await player.tap("KeyM");

    /** A name under the fog: its marker can't be hovered or clicked until the ground is seen. Ends with the fog lifted. */
    async function foggedName() {
    const target = await hook(page, (h, kinds) => h.markers().find((m) => kinds.includes(m.kind) && !m.shown) ?? null, FOGGED);
    expect(target, `a ${FOGGED.join("/")} marker still under the fog on ${body}`).not.toBeNull();
    const at = (await hook(page, (h, id) => h.centreOn(id), target!.id))!;
    expect(at).not.toBeNull();
    await page.mouse.move(at.x + 40, at.y + 40);
    await page.mouse.move(at.x, at.y, { steps: 4 });
    await expect(tip, "hovering fogged ground offers a waypoint").toContainText("click to set a waypoint");
    await expect(tip, "the name under the fog stays unknown on hover").not.toContainText(target!.label);
    await page.mouse.click(at.x, at.y);
    await expect(tip, "clicking fogged ground drops a plain waypoint").toContainText("Waypoint set");
    await expect(tip, "the name under the fog stays unknown on click").not.toContainText(target!.label);
    await page.mouse.click(at.x, at.y, { button: "right" });
    await expect(page.locator('[data-e2e="map-waypoint"]')).toBeHidden();

    // The whole body walked (the fog lifted): the same marker is now there to hover and click.
    await hook(page, (h) => h.revealAll());
    await expect.poll(() => hook(page, (h) => h.share())).toBe(1);
    expect(await hook(page, (h, id) => h.markers().find((m) => m.id === id)!.shown, target!.id), "seen ground shows its marker").toBe(true);
    await page.waitForTimeout(2700); // past the "Waypoint cleared" line
    await page.mouse.move(at.x + 40, at.y + 40);
    await page.mouse.move(at.x, at.y, { steps: 4 });
    await expect(tip, "seen ground names its marker on hover").toContainText(target!.label);
    await page.mouse.click(at.x, at.y);
    await expect(page.locator('[data-e2e="map-waypoint"]'), "clicking the marker sets the waypoint on it").toBeVisible();
    await page.mouse.click(at.x, at.y, { button: "right" });
    await page.mouse.move(at.x + 300, at.y + 200);
    }
  });
}
