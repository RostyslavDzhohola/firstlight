import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ECO, ECO_SPECIES } from "@firstlight/shared/content/ecology";
import { NF, NPC_ANIM } from "@firstlight/shared/content/npcs";
import { hash01 } from "@firstlight/shared/rng";
import { dealDamage } from "../src/world/combat.ts";
import { carryingCapacity, Ecology, migrationRoutes, newCell, stepCells, type EcoCell } from "../src/world/npc/ecology.ts";
import { MODE, type Npc } from "../src/world/npc/npc.ts";
import { startHunts } from "../src/world/npc/brain.ts";
import { NPC_TUNING, resetTuning } from "../src/world/npc/index.ts";
import { MemoryCopyStateStore, copyStateStore } from "../src/world/copyState.ts";
import { canSee, chest } from "../src/world/npc/attacks.ts";
import { dist } from "../src/world/npc/vec.ts";
import { fakeWorld } from "./npcWorld.ts";

const PLANETS = ["arcadia", "hollowmere", "meridian"] as const;
const store = copyStateStore.current;

beforeEach(() => {
  resetTuning();
  NPC_TUNING.bosses = false;
  copyStateStore.current = new MemoryCopyStateStore();
});
afterEach(() => {
  vi.restoreAllMocks();
  resetTuning();
  copyStateStore.current = store;
});

function inBounds(c: EcoCell): boolean {
  return c.forage >= 0 && c.forage <= 1 && ECO_SPECIES.every((s) => {
    const k = carryingCapacity(c, s);
    return c.population[s] >= ECO.floor * k - 1e-8 && c.population[s] <= ECO.ceiling * k + 1e-8;
  });
}

describe("regional wildlife model", () => {
  it.each(PLANETS)("settles on %s for 2 simulated hours with and without repeated heavy hunting", (body) => {
    const world = fakeWorld(body);
    const quiet = world.sys.eco!;
    const hunted = new Ecology(body, world.sys.points);
    const field = [...hunted.groups.values()].find((g) => g.species === "woolback")!.cell;
    const checkpoints: number[] = [];
    let harvested = 0;
    for (let t = 0; t < 2 * 3600; t += ECO.stepSeconds) {
      const c = hunted.cells[field]!;
      c.players = 10;
      if (t >= 900 && t < 6300 && hash01(12492, t) < 0.45) {
        const take = Math.min(Math.floor(c.population.woolback), 2);
        harvested += take;
        c.population.woolback -= take;
      }
      stepCells(quiet.cells, quiet.routes, ECO.stepSeconds);
      stepCells(hunted.cells, hunted.routes, ECO.stepSeconds);
      if (t % 600 === 0) {
        expect(quiet.cells.every(inBounds)).toBe(true);
        expect(hunted.cells.every(inBounds)).toBe(true);
      }
      if (t % 1800 === 0) checkpoints.push(quiet.cells[field]!.population.woolback);
    }
    expect(harvested).toBeGreaterThan(200);
    expect(Math.abs(checkpoints[2]! - checkpoints[3]!)).toBeLessThan(0.1);
    expect(hunted.cells[field]!.population.woolback).toBeGreaterThan(0.45 * carryingCapacity(hunted.cells[field]!, "woolback"));
    world.sys.dispose();
  }, 60_000);

  it("migration conserves stock and can only come from neighbours, and a wiped island recovers gradually", () => {
    const k = { woolback: 12, hopbit: 0, dusk_wolf: 0 };
    // Each comparison gets the same local growth. Only one pair has a migration edge.
    const cells = [newCell(k), newCell(k), newCell(k)];
    cells[0]!.population.woolback = 4;
    for (const c of cells) c.forage = 0;
    const isolated = structuredClone(cells);
    stepCells(cells, migrationRoutes(cells, [[1], [0], []]), ECO.stepSeconds);
    stepCells(isolated, [], ECO.stepSeconds);
    expect(cells[0]!.population.woolback).toBeGreaterThan(isolated[0]!.population.woolback);
    expect(cells[0]!.arrivals.woolback).toBeGreaterThan(isolated[0]!.arrivals.woolback);
    expect(cells[1]!.population.woolback).toBeLessThan(isolated[1]!.population.woolback);
    expect(cells[2]).toEqual(isolated[2]);
    expect(cells[0]!.population.woolback + cells[1]!.population.woolback)
      .toBeCloseTo(isolated[0]!.population.woolback + isolated[1]!.population.woolback, 9);
    const island = newCell(k);
    island.population.woolback = 0;
    stepCells([island], [], ECO.stepSeconds);
    expect(island.population.woolback).toBeGreaterThan(0);
    expect(island.population.woolback).toBeLessThan(k.woolback * ECO.floor);
    for (let t = 0; t < 120; t += ECO.stepSeconds) stepCells([island], [], ECO.stepSeconds);
    expect(island.population.woolback).toBeGreaterThan(k.woolback * ECO.floor);
  });

  it("forage slows herd recovery, and the local herd returns faster when its wolves have been removed", () => {
    const k = { woolback: 12, hopbit: 4, dusk_wolf: 15 };
    const a = newCell(k), b = newCell(k), c = newCell(k);
    a.population.woolback = b.population.woolback = c.population.woolback = 3;
    b.forage = 0.05;
    c.population.dusk_wolf = 0;
    for (let t = 0; t < 90; t += ECO.stepSeconds) stepCells([a, b, c], [], ECO.stepSeconds);
    expect(b.population.woolback).toBeLessThan(a.population.woolback);
    expect(c.population.woolback).toBeGreaterThan(a.population.woolback);
  });
});

