// The bands the balance model holds the shipped numbers to (D-balance-1). Each check names its source:
// docs/content.md sections, DECISIONS (D), research report [04], or a run decision. A failed check is a
// number that left its band; `pnpm balance` exits non-zero on any.

import { PLAIN_STARTER, STARTERS, WEAPONS } from "../../packages/shared/src/content/weapons.ts";
import { LEVEL_CAP, maxHp, REGEN, xpAtLevel } from "../../packages/shared/src/content/progression.ts";
import { BASE_MOVE, STARTER_STATS, starterMaxHp } from "../../packages/shared/src/content/starters.ts";
import {
  affordability, BURST_FAMILIES, bossRows, COMBAT_FAMILIES, creatureRows, dominations, duelResults, median, progression,
  encounterGaps, oneRun, pvpCell, PVP_LEVELS, regenSafety, roleLeaders, spellPeaks, weaponTable, buildRows, GUARD_FAMILIES, type Family,
  ROUTES, routeRun, SKIP_STORY, STORY, STORY_STEPS, storyStepPay,
} from "./model.ts";
import { MISSIONS } from "../../packages/shared/src/content/missions.ts";
import { BLOCK_CAP, buildStats, TREE } from "../../packages/shared/src/content/tree.ts";
import { WISHFALL } from "../../packages/shared/src/content/spells.ts";
import { WILD_SITES } from "../../packages/shared/src/content/wildSites.ts";
import { WORLD_EVENT_KINDS, WORLD_EVENT_MINUTES, worldEventKinds, worldEventXp } from "../../packages/shared/src/content/worldEvents.ts";

import { ECO_SPECIES } from "../../packages/shared/src/content/ecology.ts";
import { huntingSupply } from "./ecology.ts";

export interface Check {
  id: string;
  what: string;
  value: string;
  band: string;
  ok: boolean;
  source: string;
}

const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "∞");
const inBand = (x: number, lo: number, hi: number) => x >= lo - 1e-9 && x <= hi + 1e-9;

/** Weapon tiers ×3 sustained DPS within this factor of the tier's median (a weapon nobody would pick, or everyone would). */
export const DPS_BAND: [number, number] = [0.6, 1.6];
/** §2.5 PvP TTK (s) at equal level, gated tier, base HP. */
export const SUSTAINED_TTK: [number, number] = [2.2, 3.5];
export const BURST_TTK: [number, number] = [1.4, 3.5];
export const OPENER_FLOOR = 1.4;
export const FISTS_FLOOR = 3.5;
/** §2.5: the largest single hit (a Stillshot headshot) is 73–86% of an equal-level target. */
export const BIGGEST_HIT = 0.86;
/**
 * Per-starter HP shifts TTK: against every starter, still two hits and this long (D-balance-4). A hard floor,
 * held at the fastest cadence the server accepts (a modified client can play it; D-balance-6), with
 * heavies, specials and headshots.
 */
export const STARTER_TTK_FLOOR = 0.75;
/** §2.5's burst floor (s): no kill faster with headshots either (review finding 4; D-balance-8). */
export const BEST_FLOOR = 1.4;
/** [04]: each weapon's TTK within 0.6–1.6× its class median. */
export const CLASS_BAND: [number, number] = [0.6, 1.6];
/** Solo TTK of an on-level creature (median starter weapon, s), by tier. */
export const CREATURE_TTK: Record<string, [number, number]> = { critter: [0, 2], regular: [0.2, 3], heavy: [1.5, 8], elite: [3, 15], beast: [20, 45] };
/** One creature, every hit landing on an idle on-level player: at least this long (the AI clamps' intent). */
export const KILLS_PLAYER_FLOOR = 6;
/** Pack fight margin (pack's time to kill the player at 50% hits landing ÷ time to clear the pack). */
export const PACK_MARGIN: Record<string, number> = { regular: 1, heavy: 1, elite: 1.5, beast: 0.9 };
/** Tonics a solo player drinks in a beast fight, by planet (HP each): two of the planet's drop. */
export const BEAST_TONICS_HP: Record<string, number> = { arcadia: 80, hollowmere: 240, meridian: 240 };
export const BOSS_MIN: [number, number] = [3, 8];
/** Starters' spell power (content §8.5): the same light layer as HP and speed. */
export const SPELL_POWER_BAND: [number, number] = [0.85, 1.15];
/** §0's telegraph floor, held for spells too: a hit of this share of base HP or more warns for at least 1.2 s. */
export const TELEGRAPH_SHARE = 0.4;
export const TELEGRAPH_S = 1.2;
/**
 * #81: a build's edge over a plain character in a fight, PvP and PvE: best class damage × how much longer
 * it lasts under the same hits, with every defensive node counted (HP, rolls, guard, Last Breath, tonics).
 */
