// Wildlife populations use per-second rates. The room runs the model in npc/ecology.ts.

export const ECO_SPECIES = ["woolback", "hopbit", "dusk_wolf"] as const;
export type EcoSpecies = typeof ECO_SPECIES[number];
export const ECO_GRAZERS = ["woolback", "hopbit"] as const;
export const ECO_PREDATOR = "dusk_wolf";

export const ECO = {
  stepSeconds: 5,
  saveSeconds: 60,
  awayLimitSeconds: 5_400,
  awayStepSeconds: 30,
  forageRegrow: 1 / 260,
  forageSeed: 1 / 2_600,
  graze: 1 / 550,
  birth: 1 / 330,
  hungerForage: 0.25,
  starve: 1 / 450,
  attack: 1 / 1_800,
  halfFill: 0.5,
  predBreed: 1 / 360,
  predStarve: 1 / 240,
  predDepartureSeconds: 120,
  predMinFood: 0.25,
  fedFill: 0.65,
  floor: 0.25,
  wanderIn: 1 / 1250,
  migrate: 1 / 575,
  refugeCapacity: 2,
  crowdStep: 0.04,
  crowdMax: 9,
  arriveFrom: 42,
  arrivalMinPlayerDistance: 32,
  arrivalSightDistance: 150,
  arrivalBorderDistance: 18,
  grazeMoveMinM: 22,
  grazeMoveMaxM: 40,
  grazePatchSeconds: 34,
  densPerPlanet: 4,
  minHerdsPerPlanet: 3,
  denDistance: 42,
  huntRadius: 64,
  huntEverySeconds: 32,
  huntSeconds: 25,
  preyFleeRadius: 14,
  feedSeconds: 10,
  carcassMs: 8_000,
} as const;
