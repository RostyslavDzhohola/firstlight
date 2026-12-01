// Named places on every body (docs/content.md §3 area tables, §4 arenas, §5 missions, §6 eggs).
// Positions are computed from pad anchors plus great-circle offsets, so the client (rendering,
// map) and the server (triggers, validation) derive exactly the same spots from the same data.
// Places that are NPC spawn areas (`{ area }`) or boss lairs (`{ lair }`) follow the NPC lane's
// data (npcs.ts NPC_AREAS, arenas.ts bossArena), so missions point where enemies really spawn.

import { BODIES, type BodyId, type FeatureAnchor } from "../planet/bodies.ts";
import { anchorDir, padDirs, type Dir } from "../planet/pads.ts";
import { createTerrain, type Terrain } from "../planet/terrain.ts";
import { bossArena, resolveAreaDir } from "./arenas.ts";
import { NPC_AREAS } from "./npcs.ts";

export type PlaceKind = "pad" | "area" | "lair" | "landmark" | "hidden";

/** Where something sits: a pad anchor, another place, an NPC spawn area, or a boss lair (arena centre). */
export type PlaceRef = FeatureAnchor | { place: string } | { area: string } | { lair: BossId };

export interface PlaceDef {
  id: string;
  body: BodyId;
  name: string;
  kind: PlaceKind;
  at: PlaceRef;
  /** Walk `dist` metres along the surface toward this reference (a pad, anchor or place). */
  toward?: PlaceRef;
  dist?: number;
  /** Extra tangent offsets in metres (north/east of the local frame, see `tangentFrame`). */
  east?: number;
  north?: number;
  /** Radius in metres (hunt areas, map rings). */
  radius: number;
}

export type BossId = "tidewrath" | "hollow_king" | "receiver" | "kilnwright";

