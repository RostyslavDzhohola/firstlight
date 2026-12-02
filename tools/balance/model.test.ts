import { describe, expect, it } from "vitest";
import { WEAPONS } from "../../packages/shared/src/content/weapons.ts";
import { npcDef } from "../../packages/shared/src/content/npcs.ts";
import { STARTER_STATS, starterMaxHp } from "../../packages/shared/src/content/starters.ts";
import { LEVEL_CAP } from "../../packages/shared/src/content/progression.ts";
import { buildChecks, checks, STORY_FLOOR, STORY_WASTED_MAX } from "./bands.ts";
import { clampHits, closingTime, creatureTimeline, damageBy, dodgeFactor, gatedTier, hitTimeline, MISSION_LEVEL, MISSION_TRIP_S, missionVisit, novaHeadshotLevels, OVERHEAD_S, progression, pvpCell, routeRun, SERVER_CHARGE_ALLOWANCE, SERVER_RATE_ALLOWANCE, SITE_TRIP_S, siteVisits, spellPeaks, spellRows, STORY, STORY_STEPS, storyStepLevel, storyStepPay, timeToKill } from "./model.ts";
import { MISSION_BY_ID, MISSIONS } from "../../packages/shared/src/content/missions.ts";
import { siteDiscoveryXp, WILD_SITES } from "../../packages/shared/src/content/wildSites.ts";
import { buildStats, NEUTRAL_BUILD, TREE_BY_ID, type BuildStats } from "../../packages/shared/src/content/tree.ts";

const w = (id: string) => WEAPONS.find((x) => x.id === id)!;

describe("weapon timeline (hand-checked against combat.ts consumeAttack)", () => {
  it("magazine: 24 rounds 0.25 s apart, then a 1.4 s reload", () => {
    const hits = hitTimeline(w("carbine"), 0, 1, "plain", 8);
    expect(hits.slice(0, 3).map((h) => h.t)).toEqual([0, 0.25, 0.5]);
    expect(hits[23]!.t).toBeCloseTo(5.75);
    expect(hits[24]!.t).toBeCloseTo(5.75 + 1.4);
    expect(hits.every((h) => h.dmg === 9)).toBe(true);
  });

  it("heat cools one shot per second: Hexquill I overheats on the 20th shot (1 + 0.6 × 19 ≥ 12), then 1.5 s lockout", () => {
    const hits = hitTimeline(w("hexquill"), 0, 1, "plain", 10);
    expect(hits[19]!.t).toBeCloseTo(19 * 0.4);
    expect(hits[20]!.t).toBeCloseTo(19 * 0.4 + 1.5);
  });

  it("the level multiplier rounds per hit: Sunbrand II at L6 hits for round(24 × 1.15) = 28", () => {
    expect(hitTimeline(w("sunbrand"), 1, 6, "plain", 1)[0]!.dmg).toBe(28);
  });

  it("melee damage lands on the press, as the server's melee() applies it (review finding 3; the windup is no delay)", () => {
    const hits = hitTimeline(w("sunbrand"), 0, 1, "plain", 1);
    expect(w("sunbrand").windup).toBeGreaterThan(0);
    expect(hits.map((h) => +h.t.toFixed(2))).toEqual([0, 0.45, 0.9]);
    // A charged heavy too: the axe's pre-charged chop lands at t = 0, the next light one rate later.
    const axe = hitTimeline(w("axe"), 0, 1, "full", 1);
    expect(axe.map((h) => [+h.t.toFixed(2), h.dmg])).toEqual([[0, 66], [w("axe").tiers[0].rate, 30]]);
  });

  it("charged heavies open and then wait out their cooldown", () => {
    const hits = hitTimeline(w("axe"), 0, 1, "full", 7);
    expect(hits[0]!.dmg).toBe(66);
    expect(hits.filter((h) => h.dmg === 66).length).toBe(2); // t ≈ 0.25 and again ≥ 6 s later
    expect(hits.find((h, i) => i > 0 && h.dmg === 66)!.t - hits[0]!.t).toBeGreaterThanOrEqual(6);
  });

  it("bows chain full draws at max(rate, draw)", () => {
    const def = w("longbow");
    const hits = hitTimeline(def, 0, 1, "plain", 3);
    expect(hits.map((h) => h.t)).toEqual([0, def.tiers[0].rate, 2 * def.tiers[0].rate]);
    expect(hits[0]!.dmg).toBe(45);
  });
});

