// `pnpm balance`: prints the balance model's tables for the shipped catalogues and every band check;
// exits 1 when any number left its band (D-balance-1). `--failures` prints only the failed checks,
// `--json` prints everything as JSON.

import { STARTERS } from "../../packages/shared/src/content/weapons.ts";
import { STARTER_STATS, starterMaxHp, starterMove, starterSpellPower } from "../../packages/shared/src/content/starters.ts";
import { maxHp } from "../../packages/shared/src/content/progression.ts";
import { gatedTier } from "./model.ts";
import { checks, STORY_FLOOR, STORY_WASTED_MAX } from "./bands.ts";
import {
  affordability, bossRows, COMBAT_FAMILIES, siteVisits, SITE_TRIP_S, creatureRows, duelWins, frailHp, novaHeadshotLevels, progression, pvpCell, PVP_LEVELS, roleLeaders,
  encounterGaps, regenSafety, SPELL_LEVELS, spellPeaks, spellRows, starterRoles, weaponTable, buildRows,
  COLLECT_PIECE_S, MISSION_TRIP_S, missionVisits, OVERHEAD_S, ROUTES, routeRun, RUN_SHARE, STORY, STORY_STEPS, storyStepPay,
} from "./model.ts";
import { MISSION_BY_ID } from "../../packages/shared/src/content/missions.ts";
import { REGEN } from "../../packages/shared/src/content/progression.ts";

const args = new Set(process.argv.slice(2));
const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "∞");

function table(title: string, head: string[], rows: (string | number)[][]) {
  const cells = [head, ...rows.map((r) => r.map(String))];
  const w = head.map((_, i) => Math.max(...cells.map((r) => (r[i] ?? "").length)));
  console.log(`\n## ${title}\n`);
  cells.forEach((r, k) => {
    console.log(r.map((c, i) => (i === 0 ? c.padEnd(w[i]!) : c.padStart(w[i]!))).join("  "));
    if (k === 0) console.log(w.map((n) => "-".repeat(n)).join("  "));
  });
}

const all = checks();
const failed = all.filter((c) => !c.ok);