export const PLACES: readonly PlaceDef[] = [
  // ---------------------------------------------------------------- Portus (hub)
  { id: "portus_plaza", body: "portus", name: "Portus Plaza", kind: "landmark", at: { pad: 0 }, radius: 30 },

  // ---------------------------------------------------------------- Arcadia (levels 1–7)
  { id: "dawnpad", body: "arcadia", name: "Dawnpad", kind: "pad", at: { pad: 0 }, radius: 12 },
  { id: "clover_fields", body: "arcadia", name: "Clover Fields", kind: "area", at: { area: "clover_fields" }, radius: 140 },
  { id: "lone_oak", body: "arcadia", name: "the lone oak", kind: "landmark", at: { place: "clover_fields" }, east: 40, north: -25, radius: 6 },
  { id: "glasswater_lake", body: "arcadia", name: "Glasswater Lake", kind: "landmark", at: { mid: [3, 7] }, radius: 75 },
  { id: "gull_point", body: "arcadia", name: "Gull Point", kind: "lair", at: { lair: "tidewrath" }, radius: 40 },
  { id: "gull_point_overlook", body: "arcadia", name: "Gull Point overlook", kind: "landmark", at: { place: "gull_point" }, toward: { place: "glasswater_lake" }, dist: -45, radius: 8 },
  { id: "lacefall", body: "arcadia", name: "Lacefall", kind: "area", at: { area: "lacefall" }, radius: 60 },
  { id: "lacefall_cave", body: "arcadia", name: "the cave behind Lacefall", kind: "hidden", at: { place: "lacefall" }, north: 14, radius: 5 },
  { id: "pinewhistle_wood", body: "arcadia", name: "Pinewhistle Wood", kind: "area", at: { area: "pinewhistle_wood" }, radius: 130 },
  { id: "highscore_hill", body: "arcadia", name: "Highscore Hill", kind: "area", at: { area: "highscore_hill" }, radius: 100 },
  { id: "kestrel_peak", body: "arcadia", name: "Kestrel Peak", kind: "landmark", at: { area: "kestrel_slopes" }, radius: 120 },
  { id: "blockyard_camp", body: "arcadia", name: "Blockyard Camp", kind: "area", at: { area: "blockyard_camp" }, radius: 35 },

  // ---------------------------------------------------------------- Hollowmere (levels 6–13)
  { id: "lanternfall", body: "hollowmere", name: "Lanternfall", kind: "pad", at: { pad: 0 }, radius: 12 },
  { id: "whisper_fen", body: "hollowmere", name: "Whisper Fen", kind: "area", at: { area: "whisper_fen" }, radius: 70 },
  { id: "fen_jetty", body: "hollowmere", name: "the Fen jetty", kind: "landmark", at: { place: "whisper_fen" }, toward: { pad: 0 }, dist: 58, radius: 4 },
  { id: "saint_orrins", body: "hollowmere", name: "Saint Orrin's ruin", kind: "area", at: { area: "saint_orrins" }, radius: 45 },
  { id: "upside_down_chapel", body: "hollowmere", name: "the Upside-Down Chapel", kind: "hidden", at: { place: "saint_orrins" }, east: -30, north: 52, radius: 6 },
  { id: "thornwood", body: "hollowmere", name: "Thornwood", kind: "area", at: { area: "thornwood" }, radius: 140 },
  { id: "mourning_mere", body: "hollowmere", name: "Mourning Mere", kind: "landmark", at: { mid: [2, 8] }, radius: 95 },
  { id: "drowned_chapel", body: "hollowmere", name: "the Drowned Chapel", kind: "area", at: { area: "drowned_chapel" }, radius: 40 },
  { id: "ferrymans_isle", body: "hollowmere", name: "Ferryman's Isle", kind: "hidden", at: { place: "mourning_mere" }, toward: { pad: 8 }, dist: 104, radius: 8 },
  { id: "tolling_tower", body: "hollowmere", name: "the Tolling Tower", kind: "landmark", at: { between: [10, 8, 0.15] }, radius: 8 },
  { id: "hollow_nave", body: "hollowmere", name: "the Hollow Nave", kind: "lair", at: { lair: "hollow_king" }, radius: 30 },
  { id: "ossuary_camp", body: "hollowmere", name: "Ossuary Camp", kind: "area", at: { area: "ossuary_camp" }, radius: 35 },

  // ---------------------------------------------------------------- Meridian (levels 12–20)
  { id: "waystation_nine", body: "meridian", name: "Waystation Nine", kind: "pad", at: { pad: 0 }, radius: 12 },
  { id: "cinder_canyons", body: "meridian", name: "Cinder Canyons", kind: "area", at: { area: "cinder_canyons" }, radius: 170 },
  { id: "brinewater_lake", body: "meridian", name: "Brinewater Lake", kind: "landmark", at: { mid: [4, 11] }, radius: 120 },
  { id: "checkpoint_seven", body: "meridian", name: "Checkpoint Seven", kind: "area", at: { area: "checkpoint_seven" }, radius: 40 },
  { id: "vat_room", body: "meridian", name: "the Vat Room", kind: "hidden", at: { place: "checkpoint_seven" }, toward: { pad: 17 }, dist: 125, radius: 6 },
  { id: "foreclosure_yard", body: "meridian", name: "Foreclosure Yard", kind: "lair", at: { lair: "receiver" }, radius: 40 },
  { id: "yard_gantry", body: "meridian", name: "the Foreclosure Yard gantry", kind: "landmark", at: { place: "foreclosure_yard" }, toward: { place: "checkpoint_seven" }, dist: 55, radius: 8 },
  { id: "glasspan_flats", body: "meridian", name: "Glasspan Salt Flats", kind: "area", at: { area: "glasspan" }, radius: 170 },
  { id: "last_billboard", body: "meridian", name: "The Last Billboard", kind: "landmark", at: { area: "last_billboard" }, radius: 10 },
  { id: "chrome_spires", body: "meridian", name: "Chrome Spires", kind: "landmark", at: { between: [15, 9, 0.45] }, radius: 140 },
  { id: "oversight_lobby", body: "meridian", name: "the Oversight Lobby", kind: "area", at: { area: "oversight_lobby" }, radius: 25 },

  // ---------------------------------------------------------------- Lumen (Arcadia's moon, levels 6–9)
  { id: "moonfall_pad", body: "lumen", name: "Moonfall Pad", kind: "pad", at: { pad: 0 }, radius: 12 },
  { id: "the_hush", body: "lumen", name: "the Hush", kind: "landmark", at: { mid: [3, 7] }, radius: 50 },

  // ---------------------------------------------------------------- 2026-11-23, the writer's story (storyMissions.ts)
  // HM3 The Low Pitch: a dry rise on Mourning Mere's shore, toward Lanternfall, clear of Ferryman's Isle.
  { id: "choir_arch", body: "hollowmere", name: "the ruined choir-arch", kind: "landmark", at: { place: "mourning_mere" }, east: -91, north: 53, radius: 8 },
  // ---------------------------------------------------------------- Scoria (the forge-world, levels 8–16; D-planet-1)
  { id: "anvil_rest", body: "scoria", name: "Anvil Rest", kind: "pad", at: { pad: 0 }, radius: 12 },
  { id: "mount_bellows", body: "scoria", name: "Mount Bellows", kind: "landmark", at: { between: [0, 5, 0.4] }, radius: 300 },
  { id: "crucible_lake", body: "scoria", name: "Crucible Lake", kind: "landmark", at: { tri: [0, 3, 5] }, radius: 115 },
  { id: "slagmere", body: "scoria", name: "Slagmere", kind: "landmark", at: { mid: [2, 4] }, radius: 80 },
  { id: "glasshorn_spires", body: "scoria", name: "the Glasshorn Spires", kind: "landmark", at: { tri: [1, 6, 7] }, radius: 110 },
  // The story's four (docs/story BIBLE §3): Sootbough and the Slag Causeway are spawn areas (npcs.ts);
  // the Vent Terrace stands on Bellows' crater rim toward Anvil Rest, over the Crucible Hearth (the crater floor).
  { id: "sootbough", body: "scoria", name: "Sootbough", kind: "area", at: { area: "sootbough" }, radius: 110 },
  { id: "slag_causeway", body: "scoria", name: "the Slag Causeway", kind: "area", at: { area: "slag_causeway" }, radius: 40 },
  { id: "crucible_hearth", body: "scoria", name: "the Crucible Hearth", kind: "lair", at: { lair: "kilnwright" }, radius: 26 },
  { id: "vent_terrace", body: "scoria", name: "the Vent Terrace", kind: "landmark", at: { place: "crucible_hearth" }, toward: { pad: 0 }, dist: 60, radius: 8 },
];

