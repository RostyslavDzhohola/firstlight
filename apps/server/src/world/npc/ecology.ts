// A room owns its own forage and wildlife ledger. Live animals are part of the population;
// births and incoming migrants supply vacancies. Only virtual prey can be killed by the model.

import { ECO, ECO_GRAZERS, ECO_PREDATOR, ECO_SPECIES, type EcoSpecies } from "@firstlight/shared/content/ecology";
import { NPC_DEFS } from "@firstlight/shared/content/npcs";
import { regionCells, regionHit, regionNeighbours } from "@firstlight/shared/planet/regions";
import type { BodyId } from "@firstlight/shared";

type Counts = Record<EcoSpecies, number>;

// Old snapshots allowed two animals per slot with up to 2.8× crowd capacity and a 20% surplus.
const LEGACY_POPULATION_LIMIT = 2 * 2.8 * 1.2;

const counts = (woolback = 0, hopbit = 0, dusk_wolf = 0): Counts => ({ woolback, hopbit, dusk_wolf });

export interface EcoCell {
  capacity: Counts;
  population: Counts;
  arrivals: Counts;
  live: Counts;
  forage: number;
  players: number;
  underfedSeconds: number;
}

export function newCell(capacity: Counts): EcoCell {
  return {
    capacity,
    population: counts(capacity.woolback, capacity.hopbit, capacity.dusk_wolf),
    arrivals: counts(),
    live: counts(),
    forage: 0.65,
    players: 0,
    underfedSeconds: 0,
  };
}