describe("the server's accepted cadence (review finding 1)", () => {
  it("consumeAttack lets an attack through at 0.85 × the rate; melee() takes a heavy charged 0.9 × heavyTime", () => {
    expect([SERVER_RATE_ALLOWANCE, SERVER_CHARGE_ALLOWANCE]).toEqual([0.85, 0.9]);
    const carbine = hitTimeline(w("carbine"), 0, 1, "plain", 1, { cadence: "server" });
    expect(carbine.slice(0, 3).map((h) => +h.t.toFixed(4))).toEqual([0, 0.2125, 0.425]);
    // Nothing pre-charged: the first chop needs 0.9 × 0.8 s of charge, the light after it 0.85 × the rate.
    const axe = hitTimeline(w("axe"), 0, 1, "full", 2, { cadence: "server", preheld: false });
    expect(axe.slice(0, 2).map((h) => [+h.t.toFixed(3), h.dmg])).toEqual([[0.72, 66], [+(0.72 + 0.85 * w("axe").tiers[0].rate).toFixed(3), 30]]);
    // Reloads are exact: the Stillshot's 4th shot then a 2.2 s reload, not 0.85 × it.
    const still = hitTimeline(w("stillshot"), 0, 1, "plain", 10, { cadence: "server" });
    expect(still[4]!.t - still[3]!.t).toBeCloseTo(2.2);
  });

  it("the L1 axe's chop + light on an 88-HP Hinoko: 0.68 s at the old 0.8 s rate, ≥ 0.75 s and two hits now", () => {
    const hinoko = STARTER_STATS.findIndex((s) => s.id === "ninja");
    expect(starterMaxHp(hinoko, 1)).toBe(88);
    const c = pvpCell("axe", 1, 88, 0, "server");
    expect(c.openerHits).toBe(2);
    expect(c.openerTtk).toBeCloseTo(0.85 * w("axe").tiers[0].rate, 5);
    expect(c.openerTtk).toBeGreaterThanOrEqual(0.75);
    expect(0.85 * 0.8).toBeLessThan(0.75); // the old rate, under the floor
    expect(pvpCell("axe", 1, 88).openerTtk).toBeCloseTo(w("axe").tiers[0].rate, 5); // the shipped client's cadence
  });
});

describe("the Ember Seal (review finding 2, D-balance-7)", () => {
  const kunai = w("kunai");
  const seal = w("ember_seal");
  const isSeal = (h: { dmg: number }) => h.dmg === seal.tiers[0].damage;

  it("after a seal the next dart waits the rate gate (castSpecial calls markAttack)", () => {
    const rate = kunai.tiers[0].rate;
    const hits = hitTimeline(kunai, 0, 1, "full", 20);
    expect([hits[0]!.t, hits[0]!.dmg]).toEqual([0, seal.tiers[0].damage]); // pre-held, cast at t = 0
    expect(hits[1]!.t).toBeCloseTo(rate); // not at once
    const server = hitTimeline(kunai, 0, 1, "full", 20, { cadence: "server" });
    expect(server[1]!.t).toBeCloseTo(0.85 * rate);
    // Every seal after the opener: held 0.4 s after the last dart, and the next dart a full rate after it.
    const seals = hits.map((h, i) => [h, i] as const).filter(([h]) => isSeal(h)).slice(1);
    expect(seals.length).toBeGreaterThan(0);
    for (const [h, i] of seals) {
      expect(h.t - hits[i - 1]!.t).toBeGreaterThanOrEqual(kunai.tiers[0].heavyTime! - 1e-9);
      expect(hits[i + 1]!.t - h.t).toBeGreaterThanOrEqual(rate - 1e-9);
      expect(h.t - seals[0]![0].t).toBeGreaterThanOrEqual(0); // and on its 8 s cooldown
    }
    expect(seals[0]![0].t).toBeGreaterThanOrEqual(kunai.tiers[0].cooldown!);
  });

  it("nothing pre-held (a duel): darts first, the seal 0.4 s after a dart once the hold is done", () => {
    const hits = hitTimeline(kunai, 0, 1, "full", 2, { preheld: false });
    expect(hits[0]!.t).toBe(0);
    expect(isSeal(hits[0]!)).toBe(false);
    const first = hits.findIndex(isSeal);
    expect(hits[first]!.t - hits[first - 1]!.t).toBeCloseTo(kunai.tiers[0].heavyTime!);
  });
});

