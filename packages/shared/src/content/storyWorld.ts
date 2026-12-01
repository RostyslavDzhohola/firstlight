// World objects of the writer's story (2026-11-23, lane story-build): the new characters, standing
// inside the safe rings where docs/story/characters.json puts them, and the objective sites of the
// story missions (storyMissions.ts). Spread into WORLD_OBJECTS (world.ts). Every one leaves the
// frozen trees and rocks where they are (`clearing: false`). The spots are checked in story.test.ts:
// characters on clear floor inside their safe ring, off pads, paths, stalls and portals and apart
// from each other; sites dry, out of safe ground, clear of structures, boss arenas and egg parts.

import type { BodyId } from "../planet/bodies.ts";
import type { MissionId } from "./missions.ts";
import type { WorldObjectDef } from "./world.ts";

/** A named story character: E talks (and opens their missions if they give any). */
const who = (id: string, name: string, body: BodyId, place: string, east: number, north: number): WorldObjectDef => ({ id, body, place, east, north, look: "character", name, trigger: "interact", range: 3, clearing: false });

const site = (o: Omit<WorldObjectDef, "clearing">): WorldObjectDef => ({ ...o, clearing: false });

function pieces(prefix: string, mission: MissionId, body: BodyId, place: string, look: "shard" | "ring", name: (i: number) => string, range: number, spots: readonly (readonly [number, number])[]): WorldObjectDef[] {
  return spots.map(([east, north], i) => site({ id: `${prefix}_${i + 1}`, body, place, east, north, look, name: name(i), trigger: "none", range, mission, part: String(i + 1) }));
}

function loop(count: number, radius: number, phase: number): [number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const a = phase + (i / count) * Math.PI * 2;
    return [Math.round(Math.sin(a) * radius * 10) / 10, Math.round(Math.cos(a) * radius * 10) / 10];
  });
}