const alive = (members: (Npc | null)[]): Npc[] => members.filter((n): n is Npc => !!n && !n.dead);

function observation() {
  const world = fakeWorld("arcadia");
  const eco = world.sys.eco!;
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  const herd = world.sys.groups[66]!;
  const den = world.sys.groups.find((g) => eco.groups.get(g.point.id)?.species === "dusk_wolf" &&
    dist(g.point.pos, herd.point.pos) < ECO.huntRadius &&
    canSee(world.sys, chest(g.point.pos, 1.2), chest(herd.point.pos, 1.2)))!;
  expect(den).toBeDefined();
  const at = herd.point.pos.map((v, i) => v + herd.point.t2[i]! * 100) as [number, number, number];
  const observer = world.addPlayer("observer", at);
  observer.protectedUntil = world.clock.t + 90_000;
  for (let i = 0; i < 50; i++) world.step(50);
  const wolves = alive(den.members), prey = alive(herd.members);
  expect(wolves.length).toBeGreaterThan(1);
  expect(prey.length).toBeGreaterThan(1);
  startHunts(world.sys, world.clock.t, 0.5, () => 0);
  expect(wolves.some((n) => n.hunt && prey.some((p) => p.id === n.hunt!.prey))).toBe(true);
  return { world, herd, wolves, prey, observer, eco };
}