describe("the headshot floor (review finding 4, D-balance-8)", () => {
  it("every weapon's best-play TTK (headshots, heavies, specials) is gated at every level against §2.5's 1.4 s", () => {
    const all = checks();
    for (const f of ["scatterpipe", "longbow", "stillshot", "kunai", "carbine"]) {
      for (const l of [1, 6, 12, 20]) expect(all.find((c) => c.id === `pvp.best.${f} L${l}`)?.ok).toBe(true);
    }
    // And the hard floor counts headshots against every starter body at the server's cadence.
    expect(all.some((c) => c.id === "pvp.floor.kunai L12.ninja" && c.what.includes("headshots"))).toBe(true);
  });

  it("the L1 Scatterpipe: two ×1.5 head volleys (63 each) killed in 0.9 s; pellets take no head bonus now", () => {
    const sp = w("scatterpipe");
    expect(sp.tiers.map((t) => t.headMult)).toEqual([1, 1, 1]);
    const c = pvpCell("scatterpipe", 1);
    expect([c.bestTtk, c.bestHits]).toEqual([c.ttk, c.hits]); // best play is the body volley: 1.8 s / 3
    expect(c.bestTtk).toBeGreaterThanOrEqual(1.4);
  });

  it("the gate catches a weapon under the floor (the old ×1.5 pellets)", () => {
    const sp = w("scatterpipe") as { tiers: { headMult?: number }[] };
    try {
      for (const t of sp.tiers) t.headMult = 1.5;
      const c = pvpCell("scatterpipe", 1);
      expect([+c.bestTtk.toFixed(2), c.bestHits]).toEqual([0.9, 2]);
      expect(checks().find((x) => x.id === "pvp.best.scatterpipe L1")?.ok).toBe(false);
    } finally {
      for (const t of sp.tiers) t.headMult = 1;
    }
  });

  it("the Ember Seal's fireball head hit takes the seal's own headMult, 1 for an explosive", () => {
    const seal = w("ember_seal");
    expect(seal.tiers.map((t) => t.headMult)).toEqual([1, 1, 1]);
    const best = hitTimeline(w("kunai"), 0, 1, "best", 1);
    expect(best[0]!.dmg).toBe(seal.tiers[0].damage);
  });
});

describe("damage and burn", () => {
  it("burn burns continuously and refreshes, never stacks", () => {
    expect(timeToKill([{ t: 0, dmg: 24, burn: 4 }], 30)!.t).toBeCloseTo(1.5);
    // Two burning hits 1 s apart: the burn runs 0 → 4 s at 4/s (16), plus the two hits.
    expect(damageBy([{ t: 0, dmg: 10, burn: 4 }, { t: 1, dmg: 10, burn: 4 }], 10)).toBeCloseTo(36);
  });

  it("timeToKill counts direct hits", () => {
    expect(timeToKill([{ t: 0, dmg: 40 }, { t: 1, dmg: 40 }, { t: 2, dmg: 40 }], 100)).toEqual({ t: 2, hits: 3 });
    expect(timeToKill([{ t: 0, dmg: 40 }], 100)).toBeNull();
  });
});