export const STORY_OBJECTS: readonly WorldObjectDef[] = [
  // ---------------------------------------------------------------- the cast (BIBLE.md §2.2)
  // Portus Plaza: Bramwell on the steps of the Hall of Firsts, Maren by the Hollowmere portal court,
  // Davy between the Arcadia portal court and the East Gate road. (Bramwell stood at -16, -7 until the
  // Scoria portal took the plaza's south-west side at integration: now at the Hall's front corner, 11 m
  // from that portal and 10 m from the duel ring's centre.)
  who("bramwell_holt", "Bramwell Holt", "portus", "portus_plaza", -26, -9),
  who("maren_kettle", "Maren Kettle", "portus", "portus_plaza", -20.4, 12.3),
  who("davy_calkin", "Davy Calkin", "portus", "portus_plaza", 21.3, 10.8),
  // Dawnpad: Rowan by the wall toward Clover Fields, Pippa near the Trading Post.
  who("rowan_bale", "Rowan Bale", "arcadia", "dawnpad", 22.7, 16.5),
  who("pippa_fallow", "Pippa Fallow", "arcadia", "dawnpad", -6.3, -12.2),
  // Lanternfall: Maud under the eaves near Sexton Mabry, Gideon on the Whisper Fen side.
  who("maud_corbel", "Maud Corbel", "hollowmere", "lanternfall", 9, -4),
  who("gideon_rush", "Gideon Rush", "hollowmere", "lanternfall", -30.7, -22.3),
  // Moonfall Pad: Tomas by his salvage near Odile, Vera at the rim watching Arcadia.
  who("tomas_kerr", "Tomas Kerr", "lumen", "moonfall_pad", -4, -9),
  who("vera_halstead", "Vera Halstead", "lumen", "moonfall_pad", 8, 7),
  // Waystation Nine: Nadia in the shade behind Waystation Supply, Harlan by the crates at the rim.
  who("nadia_pelham", "Nadia Pelham", "meridian", "waystation_nine", -18.5, 9),
  who("harlan_croft", "Harlan Croft", "meridian", "waystation_nine", -12, -5.5),
  // Anvil Rest (Scoria; Orla Clinker is the guide and Amos Tallow keeps the Cooling Rack, both the planet
  // lane's): Marta by the Forge Hall's canopy, Kester toward Slagmere, Ruth at the rim over Crucible Lake (each
  // 9+ m to the side of a wall gate's approach).
  who("marta_braze", "Marta Braze", "scoria", "anvil_rest", -13.1, 3.6),
  who("kester_shale", "Kester Shale", "scoria", "anvil_rest", -18, 21),
  who("ruth_sinter", "Ruth Sinter", "scoria", "anvil_rest", -18, -21),

  // ---------------------------------------------------------------- objective sites
  // P1 Dew-Cut Quartz: five chips on Glasswater Lake's south meadow shore (well clear of Gull Point).
  ...pieces("p1_quartz", "P1", "arcadia", "glasswater_lake", "shard", () => "quartz chip", 2.5, [[18, -74], [6, -76], [-12, -75], [-40, -65], [-49, -58]]),
  // P2 Fen-Silt Putty: the tin on the path down to the jetty (35 m short of it: the ghost ferry's spot is an egg's).
  site({ id: "p2_tin", body: "hollowmere", place: "fen_jetty", east: 29, north: 20, look: "relic", name: "Take the tin of bog-silt", trigger: "interact", range: 2.5, mission: "P2" }),
  // P4 A Borrowed Spark: Maren's annealing beacon on Brinewater Lake's shore.
  site({ id: "p4_beacon", body: "meridian", place: "brinewater_lake", east: 0, north: 120, look: "beacon", name: "Light the annealing beacon", trigger: "interact", range: 3, mission: "P4" }),
  // AC2 The Plumb-Cube: on Highscore Hill's west slope, out of the riddle chest's way.
  site({ id: "ac2_cube", body: "arcadia", place: "highscore_hill", east: -36, north: 0, look: "relic", name: "Take the Surveyor's Plumb-Cube", trigger: "interact", range: 2.5, mission: "AC2" }),
  // AC3 Hold the Wall: Rowan's boundary lantern 55 m from Blockyard Camp, on the Dawnpad side.
  site({ id: "ac3_lantern", body: "arcadia", place: "blockyard_camp", east: 55, north: 0, look: "beacon", name: "Light the boundary lantern", trigger: "interact", range: 3, mission: "AC3" }),
  // HM1 Cracked Clappers: five clappers spread across Whisper Fen, clear of the marsh lanterns.
  ...pieces("hm1_clapper", "HM1", "hollowmere", "whisper_fen", "shard", () => "bronze clapper", 2.5, [[66, -8], [37, -54], [0, -74], [-62, -23], [-58, 31]]),
  // LM1 Scattered Ballast: six hull-plates round Moonfall Pad's rim, 22–30 m out.
  ...pieces("lm1_plate", "LM1", "lumen", "moonfall_pad", "shard", () => "copper hull-plate", 2.5, [[0, 27], [22, 16], [27, -2], [10, -25], [-14, -23], [-20, 10]]),
  // LM2 Low-G Relay: seven rings on a 55 m loop round the Hush (about 345 m).
  ...pieces("lm2_ring", "LM2", "lumen", "the_hush", "ring", (i) => `Ring ${i + 1}`, 4.5, loop(7, 55, 0.2)),
  // MR2 Unfiled Requisitions: six relay-cards round the Foreclosed Depot (at about -87, 74 from the canyons' centre).
  ...pieces("mr2_card", "MR2", "meridian", "cinder_canyons", "shard", () => "relay-card", 2.5, [[-57, 74], [-62, 99], [-87, 124], [-137, 74], [-122, 39], [-87, 34]]),
  // MR3 The Siphon Blueprint: at the foot of the Chrome Spires, on the Waystation side.
  site({ id: "mr3_ledger", body: "meridian", place: "chrome_spires", east: 90, north: -2, look: "relic", name: "Take the copper routing-ledger", trigger: "interact", range: 2.5, mission: "MR3" }),
  // MR4 Void the Invoice: Nadia's jammer on the open salt of Glasspan.
  site({ id: "mr4_jammer", body: "meridian", place: "glasspan_flats", east: 0, north: 24, look: "beacon", name: "Light the jammer beacon", trigger: "interact", range: 3, mission: "MR4" }),
  // XW1 The Scorched Margin: the survey pin in the clover 33 m from the lone oak (the burrow by its roots is an egg's).
  site({ id: "xw1_pin", body: "arcadia", place: "lone_oak", east: -31, north: -11, look: "relic", name: "Take the Brass Survey Pin", trigger: "interact", range: 2.5, mission: "XW1" }),
  // XW3 The Borrowed Bell: the tuning-plate on the Tolling Tower's hill, 15 m below its top.
  site({ id: "xw3_plate", body: "hollowmere", place: "tolling_tower", east: 15, north: 1, look: "relic", name: "Take the Foundry Tuning-Plate", trigger: "interact", range: 2.5, mission: "XW3" }),
  // XW6 The Original Invoice: eight breaker-rings in a line down the Cinder Canyons (about 315 m).
  ...pieces("xw6_ring", "XW6", "meridian", "cinder_canyons", "ring", (i) => `Breaker ${i + 1}`, 4.5, [[-153, -69], [-122, -37], [-90, -5], [-58, 27], [-26, 59], [6, 91], [37, 122], [69, 154]]),

  // ---------------------------------------------------------------- Scoria (2026-12-01)
  // P3 Cold Black Glass: six slivers on a 40 m circle across Slagmere's cooled glass.
  ...pieces("p3_sliver", "P3", "scoria", "slagmere", "shard", () => "obsidian sliver", 2.5, [[0, 40], [38, 14], [26, -30], [-12, -38], [-36, -18], [-29, 28]]),
  // XW4 Follow the Heat: five spikes on the Glasshorn Spires' flanks, 40–65 m from their peak.
  ...pieces("xw4_spike", "XW4", "scoria", "glasshorn_spires", "shard", () => "signal-spike", 2.5, [[40, 6], [16, 45], [-23, 51], [-42, -37], [24, -60]]),
  // XW7 Steady the Draft: the Relief Beacon on Mount Bellows' shoulder, 80 m below the Vent Terrace toward
  // Anvil Rest (the terrace stands inside the Kilnwright's reach; sites keep 100 m beyond the arena).
  site({ id: "xw7_beacon", body: "scoria", place: "vent_terrace", east: 62, north: 51, look: "beacon", name: "Light the Relief Beacon", trigger: "interact", range: 3, mission: "XW7" }),
  // SC1 The First Rubbing: the cast-plate at the Glasshorn Spires' foot, on the Anvil Rest side.
  site({ id: "sc1_plate", body: "scoria", place: "glasshorn_spires", east: -78, north: 0, look: "relic", name: "Take the stamped cast-plate", trigger: "interact", range: 2.5, mission: "SC1" }),
  // SC3 The Ember Run: eight rings on a 48 m loop round Slagmere (about 300 m).
  ...pieces("sc3_ring", "SC3", "scoria", "slagmere", "ring", (i) => `Ring ${i + 1}`, 4.5, loop(8, 48, 0.39)),
  // SC4 Read the Mould: Marta's survey brazier on Crucible Lake's north shore.
  site({ id: "sc4_brazier", body: "scoria", place: "crucible_lake", east: 10, north: 110, look: "beacon", name: "Light the survey brazier", trigger: "interact", range: 3, mission: "SC4" }),
];
