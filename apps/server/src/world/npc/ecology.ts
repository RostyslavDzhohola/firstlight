// A room owns its own forage and wildlife ledger. Live animals are part of the population;
// births and incoming migrants supply vacancies. Only virtual prey can be killed by the model.

import { ECO, ECO_GRAZERS, ECO_PREDATOR, ECO_SPECIES, type EcoSpecies } from "@firstlight/shared/content/ecology";
import { NPC_DEFS } from "@firstlight/shared/content/npcs";
import { regionCells, regionHit, regionNeighbours } from "@firstlight/shared/planet/regions";
import type { BodyId } from "@firstlight/shared";

type Counts = Record<EcoSpecies, number>;

const counts = (woolback = 0, hopbit = 0, dusk_wolf = 0): Counts => ({ woolback, hopbit, dusk_wolf });

export interface EcoCell {
  capacity: Counts;
  population: Counts;
  arrivals: Counts;
  live: Counts;
  forage: number;
  players: number;
}

export function newCell(capacity: Counts): EcoCell {
  return {
    capacity,
    population: counts(capacity.woolback * 0.8, capacity.hopbit * 0.8, capacity.dusk_wolf * 0.8),
    arrivals: counts(),
    live: counts(),
    forage: 0.65,
    players: 0,
  };
}

export function carryingCapacity(cell: EcoCell, species: EcoSpecies): number {
  const crowd = Math.min(ECO.crowdMax, Math.max(0, cell.players - 1));
  return cell.capacity[species] * (1 + ECO.crowdStep * crowd);
}

interface MigrationRoute {
  left: number;
  right: number;
  species: EcoSpecies;
}

export function migrationRoutes(cells: readonly EcoCell[], neighbours: readonly (readonly number[])[]): MigrationRoute[] {
  const routes: MigrationRoute[] = [];
  for (let i = 0; i < cells.length; i++) {
    for (const j of neighbours[i] ?? []) {
      if (j <= i) continue;
      for (const species of ECO_SPECIES) {
        if (cells[i]!.capacity[species] && cells[j]!.capacity[species]) routes.push({ left: i, right: j, species });
      }
    }
  }
  return routes;
}

export function stepCells(cells: readonly EcoCell[], routes: readonly MigrationRoute[], dt: number) {
  for (const c of cells) {
    const p = c.population;
    const turnover = 1 + ECO.crowdTurnover * Math.min(ECO.crowdMax, Math.max(0, c.players - 1));
    const prey = p.woolback + p.hopbit;
    const preyCapacity = carryingCapacity(c, "woolback") + carryingCapacity(c, "hopbit");
    const fill = preyCapacity ? prey / preyCapacity : 0;
    c.forage = Math.max(0, Math.min(1, c.forage + dt * (
      ECO.forageRegrow * c.forage * (1 - c.forage) + ECO.forageSeed * (1 - c.forage) - ECO.graze * fill * c.forage
    )));

    const kills = ECO.attack * Math.max(0, p.dusk_wolf - c.live.dusk_wolf) * fill / (fill + ECO.halfFill);
    let consumed = 0;
    for (const species of ECO_GRAZERS) {
      const k = carryingCapacity(c, species);
      if (!k) continue;
      const eaten = Math.min(Math.max(0, p[species] - c.live[species]), prey > 0 ? dt * kills * p[species] / prey : 0);
      consumed += eaten;
      const births = dt * ECO.birth * turnover * p[species] * c.forage * Math.max(0, 1 - p[species] / k);
      const hunger = dt * ECO.starve * p[species] * Math.max(0, 1 - c.forage / ECO.hungerForage);
      change(c, species, k, births, hunger + eaten);
    }

    const kp = carryingCapacity(c, ECO_PREDATOR);
    if (!kp) continue;
    const food = Math.min(1, fill / ECO.fedFill);
    const fed = kp * food;
    const wolves = p.dusk_wolf;
    const births = dt * ECO.predBreed * turnover * wolves * Math.max(0, 1 - wolves / Math.max(fed, 1)) + ECO.convert * consumed;
    const hunger = dt * ECO.predStarve * Math.max(0, wolves - fed) * Math.max(ECO.predMinFood, 1 - food);
    change(c, ECO_PREDATOR, kp, births, hunger);
  }
  // Each edge transfers between two neighbours once. Moving a fraction of the density gap sends
  // migrants from fuller habitat to nearby vacancies, with a stronger pull at crowded fields.
  for (const { left, right, species } of routes) {
    const a = cells[left]!, b = cells[right]!;
    const ka = carryingCapacity(a, species), kb = carryingCapacity(b, species);
    const gap = a.population[species] / ka - b.population[species] / kb;
    if (gap === 0) continue;
    const from = gap > 0 ? a : b;
    const to = gap > 0 ? b : a;
    const kFrom = gap > 0 ? ka : kb;
    const available = from.population[species] - Math.max(from.live[species], ECO.floor * kFrom);
    const moved = Math.min(Math.max(0, available), dt * ECO.migrate * Math.abs(gap) * Math.min(ka, kb));
    from.population[species] -= moved;
    to.population[species] += moved;
    to.arrivals[species] += moved;
  }
  for (const c of cells) for (const species of ECO_SPECIES) {
    const k = carryingCapacity(c, species);
    // Refuge immigration at low density brings back a wiped population, including isolated cells.
    const recovery = Math.max(0, Math.min(k * ECO.floor - c.population[species], dt * k * ECO.wanderIn));
    c.population[species] = Math.min(Math.max(c.live[species], k * ECO.ceiling), c.population[species] + recovery);
    // Bound waiting arrivals while retaining the fractional member between materializations.
    c.arrivals[species] = Math.min(arrivalLimit(c, species), c.arrivals[species] + recovery, c.population[species]);
  }
}

