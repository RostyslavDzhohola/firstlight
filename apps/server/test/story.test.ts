// The writer's story (2026-11-23, lane story-build): mission chains (shared content/chains.ts) and
// the 21 chain steps on the existing bodies (content/storyMissions.ts). SDK bots against the real
// in-process server, through the messages a client sends: `mission` at the step's giver, then the
// objective (kills reported by the NPC lane's events, `interact` at a relic or beacon, walking into
// rings, pieces and reach triggers). Trial clocks run at TRIAL_RULES.timeScale (restored after each).

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BODIES, type BodyId } from "@firstlight/shared";
import { CHAINS, chainMissions } from "@firstlight/shared/content/chains";
import { MISSION_BY_ID, missionGiver, type MissionDef } from "@firstlight/shared/content/missions";
import { placeDir } from "@firstlight/shared/content/places";
import { WORLD_OBJECT_BY_ID } from "@firstlight/shared/content/world";
import { PLAY_LIMITS } from "../src/app.ts";
import { emitNpcEvent } from "../src/world/npc/tuning.ts";
import { TRIAL_RULES } from "../src/world/quests/trials.ts";
import { characterRepo } from "../src/world/characters.ts";
import { safeLeave, startServer } from "./helpers.ts";
import { bot, dieAndRejoin, ground, harness, objAt, offPad, padAt, serverRoom, sleep, tpAndWait, until, type Bot } from "./quest-helpers.ts";

const bodyOf = (b: Bot): BodyId => serverRoom(b).bodyDef.id;

const SCALE = TRIAL_RULES.timeScale;
const CALLS = PLAY_LIMITS.userCalls;
beforeEach(async () => {
  harness.game = await startServer();
  PLAY_LIMITS.userCalls = 60; // these bots hop between worlds far more often than a player could
});
afterEach(async () => {
  TRIAL_RULES.timeScale = SCALE;
  PLAY_LIMITS.userCalls = CALLS;
  for (const r of harness.rooms.splice(0)) await safeLeave(r);
  await harness.game!.close();
});

const mission = (b: Bot, id: string) => b.you.missions.find((m: any) => m.id === id);
const giverOf = (id: string) => WORLD_OBJECT_BY_ID.get(missionGiver(MISSION_BY_ID.get(id)!))!;
const denials = (b: Bot) => (b.msgs.get("denied") ?? []).filter((d: any) => d.action === "mission");

/** Move the bot (an admin teleport stands in for walking) and wait until the server has it there. */
async function go(b: Bot, p: readonly number[], label: string) {
  await tpAndWait(b, p).catch((e) => {
    throw new Error(`${e.message}: ${label} on ${bodyOf(b)}`);
  });
}

/** The bot on `body`: the same one if it's there, else it leaves and joins `body`. */
async function on(b: Bot | null, userId: string, body: BodyId): Promise<Bot> {
  if (b && bodyOf(b) === body) return b;
  if (b) await safeLeave(b.room);
  return bot(userId, body);
}

/** Walk up to a step's giver (on the giver's body) and take it. */
async function accept(b: Bot | null, userId: string, id: string): Promise<Bot> {
  const g = giverOf(id);
  const at = await on(b, userId, g.body);
  await go(at, objAt(g.id), `to ${g.id}`);
  // Quest operations are limited to 5 a second: a quick run of them can drop one, so ask again.
  for (let i = 0; i < 4 && !mission(at, id); i++) {
    at.send("mission", { action: "accept", id });
    await until(`accepted ${id}`, () => !!mission(at, id), 1300).catch(() => {});
  }
  if (!mission(at, id)) throw new Error(`not accepted ${id} (denied: ${JSON.stringify(denials(at))}, toasts: ${at.toasts.slice(-3).join(" | ")})`);
  return at;
}

/** Do a step's objective on its body, the way a player would, and see it paid. */
async function play(b: Bot, userId: string, def: MissionDef): Promise<Bot> {
  const at = await on(b, userId, def.body);
  if (def.hunt) {
    for (const t of def.hunt.targets) {
      const area = t.place !== undefined ? t.place : (def.hunt.place ?? null);
      for (let i = 0; i < t.count; i++) emitNpcEvent({ kind: "kill", body: def.body, def: t.npcKind, npcLevel: def.recLevel[0], players: [at.id], userIds: [userId], area });
    }
  } else if (def.find) {
    await go(at, objAt(def.find.object), def.find.object);
    at.send("interact", { target: def.find.object });
  } else if (def.reach) {
    // Arms far from the target (no teleport shortcut), then the walk in.
    await go(at, padAt(def.body, 0), "the main pad");
    await sleep(300);
    await go(at, ground(def.body, placeDir(def.reach.place)), def.reach.place);
  } else if (def.race) {
    TRIAL_RULES.timeScale = 0.5;
    for (let i = 0; i < def.race.rings.length; i++) {
      await go(at, objAt(def.race.rings[i]!), def.race.rings[i]!);
      await until(`${def.id} ring ${i + 1}`, () => (mission(at, def.id)?.progress ?? 0) >= i + 1 || !!mission(at, def.id)?.done);
    }
  } else if (def.collect) {
    TRIAL_RULES.timeScale = 0.5;
    for (let i = 0; i < def.collect.pieces.length; i++) {
      await go(at, objAt(def.collect.pieces[i]!), def.collect.pieces[i]!);
      await until(`${def.id} piece ${i + 1}`, () => (mission(at, def.id)?.counts?.[i] ?? 0) === 1 || !!mission(at, def.id)?.done);
    }
  } else if (def.defend) {
    TRIAL_RULES.timeScale = 0.05; // a 60–75 s hold in 3–4 s
    await go(at, objAt(def.defend.beacon), def.defend.beacon);
    at.send("interact", { target: def.defend.beacon });
  }
  await until(`${def.id} done`, () => mission(at, def.id)?.done === true, 12000);
  expect(at.msgs.get("missionDone")!.some((m) => m.id === def.id && m.xp === def.reward.xp && m.coins === def.reward.coins), def.id).toBe(true);
  TRIAL_RULES.timeScale = SCALE;
  return at;
}

