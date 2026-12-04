import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BODIES, createTerrain, padDirs } from "@firstlight/shared";
import { CLOSE } from "@firstlight/shared/net/social";
import { wildSitePlacements } from "@firstlight/shared/planet/wildSites";

// config.ts reads the URL at import time; the map client hangs its test hook on window.
vi.stubGlobal("location", { search: "", hostname: "localhost" });
vi.stubGlobal("window", {});
vi.mock("../ui/minimap.ts", () => ({ Minimap: class { update() {} dispose() {} } }));
vi.mock("../world/WaypointBeacon.ts", () => ({ WaypointBeacon: class { set() {} update() {} dispose() {} } }));

const body = "arcadia";
const def = BODIES[body];
const terrain = createTerrain(body);
const pads = padDirs(def);
const sites = wildSitePlacements(terrain);

async function rig(userId = "guest-1") {
  const { createMapClient } = await import("./MapClient.ts");
  const { mapAtlas } = await import("../ui/mapAtlas.ts");
  const { mapFog } = await import("../ui/mapFog.ts");
  const order: string[] = [];
  vi.spyOn(mapAtlas, "bake").mockImplementation(() => {});
  vi.spyOn(mapAtlas, "fog").mockImplementation(() => void order.push("fog"));
  vi.spyOn(mapAtlas, "clearFog").mockImplementation(() => void order.push("clearFog"));
  const reveal = vi.spyOn(mapFog, "reveal");
  const expectMerge = vi.spyOn(mapFog, "expectMerge");
  const leave: ((code: number) => void)[] = [];
  const at = pads[0]!;
  const pos = { x: at[0] * def.radius, y: at[1] * def.radius, z: at[2] * def.radius, length: () => def.radius };
  const players = new Map([["s1", { userId }]]);
  const game = {
    bodyId: body,
    player: { pos },
    planet: { terrain, body: def },
    ctx: { scene: {}, camera: { position: pos } },
    hud: { minimapSlot: {}, you: null as null | { pads: number[]; sites: string[] }, toast: () => {} },
    net: { room: { sessionId: "s1", state: { players }, onLeave: (cb: (code: number) => void) => void leave.push(cb) } },
  };
  const client = createMapClient(game as never)!;
  return { client, game, players, order, reveal, expectMerge, leave, mapFog };
}

describe("map client fog", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.restoreAllMocks());

  it("sends the player's fog on the first frame, after telling the worker to forget the last player's", async () => {
    const r = await rig();
    r.client.update(0.016, 0);
    expect(r.order).toEqual(["clearFog", "fog", "fog"]); // forgotten, the stored mask, then the disc round you
    expect(r.mapFog.seen(body, pads[0]!)).toBe(true);
    // Another player on this browser: forgotten again before anything of theirs is drawn.
    r.order.length = 0;
    r.players.set("s1", { userId: "acct-9" });
    r.client.update(0.016, 400);
    expect(r.order.slice(0, 2)).toEqual(["clearFog", "fog"]);
  });

  it("waits for our own player to replicate rather than charting under the wrong id", async () => {
    const r = await rig("");
    r.client.update(0.016, 0);
    expect(r.order).toEqual([]);
    expect(r.reveal).not.toHaveBeenCalled();
  });

  it("lifts each known pad and found site once, not on every server update", async () => {
    const r = await rig();
    const known = [0, 1, 2].filter((i) => pads[i]);
    const found = sites.slice(0, 2).map((s) => s.site.id);
    const tick = (t: number, padsNow = known, sitesNow = found) => {
      r.game.hud.you = { pads: [...padsNow], sites: [...sitesNow] }; // a new object every update, as the HUD gets it
      r.client.update(0.016, t);
    };
    tick(0);
    const first = r.reveal.mock.calls.length;
    expect(first).toBe(1 + known.length + found.length); // where you stand, the pads, the sites
    for (let i = 1; i <= 20; i++) tick(i * 400);
    expect(r.reveal.mock.calls.length).toBe(first); // standing still through twenty updates
    // A pad discovered and a site found later are lifted then, once.
    const morePads = pads[3] ? [...known, 3] : known;
    const moreSites = sites[2] ? [...found, sites[2].site.id] : found;
    tick(9000, morePads, moreSites);
    tick(9400, morePads, moreSites);
    expect(r.reveal.mock.calls.length).toBe(first + (morePads.length - known.length) + (moreSites.length - found.length));
    if (pads[3]) expect(r.mapFog.seen(body, pads[3])).toBe(true);
  });

  it("expects a merge only when the room closes because the guest was saved", async () => {
    const r = await rig();
    expect(r.leave).toHaveLength(1);
    for (const code of [1000, CLOSE.ELSEWHERE, CLOSE.LOGGED_OUT, CLOSE.KICKED]) r.leave[0]!(code);
    expect(r.expectMerge).not.toHaveBeenCalled();
    r.leave[0]!(CLOSE.MERGED);
    expect(r.expectMerge).toHaveBeenCalledOnce();
  });
});