function arrivalLimit(c: EcoCell, species: EcoSpecies): number {
  return Math.max(2, 0.1 * carryingCapacity(c, species));
}

function change(c: EcoCell, species: EcoSpecies, capacity: number, births: number, losses: number) {
  const before = c.population[species];
  c.population[species] = Math.max(c.live[species], Math.min(capacity * ECO.ceiling, before + births - losses));
  c.arrivals[species] += Math.max(0, Math.min(births, c.population[species] - before + losses));
}

interface EcoPoint {
  id: number;
  kind: string;
  area: string | null;
  fixed?: boolean;
  dir: readonly number[];
  members: readonly { def: number; golden?: boolean }[];
}

export function ecoSpeciesOf(point: EcoPoint): EcoSpecies | null {
  if (point.kind !== "pack" || point.fixed || !point.members.length || point.members.some((m) => m.golden)) return null;
  if (point.area === "whisper_fen") return null; // bog Woolbacks, egg E4 scenery
  const id = NPC_DEFS[point.members[0]!.def]!.id;
  if (id === "hopbit" && point.area === "clover_fields") return null; // A1's named hunt
  return ECO_SPECIES.find((s) => s === id && point.members.every((m) => m.def === point.members[0]!.def)) ?? null;
}

export interface EcoGroup {
  cell: number;
  species: EcoSpecies;
  slots: number;
  offset: number;
}

export interface EcoSnapshot {
  v: 2;
  cells: number[];
}

export class Ecology {
  readonly cells: EcoCell[];
  readonly routes: MigrationRoute[];
  readonly groups = new Map<number, EcoGroup>();
  readonly counts = { playerKills: 0, predatorKills: 0, arrivals: 0 };
  readonly body: BodyId;
  private readonly slots: Counts[];
  private acc = 0;
  private sinceSave = 0;
  private readonly hit = { cell: 0, kind: 0, other: 0, edge: 0 };

  constructor(body: BodyId, points: readonly EcoPoint[]) {
    this.body = body;
    const neighbours = regionNeighbours(body);
    this.slots = regionCells(body).map(() => counts());
    for (const point of points) {
      const species = ecoSpeciesOf(point);
      if (!species) continue;
      const cell = this.regionAt(point.dir[0]!, point.dir[1]!, point.dir[2]!);
      if (cell === null) continue;
      const slots = point.members.length;
      const offset = this.slots[cell]![species];
      this.groups.set(point.id, { cell, species, slots, offset });
      this.slots[cell]![species] += slots;
    }
    this.cells = this.slots.map((slots, i) => {
      const k = counts();
      for (const species of ECO_SPECIES) {
        k[species] = slots[species] * ECO.kPerSlot;
        if (!k[species] && neighbours[i]!.some((j) => this.slots[j]![species])) k[species] = ECO.refugeCapacity;
      }
      return newCell(k);
    });
    this.routes = migrationRoutes(this.cells, neighbours);
  }

  regionAt(x: number, y: number, z: number): number | null {
    return regionHit(this.body, x, y, z, this.hit)?.cell ?? null;
  }

  atBorder(cell: number, x: number, y: number, z: number): boolean {
    const hit = regionHit(this.body, x, y, z, this.hit);
    return !!hit && (hit.cell !== cell || hit.edge <= ECO.arrivalBorderDistance);
  }

  /** Integer allocation spread across the cell's points. The sum never exceeds its population. */
  want(group: EcoGroup): number {
    const { cell, species, offset, slots } = group;
    const fill = Math.min(1, this.cells[cell]!.population[species] / this.slots[cell]![species]);
    return Math.floor(fill * (offset + slots)) - Math.floor(fill * offset);
  }

