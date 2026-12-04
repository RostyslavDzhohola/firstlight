import { describe, expect, it } from "vitest";
import { BODIES, FACES, padDirs } from "@firstlight/shared";
import { decodeFog, encodeFog, FOG_KEEP_PLAYERS, FOG_REVEAL, fogCell, fogField, fogResolution, fogSeen, fogShare, FogStore, newFogMask, revealAround, sampleFog } from "./mapFog.ts";
import { offsetDir } from "./mapView.ts";

const R = BODIES.arcadia.radius;
const n = fogResolution("arcadia");
const pad = padDirs(BODIES.arcadia)[0]! as [number, number, number];

function memory() {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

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
});