describe("wildlife in the world", () => {
  it("a wiped herd returns on new population credit, even with a high legacy respawn multiplier", () => {
    const w = fakeWorld("arcadia", { immortal: true });
    const eco = w.sys.eco!;
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const g = w.sys.groups[66]!;
    const chain = eco.groups.get(g.point.id)!;
    expect(chain.species).toBe("woolback");
    const near = g.point.pos.map((v, i) => v + g.point.t1[i]! * 110) as [number, number, number];
    const player = w.addPlayer("observer", near);
    for (let i = 0; i < 30; i++) w.step(50);
    const existing = alive(g.members);
    expect(existing.length).toBe(eco.want(chain));
    expect(existing.length).toBeGreaterThan(2);
    const cell = eco.cells[chain.cell]!;
    const before = cell.population.woolback;
    cell.arrivals.woolback = 0;
    NPC_TUNING.respawnScale = 1000;
    for (const m of existing) dealDamage(w.world.host, player, m, 9999, false);
    expect(cell.population.woolback).toBeCloseTo(before - existing.length);
    expect(alive(g.members)).toHaveLength(0);
    expect(g.respawnLeft).toBe(0);
    for (let i = 0; i < 360 && !alive(g.members).length; i++) w.step(50);
    const returned = alive(g.members);
    expect(returned.length).toBeGreaterThan(0);
    expect(eco.counts.arrivals).toBeGreaterThan(0);
    for (const n of returned) {
      expect(dist(n.pos, n.home)).toBeGreaterThan(25);
      expect(n.state.flags & NF.SPAWNING).toBe(0);
      expect(n.mode).toBe(MODE.WANDER);
    }
    w.sys.dispose();
  });

  it("a naturally placed pack catches Woolbacks, leaves a short-lived carcass, and awards no XP", () => {
    const { world: w, herd, prey, observer, eco } = observation();
    const cell = eco.cells[eco.groups.get(herd.point.id)!.cell]!;
    let before = 0, killed: Npc | undefined;
    const xp = observer.char.xp;
    for (let i = 0; i < 500 && !killed; i++) {
      before = cell.population.woolback;
      w.step(50);
      killed = prey.find((n) => n.dead);
    }
    expect(killed?.state.anim).toBe(NPC_ANIM.CARCASS);
    expect(killed!.removeAt - w.clock.t).toBe(ECO.carcassMs);
    expect(eco.counts.predatorKills).toBeGreaterThan(0);
    expect(cell.population.woolback).toBeLessThan(before - 0.5);
    expect(observer.char.xp).toBe(xp);
    for (let i = 0; i <= ECO.carcassMs / 50; i++) w.step(50);
    expect(w.npcs.has(killed!.id)).toBe(false);
    w.sys.dispose();
  });

  it("wolves abandon a hunt when a player damages them", () => {
    const { world, wolves, observer } = observation();
    const hunter = wolves.find((n) => n.hunt)!;
    observer.protectedUntil = 0;
    dealDamage(world.world.host, observer, hunter, 1, false);
    expect(hunter.hunt).toBeNull();
    expect(hunter.target).toBe(observer);
    world.sys.dispose();
  });

  it("persists the ledger and empty slots on room disposal and keeps the next copy independent", () => {
    const a = fakeWorld("arcadia", { copyKey: "arcadia:0" });
    const eco = a.sys.eco!;
    const group = a.sys.groups[66]!;
    const cell = eco.cells[eco.groups.get(group.point.id)!.cell]!;
    cell.population.woolback = 0;
    cell.forage = 0.4;
    group.dead.fill(true);
    const saved = eco.snapshot();
    a.sys.dispose();
    const other = fakeWorld("arcadia", { copyKey: "arcadia:1" });
    expect(other.sys.eco!.snapshot()).not.toEqual(saved);
    const restored = fakeWorld("arcadia", { copyKey: "arcadia:0" });
    expect(restored.sys.eco!.snapshot()).toEqual(saved);
    expect(restored.sys.groups[group.point.id]!.dead.every(Boolean)).toBe(true);
    restored.sys.dispose();
    const reopened = fakeWorld("arcadia", { copyKey: "arcadia:0", start: a.clock.t + 3600_000 });
    expect(reopened.sys.eco!.cells[eco.groups.get(group.point.id)!.cell]!.population.woolback).toBeGreaterThan(0);
    other.sys.dispose();
    reopened.sys.dispose();
  });

  it("upgrades old ecology snapshots and keeps authored packs and lifeless bodies outside the model", () => {
    const w = fakeWorld("arcadia");
    const eco = w.sys.eco!;
    const legacy = eco.cells.flatMap(() => [0, 0, 0.45]);
    eco.restore(legacy, 0);
    expect(eco.cells.every((c) => c.forage === 0.45 && c.population.woolback === 0 && c.population.dusk_wolf === 0)).toBe(true);
    expect(eco.cells.some((c) => c.population.hopbit > 0)).toBe(true);
    for (const p of w.sys.points.filter((p) => p.fixed || p.kind !== "pack" || p.members.some((m) => m.golden))) {
      expect(eco.groups.has(p.id)).toBe(false);
    }
    for (const body of ["lumen", "portus", "scoria"] as const) expect(fakeWorld(body).sys.eco).toBeNull();
    w.sys.dispose();
  });
});