export const PLACE_BY_ID: ReadonlyMap<string, PlaceDef> = new Map(PLACES.map((p) => [p.id, p]));

export function place(id: string): PlaceDef {
  const p = PLACE_BY_ID.get(id);
  if (!p) throw new Error(`unknown place ${id}`);
  return p;
}

/** Main pad names (pad 0 of each planet). */
export const MAIN_PAD: Record<Exclude<BodyId, "portus">, string> = { arcadia: "dawnpad", hollowmere: "lanternfall", meridian: "waystation_nine", lumen: "moonfall_pad", scoria: "anvil_rest" };

/** Boss lairs (the NPC lane should spawn each boss at its lair's position). */
export const BOSS_LAIRS: Record<BossId, { body: BodyId; place: string; name: string }> = {
  tidewrath: { body: "arcadia", place: "gull_point", name: "Tidewrath" },
  hollow_king: { body: "hollowmere", place: "hollow_nave", name: "the Hollow King" },
  receiver: { body: "meridian", place: "foreclosure_yard", name: "The Receiver" },
  kilnwright: { body: "scoria", place: "crucible_hearth", name: "The Kilnwright" },
};

// ---------------------------------------------------------------- geometry (pure functions)

function normalize(x: number, y: number, z: number): Dir {
  const l = Math.sqrt(x * x + y * y + z * z);
  return [x / l, y / l, z / l];
}