if (args.has("--json")) {
  console.log(JSON.stringify({ weapons: weaponTable(), pvp: COMBAT_FAMILIES.flatMap((fam) => PVP_LEVELS.map((l) => pvpCell(fam, l))), creatures: creatureRows(), bosses: bossRows(), sites: siteVisits(), progression: progression(), storyProgression: progression(STORY), storySteps: routeRun(STORY).steps, storyStepPay: storyStepPay(), wastedXp: Object.fromEntries(ROUTES.map((r) => [r.id, routeRun(r).wastedXp])), missions: missionVisits(STORY), shop: affordability(), starters: starterRoles(), builds: buildRows(), spells: spellRows(), spellPeaks: spellPeaks(), checks: all }, null, 2));
} else if (!args.has("--failures")) {
  console.log("# FIRSTLIGHT balance report (tools/balance; D-balance-1)");
  table("Weapon DPS at the tier's gate level (sustained: 60 s with reloads, heat and cooldowns; burst: first 3 s with headshots)",
    ["Weapon", "T", "Lv", "Sustained", "Burst", "Biggest hit"],
    weaponTable().map((r) => [r.name, r.tier, r.level, f(r.sustainedDps, 1), f(r.burstDps, 1), r.biggestHit]));
  table("PvP time to kill at equal level, gated tier, base HP (s from the first hit / hits; opener = with heavies and specials; best = plus headshots)",
    ["Weapon", ...PVP_LEVELS.map((l) => `L${l}`), ...PVP_LEVELS.map((l) => `L${l} opener`), ...PVP_LEVELS.map((l) => `L${l} best`)],
    COMBAT_FAMILIES.map((fam) => {
      const cs = PVP_LEVELS.map((l) => pvpCell(fam, l));
      return [fam, ...cs.map((c) => `${f(c.ttk)}/${c.hits}`), ...cs.map((c) => `${f(c.openerTtk)}/${c.openerHits}`), ...cs.map((c) => `${f(c.bestTtk)}/${c.bestHits}`)];
    }));
  const frail = STARTER_STATS.reduce((m, s, i) => (s.hp < STARTER_STATS[m]!.hp ? i : m), 0);
  table(`The hard floor at the server's accepted cadence (0.85 × rate, 0.9 × charge: a modified client) against ${STARTERS[frail]!.name}, the most fragile starter, heavies, specials and headshots included (s / hits; ≥ 0.75 s and 2 hits, D-balance-6)`,
    ["Weapon", ...PVP_LEVELS.map((l) => `L${l}`)],
    COMBAT_FAMILIES.map((fam) => [fam, ...PVP_LEVELS.map((l) => {
      const c = pvpCell(fam, l, starterMaxHp(frail, l), fam === "fists" ? 0 : gatedTier(l), "server");
      return c.bestTtk < c.openerTtk ? `${f(c.bestTtk)}/${c.bestHits}` : `${f(c.openerTtk)}/${c.openerHits}`;
    })]));
  table("Creatures at their levels (player on level; TTK = solo, starter weapons min/median/max; margin = pack-kills-player at 50% hits ÷ pack clear)",
    ["Creature", "Tier", "Lv", "HP", "TTK min", "TTK med", "TTK max", "Kills player", "Pack", "Margin"],
    creatureRows().map((r) => [r.name, r.tier, r.enemyLevel, r.hp, f(r.ttkMin), f(r.ttkMedian), f(r.ttkMax), f(r.killsPlayerS, 1), r.packSize, f(r.margin)]));
  table("Bosses: two on-level players, median starter weapon, 70% uptime", ["Boss", "Lv", "HP₂", "Kill (min)"], bossRows().map((b) => [b.id, b.level, b.hp2, f(b.killMin, 1)]));
  const rg = regenSafety();
  table(`Out-of-combat regeneration (#77): ${REGEN.PER_SEC * 100}% of max HP a second after ${REGEN.DELAY_S} s without damage taken or dealt`, ["Number", "Value", "Must be"], [
    ["Longest pause between a hostile creature's attacks", `${f(rg.creatureGapS)} s (${rg.creatureGapId})`, `< ${REGEN.DELAY_S} s`],
    ["Slowest starter weapon's time between attacks", `${f(rg.starterSwingS)} s`, `< ${REGEN.DELAY_S} s`],
    ["0 to full health", `${f(rg.fullS, 0)} s`, "≥ 60 s"],
    ["HP it would add while the quickest regular kills an idle player (if it ran)", `${f(rg.regenInFightShare * 100, 0)}% of max`, "never runs in a fight"],
    ...encounterGaps().map((e) => [
      `Longest pause in ${e.kind} ${e.id} (${e.where})`,
      `${f(e.gapS)} s`,
      e.kind === "race" || e.kind === "collect" ? "no encounter" : REGEN.PAUSED_IN.includes(e.kind) ? "regen held for the encounter" : `< ${REGEN.DELAY_S} s`,
    ]),
  ]);
  table(`Wild sites on the route (content §3.7): done once at the band's lower level; fight = the guardian and its pack one after another, + ${SITE_TRIP_S} s for the trip`,
    ["Site", "Done at L", "Discovery XP", "Fight XP", "Coins (chest + kills)", "Minutes"],
    siteVisits().map((v) => [v.id, v.level, v.discoveryXp, v.fightXp, v.coins, f(v.minutes, 1)]));
  const prog = progression();
  table(`Missions on the routes (D-balance-9): a hunt is its kills (+ ${OVERHEAD_S} s search each); anything else ${MISSION_TRIP_S} s out from the giver, then its task (a collect ${COLLECT_PIECE_S} s a piece, or ${RUN_SHARE} of a race's or timed collect's limit; a defend its hold)`,
    ["Mission", "Opens at L", "Reward XP", "Kill XP", "Coins (reward + kills)", "Minutes"],
    missionVisits(STORY).map((v) => [v.id, v.level, v.rewardXp, v.killXp, v.coins, f(v.minutes, 1)]));
  for (const route of ROUTES) {
    const rows = progression(route);
    table(`Progression for the player who ${route.name} (20 s between kills; missions and wild sites at the level they open, or later if the player is busy; XP past a level carries on)`,
      ["Level", "Area", "XP/min", "Coins/min", "Minutes", "Reached at", "Coins at start"],
      rows.map((r) => [r.level, r.area, f(r.xpPerMin, 0), f(r.coinsPerMin, 1), f(r.minutes, 1), f(r.reachedAt, 1), Math.round(r.coinsAtStart)]));
  }
  const run = routeRun(STORY);
  const pay = new Map(storyStepPay().map((p) => [p.id, p]));
  table(`The story player's chain steps: the level each opens at (its recommended low end), the level the player is when done, and when (min); what it paid (turn-in + hunt kills) against farming its minutes on-level (≥ ${STORY_FLOOR}, D-balance-11)`,
    ["Step", "Opens at L", "Done at L", "Recommended", "Done at (min)", "XP", "Farmed XP", "÷ farmed"],
    run.steps.filter((s) => STORY_STEPS.includes(s.id)).map((s) => {
      const p = pay.get(s.id);
      return [s.id, s.at, s.level, MISSION_BY_ID.get(s.id)!.recLevel.join("–"), f(s.doneAt, 1), f(s.xp, 0), p ? f(p.farmXp, 0) : "at cap", p ? f(p.ratio) : "–"];
    }));
  for (const route of ROUTES) console.log(`XP past the cap for the player who ${route.name}: ${f(routeRun(route).wastedXp, 0)} (the story player's ≤ ${STORY_WASTED_MAX}, D-balance-11)`);
  table("Shop: first level a one-life purse covers the price (T3 after buying the T2 and ~100 of tonics), skipping the story / doing it", ["Item", "Price", "Gate", "Affordable at", "Doing the story"], affordability(prog).map((a, i) => [a.item, a.price, a.gate, a.affordableAt, affordability(progression(STORY))[i]!.affordableAt]));
  const roles = starterRoles();
  const wins = duelWins();
  table("Starters (issue #9): stats and what each is best at",
    ["Starter", "HP L1", "Run/Sprint", "Dodge cd", "Spell×", "Duel wins /16", "Pack clear s", "Traits"],
    STARTERS.map((s, i) => [s.name, starterMaxHp(i, 1), `${f(starterMove(i).run)}/${f(starterMove(i).sprint)}`, f(starterMove(i).dodgeCooldown), f(STARTER_STATS[i]!.spellPower ?? 1), wins[i]!, f(roles[i]!.packClear), STARTER_STATS[i]!.traits.join(", ")]));
  const sp = spellRows();
  const cell = (r: (typeof sp)[number]) => (r.frostbloom ? `${r.frostbloom} / ${r.wishfall || "–"} / ${r.ward || "–"}` : "–");
  table("Spells per starter (content §2.7 × the starter's spell power, §8.5): Frostbloom / Wishfall centre / ward shell, as the server lands them",
    ["Starter", "Spell×", ...SPELL_LEVELS.map((l) => `L${l} (HP ${maxHp(l)})`)],
    STARTERS.map((s, i) => [s.name, f(starterSpellPower(i)), ...SPELL_LEVELS.map((l) => cell(sp.find((r) => r.starter === i && r.level === l)!))]));
  const peaks = spellPeaks();
  console.log(`\nSpell peaks (any caster, any level): Wishfall centre ${f(peaks.hitOfBase * 100, 0)}% of base HP, ${f(peaks.hitOfFrail * 100, 0)}% of the most fragile starter's; Frostbloom ${f(peaks.instantOfBase * 100, 0)}% of base HP; the opening pair ${f(peaks.pairOfFrail * 100, 0)}% of the most fragile starter's.`);
  console.log("Known dip (D-spells-9, not a check): a Frostbloom and a Stillshot headshot landing together kill a full-HP equal-level target within 5 m at levels");
  for (const [i, s] of STARTERS.entries()) console.log(`  ${s.name.padEnd(12)} × ${f(starterSpellPower(i))}: base HP [${novaHeadshotLevels(starterSpellPower(i)).join(", ") || "none"}] · most fragile starter [${novaHeadshotLevels(starterSpellPower(i), frailHp).join(", ") || "none"}]`);
  console.log("\nRole leaders:", Object.entries(roleLeaders()).map(([k, v]) => `${k}: ${v.join(", ")}`).join(" · "));
  table("Build tree (#81, content §1.6): plain, focused (each branch first) and spread builds on a base starter",
    ["Build", "Level", "Points", "Max HP (plain)", "Fastest kill of the most fragile plain starter", "PvP edge", "PvE edge", "Nodes"],
    buildRows().map((r) => [r.build, r.level, r.points, `${r.hp} (${r.plainHp})`, `${f(r.fastestTtk)} s · ${r.fastestFamily} · ${r.fastestHits} hits`, `${f(r.edge)} ${r.edgeWeapon}`, `${f(r.pveEdge)} ${r.pveWeapon}`, r.nodes.join(" ") || "none"]));
  console.log(`\n## Checks: ${all.length - failed.length}/${all.length} in band`);
}
if (!args.has("--json")) {
  for (const c of failed) console.log(`FAIL ${c.id}: ${c.what} = ${c.value} (band ${c.band}; ${c.source})`);
  if (!failed.length) console.log("All checks in band.");
}
process.exitCode = failed.length ? 1 : 0;
