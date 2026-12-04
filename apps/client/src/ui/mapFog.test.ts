import { describe, expect, it, vi } from "vitest";
import { BODIES, FACES, padDirs } from "@firstlight/shared";
import { decodeFog, encodeFog, FOG_KEEP_PLAYERS, FOG_REVEAL, fogCell, fogField, fogResolution, fogSeen, fogShare, FogStore, newFogMask, revealAround, sampleFog } from "./mapFog.ts";
import { offsetDir } from "./mapView.ts";

const R = BODIES.arcadia.radius;
const n = fogResolution("arcadia");
const pad = padDirs(BODIES.arcadia)[0]! as [number, number, number];

/** A stand-in for localStorage; `full` makes every write throw (the quota is used up). */
function memory() {
  const m = new Map<string, string>();
  const s = {
    m,
    full: false,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (s.full) throw new Error("QuotaExceededError");
      m.set(k, v);
    },
    removeItem: (k: string) => void m.delete(k),
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
  };
  return s;
}
/** Timers the test fires by hand. */
function clock() {
  const due: { fn: () => void; ms: number }[] = [];
  return { due, set: (fn: () => void, ms: number) => due[due.push({ fn, ms }) - 1]!, clear: (h: unknown) => void due.splice(due.indexOf(h as (typeof due)[number]), 1) };
}
const maskKeys = (s: ReturnType<typeof memory>) => [...s.m.keys()].filter((k) => k !== "fl.fog.players").sort();
const far = (east: number) => offsetDir(pad, east, 0, R);

