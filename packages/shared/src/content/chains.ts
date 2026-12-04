// Mission chains (2026-11-23, lane story-build; docs/story/BIBLE.md §5): the writer's story told as
// numbered steps. A chain step is an ordinary mission (missions.ts) with `chain`, `step` and
// `requires`: it can only be taken once the step it requires is done in this life (the server
// refuses it with `denied`), and like every mission it resets on rebirth. "The Draft of First
// Light" is the main quest: it crosses every world, and its steps are handed out by different
// characters (Bramwell Holt in Portus, Tomas Kerr on Lumen, Nadia Pelham on Meridian).
//
// Steps the game can't hold yet would be listed in `later` so the journal can show the whole chain
// (Scoria's waited there until the planet lane landed; none do now). The main quest ends at the
// Kilnwright: its epilogue points crews down into the Crucible Hearth.

import type { BodyId } from "../planet/bodies.ts";
import { MISSIONS, type MissionDef, type MissionId } from "./missions.ts";

export type ChainId = "first_draft" | "portus_glaze" | "arcadia_bricks" | "hollowmere_note" | "lumen_salvage" | "meridian_ledger" | "scoria_stamp";

export interface ChainLater {
  step: number;
  name: string;
  body: BodyId | "scoria";
  /** Who will give it. */
  giver: string;
}

export interface ChainDef {
  id: ChainId;
  name: string;
  /** One line on what the chain is about (the journal's subtitle). */
  blurb: string;
  /** The game's main quest. */
  main?: true;
  /** Steps in the script, built or not. */
  steps: number;
  /** Steps in the script the game can't hold yet. */
  later: readonly ChainLater[];
  /** What waits once the chain is done (the journal and the last step's moment say it). */
  epilogue?: string;
}

export const CHAINS: readonly ChainDef[] = [
  {
    id: "first_draft", name: "The Draft of First Light", main: true, steps: 7,
    blurb: "The Hall of Firsts ledger is blistering with heat. Bramwell Holt wants to know why.",
    later: [],
    epilogue: "The Kilnwright still hammers in the Crucible Hearth below the Vent Terrace. Bring a crew: two Sluice Valves, two pairs of hands.",
  },
  {
    id: "portus_glaze", name: "The Cracked Arch", steps: 4,
    blurb: "Maren Kettle needs clean stone from past the arches to seal a humming crack.",
    later: [],
  },
  { id: "arcadia_bricks", name: "The Singing Bricks", steps: 3, blurb: "Rowan Bale's walls keep creeping toward the lake.", later: [] },
  { id: "hollowmere_note", name: "The Unrung Note", steps: 3, blurb: "Every bell in Hollowmere has dropped half a pitch.", later: [] },
  { id: "lumen_salvage", name: "Dead Weight", steps: 3, blurb: "Tomas Kerr is pulling the Quietfall's secrets out of the dust.", later: [] },
  { id: "meridian_ledger", name: "Off the Ledger", steps: 4, blurb: "Nadia Pelham is auditing Oversight with its own paperwork.", later: [] },
  { id: "scoria_stamp", name: "The Maker's Stamp", steps: 4, blurb: "Marta Braze is reading the maker's-marks stamped into Scoria's basalt.", later: [] },
];

export const CHAIN_BY_ID: ReadonlyMap<string, ChainDef> = new Map(CHAINS.map((c) => [c.id, c]));

/** The main quest. */
export const MAIN_CHAIN: ChainDef = CHAINS.find((c) => c.main)!;

/** A chain's built steps (missions), in step order. */
export function chainMissions(chain: string): MissionDef[] {
  return MISSIONS.filter((m) => m.chain === chain).sort((a, b) => a.step! - b.step!);
}

type Held = readonly { id: string; done: boolean }[];

/** Whether the step a mission requires (if any) is done in this life. */
export function requirementMet(def: MissionDef, held: Held): boolean {
  return !def.requires || held.some((m) => m.id === def.requires && m.done);
}

/** A mission the player can take now: not held this life, and its required step done. */
export function canTake(def: MissionDef, held: Held): boolean {
  return !held.some((m) => m.id === def.id) && requirementMet(def, held);
}

export type StepState = "done" | "active" | "open" | "locked" | "later";

export interface ChainStepView {
  step: number;
  name: string;
  body: BodyId | "scoria";
  giver: string;
  state: StepState;
  /** The built mission (absent for `later` steps). */
  def?: MissionDef;
}

/** Every step of a chain as the journal shows it: done, active, open (take it now), locked, or later. */
export function chainView(chain: ChainDef, held: Held): ChainStepView[] {
  const out: ChainStepView[] = [];
  const built = chainMissions(chain.id);
  for (let step = 1; step <= chain.steps; step++) {
    const def = built.find((m) => m.step === step);
    if (!def) {
      const l = chain.later.find((x) => x.step === step);
      if (l) out.push({ step, name: l.name, body: l.body, giver: l.giver, state: "later" });
      continue;
    }
    const h = held.find((m) => m.id === def.id);
    const state: StepState = h?.done ? "done" : h ? "active" : requirementMet(def, held) ? "open" : "locked";
    out.push({ step, name: def.name, body: def.body, giver: def.guide, state, def });
  }
  return out;
}

/** How far along a chain is: steps done, and the step to do next (active or open), if any. */
export function chainProgress(chain: ChainDef, held: Held): { done: number; next: ChainStepView | null } {
  const v = chainView(chain, held);
  return { done: v.filter((s) => s.state === "done").length, next: v.find((s) => s.state === "active" || s.state === "open") ?? null };
}

/** The missions a giver (world object id) hands out that the player can take now. */
export function openStepsFrom(giver: string, held: Held): MissionDef[] {
  return MISSIONS.filter((m) => (m.giver ?? `guide_${m.body}`) === giver && canTake(m, held));
}

/** The chain step a mission is, as "The Draft of First Light · 2 of 7", or "". */
export function stepLabel(def: MissionDef): string {
  const c = def.chain ? CHAIN_BY_ID.get(def.chain) : undefined;
  return c ? `${c.name} · ${def.step} of ${c.steps}` : "";
}

/** The next built step after `id` in its chain (the one the completion points to), or null. */
export function nextStep(id: MissionId | string): MissionDef | null {
  const def = MISSIONS.find((m) => m.id === id);
  if (!def?.chain) return null;
  return MISSIONS.find((m) => m.requires === def.id) ?? null;
}
