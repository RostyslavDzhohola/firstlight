import { ECO, type EcoSpecies } from "../../packages/shared/src/content/ecology.ts";
import { NPC_RULES } from "../../packages/shared/src/content/npcs.ts";
import { bossArena } from "../../packages/shared/src/content/arenas.ts";
import { createTerrain } from "../../packages/shared/src/planet/terrain.ts";
import { Ecology, stepCells, type EcoGroup } from "../../apps/server/src/world/npc/ecology.ts";
import { buildSpawnPoints } from "../../apps/server/src/world/npc/spawns.ts";

const nearRespawnSeconds = 2 * NPC_RULES.respawnPack;

const packSize: Record<EcoSpecies, number> = { woolback: 8, hopbit: 5, dusk_wolf: 4 };

export interface HuntingSupply {
  cell: number;
  legacySolo: number;
  legacyCrowd: number;
  solo: number[];
  crowd: number[];
  floor: number;
}

let results: Map<EcoSpecies, HuntingSupply> | undefined;

export function huntingSupply(species: EcoSpecies): HuntingSupply {
  results ??= new Map();
  const saved = results.get(species);
  if (saved) return saved;

  const terrain = createTerrain("arcadia");
  const points = buildSpawnPoints(terrain, bossArena(terrain));
  const settled = new Ecology("arcadia", points);
  const slots = packSize[species];
  const group = [...settled.groups.values()].find((g) => {
    const c = settled.cells[g.cell]!;
    return g.species === species && g.slots === slots &&
      c.capacity.woolback > 0 && c.capacity.hopbit > 0 && c.capacity.dusk_wolf > 0 &&
      (species !== "hopbit" || c.capacity.woolback > ECO.refugeCapacity);
  });
  if (!group) throw new Error(`No Arcadia hunting field for ${species}`);
  for (let t = 0; t < 10_800; t += ECO.stepSeconds) stepCells(settled.cells, settled.routes, ECO.stepSeconds);

  const run = (hunters: number, isolated = false) => {
    const eco = new Ecology("arcadia", points);
    eco.restore(settled.snapshot());
    return harvest(eco, group, hunters, isolated);
  };
  const nearTimerCeiling = slots * 3600 / nearRespawnSeconds;
  const supply: HuntingSupply = {
    cell: group.cell,
    // Woolbacks use the real measured rates. For Hopbits and wolves, use the conservative
    // ceiling of an immediate clear at every nearby respawn, for either hunter count.
    legacySolo: species === "woolback" ? 42 : nearTimerCeiling,
    legacyCrowd: species === "woolback" ? 96 : nearTimerCeiling,
    solo: run(1),
    crowd: run(10),
    floor: Math.min(...run(10, true).slice(2)),
  };
  results.set(species, supply);
  return supply;
}

function harvest(eco: Ecology, group: EcoGroup, hunters: number, isolated: boolean): number[] {
  const { cell, species } = group;
  const field = eco.cells[cell]!;
  field.players = hunters;
  const cells = isolated ? [field] : eco.cells;
  const routes = isolated ? [] : eco.routes;
  let alive = eco.want(group), kills = 0;
  const hours: number[] = [];
  for (let t = 0; t < 6 * 3600; t += ECO.stepSeconds) {
    const caught = Math.min(alive, hunters);
    alive -= caught;
    kills += caught;
    field.population[species] -= caught;
    field.live[species] = alive;
    stepCells(cells, routes, ECO.stepSeconds);
    // Measures the supply of available animals. The NPC tests cover terrain and walk-in time.
    const admitted = Math.max(0, Math.min(eco.want(group) - alive, Math.floor(field.arrivals[species])));
    field.arrivals[species] -= admitted;
    alive += admitted;
    if ((t + ECO.stepSeconds) % 3600 === 0) {
      hours.push(kills);
      kills = 0;
    }
  }
  return hours;
}