describe("map fog", () => {
  it("has ~24 m cells on the planets, at most 64 per face edge, and none on Portus", () => {
    expect(fogResolution("portus")).toBe(0);
    expect(n).toBe(33);
    expect(fogResolution("meridian")).toBe(64);
    // The biggest mask is 3 KB of bits: about 4.1 KB as stored text.
    expect(encodeFog(newFogMask(64)).length).toBeLessThan(4200);
  });

  it("lifts a disc round the player and nothing beyond it", () => {
    const mask = newFogMask(n);
    expect(fogSeen(mask, pad)).toBe(false);
    const fresh = revealAround(mask, pad, FOG_REVEAL, R);
    expect(fresh).toBeGreaterThan(20);
    expect(fogSeen(mask, pad)).toBe(true);
    expect(fogSeen(mask, offsetDir(pad, 100, 0, R))).toBe(true);
    expect(fogSeen(mask, offsetDir(pad, 0, -110, R))).toBe(true);
    expect(fogSeen(mask, offsetDir(pad, 200, 0, R))).toBe(false);
    expect(fogSeen(mask, [-pad[0], -pad[1], -pad[2]])).toBe(false);
    // About the disc's share of the sphere (cells are counted whole).
    const disc = (Math.PI * FOG_REVEAL ** 2) / (4 * Math.PI * R * R);
    expect(fogShare(mask)).toBeGreaterThan(disc * 0.6);
    expect(fogShare(mask)).toBeLessThan(disc * 1.6);
    // Standing still reveals nothing new.
    expect(revealAround(mask, pad, FOG_REVEAL, R)).toBe(0);
  });

  it("always lifts the cell you stand in, however small the reach", () => {
    const mask = newFogMask(n);
    expect(revealAround(mask, pad, 0.5, R)).toBe(1);
    expect(fogSeen(mask, pad)).toBe(true);
  });

  it("survives the trip through storage text, and refuses damaged or mismatched text", () => {
    const mask = newFogMask(n);
    revealAround(mask, pad, FOG_REVEAL, R);
    const back = decodeFog(encodeFog(mask), n)!;
    expect([...back.bits]).toEqual([...mask.bits]);
    expect(decodeFog(encodeFog(mask), n + 1)).toBeNull();
    expect(decodeFog("33:not base64!", n)).toBeNull();
    expect(decodeFog(`${n}:AAAA`, n)).toBeNull();
    expect(decodeFog(null, n)).toBeNull();
  });

  it("blends the veil's edge between cells and across a cube-face seam", () => {
    const mask = newFogMask(8);
    // Everything on face 0 seen, nothing else.
    for (let k = 0; k < 64; k++) mask.bits[k >> 3]! |= 1 << (k & 7);
    const field = fogField(mask);
    expect(sampleFog(field, 0, 0, 0)).toBe(1);
    expect(sampleFog(field, 1, 0, 0)).toBe(0);
    // On the shared edge the two faces agree (half seen), from either side.
    const b0 = FACES[0]!, b4 = FACES[4]!;
    // Face 0's +v edge is face 4's +u edge (x = z): the same point in both faces' coordinates.
    const p = [b0.n[0] + b0.tv[0], b0.n[1] + 0.3 * b0.tu[1] + b0.tv[1], b0.n[2] + b0.tv[2]];
    expect(fogCell(8, p[0]! * 1.001, p[1]!, p[2]!)).toBeLessThan(64);
    const onZero = sampleFog(field, 0, 0.3, 1), onFour = sampleFog(field, 4, 1, 0.3);
    expect(onZero).toBeCloseTo(0.5, 5);
    expect(onFour).toBeCloseTo(0.5, 5);
    expect(b4.n[2]).toBe(1);
    // Half a cell inside the seen face it is fully clear; half a cell outside, fully veiled.
    expect(sampleFog(field, 0, 0.3, 1 - 1 / 8)).toBe(1);
    expect(sampleFog(field, 4, 1 - 1 / 8, 0.3)).toBe(0);
  });

  it("keeps each player's fog apart, saves it, and forgets the oldest players", () => {
    const store = memory();
    const fog = new FogStore(store, 0);
    fog.setPlayer("ann");
    expect(fog.seen("portus", [0, 1, 0])).toBe(true); // no fog in the hub
    expect(fog.share("portus")).toBe(1);
    const changes: string[] = [];
    fog.onChange((body) => changes.push(body));
    expect(fog.reveal("arcadia", [pad[0] * 500, pad[1] * 500, pad[2] * 500])).toBe(true);
    expect(fog.reveal("arcadia", pad)).toBe(false);
    expect(changes).toEqual(["arcadia"]);
    expect(store.m.has("fl.fog.ann.arcadia")).toBe(true);
    const share = fog.share("arcadia");
    fog.setPlayer("bob");
    expect(fog.seen("arcadia", pad)).toBe(false);
    fog.setPlayer("ann");
    expect(fog.seen("arcadia", pad)).toBe(true);
    // A fresh store (the next visit) reads the same mask back.
    const again = new FogStore(store, 0);
    again.setPlayer("ann");
    expect(again.share("arcadia")).toBe(share);
    for (let i = 0; i < FOG_KEEP_PLAYERS; i++) again.setPlayer(`guest${i}`);
    expect(store.m.has("fl.fog.ann.arcadia")).toBe(false);
    expect(JSON.parse(store.m.get("fl.fog.players")!)).toHaveLength(FOG_KEEP_PLAYERS);
  });

  it("lifts everything for a body on request", () => {
    const fog = new FogStore(memory(), 0);
    fog.revealAll("hollowmere");
    expect(fog.share("hollowmere")).toBe(1);
    expect(fog.share("arcadia")).toBe(0);
  });

  it("saves the last cells before standing still, and whatever is unsaved when asked", () => {
    const store = memory(), timers = clock();
    const fog = new FogStore(store, 4000, timers);
    fog.setPlayer("ann", 0);
    fog.flush(1000);
    fog.reveal("arcadia", pad, FOG_REVEAL, 1500); // inside the four seconds since the last save
    expect(store.m.has("fl.fog.ann.arcadia")).toBe(false);
    expect(timers.due.map((t) => t.ms)).toEqual([3500]);
    fog.reveal("arcadia", far(300), FOG_REVEAL, 2000);
    expect(timers.due).toHaveLength(1); // one trailing save, not one per step
    timers.due.shift()!.fn(); // stood still: the timer saves
    const again = new FogStore(store, 0);
    again.setPlayer("ann");
    expect(again.seen("arcadia", far(300))).toBe(true);
    // An explicit flush (travel, the page going away) saves at once and drops the timer.
    fog.reveal("arcadia", far(-300), FOG_REVEAL, Date.now());
    fog.flush();
    expect(timers.due).toHaveLength(0);
    expect(decodeFog(store.m.get("fl.fog.ann.arcadia"), n)!.bits).toEqual(fog.get("arcadia")!.bits);
  });

  it("keeps a mask it couldn't write and writes it on a later flush", () => {
    const store = memory();
    const fog = new FogStore(store, 0);
    fog.setPlayer("ann");
    store.full = true;
    expect(fog.reveal("arcadia", pad)).toBe(true); // the fog still works for this visit
    expect(fog.seen("arcadia", pad)).toBe(true);
    fog.flush();
    expect(store.m.has("fl.fog.ann.arcadia")).toBe(false);
    store.full = false;
    fog.flush();
    expect(decodeFog(store.m.get("fl.fog.ann.arcadia"), n)!.bits).toEqual(fog.get("arcadia")!.bits);
  });

  it("stays within four players' masks: offline play, a damaged index, a tab that outlived its eviction", () => {
    const store = memory();
    // Playing before any id is set ("local", as offline) counts as a player.
    const offline = new FogStore(store, 0);
    offline.reveal("arcadia", pad);
    expect(JSON.parse(store.m.get("fl.fog.players")!)).toEqual(["local"]);
    const walk = (id: string) => {
      const f = new FogStore(store, 0);
      f.setPlayer(id);
      f.reveal("arcadia", pad);
      return f;
    };
    const tabs = ["a", "b", "c", "d"].map(walk);
    expect(maskKeys(store)).toEqual(["a", "b", "c", "d"].map((p) => `fl.fog.${p}.arcadia`)); // "local" went
    // The index is damaged: the next player still ends with four players' masks, not five and counting.
    for (const bad of ["{not json", "\"a string\"", "[1, 2]"]) {
      store.m.set("fl.fog.players", bad);
      walk("e");
      expect(maskKeys(store)).toHaveLength(FOG_KEEP_PLAYERS);
      expect(maskKeys(store)).toContain("fl.fog.e.arcadia");
      expect(JSON.parse(store.m.get("fl.fog.players")!)).toHaveLength(FOG_KEEP_PLAYERS);
      expect(JSON.parse(store.m.get("fl.fog.players")!).slice(-1)).toEqual(["e"]);
    }
    // Four more players come and go; tab "a" is still open and walks on: it comes back into the
    // index (newest) and the oldest goes, so its key is never an unlisted fifth.
    for (const id of ["f", "g", "h", "i"]) walk(id);
    expect(maskKeys(store)).not.toContain("fl.fog.a.arcadia");
    tabs[0]!.reveal("arcadia", far(400));
    expect(maskKeys(store)).toEqual(["a", "g", "h", "i"].map((p) => `fl.fog.${p}.arcadia`));
    expect(JSON.parse(store.m.get("fl.fog.players")!)).toEqual(["g", "h", "i", "a"]);
    // A mask whose player nobody lists (left by an older build or a crash) goes at the next change of player.
    store.m.set("fl.fog.ghost.meridian", "64:AAAA");
    walk("j");
    expect(maskKeys(store)).toEqual(["a", "h", "i", "j"].map((p) => `fl.fog.${p}.arcadia`));
  });

  it("carries a guest's fog into the account they saved into, and keeps other players apart", () => {
    const store = memory();
    const fog = new FogStore(store, 0);
    fog.setPlayer("guest-1", 0);
    fog.reveal("arcadia", pad);
    fog.reveal("hollowmere", [0, 0, 1]);
    // The account already has some fog of its own from another visit.
    const other = new FogStore(store, 0);
    other.setPlayer("acct", 0);
    other.reveal("arcadia", far(600));
    fog.setPlayer("guest-1", 0);
    const guestShare = fog.share("arcadia");
    // Saved: the room closes MERGED and the same browser rejoins as the account.
    fog.expectMerge(1000);
    fog.setPlayer("acct", 5000);
    expect(fog.seen("arcadia", pad)).toBe(true);
    expect(fog.seen("arcadia", far(600))).toBe(true);
    expect(fog.seen("hollowmere", [0, 0, 1])).toBe(true);
    expect(fog.share("arcadia")).toBeGreaterThan(guestShare);
    expect(maskKeys(store)).toEqual(["fl.fog.acct.arcadia", "fl.fog.acct.hollowmere"]); // the guest's keys are retired
    expect(JSON.parse(store.m.get("fl.fog.players")!)).toEqual(["acct"]);
    // An ordinary change of player (logging out, another account) takes nothing with it.
    fog.setPlayer("zed", 6000);
    expect(fog.seen("arcadia", pad)).toBe(false);
    expect(fog.share("arcadia")).toBe(0);
    // A merge expected but too long ago is not one either.
    fog.setPlayer("guest-2", 7000);
    fog.reveal("arcadia", pad);
    fog.expectMerge(7000);
    fog.setPlayer("late", 7000 + 10 * 60_000);
    expect(fog.seen("arcadia", pad)).toBe(false);
    expect(maskKeys(store)).toContain("fl.fog.guest-2.arcadia");
  });

  it("keeps the charted share in step without recounting the mask", () => {
    const fog = new FogStore(memory(), 0);
    fog.setPlayer("ann");
    expect(fog.share("arcadia")).toBe(0);
    fog.reveal("arcadia", pad);
    fog.reveal("arcadia", far(90)); // overlapping discs: shared cells count once
    fog.reveal("arcadia", far(400));
    expect(fog.share("arcadia")).toBe(fogShare(fog.get("arcadia")!));
    const count = vi.fn(() => fogShare(fog.get("arcadia")!));
    expect(fog.share("arcadia")).toBe(count());
    // Loaded from storage, the count is the stored mask's.
    const mask = newFogMask(n);
    revealAround(mask, pad, FOG_REVEAL, R);
    const store = memory();
    store.m.set("fl.fog.bob.arcadia", encodeFog(mask));
    const bob = new FogStore(store, 0);
    bob.setPlayer("bob");
    expect(bob.share("arcadia")).toBe(fogShare(mask));
    bob.revealAll("arcadia");
    expect(bob.share("arcadia")).toBe(1);
  });
});