export function carryingCapacity(cell: EcoCell, species: EcoSpecies): number {
  if (species === ECO_PREDATOR) return cell.capacity[species];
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

function preyFill(c: EcoCell): number {
  const capacity = c.capacity.woolback + c.capacity.hopbit;
  return capacity ? (c.population.woolback + c.population.hopbit) / capacity : 0;
}

function foodSupport(c: EcoCell, fill = preyFill(c)): number {
  return c.capacity.dusk_wolf * Math.min(1, fill / ECO.fedFill);
}

function habitatFloor(c: EcoCell, species: EcoSpecies): number {
  const k = c.capacity[species];
  const floor = Math.min(k, Math.max(1, k * ECO.floor));
  // A pack needs prey to support even its refuge. Grazers can return to isolated habitat.
  return species === ECO_PREDATOR ? Math.min(floor, foodSupport(c)) : floor;
}

export function stepCells(cells: readonly EcoCell[], routes: readonly MigrationRoute[], dt: number) {
  for (const c of cells) {
    const p = c.population;
    const prey = p.woolback + p.hopbit;
    const fill = preyFill(c);
    c.forage = Math.max(0, Math.min(1, c.forage + dt * (
      ECO.forageRegrow * c.forage * (1 - c.forage) + ECO.forageSeed * (1 - c.forage) - ECO.graze * fill * c.forage
    )));

    const kills = ECO.attack * Math.max(0, p.dusk_wolf - c.live.dusk_wolf) * fill / (fill + ECO.halfFill);
    for (const species of ECO_GRAZERS) {
      const k = carryingCapacity(c, species);
      if (!k) continue;
      const eaten = Math.min(Math.max(0, p[species] - c.live[species]), prey > 0 ? dt * kills * p[species] / prey : 0);
      const births = dt * ECO.birth * p[species] * c.forage * Math.max(0, 1 - p[species] / k);
      const hunger = dt * ECO.starve * p[species] * Math.max(0, 1 - c.forage / ECO.hungerForage);
      const surplus = dt * ECO.starve * Math.max(0, p[species] - k);
      change(c, species, k, births, hunger + eaten + surplus, c.live[species]);
    }

    const fed = foodSupport(c, fill);
    c.underfedSeconds = fed < c.live.dusk_wolf ? c.underfedSeconds + dt : 0;
    const wolves = p.dusk_wolf;
    const births = fed > 0 ? dt * ECO.predBreed * wolves * Math.max(0, 1 - wolves / fed) : 0;
    const hunger = dt * ECO.predStarve * Math.max(0, wolves - fed) *
      Math.max(ECO.predMinFood, 1 - fed / (c.capacity.dusk_wolf || 1));
    change(c, ECO_PREDATOR, fed, births, hunger, 0);
  }
  // Transfer only between neighbours, using a finite stock. Wolves move towards prey, while
  // grazer migration is pulled by the vacant space in neighbouring fields.
  for (const { left, right, species } of routes) {
    const a = cells[left]!, b = cells[right]!;
    const predator = species === ECO_PREDATOR;
    const ka = predator ? foodSupport(a) : carryingCapacity(a, species);
    const kb = predator ? foodSupport(b) : carryingCapacity(b, species);
    const gap = a.population[species] * kb - b.population[species] * ka;
    if (gap === 0) continue;
    const from = gap > 0 ? a : b;
    const to = gap > 0 ? b : a;
    const kTo = gap > 0 ? kb : ka;
    const available = from.population[species] - Math.max(predator ? 0 : from.live[species], habitatFloor(from, species));
    const demand = Math.max(0, kTo - to.population[species]);
    const moved = Math.min(Math.max(0, available), demand, dt * ECO.migrate * Math.abs(gap) / Math.max(ka, kb));
    from.population[species] -= moved;
    to.population[species] += moved;
    to.arrivals[species] += moved;
  }
  for (const c of cells) for (const species of ECO_SPECIES) {
    const k = carryingCapacity(c, species);
    const recovery = Math.max(0, Math.min(habitatFloor(c, species) - c.population[species], dt * k * ECO.wanderIn));
    c.population[species] += recovery;
    // If approaches are blocked, hold the waiting animals until they can enter. A fixed
    // two-animal cap loses stock as a herd recovers and can strand its killed slots at equilibrium.
    c.arrivals[species] = Math.min(c.arrivals[species] + recovery, Math.max(0, c.population[species] - c.live[species]));
  }
}

function change(c: EcoCell, species: EcoSpecies, capacity: number, births: number, losses: number, live: number) {
  const afterLosses = Math.max(live, c.population[species] - losses);
  const recruited = Math.min(births, Math.max(0, capacity - afterLosses));
  c.population[species] = afterLosses + recruited;
  c.arrivals[species] += recruited;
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
        k[species] = slots[species];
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

  onDeath(group: EcoGroup, predator: boolean) {
    const c = this.cells[group.cell]!;
    const species = group.species;
    c.population[species] = Math.max(0, c.population[species] - 1);
    c.arrivals[species] = Math.min(c.arrivals[species], c.population[species]);
    if (predator) this.counts.predatorKills++;
    else this.counts.playerKills++;
  }

  /** Legacy timer-based packs have no Hopbit ledger. Seed their keyed losses before catch-up. */
  seedLegacyLoss(group: EcoGroup, count: number) {
    const c = this.cells[group.cell]!;
    c.population[group.species] = Math.max(0, c.population[group.species] - count);
  }

  wolvesUnderfed(group: EcoGroup): boolean {
    const c = this.cells[group.cell]!;
    return c.underfedSeconds >= ECO.predDepartureSeconds;
  }

  tick(seconds: number, prepare: () => void): boolean {
    if (!Number.isFinite(seconds)) return false;
    this.acc += Math.min(ECO.stepSeconds, Math.max(0, seconds));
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

  restore(snapshot: unknown): "current" | "legacy" | null {
    const legacy = Array.isArray(snapshot);
    const data: unknown = legacy ? snapshot : (snapshot as Partial<EcoSnapshot> | null)?.v === 2
      ? (snapshot as EcoSnapshot).cells : null;
    const stride = legacy ? 3 : 7;
    if (!Array.isArray(data) || data.length !== this.cells.length * stride ||
        !data.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0)) return null;
    for (const [i, c] of this.cells.entries()) {
      const at = i * stride;
      c.forage = Math.min(1, data[at + (legacy ? 2 : 0)] as number);
      for (const [index, species] of ECO_SPECIES.entries()) {
        // Accept the previous, larger capacity and let surplus settle during simulation.
        const max = c.capacity[species] * LEGACY_POPULATION_LIMIT;
        const pop = legacy ? (species === "hopbit" ? c.population.hopbit : data[at + (species === "woolback" ? 0 : 1)] as number)
          : data[at + 1 + index] as number;
        c.population[species] = Math.min(max, pop);
        c.arrivals[species] = legacy ? 0 : Math.min(c.population[species], data[at + 4 + index] as number);
      }
    }
    return legacy ? "legacy" : "current";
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
