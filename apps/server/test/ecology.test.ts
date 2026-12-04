import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ECO, ECO_SPECIES } from "@firstlight/shared/content/ecology";
import { NF, NPC_ANIM, NPC_RULES } from "@firstlight/shared/content/npcs";
import { killXp } from "@firstlight/shared/content/progression";
import { hash01 } from "@firstlight/shared/rng";
import { dealDamage } from "../src/world/combat.ts";
import { Ecology, migrationRoutes, newCell, stepCells } from "../src/world/npc/ecology.ts";
import { MODE, type Npc } from "../src/world/npc/npc.ts";
import { startHunts } from "../src/world/npc/brain.ts";
import { NPC_TUNING, resetTuning } from "../src/world/npc/index.ts";
import { NPC_COPY_SYSTEM, spawnKey, type NpcCopyState } from "../src/world/npc/persist.ts";
import { MemoryCopyStateStore, copyStateStore } from "../src/world/copyState.ts";
import { canSee, chest } from "../src/world/npc/attacks.ts";
import { dist } from "../src/world/npc/vec.ts";
import { fakeWorld, type FakeWorld } from "./npcWorld.ts";

const PLANETS = ["arcadia", "hollowmere", "meridian"] as const;
const store = copyStateStore.current;

beforeEach(() => {
  resetTuning();
  NPC_TUNING.bosses = false;
  copyStateStore.current = new MemoryCopyStateStore();
  vi.spyOn(Math, "random").mockReturnValue(0.5);
});
afterEach(() => {
  vi.restoreAllMocks();
  resetTuning();
  copyStateStore.current = store;
});

describe("regional wildlife model", () => {
  it.each(PLANETS)("depletes a hunted field and recovers within 90 minutes on %s", (body) => {
    const w = fakeWorld(body);
    const quiet = w.sys.eco!;
    const hunted = new Ecology(body, w.sys.points);
    const field = [...hunted.groups.values()].find((g) => g.species === "woolback")!.cell;
    const stock = hunted.cells[field]!;
    const control = quiet.cells[field]!;
    stock.players = control.players = 10;
    for (let t = 0; t < 3_600; t += ECO.stepSeconds) {
      if (hash01(12492, t) < 0.45) stock.population.woolback -= Math.min(Math.floor(stock.population.woolback), 2);
      stepCells(quiet.cells, quiet.routes, ECO.stepSeconds);
      stepCells(hunted.cells, hunted.routes, ECO.stepSeconds);
    }
    expect(stock.population.woolback).toBeLessThan(0.55 * control.population.woolback);
    expect(stock.population.dusk_wolf).toBeLessThanOrEqual(control.population.dusk_wolf + 0.01);
    expect(stock.population.woolback).toBeGreaterThan(0);
    const depleted = stock.population.woolback;
    hunted.advance(180);
    expect(stock.population.woolback).toBeLessThan(0.75 * control.population.woolback);
    hunted.advance(87 * 60);
    quiet.advance(90 * 60);
    expect(stock.population.woolback).toBeGreaterThan(depleted + 1);
    expect(stock.population.woolback).toBeGreaterThan(0.8 * control.population.woolback);
    expect(hunted.cells.every((c) => c.forage >= 0 && c.forage <= 1 && ECO_SPECIES.every((s) =>
      c.population[s] >= 0 && c.population[s] <= 1.5 * c.capacity[s]))).toBe(true);
    w.sys.dispose();
  }, 45_000);

  it("moves finite stock along regional edges and restores an isolated grazer floor gradually", () => {
    const k = { woolback: 12, hopbit: 0, dusk_wolf: 0 };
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
    expect(island.population.woolback).toBeLessThan(1);
    for (let t = 0; t < 600; t += ECO.stepSeconds) stepCells([island], [], ECO.stepSeconds);
    expect(island.population.woolback).toBeGreaterThan(k.woolback * ECO.floor);
  });

  it("starves or moves wolves with zero prey and never breeds them there", () => {
    const barren = newCell({ woolback: 0, hopbit: 0, dusk_wolf: 4 });
    const meadow = newCell({ woolback: 12, hopbit: 0, dusk_wolf: 4 });
    barren.population.dusk_wolf = 0.5;
    barren.live.dusk_wolf = 2;
    meadow.population.dusk_wolf = 0;
    const cells = [barren, meadow];
    const routes = migrationRoutes(cells, [[1], [0]]);
    stepCells(cells, routes, ECO.stepSeconds);
    expect(barren.population.dusk_wolf).toBeLessThan(0.5);
    expect(barren.arrivals.dusk_wolf).toBe(0);
    expect(meadow.arrivals.dusk_wolf).toBeGreaterThan(0);
  });

  it("lets surplus decline gradually when a crowd leaves", () => {
    const c = newCell({ woolback: 10, hopbit: 0, dusk_wolf: 0 });
    c.population.woolback = 13;
    stepCells([c], [], ECO.stepSeconds);
    expect(c.population.woolback).toBeGreaterThan(12.9);
    expect(c.population.woolback).toBeLessThan(13);
  });

  it("bounds catch-up and handles a live time jump in one step", () => {
    const w = fakeWorld("arcadia");
    const a = w.sys.eco!;
    const b = new Ecology("arcadia", w.sys.points);
    const prepare = vi.fn();
    a.tick(7 * 24 * 3600, prepare);
    b.tick(ECO.stepSeconds, () => {});
    expect(a.snapshot()).toEqual(b.snapshot());
    expect(prepare).toHaveBeenCalledTimes(1);
    a.advance(7 * 24 * 3600);
    b.advance(ECO.awayLimitSeconds);
    expect(a.snapshot()).toEqual(b.snapshot());
    w.sys.dispose();
  });
});

