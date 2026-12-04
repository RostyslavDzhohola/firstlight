import { ECO, ECO_SPECIES, type EcoSpecies } from "../../packages/shared/src/content/ecology.ts";
import { NPC_RULES } from "../../packages/shared/src/content/npcs.ts";
import { migrationRoutes, newCell, stepCells } from "../../apps/server/src/world/npc/ecology.ts";

const slots = { woolback: 6, hopbit: 5, dusk_wolf: 4 };
const capacities = { woolback: slots.woolback * ECO.kPerSlot, hopbit: slots.hopbit * ECO.kPerSlot, dusk_wolf: slots.dusk_wolf * ECO.kPerSlot };

export function huntingSupply(species: EcoSpecies, hunters: number): number {
  const primary = newCell(capacities), refuge = newCell(capacities);
  primary.players = hunters;
  const cells = [primary, refuge];
  const routes = migrationRoutes(cells, [[1], [0]]);
  // A hunter can take one animal per model step. Require an actual birth/migrant credit for
  // each replacement, with the same finite slots as the original packs. Keep a refuge unharvested.
  let alive = slots[species];
  let kills = 0;
  for (let t = -3600; t < 3600; t += ECO.stepSeconds) {
    const caught = Math.min(alive, hunters);
    if (t >= 0) kills += caught;
    alive -= caught;
    primary.population[species] = Math.max(0, primary.population[species] - caught);
    primary.live[species] = alive;
    stepCells(cells, routes, ECO.stepSeconds);
    const added = Math.max(0, Math.min(slots[species], Math.floor(primary.population[species])) - alive);
    const admitted = Math.min(added, Math.floor(primary.arrivals[species]));
    primary.arrivals[species] -= admitted;
    alive += admitted;
  }
  return kills;
}

export const LEGACY_SUPPLY = Object.fromEntries(
  ECO_SPECIES.map((species) => [species, slots[species] * 3600 / NPC_RULES.respawnPack]),
) as Record<EcoSpecies, number>;