/** Local frame at `up`: north = the reference axis projected onto the tangent plane; east = north × up. */
export function tangentFrame(up: Dir): { north: Dir; east: Dir } {
  const ref: Dir = Math.abs(up[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const k = ref[0] * up[0] + ref[1] * up[1] + ref[2] * up[2];
  const north = normalize(ref[0] - k * up[0], ref[1] - k * up[1], ref[2] - k * up[2]);
  const east: Dir = [north[1] * up[2] - north[2] * up[1], north[2] * up[0] - north[0] * up[2], north[0] * up[1] - north[1] * up[0]];
  return { north, east };
}

/** Move `east`/`north` metres in the tangent plane at `d` (exact for small offsets). */
export function offsetDir(d: Dir, east: number, north: number, radius: number): Dir {
  if (!east && !north) return d;
  const f = tangentFrame(d);
  const tx = (f.east[0] * east + f.north[0] * north) / radius;
  const ty = (f.east[1] * east + f.north[1] * north) / radius;
  const tz = (f.east[2] * east + f.north[2] * north) / radius;
  const len = Math.sqrt(tx * tx + ty * ty + tz * tz);
  // Rotate along the great circle by angle = len (arc length / radius).
  const c = Math.cos(len);
  const s = len > 0 ? Math.sin(len) / len : 0;
  return normalize(d[0] * c + tx * s, d[1] * c + ty * s, d[2] * c + tz * s);
}

/** Walk `metres` along the great circle from `from` toward `to`. */
export function towardDir(from: Dir, to: Dir, metres: number, radius: number): Dir {
  const k = from[0] * to[0] + from[1] * to[1] + from[2] * to[2];
  let tx = to[0] - k * from[0];
  let ty = to[1] - k * from[1];
  let tz = to[2] - k * from[2];
  const tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
  if (tl < 1e-9) return from;
  tx /= tl;
  ty /= tl;
  tz /= tl;
  const a = metres / radius;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return normalize(from[0] * c + tx * s, from[1] * c + ty * s, from[2] * c + tz * s);
}

/** Surface distance in metres between two unit directions on a sphere of `radius`. */
export function arcMetres(a: Dir, b: Dir, radius: number): number {
  const k = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  return Math.acos(k) * radius;
}

const dirCache = new Map<string, Dir>();

const LAIR_NPC: Record<BossId, string> = { tidewrath: "tidewrath", hollow_king: "hollow_king", receiver: "the_receiver", kilnwright: "kilnwright" };
const terrains = new Map<BodyId, Terrain>();

/** The boss arena centre direction (terrain-derived, deterministic; shared with the NPC lane). */
function lairDir(body: BodyId, boss: BossId): Dir {
  let t = terrains.get(body);
  if (!t) terrains.set(body, (t = createTerrain(body)));
  const a = bossArena(t);
  if (!a || a.boss !== LAIR_NPC[boss]) throw new Error(`no ${boss} lair on ${body}`);
  return [a.up[0], a.up[1], a.up[2]];
}

function refDir(body: BodyId, ref: PlaceRef): Dir {
  if ("place" in ref) {
    const p = place(ref.place);
    if (p.body !== body) throw new Error(`place ${ref.place} is on ${p.body}, not ${body}`);
    return placeDir(p);
  }
  if ("area" in ref) {
    const a = NPC_AREAS.find((x) => x.id === ref.area);
    if (!a || a.planet !== body) throw new Error(`no NPC area ${ref.area} on ${body}`);
    const d = resolveAreaDir(BODIES[body], a.at);
    return [d[0], d[1], d[2]];
  }
  if ("lair" in ref) return lairDir(body, ref.lair);
  if (BODIES[body].padLayout === "none") return [0, 1, 0];
  return anchorDir(BODIES[body], ref);
}

/** Unit direction of a place (cached). */
export function placeDir(p: PlaceDef | string): Dir {
  const def = typeof p === "string" ? place(p) : p;
  const hit = dirCache.get(def.id);
  if (hit) return hit;
  const R = BODIES[def.body].radius;
  let d = refDir(def.body, def.at);
  if (def.toward && def.dist) d = towardDir(d, refDir(def.body, def.toward), def.dist, R);
  if (def.east || def.north) d = offsetDir(d, def.east ?? 0, def.north ?? 0, R);
  dirCache.set(def.id, d);
  return d;
}

export function placesOn(body: BodyId): PlaceDef[] {
  return PLACES.filter((p) => p.body === body);
}

/** Display name of a fast-travel pad: the main pad's name, else "Pad n · near <place>". */
export function padName(body: BodyId, index: number): string {
  if (body === "portus") return "Portus";
  if (index === 0) return place(MAIN_PAD[body]).name;
  const pads = padDirs(BODIES[body]);
  const d = pads[index];
  if (!d) return `Pad ${index}`;
  const R = BODIES[body].radius;
  let best: PlaceDef | null = null;
  let bestD = Infinity;
  for (const p of placesOn(body)) {
    if (p.kind === "hidden" || p.kind === "pad") continue;
    const m = arcMetres(d, placeDir(p), R);
    if (m < bestD) {
      bestD = m;
      best = p;
    }
  }
  if (!best || bestD >= 360) return `Waypoint ${index}`;
  return `${best.name[0]!.toUpperCase()}${best.name.slice(1)} pad`;
}