type Group = FakeWorld["sys"]["groups"][number];
const alive = (g: Group): Npc[] => g.members.filter((n): n is Npc => !!n && !n.dead);

function suitableHerd(w: FakeWorld, wolfFree = false): Group {
  const eco = w.sys.eco!;
  return w.sys.groups.filter((g) => {
    const chain = eco.groups.get(g.point.id);
    return chain?.species === "woolback" && (!wolfFree || eco.cells[chain.cell]!.capacity.dusk_wolf === 0);
  }).sort((a, b) => b.members.length - a.members.length)[0]!;
}

function around(w: FakeWorld, g: Group, a: number, b: number): [number, number, number] {
  return w.world.snapToGround(g.point.pos.map((v, i) => v + a * g.point.t1[i]! + b * g.point.t2[i]!));
}

function runUntil(w: FakeWorld, ms: number, condition: () => boolean, dt = 50) {
  for (let t = 0; t < ms && !condition(); t += dt) w.step(dt);
}

function observeOutside(w: FakeWorld, herd: Group, other = herd) {
  const at = [[165, 0], [0, 165], [-165, 0], [0, -165], [116, 116], [-116, -116], [116, -116], [-116, 116]]
    .map(([a, b]) => around(w, herd, a!, b!)).find((pos) =>
      [herd, other].every((g) => dist(pos, g.point.pos) > 157 && dist(pos, g.point.pos) < NPC_TUNING.activateRadius));
  expect(at).toBeDefined();
  const player = w.addPlayer("observer", at!, 4);
  player.protectedUntil = w.clock.t + 900_000;
  return player;
}

function observation() {
  const w = fakeWorld("arcadia");
  const eco = w.sys.eco!;
  const herd = suitableHerd(w);
  const den = w.sys.groups.find((g) => eco.groups.get(g.point.id)?.species === "dusk_wolf" &&
    dist(g.point.pos, herd.point.pos) < ECO.huntRadius &&
    canSee(w.sys, chest(g.point.pos, 1.2), chest(herd.point.pos, 1.2)))!;
  expect(den).toBeDefined();
  const observer = observeOutside(w, herd, den);
  runUntil(w, 5000, () => alive(herd).some((n) => n.mode === MODE.IDLE) && alive(den).some((n) => n.mode === MODE.IDLE));
  const wolves = alive(den), prey = alive(herd);
  expect(wolves.length).toBeGreaterThan(1);
  expect(prey.length).toBeGreaterThan(1);
  startHunts(w.sys, w.clock.t, 0.5, () => 0);
  expect(wolves.some((n) => n.hunt && prey.some((p) => p.id === n.hunt!.prey))).toBe(true);
  return { w, herd, den, wolves, prey, observer, eco };
}

