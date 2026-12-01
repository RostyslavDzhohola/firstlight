// Model choice uses the existing packed yaw seed. The Float32 round trip is intentional:
// a worker transfer and a direct client call must select the same variant.
import { hash01, PROP_KINDS, type BodyId, type PropKind } from "@firstlight/shared";

const COMMON = ["CommonTree_1", "CommonTree_2", "CommonTree_3"];
const TWISTED = ["TwistedTree_1", "TwistedTree_2", "TwistedTree_3"];
const ROCKS = ["Rock_Medium_1", "Rock_Medium_2", "Rock_Medium_3"];
const MODELS: Record<PropKind, readonly (string | null)[]> = {
  oak: COMMON,
  pine: ["Pine_1", "Pine_2", "Pine_3"],
  bush: ["Bush_Common", "Bush_Common_Flowers"],
  rock: ROCKS,
  boulder: ROCKS,
  deadtree: ["DeadTree_1", "DeadTree_2", "DeadTree_3"],
  reed: ["Plant_1_Big", "Plant_1"],
  scrub: ["Plant_7", "Plant_7_Big"],
  spire: [null],
  blossom: COMMON,
  fern: ["Fern_1"],
  flower: ["Flower_3_Group", "Flower_4_Group"],
  mushroom: ["Mushroom_Common", "Mushroom_Laetiporus"],
};

export function vegetationModels(body: BodyId, kind: PropKind): readonly (string | null)[] {
  return body === "hollowmere" && kind === "oak" ? TWISTED : MODELS[kind];
}

export function vegetationVariant(body: BodyId, kind: PropKind, yaw: number): number {
  return pick(kind, yaw, vegetationModels(body, kind).length);
}

function pick(kind: PropKind, yaw: number, n: number): number {
  return Math.floor(hash01(Math.floor(Math.fround(yaw) * 1e4), PROP_KINDS.indexOf(kind), 91) * n);
}

/**
 * A body's own scatter (D-planet-7): models built for that world alone (render/scatter.ts loads them from
 * `scatter/scatter_<body>.glb`), drawn in place of the shared vegetation pack's kinds at the same
 * placements, scales and colliders. Every prop kind the body places must be listed.
 */
const SCATTER: Partial<Record<BodyId, Partial<Record<PropKind, readonly string[]>>>> = {
  scoria: {
    deadtree: ["SC_Petrified_0", "SC_Petrified_1", "SC_Petrified_2"],
    boulder: ["SC_Basalt_0", "SC_Basalt_1"],
    spire: ["SC_Obsidian_0", "SC_Obsidian_1"],
    rock: ["SC_Slag_0", "SC_Slag_1"],
  },
};

/** The body's own scatter models for `kind`, or null when the body draws the shared vegetation pack. */
export function scatterModels(body: BodyId, kind: PropKind): readonly string[] | null {
  return SCATTER[body]?.[kind] ?? null;
}

/** Whether `body` draws its own scatter set instead of the vegetation pack. */
export function hasScatter(body: BodyId): boolean {
  return SCATTER[body] !== undefined;
}

/** The models a body's props draw: its own scatter where it has one, else the vegetation pack. */
export function propModels(body: BodyId, kind: PropKind): readonly (string | null)[] {
  return scatterModels(body, kind) ?? vegetationModels(body, kind);
}

/** The model variant of one placed prop (same hash as vegetationVariant, over propModels). */
export function propVariant(body: BodyId, kind: PropKind, yaw: number): number {
  return pick(kind, yaw, propModels(body, kind).length);
}