export const BUILD_EDGE: [number, number] = [1, 1.45];
/** #81: through a guard, a build's nodes let at least this share of what a plain guard lets through (a guard is never a wall). */
export const GUARD_KEEP = 0.5;

/**
 * D-balance-11: every chain step pays at least this share of what farming the best area for the level it is done
 * at pays in the step's minutes (its turn-in and its hunt's kills). The highest floor that keeps every step at or
 * above D-balance-9's quarter and the wasted XP under STORY_WASTED_MAX.
 */
export const STORY_FLOOR = 0.38;
/** D-balance-11: the story player's XP past the cap (≈ D-balance-9's 3,055, + 10%): the story can't buy more of it. */
export const STORY_WASTED_MAX = 3360;

/** World events (content §3.10): a share per minute of the event against farming per minute at its level. */
export const EVENT_RATE: [number, number] = [0.5, 2];

/** Every band check, in one model run (the model's per-run memo: model.ts oneRun). */
export function checks(): Check[] {
  return oneRun(allChecks);
}

function allChecks(): Check[] {
  const out: Check[] = [];
  const add = (c: Check) => out.push(c);

  for (const species of ECO_SPECIES) {
    const { solo, crowd, legacySolo, legacyCrowd, floor } = huntingSupply(species);
    for (const [hunters, rate, legacy] of [[1, solo[0]!, legacySolo], [10, crowd[0]!, legacyCrowd]] as const) {
      add({ id: `eco.supply.${species}.${hunters}`, what: `${species} first-hour supply (${hunters} hunting)`, value: fmt(rate, 0), band: `≥ ${legacy}`, ok: rate >= legacy, source: "content §3.9, nearby legacy respawn" });
    }
    const late = Math.min(...crowd.slice(2));
    add({ id: `eco.floor.${species}`, what: `${species} crowd supply/h in hours 3–6`, value: fmt(late, 0), band: `≥ ${floor}`, ok: floor > 0 && late >= floor, source: "content §3.9, local population floor" });
  }

  // --- weapons: sustained DPS against the tier median
  const rows = weaponTable().filter((r) => r.family !== "fists");
  for (const tier of [1, 2, 3]) {
    const tr = rows.filter((r) => r.tier === tier);
    const med = median(tr.map((r) => r.sustainedDps));
    for (const r of tr) {
      const k = r.sustainedDps / med;
      add({ id: `dps.${r.family}.t${tier}`, what: `${r.name} T${tier} sustained DPS ÷ tier median`, value: fmt(k), band: `${DPS_BAND[0]}–${DPS_BAND[1]}`, ok: inBand(k, ...DPS_BAND), source: "[04] 0.6–1.6× rule" });
    }
  }

  // --- PvP at equal level
  // One starter per HP multiplier at or under the base: the hard floor holds against each body (higher HP only helps).
  const bodies = STARTER_STATS.map((s, i) => ({ hp: s.hp, i })).filter((x, k, all) => x.hp <= 1 && all.findIndex((y) => y.hp === x.hp) === k);
  for (const level of PVP_LEVELS) {
    const cells = COMBAT_FAMILIES.map((f) => pvpCell(f, level));
    for (const c of cells) {
      const name = `${c.family} L${level}`;
      if (c.family === "fists") {
        add({ id: `pvp.fists.L${level}`, what: `Fists TTK at L${level}`, value: fmt(c.ttk), band: `≥ ${FISTS_FLOOR}`, ok: c.ttk >= FISTS_FLOOR, source: "fists never beat a weapon" });
        continue;
      }
      const burst = BURST_FAMILIES.includes(c.family);
      const band = burst ? BURST_TTK : SUSTAINED_TTK;
      add({ id: `pvp.ttk.${name}`, what: `${name} TTK (primary, body)`, value: fmt(c.ttk), band: `${band[0]}–${band[1]} s`, ok: inBand(c.ttk, ...band), source: "content §2.5" });
      add({ id: `pvp.opener.${name}`, what: `${name} TTK with heavies/specials`, value: fmt(c.openerTtk), band: `≥ ${OPENER_FLOOR} s`, ok: c.openerTtk >= OPENER_FLOOR - 1e-9, source: "content §2.5 burst floor" });
      add({ id: `pvp.best.${name}`, what: `${name} TTK with headshots (and heavies/specials)`, value: `${fmt(c.bestTtk)}/${c.bestHits}`, band: `≥ ${BEST_FLOOR} s`, ok: c.bestTtk >= BEST_FLOOR - 1e-9, source: "content §2.5 burst floor (review finding 4)" });
      add({ id: `pvp.biggest.${name}`, what: `${name} biggest hit ÷ HP`, value: fmt(c.biggestShare), band: `≤ ${BIGGEST_HIT}`, ok: c.biggestShare <= BIGGEST_HIT + 1e-9, source: "content §2.5 no one-shots" });
      for (const b of bodies) {
        const v = pvpCell(c.family, level, starterMaxHp(b.i, level), undefined, "server");
        const fast = v.bestTtk < v.openerTtk ? { t: v.bestTtk, hits: v.bestHits } : { t: v.openerTtk, hits: v.openerHits };
        add({ id: `pvp.floor.${name}.${STARTERS[b.i]!.id}`, what: `${name} vs ${STARTERS[b.i]!.name} (${v.targetHp} HP) at the server's cadence: fastest kill (heavies, specials, headshots) / biggest hit ÷ HP`, value: `${fmt(fast.t)} s, ${fast.hits} hits / ${fmt(v.biggestShare)}`, band: `≥ ${STARTER_TTK_FLOOR} s, ≥ 2 hits, < 1`, ok: fast.t >= STARTER_TTK_FLOOR - 1e-9 && fast.hits >= 2 && v.biggestShare < 1, source: "D-balance-4, D-balance-6" });
      }
    }
    for (const cls of ["melee", "magic", "ranged"]) {
      const cc = cells.filter((c) => c.family !== "fists" && classOf(c.family) === cls);
      const med = median(cc.map((c) => c.ttk));
      for (const c of cc) {
        const k = c.ttk / med;
        add({ id: `pvp.class.${c.family}.L${level}`, what: `${c.family} L${level} TTK ÷ ${cls} median`, value: fmt(k), band: `${CLASS_BAND[0]}–${CLASS_BAND[1]}`, ok: inBand(k, ...CLASS_BAND), source: "[04] via content §2.5" });
      }
    }
  }

  // --- creatures
  for (const r of creatureRows()) {
    const band = CREATURE_TTK[r.tier]!;
    const name = `${r.name} L${r.enemyLevel}`;
    add({ id: `pve.ttk.${r.id}.L${r.enemyLevel}`, what: `${name} solo TTK (median starter)`, value: fmt(r.ttkMedian), band: `${band[0]}–${band[1]} s`, ok: inBand(r.ttkMedian, ...band), source: "D-balance-1 (wall / free kill)" });
    if (r.tier === "critter") continue;
    add({ id: `pve.kills.${r.id}.L${r.enemyLevel}`, what: `${name} kills an idle on-level player in`, value: fmt(r.killsPlayerS), band: `≥ ${KILLS_PLAYER_FLOOR} s`, ok: r.killsPlayerS >= KILLS_PLAYER_FLOOR, source: "content §0 AI clamps" });
    let margin = r.margin;
    if (r.tier === "beast") margin *= (maxHp(r.playerLevel) + BEAST_TONICS_HP[planetOf(r.id)]!) / maxHp(r.playerLevel);
    const need = PACK_MARGIN[r.tier]!;
    add({ id: `pve.margin.${r.id}.L${r.enemyLevel}`, what: `${name} ${r.tier === "beast" ? "fight margin (2 tonics)" : `pack of ${r.packSize} margin`}`, value: fmt(margin), band: `≥ ${need}`, ok: margin >= need, source: "D-balance-1 (wall)" });
  }
  for (const b of bossRows()) {
    add({ id: `boss.${b.id}`, what: `${b.id} two-player kill (min)`, value: fmt(b.killMin, 1), band: `${BOSS_MIN[0]}–${BOSS_MIN[1]}`, ok: inBand(b.killMin, ...BOSS_MIN), source: "content §4 (4.7 / 5.2 / 5.8 min modelled)" });
  }

  // --- out-of-combat regeneration (#77): it never runs inside a fight
  const rg = regenSafety();
  add({ id: "regen.creatureGap", what: `Longest pause between a hostile creature's attacks (${rg.creatureGapId})`, value: fmt(rg.creatureGapS), band: `< ${REGEN.DELAY_S} s (regen's delay)`, ok: rg.creatureGapS < REGEN.DELAY_S, source: "#77 (regen can't out-heal a fight)" });
  add({ id: "regen.starterSwing", what: "Slowest starter weapon's time between attacks", value: fmt(rg.starterSwingS), band: `< ${REGEN.DELAY_S} s (regen's delay)`, ok: rg.starterSwingS < REGEN.DELAY_S, source: "#77 (a fighting player keeps the tag up)" });
  add({ id: "regen.full", what: "Regeneration from 0 to full health (s)", value: fmt(rg.fullS, 0), band: "≥ 60 s (slower than a tonic)", ok: rg.fullS >= 60, source: "#77 (very slow self-healing)" });
  // Bosses and trials (review 2026-11-13: not established there): an encounter whose own pauses reach
  // the delay must be one the server holds regeneration for (REGEN.PAUSED_IN, D-fixplay-2).
  for (const e of encounterGaps()) {
    if (e.kind === "race" || e.kind === "collect") continue;
    const paused = REGEN.PAUSED_IN.includes(e.kind);
    add({ id: `regen.${e.kind}.${e.id}`, what: `Longest pause in ${e.kind} ${e.id} (${e.where})${paused ? "; regen held for the encounter" : ""}`, value: fmt(e.gapS), band: paused ? `held (REGEN.PAUSED_IN)` : `< ${REGEN.DELAY_S} s (regen's delay)`, ok: paused || e.gapS < REGEN.DELAY_S, source: "#77, D-fixplay-2 (regen can't out-heal a boss or a trial)" });
  }

  // --- progression and coins, for the player who skips the story and the one who does it (D-balance-9).
  // The story player is held to the bands' floors (no faster than the curve allows) and to the cap's
  // ceiling; the story's own minutes at a level are content a player chose, not a wall, so the level-5
  // ceiling and the step check stay the skip-story player's (the skip-story ids keep their names).
  const prog = progression();
  for (const route of ROUTES) {
    const skip = route === SKIP_STORY;
    const rows = skip ? prog : progression(route);
    const pre = skip ? "xp" : `xp.${route.id}`;
    const who = skip ? "" : ` (the player who ${route.name})`;
    const at = (L: number) => rows.find((r) => r.level === L)!.reachedAt;
    add({ id: `${pre}.level2`, what: `Level 2 reached at (min)${who}`, value: fmt(at(2), 1), band: "≤ 2", ok: at(2) <= 2, source: "(D) level 2 ≈ 1 min" });
    add({ id: `${pre}.level5`, what: `Level 5 reached at (min)${who}`, value: fmt(at(5), 1), band: skip ? "7–13" : "≥ 7", ok: skip ? inBand(at(5), 7, 13) : at(5) >= 7, source: "(D) level 5 ≈ 9–10 min" });
    add({ id: `${pre}.cap`, what: `Level 20 reached at (min)${who}`, value: fmt(at(20), 0), band: "60–150", ok: inBand(at(20), 60, 150), source: "content §1.1 (60–120 min brief)" });
    for (let i = 1; skip && i < rows.length - 2; i++) {
      const r = rows[i]!;
      const nb = (rows[i - 1]!.minutes + rows[i + 1]!.minutes) / 2;
      const k = r.minutes / nb;
      add({ id: `${pre}.step.L${r.level}`, what: `L${r.level} minutes ÷ neighbours' mean${who}`, value: fmt(k), band: "≤ 2 and ≤ 15 min", ok: k <= 2 && r.minutes <= 15, source: "D-balance-1 (no level twice its neighbours)" });
    }
    if (!skip) {
      for (const a of affordability(rows)) {
        const slack = a.item.startsWith("Heavy") ? 3 : 1;
        add({ id: `shop.${route.id}.${a.item}`, what: `${a.item} (${a.price}) affordable at level${who}`, value: String(a.affordableAt), band: `≤ ${a.gate + slack}`, ok: a.affordableAt <= a.gate + slack, source: "content §1.4 (T2 at L6, T3 at L12)" });
      }
    }
  }
  // The story's XP lands below the cap (D-balance-9): the story player does every chain step before level 20, and
  // the missions it does (the guides' and the chain steps) pay 45–60% of the XP from level 1 to the cap.
  const story = routeRun(STORY);
  const late = story.steps.filter((s) => STORY_STEPS.includes(s.id) && s.level >= LEVEL_CAP);
  add({ id: "xp.story.overshoot", what: "Chain steps the story player reaches only at the cap (their XP lost)", value: late.length ? late.map((s) => s.id).join(", ") : "none", band: "none", ok: late.length === 0, source: "D-balance-9 (story XP never overshoots the cap)" });
  const pay = storyStepPay();
  const under = pay.filter((p) => p.ratio < STORY_FLOOR - 1e-9);
  if (!pay.length) {
    // Every step done at the cap: none is priced against farming, and the overshoot band already fails.
    add({ id: "xp.story.floor", what: `Chain steps paying under ${STORY_FLOOR} × farming their minutes on-level`, value: "no step below the cap to price", band: "none", ok: false, source: "D-balance-11 (every step worth its minutes)" });
  } else {
    const low = pay.reduce((a, b) => (b.ratio < a.ratio ? b : a));
    add({ id: "xp.story.floor", what: `Chain steps paying under ${STORY_FLOOR} × farming their minutes on-level (lowest: ${low.id} at L${low.level}, ${fmt(low.xp, 0)} XP for ${fmt(low.farmXp, 0)} farmed)`, value: under.length ? under.map((p) => `${p.id} ${fmt(p.ratio)}`).join(", ") : `none (lowest ${fmt(low.ratio)})`, band: "none", ok: under.length === 0, source: "D-balance-11 (every step worth its minutes)" });
  }
  add({ id: "xp.story.wasted", what: "XP the story player earns past the cap (counted for nothing)", value: fmt(story.wastedXp, 0), band: `≤ ${STORY_WASTED_MAX}`, ok: story.wastedXp <= STORY_WASTED_MAX, source: "D-balance-11 (story XP never buys more overshoot)" });
  const share = MISSIONS.filter((m) => STORY.missionLevel[m.id] !== undefined).reduce((s, m) => s + m.reward.xp, 0) / xpAtLevel(LEVEL_CAP);
  add({ id: "xp.story.share", what: "Mission XP on the story route (guides + chain steps) ÷ XP to the cap", value: fmt(share), band: "0.45–0.6", ok: inBand(share, 0.45, 0.6), source: "D-balance-9, D-balance-11 (missions are half the curve, not all of it)" });
  // --- world events (content §3.10): one share over the event's usual minutes ÷ farming XP per minute at
  // that level, at every level an event can run (its sites' upper bands). Above the band, joining events
  // would beat the route; below it, nobody would walk over.
  const eventLevels = [...new Set(WILD_SITES.filter((s) => worldEventKinds(s.body).length).map((s) => s.levels[1]))].filter((L) => L < 20);
  for (const kind of WORLD_EVENT_KINDS) {
    let lo = Infinity, hi = 0;
    for (const L of eventLevels) {
      const row = prog.find((r) => r.level === L);
      if (!row || !row.xpPerMin) continue;
      const k = worldEventXp(kind, L) / WORLD_EVENT_MINUTES[kind] / row.xpPerMin;
      lo = Math.min(lo, k);
      hi = Math.max(hi, k);
    }
    add({ id: `event.${kind}.rate`, what: `${kind}: a share per minute ÷ farming XP per minute (lowest–highest over levels ${eventLevels.join(", ")})`, value: `${fmt(lo)}–${fmt(hi)}`, band: `${EVENT_RATE[0]}–${EVENT_RATE[1]}`, ok: inBand(lo, ...EVENT_RATE) && inBand(hi, ...EVENT_RATE), source: "worlds lane (D-worlds-2): XP per hour stays in band" });
  }
  for (const a of affordability(prog)) {
    const slack = a.item.startsWith("Heavy") ? 3 : 1;
    add({ id: `shop.${a.item}`, what: `${a.item} (${a.price}) affordable at level`, value: String(a.affordableAt), band: `≤ ${a.gate + slack}`, ok: a.affordableAt <= a.gate + slack, source: "content §1.4 (T2 at L6, T3 at L12)" });
  }

  // --- starters
  for (const s of STARTER_STATS) {
    for (const [k, v] of [["hp", s.hp], ["speed", s.speed]] as const) add({ id: `starter.${s.id}.${k}`, what: `${s.id} ${k} multiplier`, value: fmt(v), band: "0.85–1.15", ok: inBand(v, 0.85, 1.15), source: "issue #9, D-balance-4 (light layer)" });
    add({ id: `starter.${s.id}.dodge`, what: `${s.id} dodge cooldown (s)`, value: fmt(s.dodgeCooldown), band: "1.0–1.4", ok: inBand(s.dodgeCooldown, 1.0, 1.4), source: "issue #9, D-balance-4" });
  }
  // --- spells (content §2.7) with the starters' spell power: the worst case over casters and levels
  for (const s of STARTER_STATS) add({ id: `starter.${s.id}.spell`, what: `${s.id} spell power multiplier`, value: fmt(s.spellPower ?? 1), band: `${SPELL_POWER_BAND[0]}–${SPELL_POWER_BAND[1]}`, ok: inBand(s.spellPower ?? 1, ...SPELL_POWER_BAND), source: "content §8.5, D-balance-4 (light layer)" });
  const peaks = spellPeaks();
  add({ id: "spell.oneshot", what: "Largest spell hit ÷ the most fragile starter's HP (any caster, any level)", value: fmt(peaks.hitOfFrail), band: `≤ ${BIGGEST_HIT} (the largest weapon hit)`, ok: peaks.hitOfFrail <= BIGGEST_HIT + 1e-9, source: "content §2.7 (no one-shots), D-spells-9" });
  add({ id: "spell.pair", what: "Opening Frostbloom + Wishfall centre ÷ the most fragile starter's HP", value: fmt(peaks.pairOfFrail), band: "< 1 (the pair alone never kills)", ok: peaks.pairOfFrail < 1, source: "content §2.7, D-spells-9" });
  add({ id: "spell.instant", what: "Largest unwarned spell hit (Frostbloom) ÷ base HP", value: fmt(peaks.instantOfBase), band: `< ${TELEGRAPH_SHARE}`, ok: peaks.instantOfBase < TELEGRAPH_SHARE, source: "content §0 (telegraph floors)" });
  add({ id: "spell.telegraph", what: "Wishfall's warning (s) for a hit of up to " + fmt(peaks.hitOfBase) + " of base HP", value: fmt(WISHFALL.telegraphS), band: peaks.hitOfBase >= TELEGRAPH_SHARE ? `≥ ${TELEGRAPH_S}` : "any", ok: peaks.hitOfBase < TELEGRAPH_SHARE || WISHFALL.telegraphS >= TELEGRAPH_S, source: "content §0 (≥ 40% HP warns ≥ 1.2 s), D-spells-6" });

  const dom = dominations();
  add({ id: "starter.dominance", what: "Starters at least as good as another on every stat", value: dom.length ? dom.map((d) => d.join(" > ")).join(", ") : "none", band: "none", ok: dom.length === 0, source: "issue #9" });
  const leaders = roleLeaders();
  const leads = STARTERS.map((s) => Object.values(leaders).filter((names) => names.includes(s.name)).length);
  // The plain Traveller (#80) is the baseline by design: it leads nothing and has the base numbers.
  STARTERS.forEach((s, i) => {
    if (i === PLAIN_STARTER) return;
    add({ id: `starter.${s.id}.role`, what: `${s.name} leads roles`, value: String(leads[i]), band: `1–${Object.keys(leaders).length - 1}`, ok: leads[i]! >= 1 && leads[i]! < Object.keys(leaders).length, source: "issue #9 (each plays differently, none strictly best)" });
  });
  const plain = STARTER_STATS[PLAIN_STARTER]!;
  const plainBase = plain.hp === 1 && plain.speed === 1 && plain.dodgeCooldown === BASE_MOVE.dodgeCooldown && (plain.spellPower ?? 1) === 1;
  add({ id: "starter.plain.base", what: `${STARTERS[PLAIN_STARTER]!.name}: HP, pace, roll and spell power at the base, leads ${leads[PLAIN_STARTER]} roles`, value: plainBase ? "base" : "not base", band: "base, leads 0", ok: plainBase && leads[PLAIN_STARTER] === 0, source: "#80 (an ordinary traveller, no special stats)" });
  const worst = Math.min(...duelResults().map((r) => Math.min(r.ratio, 1 / r.ratio)));
  add({ id: "starter.duels", what: "Most lopsided starter duel (loser's speed ÷ winner's)", value: fmt(worst), band: "≥ 0.6", ok: worst >= 0.6, source: "D-balance-4 (no hopeless matchup)" });

  out.push(...buildChecks());
  // Attuned on the strongest caster: still no spell one-shot, and the opening pair still doesn't kill.
  const attuned = buildStats(["magic_attuned"]).spellPower;
  add({ id: "build.spell.oneshot", what: "Largest spell hit with Attuned ÷ the most fragile starter's HP", value: fmt(peaks.hitOfFrail * attuned), band: `≤ ${BIGGEST_HIT}`, ok: peaks.hitOfFrail * attuned <= BIGGEST_HIT + 1e-9, source: "content §2.7 (no one-shots), #81" });
  add({ id: "build.spell.pair", what: "Opening Frostbloom + Wishfall with Attuned ÷ the most fragile starter's HP", value: fmt(peaks.pairOfFrail * attuned), band: "< 1", ok: peaks.pairOfFrail * attuned < 1, source: "content §2.7, D-spells-9, #81" });
  return out;
}