  canArrive(group: EcoGroup): boolean {
    return this.cells[group.cell]!.arrivals[group.species] >= 1;
  }

  admit(group: EcoGroup) {
    this.cells[group.cell]!.arrivals[group.species]--;
    this.counts.arrivals++;
  }

  onDeath(group: EcoGroup, predator: EcoGroup | undefined) {
    const { cell, species } = group;
    const c = this.cells[cell]!;
    c.population[species] = Math.max(0, c.population[species] - 1);
    if (predator) {
      const den = this.cells[predator.cell]!;
      const capacity = carryingCapacity(den, ECO_PREDATOR);
      const gain = Math.max(0, Math.min(ECO.convert, capacity * ECO.ceiling - den.population.dusk_wolf));
      den.population.dusk_wolf += gain;
      den.arrivals.dusk_wolf += gain;
      this.counts.predatorKills++;
    } else this.counts.playerKills++;
  }

  tick(seconds: number, prepare: () => void): boolean {
    this.acc += seconds;
    if (this.acc < ECO.stepSeconds) return false;
    for (const c of this.cells) {
      c.players = 0;
      for (const species of ECO_SPECIES) c.live[species] = 0;
    }
    prepare();
    while (this.acc >= ECO.stepSeconds) {
      stepCells(this.cells, this.routes, ECO.stepSeconds);
      this.acc -= ECO.stepSeconds;
      this.sinceSave += ECO.stepSeconds;
    }
    if (this.sinceSave < ECO.saveSeconds) return false;
    this.sinceSave %= ECO.saveSeconds;
    return true;
  }

  /** Run counters only while a copy is vacant. Bound catch-up work after a long outage. */
  advance(seconds: number) {
    for (const c of this.cells) {
      c.players = 0;
      for (const species of ECO_SPECIES) c.live[species] = 0;
    }
    for (let left = Math.min(ECO.awayLimitSeconds, seconds); left > 0; left -= ECO.awayStepSeconds) {
      stepCells(this.cells, this.routes, Math.min(ECO.awayStepSeconds, left));
    }
  }

  snapshot(): EcoSnapshot {
    return {
      v: 2,
      cells: this.cells.flatMap((c) => [
        c.forage, ...ECO_SPECIES.map((s) => c.population[s]), ...ECO_SPECIES.map((s) => c.arrivals[s]),
      ]).map((v) => Math.round(v * 1000) / 1000),
    };
  }

  restore(snapshot: unknown, away: number) {
    const legacy = Array.isArray(snapshot);
    const data: unknown = legacy ? snapshot : (snapshot as Partial<EcoSnapshot> | null)?.v === 2
      ? (snapshot as EcoSnapshot).cells : null;
    const stride = legacy ? 3 : 7;
    if (!Array.isArray(data) || data.length !== this.cells.length * stride ||
        !data.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0)) return;
    for (const [i, c] of this.cells.entries()) {
      const at = i * stride;
      c.forage = Math.min(1, data[at + (legacy ? 2 : 0)] as number);
      for (const [index, species] of ECO_SPECIES.entries()) {
        const max = c.capacity[species] * (1 + ECO.crowdStep * ECO.crowdMax) * ECO.ceiling;
        const pop = legacy ? (species === "hopbit" ? c.population.hopbit : data[at + (species === "woolback" ? 0 : 1)] as number)
          : data[at + 1 + index] as number;
        c.population[species] = Math.min(max, pop);
        c.arrivals[species] = legacy ? 0 : Math.min(c.population[species], Math.max(2, 0.1 * max / ECO.ceiling), data[at + 4 + index] as number);
      }
    }
    if (away > 0) this.advance(away);
  }

  summary(): string {
    const total = counts();
    let forage = 0;
    for (const c of this.cells) {
      for (const species of ECO_SPECIES) total[species] += c.population[species];
      forage += c.forage;
    }
    return `eco ${this.body}: woolbacks ${total.woolback.toFixed(1)} · hopbits ${total.hopbit.toFixed(1)} · wolves ${total.dusk_wolf.toFixed(1)} · forage ${(100 * forage / this.cells.length).toFixed(0)}% · kills player ${this.counts.playerKills} wolf ${this.counts.predatorKills} · arrivals ${this.counts.arrivals}`;
  }

  cellAt(x: number, y: number, z: number) {
    const cell = this.regionAt(x, y, z);
    if (cell === null) return null;
    const c = this.cells[cell]!;
    return { cell, ...c, w: c.population.woolback, p: c.population.dusk_wolf, f: c.forage,
      k: carryingCapacity(c, "woolback"), kp: carryingCapacity(c, ECO_PREDATOR) };

  }
}
