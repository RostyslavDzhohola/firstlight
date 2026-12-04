// Extension point: per-room systems (enemy AI, bosses, missions, destruction, voice…) that tick
// with the room. Each lane adds its factory to SYSTEM_FACTORIES; the room creates them on start.

import type { YouState } from "@firstlight/shared/net/protocol";
import type { PlayerActor } from "./actors.ts";
import type { BodyRoom } from "./BodyRoom.ts";
import { createDestructionSystem } from "./destruction.ts";
import { npcSystemFactory } from "./npc/index.ts";
import { createQuestSystem } from "./quests/QuestSystem.ts";
import { createVoiceSystem } from "./voice/index.ts";
import { createSkySystem } from "./SkySystem.ts";
import { createSupportSystem } from "./support.ts";
import { createHorseSystem } from "./horses/HorseSystem.ts";
import { createOnboardingSystem } from "./onboarding.ts";
import { createAdminModeSystem } from "./adminMode.ts";
import { createSpellSystem } from "./spells/SpellSystem.ts";
import { createResidentSpeech } from "./residentSpeech.ts";
import { createFunnelSystem } from "./funnel.ts";
import { createTreeSystem } from "./tree.ts";
import { createLavaSystem } from "./lava.ts";

export interface RoomSystem {
  /** Called every simulation tick (50 ms). */
  tick(dtMs: number, now: number): void;
  /** Optional: a player joined/left (sessionId). Leave runs once per session, when the client goes; its body may linger. */
  onPlayerJoin?(sessionId: string): void;
  onPlayerLeave?(sessionId: string): void;
  /** Optional: a player's body left this room's world for good (final leave, linger over, takeover, merge). Once per actor. */
  onBodyRemoved?(actor: PlayerActor): void;
  /** Optional: fill system-owned fields of the private `you` message before it is sent. */
  decorateYou?(actor: PlayerActor, you: YouState): void;
  /** Optional: handle an admin command the room doesn't know. Return true if handled. */
  onAdmin?(actor: PlayerActor, cmd: string, args: Record<string, unknown>): boolean;
  /** Optional: return false to refuse a dropped client's reconnection (kicked or banned players). */
  canReconnect?(sessionId: string): boolean;
  dispose?(): void;
  /** Optional: a player's socket dropped (the body stays for the reconnection window; leave hooks run only if it expires). */
  onPlayerDrop?(actor: PlayerActor): void;
  /** Optional: a dropped player reconnected with their token (same session, same body). */
  onPlayerReconnect?(actor: PlayerActor): void;
}

export type SystemFactory = (room: BodyRoom) => RoomSystem | null;

export const SYSTEM_FACTORIES: SystemFactory[] = [npcSystemFactory, createVoiceSystem, createQuestSystem];
// Destruction lane: breakable props (per-copy HP, broken set, rebuilds; hooks combat via host.props).
SYSTEM_FACTORIES.push(createDestructionSystem);
// Weather + day/night lane: per-copy sky clock and weather schedule.
SYSTEM_FACTORIES.push(createSkySystem);
// Support items: Patchkit channels and Prism Bubbles (hooks combat via host.bubbles).
SYSTEM_FACTORIES.push(createSupportSystem);
// Horses lane (M11 #2, flag FEATURE_HORSES): whistle, riding, the mounted movement budget.
SYSTEM_FACTORIES.push(createHorseSystem);
// Onboarding (Portus): training dummies, 50 XP and the Spark medal once per account.
SYSTEM_FACTORIES.push(createOnboardingSystem);
// Admin mode (D-admin-1): the owner's fly / god / speed switches, max level and every item.
SYSTEM_FACTORIES.push(createAdminModeSystem);
// Spells lane: the spellbook (aether, Skipstep, Frostbloom, Wishfall, Glasswing Ward; hooks combat via host.wards).
SYSTEM_FACTORIES.push(createSpellSystem);
// Agents lane (#82): residents speak authored lines as speech bubbles (no free text).
SYSTEM_FACTORIES.push(createResidentSpeech);
// Ship lane (#85): the first-session funnel's account steps (join, kill, mission, levels, tutorial).
SYSTEM_FACTORIES.push(createFunnelSystem);
// Progress lane (#81): the build tree (spend, respec, `you.tree`); its effects are read where each number is used.
SYSTEM_FACTORIES.push(createTreeSystem);
// Worlds lane (2026-11-23): public world events (skyfall, surge, herd) on bodies in WORLD_EVENT_BODIES.
import { createWorldEventSystem } from "./worldEvents.ts";
SYSTEM_FACTORIES.push(createWorldEventSystem);
// Worlds lane: the open race course on each body in RACE_COURSES, with its saved board (race_time).
import { createRaceSystem } from "./races.ts";
SYSTEM_FACTORIES.push(createRaceSystem);
// Worlds lane: the duel ring in Portus (opt-in fights inside the safe town; nobody drops or dies).
import { createDuelSystem } from "./duels.ts";
SYSTEM_FACTORIES.push(createDuelSystem);
// Planet lane (D-planet-1): lava burns on Scoria.
SYSTEM_FACTORIES.push(createLavaSystem);