function classOf(f: Family): string {
  return f === "kunai" ? "ranged" : ["sunbrand", "riverstaff", "axe", "hammer", "boarspear"].includes(f) ? "melee" : ["hexquill", "emberglass", "stormcoil", "lantern"].includes(f) ? "magic" : "ranged";
}

function planetOf(npcId: string): string {
  return npcId === "bramblehorn" ? "arcadia" : npcId === "fenstalker" ? "hollowmere" : "meridian";
}

/** The build tree's checks (#81): every build's floor and its PvP and PvE edges, and each guard weapon tier's share through the guard. */
export function buildChecks(): Check[] {
  const out: Check[] = [];
  const add = (c: Check) => out.push(c);
  // --- the build tree (#81, content §1.6): plain, focused (each branch first) and spread builds at levels 5, 10 and 20
  for (const r of buildRows()) {
    const id = `build.${r.build.replace(/\s+/g, "-").toLowerCase()}.L${r.level}`;
    add({ id: `${id}.floor`, what: `${r.build} build at level ${r.level}: fastest kill of the most fragile plain starter (${r.fastestFamily}, ${r.fastestHits} hits, server cadence)`, value: fmt(r.fastestTtk), band: `≥ ${STARTER_TTK_FLOOR} s and ≥ 2 hits`, ok: r.fastestTtk >= STARTER_TTK_FLOOR - 1e-9 && r.fastestHits >= 2, source: "D-balance-4 hard floor, held for every build" });
    add({ id: `${id}.edge`, what: `${r.build} build at level ${r.level}: PvP edge over plain (best damage × lasting under a plain attacker, ${r.edgeWeapon}; HP, rolls, guard, Last Breath, tonics)`, value: fmt(r.edge), band: `${BUILD_EDGE[0]}–${BUILD_EDGE[1]}`, ok: inBand(r.edge, ...BUILD_EDGE), source: "#81 (a choice, not a lock-in: in band like a starter's light layer)" });
    add({ id: `${id}.pve`, what: `${r.build} build at level ${r.level}: PvE edge over plain (best damage × lasting under the level's creatures, ${r.pveWeapon}; HP, rolls, guard, Last Breath, tonics)`, value: fmt(r.pveEdge), band: `${BUILD_EDGE[0]}–${BUILD_EDGE[1]}`, ok: inBand(r.pveEdge, ...BUILD_EDGE), source: "#81 (build tree review 4)" });
  }
  // Every guard weapon tier: what gets through a guard with the tree's block nodes ÷ what gets through a plain guard.
  const guardBuild = buildStats(TREE.map((n) => n.id));
  for (const fam of GUARD_FAMILIES) {
    WEAPONS.find((w) => w.id === fam)!.tiers.forEach((t, i) => {
      if (!t.block) return;
      const keep = (1 - Math.min(BLOCK_CAP, t.block + guardBuild.block)) / (1 - t.block);
      add({ id: `build.guard.${fam}.t${i + 1}`, what: `${fam} T${i + 1}: share through the guard with every block node ÷ plain (block ${fmt(t.block)} → ${fmt(Math.min(BLOCK_CAP, t.block + guardBuild.block))})`, value: fmt(keep), band: `≥ ${GUARD_KEEP}`, ok: keep >= GUARD_KEEP - 1e-9, source: "#81 (build tree review 4: T2 Sunbrand 75% → 90%)" });
    });
  }
  return out;
}