describe("PvP cells match content §2.5 where the content's numbers still hold", () => {
  it.each([
    ["sunbrand", 1, 2.25, 6],
    ["riverstaff", 1, 2.8, 8],
    ["carbine", 1, 2.75, 12],
    ["scatterpipe", 1, 1.8, 3],
    ["stillshot", 1, 2.8, 3],
    ["longbow", 1, 2.8, 3], // rate 1.4 (D-balance-8; §2.5 listed 2.7)
    ["longbow", 12, 2.8, 3], // §2.5 listed 2.3
  ] as const)("%s at L%i: %f s / %i hits", (fam, level, t, hits) => {
    const c = pvpCell(fam, level);
    expect(c.ttk).toBeCloseTo(t, 5);
    expect(c.hits).toBe(hits);
  });

  it("gated tiers: T1 below 6, T2 6–11, T3 from 12", () => {
    expect([1, 5, 6, 11, 12, 20].map(gatedTier)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe("creatures and the AI clamps", () => {
  it("one hit ≤ 35% of max HP, any 1.5 s window ≤ 80%", () => {
    const out = clampHits([{ t: 0, dmg: 50 }, { t: 0.5, dmg: 50 }, { t: 1, dmg: 50 }, { t: 2, dmg: 50 }], "regular", 100);
    expect(out.map((h) => h.dmg)).toEqual([35, 35, 10, 35]);
  });

  it("a Hopbit hops on its 1.2 s cooldown, each hop landing 0.5 s after its telegraph starts", () => {
    const hits = creatureTimeline(npcDef("hopbit"), 1, 3);
    expect(hits.map((h) => +h.t.toFixed(2))).toEqual([0.5, 1.7, 2.9]);
    expect(hits[0]!.dmg).toBe(6);
  });
});

describe("duels", () => {
  it("closing: a 2 m melee sprinting 8 m/s at a ranged starter standing 10 m away needs 1 s", () => {
    expect(closingTime(2, 8, 25, 9)).toBeCloseTo(1, 1);
    // Two melee close together: (10 − 2.4) / (8 + 8) ≈ 0.48 s.
    expect(closingTime(2.4, 8, 2.4, 8)).toBeCloseTo(0.48, 1);
  });

  it("rolling: i-frames on half the cooldowns raise effective HP", () => {
    expect(dodgeFactor(1.25)).toBeCloseTo(1 / (1 - 0.1), 5);
  });
});

describe("spells and the starters' spell power", () => {
  it("each starter's spells are the base numbers times its spell power, rounded like a landed hit", () => {
    const row = (name: string, level: number) => spellRows().find((r) => r.name === name && r.level === level)!;
    // Level 9, base: Frostbloom 24 × 1.24 = 29.76, Wishfall 60 × 1.24 = 74.4, ward 30% of max HP.
    expect(row("Kappa", 9)).toMatchObject({ power: 1, frostbloom: 30, wishfall: 74, ward: 54 });
    expect(row("Hexwick", 9)).toMatchObject({ power: 1.15, frostbloom: 34, wishfall: 86, ward: 56 });
    expect(row("Brother Ash", 9)).toMatchObject({ power: 0.9, frostbloom: 27, wishfall: 67, ward: 55 });
    // Below a spell's level there is nothing to show.
    expect(row("Hexwick", 3)).toMatchObject({ frostbloom: 29, wishfall: 0, ward: 0 });
  });

  it("no spell is a one-shot and the opening pair never kills, whoever casts at whomever", () => {
    const p = spellPeaks();
    expect(p.hitOfBase).toBeCloseTo(79 / 150, 6); // Hexwick's Wishfall at level 6
    expect(p.hitOfFrail).toBeCloseTo(79 / 132, 6); // …on Hinoko
    expect(p.pairOfFrail).toBeLessThan(1);
    expect(p.instantOfBase).toBeLessThan(0.4);
  });

  it("the known dip: a Frostbloom with a Stillshot headshot, at the levels a new tier opens", () => {
    expect(novaHeadshotLevels(1)).toEqual([6, 12]);
    expect(novaHeadshotLevels(1.15)).toEqual([6, 7, 12, 13]);
    expect(novaHeadshotLevels(0.9)).toEqual([6]);
  });
});

describe("the shipped catalogues", () => {
  it("level 2 lands at the end of the one-minute tutorial", () => {
    expect(progression()[1]!.reachedAt).toBe(1);
  });

  it("puts every wild site on the route once, at its band's lower level, and the route is faster for it (review 2026-11-13)", () => {
    const v = siteVisits();
    expect(v.map((x) => x.id)).toEqual(WILD_SITES.map((s) => s.id));
    for (const [i, x] of v.entries()) {
      expect(x.level).toBe(WILD_SITES[i]!.levels[0]);
      expect(x.discoveryXp).toBe(siteDiscoveryXp(WILD_SITES[i]!));
      expect(x.fightXp).toBeGreaterThan(x.discoveryXp); // the fight is the reward; discovery a token
      expect(x.coins).toBeGreaterThanOrEqual(WILD_SITES[i]!.chest.coins);
      expect(x.minutes).toBeGreaterThan(SITE_TRIP_S / 60);
    }
    const wreck = progression().find((r) => r.level === 19)!;
    expect(wreck.minutes).toBeGreaterThan(v.at(-1)!.minutes); // the site's time is on the level it is done at
  });

  it("the story route does every chain step, each opening at its recommended low end and never before the step it requires (D-balance-9)", () => {
    const chain = MISSIONS.filter((m) => m.chain);
    expect(STORY_STEPS).toEqual(chain.map((m) => m.id));
    expect(STORY_STEPS.length).toBe(28);
    for (const m of chain) {
      expect(STORY.missionLevel[m.id], m.id).toBe(storyStepLevel(m.id));
      expect(storyStepLevel(m.id), m.id).toBeGreaterThanOrEqual(m.recLevel[0]);
      if (m.requires) expect(storyStepLevel(m.id), m.id).toBeGreaterThanOrEqual(storyStepLevel(m.requires));
    }
    for (const [id, L] of Object.entries(MISSION_LEVEL)) expect(STORY.missionLevel[id]).toBe(L);
    const run = routeRun(STORY);
    for (const id of [...STORY_STEPS, ...Object.keys(MISSION_LEVEL)]) expect(run.steps.filter((s) => s.id === id).length, id).toBe(1);
  });

  it("a mission takes its time: a hunt its kills, a find the trip, a defend the trip and its hold (D-balance-9)", () => {
    const at = (id: string, L: number) => missionVisit(MISSION_BY_ID.get(id)!, L);
    expect(at("MR3", 15).minutes).toBeCloseTo(MISSION_TRIP_S / 60);
    expect(at("MR3", 15).killXp).toBe(0);
    expect(at("MR4", 16).minutes).toBeCloseTo((MISSION_TRIP_S + MISSION_BY_ID.get("MR4")!.defend!.holdS) / 60);
    const a1 = at("A1", 3);
    expect(a1.killXp).toBeGreaterThan(0);
    expect(a1.minutes).toBeLessThan(8 * (10 + OVERHEAD_S) / 60);
    expect(a1.minutes).toBeGreaterThan(8 * OVERHEAD_S / 60);
  });

  it("XP past a level carries on: a turn-in worth two levels lifts the player two (D-balance-9)", () => {
    const m = MISSION_BY_ID.get("P1")!;
    const xp = m.reward.xp;
    try {
      (m.reward as { xp: number }).xp = 5000;
      const rows = progression(STORY);
      const run = routeRun(STORY);
      const p1 = run.steps.find((s) => s.id === "P1")!;
      // Done at level 2: its 5,000 XP lands the player past level 6 at once.
      expect(p1.level).toBe(2);
      for (const L of [3, 4, 5, 6]) expect(rows[L - 1]!.reachedAt, `L${L}`).toBeCloseTo(p1.doneAt);
    } finally {
      (m.reward as { xp: number }).xp = xp;
    }
  });

  it("the story's XP is D-balance-9's quarter, raised to the farming floor where that is higher (D-balance-11)", () => {
    // D-balance-9's values (the script's XP × 0.25, rounded to 5): no step pays less.
    const QUARTER: Record<string, number> = {
      P1: 40, P2: 190, P3: 365, P4: 550, AC1: 30, AC2: 60, AC3: 95, HM1: 165, HM2: 230, HM3: 300, LM1: 140, LM2: 175, LM3: 215,
      MR1: 465, MR2: 590, MR3: 665, MR4: 750, XW1: 55, XW2: 165, XW3: 240, XW4: 375, XW5: 525, XW6: 625, XW7: 700,
      SC1: 275, SC2: 365, SC3: 415, SC4: 540,
    };
    expect(Object.keys(QUARTER).sort()).toEqual([...STORY_STEPS].sort());
    const pay = new Map(storyStepPay().map((p) => [p.id, p]));
    expect(pay.size).toBe(STORY_STEPS.length); // every step below the cap
    const raised: string[] = [];
    for (const id of STORY_STEPS) {
      const xp = MISSION_BY_ID.get(id)!.reward.xp;
      expect(xp, id).toBeGreaterThanOrEqual(QUARTER[id]!);
      expect(xp % 5, id).toBe(0);
      const p = pay.get(id)!;
      expect(p.ratio, id).toBeGreaterThanOrEqual(STORY_FLOOR);
      if (xp > QUARTER[id]!) {
        raised.push(id);
        // The smallest multiple of 5 that meets the floor: 5 less would fall under it.
        expect(p.xp - 5, id).toBeLessThan(STORY_FLOOR * p.farmXp);
      }
    }
    // Only early steps sit under the floor at a quarter: the late ones are held there by the cap (D-balance-11).
    expect(raised.sort()).toEqual(["AC2", "AC3", "HM1", "LM1", "P1", "XW1"]);
  });

  it("the route counts the XP earned past the cap: none skipping the story, at most the band's doing it (D-balance-11)", () => {
    expect(routeRun().wastedXp).toBe(0);
    const story = routeRun(STORY);
    expect(story.wastedXp).toBeGreaterThan(0);
    expect(story.wastedXp).toBeLessThanOrEqual(STORY_WASTED_MAX);
    // What the story player still does at the cap is all past it.
    const atCap = story.steps.filter((s) => s.level >= LEVEL_CAP).reduce((t, s) => t + s.xp, 0);
    expect(story.wastedXp).toBeGreaterThanOrEqual(atCap - 1e-9);
  });

  it("every balance check is in band (run `pnpm balance` for the report)", () => {
    const failed = checks().filter((c) => !c.ok).map((c) => `${c.id}: ${c.value} (band ${c.band}; ${c.source})`);
    expect(failed).toEqual([]);
  });
});

describe("regeneration against bosses and trials (D-fixplay-2)", () => {
  it("covers every boss and trial, and every encounter whose pauses reach the delay is held", async () => {
    const { encounterGaps } = await import("./model.ts");
    const { REGEN } = await import("../../packages/shared/src/content/progression.ts");
    const gaps = encounterGaps();
    expect(gaps.map((g) => g.id)).toEqual(expect.arrayContaining(["tidewrath", "hollow_king", "the_receiver", "T1", "T2", "T3", "H4"]));
    // The plate window (8 s kneel + the attack spacing) reaches the delay: the reason for the hold.
    expect(gaps.find((g) => g.id === "tidewrath")!.gapS).toBeGreaterThanOrEqual(REGEN.DELAY_S);
    expect(gaps.find((g) => g.id === "T2")!.gapS).toBe(25);
    for (const g of gaps) if (g.gapS >= REGEN.DELAY_S) expect(REGEN.PAUSED_IN as readonly string[], g.id).toContain(g.kind);
  });
});

describe("the build tree's defensive nodes are in the checks (build tree review 4)", () => {
  /** Run the checks with one node's effect replaced; the node is put back whatever happens. */
  function failingWith(id: string, apply: (s: BuildStats) => void): string[] {
    const node = TREE_BY_ID.get(id)! as { apply: (s: BuildStats) => void };
    const real = node.apply;
    node.apply = apply;
    try {
      return buildChecks().filter((c) => !c.ok).map((c) => c.id);
    } finally {
      node.apply = real;
    }
  }

  it("the shipped tree is in band", () => {
    expect(buildChecks().filter((c) => !c.ok).map((c) => c.id)).toEqual([]);
  }, 30_000);

  it("a node pushed far out of range fails a check: Iron Guard +90 points (the review's mutation), Tonic Craft, Hardy, Second Roll", () => {
    expect(failingWith("blade_guard", (s) => void (s.block += 0.9))).toEqual(expect.arrayContaining(["build.guard.riverstaff.t1", "build.guard.sunbrand.t2"]));
    expect(failingWith("blade_guard", (s) => void (s.block += 0.9)).some((id) => /^build\..*\.(edge|pve)$/.test(id))).toBe(true);
    expect(failingWith("body_tonic_craft", (s) => void ((s.tonicHeal *= 4), (s.tonicCleanse = true))).some((id) => /^build\..*\.(edge|pve)$/.test(id))).toBe(true);
    expect(failingWith("body_hardy", (s) => void (s.hp *= 1.5)).some((id) => /^build\..*\.(edge|pve)$/.test(id))).toBe(true);
    expect(failingWith("body_second_roll", (s) => void (s.dodgeCharges = 6)).some((id) => /^build\..*\.(edge|pve)$/.test(id))).toBe(true);
  }, 120_000);

  it("each defensive node changes the effective HP the model gives a build", async () => {
    const { defense, effectiveHp, stream, hitTimeline: tl } = await import("./model.ts");
    const s = stream(tl(w("carbine"), 2, 20, "full", 120, { cadence: "server" }), 290)!;
    const plain = effectiveHp(s, defense(NEUTRAL_BUILD, 290, 1.25, 0.8));
    for (const id of ["body_second_roll", "body_tonic_craft", "body_last_breath", "blade_guard"]) {
      expect(effectiveHp(s, defense(buildStats([id]), 290, 1.25, 0.8)), id).toBeGreaterThan(plain);
    }
    expect(effectiveHp(s, defense(buildStats(["blade_guard"]), 290, 1.25, 0)), "no guard weapon: Iron Guard does nothing").toBeCloseTo(effectiveHp(s, defense(NEUTRAL_BUILD, 290, 1.25, 0)), 9);
  });
});