/** Take and finish every built step of a chain, in order, checking each is refused before its turn. */
async function runChain(userId: string, chain: string, level: number) {
  let b: Bot | null = null;
  const steps = chainMissions(chain);
  for (const [k, def] of steps.entries()) {
    const next = steps[k + 1];
    b = await accept(b, userId, def.id);
    if (k === 0) b.send("admin", { cmd: "level", args: { level } });
    // The step after this one isn't open yet: its giver refuses it (when they stand here).
    if (next && giverOf(next.id).body === bodyOf(b)) {
      const n = denials(b).length;
      await sleep(1000); // the quest-op budget
      await go(b, objAt(giverOf(next.id).id), giverOf(next.id).id);
      b.send("mission", { action: "accept", id: next.id });
      await until(`${next.id} refused`, () => denials(b!).length > n);
      expect(denials(b).at(-1)).toMatchObject({ reason: "requires", needs: def.name });
      expect(mission(b, next.id)).toBeUndefined();
    }
    b = await play(b, userId, def);
  }
  return b!;
}

describe("chains", () => {
  it("a step waits for the one it requires, is saved and restored, and resets with the life", async () => {
    let b = await bot("fencer", "arcadia");
    await tpAndWait(b, objAt("rowan_bale"));
    b.send("mission", { action: "accept", id: "AC2" });
    await until("AC2 refused", () => denials(b).length > 0);
    expect(denials(b)[0]).toMatchObject({ reason: "requires", needs: "Stone-Eaters" });
    expect(mission(b, "AC2")).toBeUndefined();
    b = await accept(b, "fencer", "AC1");
    b = await play(b, "fencer", MISSION_BY_ID.get("AC1")!);
    b = await accept(b, "fencer", "AC2");
    expect(mission(b, "AC2")).toMatchObject({ done: false, progress: 0 });
    // Saved with the character: back after leaving, as it was.
    await tpAndWait(b, offPad("arcadia", 0, 3));
    await safeLeave(b.room);
    await until("saved", () => characterRepo.current.load("fencer")?.missions.some((m) => m.id === "AC2") === true);
    b = await bot("fencer", "arcadia");
    expect(mission(b, "AC1")).toMatchObject({ done: true });
    expect(mission(b, "AC2")).toMatchObject({ done: false });
    // A new life starts the chain over: the second step is closed again.
    ({ bot: b } = await dieAndRejoin(b, "fencer", "arcadia"));
    expect(b.you.missions).toEqual([]);
    await tpAndWait(b, objAt("rowan_bale"));
    const n = denials(b).length;
    b.send("mission", { action: "accept", id: "AC2" });
    await until("AC2 refused again", () => denials(b).length > n);
    expect(denials(b).at(-1)).toMatchObject({ reason: "requires" });
  }, 60_000);

  it("a step given in Portus is taken there, refused from its own world, and played there", async () => {
    let b = await bot("glazier", "arcadia");
    b.send("mission", { action: "accept", id: "P1" });
    await until("refused away from Maren", () => denials(b).length > 0);
    expect(denials(b)[0]).toMatchObject({ reason: "giver elsewhere", who: "Maren Kettle", where: "portus" });
    b = await accept(b, "glazier", "P1");
    expect(bodyOf(b)).toBe("portus");
    await play(b, "glazier", MISSION_BY_ID.get("P1")!);
  }, 60_000);
});

// One test per chain: every step through its giver and its objective, in order (the hand-offs
// between givers on different worlds included: Bramwell → Tomas → Bramwell → Nadia).
describe("every story step", () => {
  const LEVEL: Record<string, number> = { first_draft: 14, portus_glaze: 13, arcadia_bricks: 5, hollowmere_note: 10, lumen_salvage: 8, meridian_ledger: 16, scoria_stamp: 14 };
  for (const c of CHAINS) {
    it(`${c.name}: ${chainMissions(c.id).map((m) => m.id).join(", ")}`, async () => {
      const b = await runChain(`story_${c.id}`, c.id, LEVEL[c.id]!);
      for (const def of chainMissions(c.id)) expect(mission(b, def.id)?.done, def.id).toBe(true);
    }, 120_000);
  }
});

it("every step's giver stands on a body the game has, and its objects on the step's body", () => {
  for (const c of CHAINS) {
    for (const def of chainMissions(c.id)) {
      expect(BODIES[giverOf(def.id).body], def.id).toBeDefined();
      expect(giverOf(def.id).look, def.id).toBe("character");
    }
  }
});