describe("wildlife in the world", () => {
  it("admits new arrivals through a crowd surrounding a wiped herd", () => {
    const w = fakeWorld("arcadia", { immortal: true });
    const eco = w.sys.eco!;
    const g = suitableHerd(w);
    const chain = eco.groups.get(g.point.id)!;
    const watcher = observeOutside(w, g);
    runUntil(w, 4000, () => alive(g).length === eco.want(chain) && alive(g).every((n) => n.mode !== MODE.SPAWN));
    const existing = alive(g);
    expect(existing.length).toBeGreaterThan(2);
    w.players.delete(watcher.id);
    const crowd = Array.from({ length: 8 }, (_, i) => {
      const angle = i * Math.PI / 4;
      const p = w.addPlayer(`hunter${i}`, around(w, g, 50 * Math.cos(angle), 50 * Math.sin(angle)));
      p.protectedUntil = w.clock.t + 900_000;
      return p;
    });
    const cell = eco.cells[chain.cell]!;
    const before = cell.population.woolback;
    cell.arrivals.woolback = 0;
    NPC_TUNING.respawnScale = 1000;
    crowd[0]!.protectedUntil = 0;
    for (const m of existing) expect(dealDamage(w.world.host, crowd[0]!, m, 9999, false)).toBe(true);
    crowd[0]!.protectedUntil = w.clock.t + 900_000;
    expect(cell.population.woolback).toBeCloseTo(before - existing.length);
    expect(alive(g)).toHaveLength(0);
    expect(g.respawnLeft).toBe(0);
    runUntil(w, 120_000, () => alive(g).length > 0, 150);
    const [returned] = alive(g);
    expect(returned).toBeDefined();
    expect(eco.counts.arrivals).toBeGreaterThan(0);
    expect(dist(returned!.pos, returned!.home)).toBeGreaterThan(30);
    expect(returned!.state.flags & NF.SPAWNING).toBe(0);
    expect(returned!.mode).toBe(MODE.WANDER);
    for (const at of w.sys.live) {
      expect(dist(at.pos, returned!.pos) > ECO.arrivalSightDistance ||
        !canSee(w.sys, chest(at.pos, 2.8), chest(returned!.pos, returned!.height))).toBe(true);
    }
    runUntil(w, 260_000, () => dist(returned!.pos, returned!.home) < 3);
    expect(dist(returned!.pos, returned!.home)).toBeLessThan(3);
    w.sys.dispose();
  });

  it("keeps the recovered stock available if all entries were temporarily blocked", () => {
    const w = fakeWorld("hollowmere");
    const g = suitableHerd(w, true);
    const eco = w.sys.eco!;
    const chain = eco.groups.get(g.point.id)!;
    const field = eco.cells[chain.cell]!;
    const player = observeOutside(w, g);
    runUntil(w, 4000, () => alive(g).length > 2 && alive(g).every((n) => n.mode !== MODE.SPAWN));
    player.protectedUntil = 0;
    for (const n of alive(g)) expect(dealDamage(w.world.host, player, n, 9999, false)).toBe(true);
    player.protectedUntil = w.clock.t + 900_000;
    for (let t = 0; t < 5400; t += ECO.awayStepSeconds) stepCells([field], [], ECO.awayStepSeconds);
    const restored = eco.want(chain);
    expect(restored).toBeGreaterThan(2);
    expect(field.arrivals.woolback).toBeGreaterThanOrEqual(restored);
    const pathsBlocked = vi.spyOn(w.sys.ground.nature, "crosses").mockReturnValue(true);
    w.step(2000);
    expect(alive(g)).toHaveLength(0);
    pathsBlocked.mockRestore();
    runUntil(w, 10_000, () => alive(g).length === restored);
    expect(alive(g)).toHaveLength(restored);
    expect(eco.counts.arrivals).toBe(restored);
    w.sys.dispose();
  });

  it("materializes all untouched slots when a close player and a split budget make home visible", () => {
    const w = fakeWorld("arcadia");
    const g = suitableHerd(w);
    const eco = w.sys.eco!;
    const chain = eco.groups.get(g.point.id)!;
    // Suppress unrelated points' activations without changing point identity or slot indexing.
    for (const x of w.sys.groups) if (x !== g) {
      x.cleared = true;
      x.respawnLeft = 999;
    }
    // Ecological groups use their own ledger rather than the old cleared flag.
    for (const other of eco.groups.values()) if (other !== chain && other.cell !== chain.cell) {
      eco.cells[other.cell]!.population[other.species] = 0;
    }
    const p = w.addPlayer("close", around(w, g, 0, 0));
    p.protectedUntil = w.clock.t + 90_000;
    NPC_TUNING.spawnBudget = 1;
    w.step();
    expect(alive(g)).toHaveLength(1);
    expect(alive(g)[0]!.goal).toBe(alive(g)[0]!.home);
    runUntil(w, 5000, () => alive(g).length === g.members.length);
    expect(alive(g)).toHaveLength(g.members.length);
    expect(eco.counts.arrivals).toBe(0);
    expect(alive(g).every((n) => dist(n.pos, n.home) > 25)).toBe(true);
    w.sys.dispose();
  });

  it("walks a settled herd to a different grazing patch inside its region", () => {
    const w = fakeWorld("hollowmere");
    const g = suitableHerd(w, true);
    const eco = w.sys.eco!;
    const chain = eco.groups.get(g.point.id)!;
    observeOutside(w, g);
    runUntil(w, 5000, () => alive(g).some((n) => n.mode === MODE.IDLE));
    const old = alive(g).map((n) => n.home);
    expect(old.length).toBeGreaterThan(1);
    runUntil(w, 90_000, () => !!g.patch, 150);
    expect(g.patch).toBeDefined();
    const [animal] = alive(g);
    expect(animal!.goal).toBe(animal!.home);
    expect(dist(animal!.home, old[0]!)).toBeGreaterThan(20);
    expect(eco.regionAt(...animal!.home)).toBe(chain.cell);
    runUntil(w, 75_000, () => dist(animal!.pos, animal!.home) < 3, 100);
    expect(dist(animal!.pos, animal!.home)).toBeLessThan(3);
    w.sys.dispose();
  });

  it("a naturally placed pack catches Woolbacks, leaves a carcass, and awards no XP", () => {
    const { w, herd, prey, observer, eco } = observation();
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
    w.step(ECO.carcassMs);
    expect(w.npcs.has(killed!.id)).toBe(false);
    w.sys.dispose();
  });

  it("wolves abandon a hunt when a player damages them, and active packs thin without prey", () => {
    const { w, den, wolves, observer, eco } = observation();
    const hunter = wolves.find((n) => n.hunt)!;
    observer.protectedUntil = 0;
    dealDamage(w.world.host, observer, hunter, 1, false);
    expect(hunter.hunt).toBeNull();
    expect(hunter.target).toBe(observer);
    observer.protectedUntil = w.clock.t + 900_000;
    for (let i = 0; i < 900; i++) {
      for (const c of eco.cells) c.population.woolback = c.population.hopbit = 0;
      w.step(250);
    }
    expect(alive(den).length).toBeLessThan(wolves.length);
    expect(eco.counts.playerKills).toBe(0);
    w.sys.dispose();
  });

  it("keeps XP eligibility and per-spawn-point repeat decay for wildlife kills", () => {
    const w = fakeWorld("arcadia");
    const g = suitableHerd(w);
    const killer = observeOutside(w, g);
    const share = w.addPlayer("share", w.sys.world.snapToGround(g.point.pos), 4);
    const below = w.addPlayer("below", w.sys.world.snapToGround(g.point.pos), 4);
    share.protectedUntil = below.protectedUntil = w.clock.t + 90_000;
    const damageable = () => alive(g).filter((n) => n.mode !== MODE.SPAWN);
    runUntil(w, 5000, () => damageable().length >= 2);
    const prey = damageable();
    expect(prey.length).toBeGreaterThanOrEqual(2);
    killer.protectedUntil = share.protectedUntil = below.protectedUntil = 0;
    for (const [i, n] of prey.slice(0, 2).entries()) {
      const before = [killer.char.xp, share.char.xp, below.char.xp];
      dealDamage(w.world.host, share, n, Math.ceil(n.state.maxHp * NPC_RULES.xpShare), false);
      dealDamage(w.world.host, below, n, 1, false);
      dealDamage(w.world.host, killer, n, 9999, false);
      const xp = killXp(n.def.tier, n.level, killer.char.level, 1 - i * NPC_RULES.repeatStep);
      expect([killer.char.xp, share.char.xp, below.char.xp]).toEqual([before[0]! + xp, before[1]! + xp, before[2]]);
    }
    w.sys.dispose();
  });

  it("materializes a recovered wolf-free herd after reopening a copy, without spending arrival credits", () => {
    const a = fakeWorld("hollowmere", { copyKey: "hollowmere:0" });
    const g = suitableHerd(a, true);
    const eco = a.sys.eco!;
    const chain = eco.groups.get(g.point.id)!;
    const killer = observeOutside(a, g);
    runUntil(a, 4000, () => alive(g).length === eco.want(chain) && alive(g).every((n) => n.mode !== MODE.SPAWN));
    expect(alive(g).length).toBeGreaterThan(3);
    killer.protectedUntil = 0;
    for (const n of alive(g)) expect(dealDamage(a.world.host, killer, n, 9999, false)).toBe(true);
    const saved = eco.snapshot();
    a.sys.dispose();
    const other = fakeWorld("hollowmere", { copyKey: "hollowmere:1" });
    expect(other.sys.eco!.snapshot()).not.toEqual(saved);
    const restored = fakeWorld("hollowmere", { copyKey: "hollowmere:0", start: a.clock.t });
    expect(restored.sys.eco!.snapshot()).toEqual(saved);
    expect(restored.sys.groups[g.point.id]!.dead.some(Boolean)).toBe(false);
    restored.sys.dispose();

    const reopened = fakeWorld("hollowmere", { copyKey: "hollowmere:0", start: a.clock.t + 90 * 60_000 });
    const herd = suitableHerd(reopened, true);
    const freshEco = reopened.sys.eco!;
    const want = freshEco.want(freshEco.groups.get(herd.point.id)!);
    expect(want).toBeGreaterThan(2);
    observeOutside(reopened, herd);
    runUntil(reopened, 4000, () => alive(herd).length === want);
    expect(alive(herd)).toHaveLength(want);
    expect(freshEco.counts.arrivals).toBe(0);
    other.sys.dispose();
    reopened.sys.dispose();
  });

  it("clears local wildlife vacancies on despawn so a recovered pack can wake again", () => {
    const w = fakeWorld("hollowmere");
    const g = suitableHerd(w, true);
    const eco = w.sys.eco!;
    const chain = eco.groups.get(g.point.id)!;
    const player = observeOutside(w, g);
    runUntil(w, 4000, () => alive(g).length > 2 && alive(g).every((n) => n.mode !== MODE.SPAWN));
    player.protectedUntil = 0;
    for (const n of alive(g)) expect(dealDamage(w.world.host, player, n, 9999, false)).toBe(true);
    expect(g.dead.some(Boolean)).toBe(true);
    w.players.delete(player.id);
    w.step(NPC_TUNING.despawnAfterMs + NPC_TUNING.scanMs);
    expect(g.active).toBe(false);
    expect(g.dead.some(Boolean)).toBe(false);
    expect(g.grazeAt).toBeUndefined();
    eco.advance(90 * 60);
    const want = eco.want(chain);
    expect(want).toBeGreaterThan(2);
    observeOutside(w, g);
    runUntil(w, 4000, () => alive(g).length === want);
    expect(alive(g)).toHaveLength(want);
    expect(eco.counts.arrivals).toBe(0);
    w.sys.dispose();
  });

  it("migrates a full legacy copy using keyed Hopbit vacancies and only unexpired clear timers", () => {
    const w = fakeWorld("arcadia");
    const eco = w.sys.eco!;
    const hopbits = w.sys.groups.filter((g) => eco.groups.get(g.point.id)?.species === "hopbit");
    const [partial, cleared, expired] = hopbits.filter((g, i) => hopbits.findIndex((x) =>
      eco.groups.get(x.point.id)!.cell === eco.groups.get(g.point.id)!.cell) === i);
    const herd = suitableHerd(w);
    const legacy = eco.cells.flatMap(() => [1.5, 1, 0.45]);
    const at = w.clock.t;
    const groups = [
      { k: spawnKey(partial!.point), dead: [0, 1, 1, -1, 99] },
      { k: spawnKey(cleared!.point), left: 120 },
      { k: spawnKey(expired!.point), left: 5 },
      { k: spawnKey(herd.point), dead: [0, 1] },
    ];
    const snapshot: NpcCopyState = { v: 1, at, eco: legacy, groups };
    const copyKey = "arcadia:0";
    copyStateStore.current.save(copyKey, NPC_COPY_SYSTEM, snapshot);
    const restored = fakeWorld("arcadia", { copyKey, start: at + 10000 });
    const actual = restored.sys.eco!;
    const expected = new Ecology("arcadia", w.sys.points);
    expected.restore(legacy);
    expected.seedLegacyLoss(expected.groups.get(partial!.point.id)!, 2);
    expected.seedLegacyLoss(expected.groups.get(cleared!.point.id)!, cleared!.members.length);
    expected.advance(10);
    expect(actual.snapshot()).toEqual(expected.snapshot());
    expect(restored.sys.groups[cleared!.point.id]!.dead.some(Boolean)).toBe(false);
    for (const p of w.sys.points.filter((p) => p.fixed || p.kind !== "pack" || p.members.some((m) => m.golden))) {
      expect(eco.groups.has(p.id)).toBe(false);
    }
    for (const body of ["lumen", "portus", "scoria"] as const) expect(fakeWorld(body).sys.eco).toBeNull();
    restored.sys.dispose();
    w.sys.dispose();
  });
});
