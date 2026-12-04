// Message contract between client and server. Server validates every client message with zod;
// these types are the shape both sides agree on.

import type { AdminModeState } from "../content/admin.ts";
import type { BodyId } from "../planet/bodies.ts";
import type { CosmeticSlot } from "../content/items.ts";
import type { HallLine } from "../content/secrets.ts";
import type { SpellId, SpellsYou } from "../content/spells.ts";
import type { TreeYou } from "../content/tree.ts";

export const NET = {
  TICK_MS: 50, // 20 Hz simulation and patches
  INPUT_HZ: 20,
  INTERP_DELAY_MS: 100,
  MAX_CLIENTS: 40,
  SOLO_FILL_LIMIT: 36,
  MAX_COPIES_PER_BODY: 2,
  GLOBAL_CAP: 320,
  RECONNECT_WINDOW_S: 30,
  REWIND_MS: 200,
} as const;

/**
 * Wire protocol version. Bump it whenever client and server messages stop being compatible: the
 * server refuses /api/play from other versions with `{error: "version"}` and the client reloads.
 */
// 2: F12 core message changes + the sky lane's lightning schedule. 3: the Portus town (D40): the
// server validates movement against the new town floor and the town's walls and houses, which an
// older client neither has nor draws, so stale tabs must reload instead of being corrected forever.
// 4: the planets' pad-0 outposts (D42-D46): the server blocks movement, shots, NPC sight and NPC
// steering at their buildings, which an older client neither has nor draws.
// 5: round 2 (2026-10-15), every round-2 lane shares it: the planets' arrival outposts are walled
// safe zones (D-b2-1: new wall, gate and building colliders the server blocks movement and shots at,
// and a wider zone the server protects), and natural solids (D-solid-1): tree trunks, boulders,
// spires and big rocks block movement on the server; an older client walks through them and would be
// corrected at every tree.
// 6: the 2026-11-12 run, shared by all of its lanes: per-starter move speed and dodge cooldown the
// server validates against (D-balance-4: an older client predicts the base numbers and would be
// corrected as Hinoko, Kappa or Brother Ash), the spellbook (`cast`, Skipstep moves the body on the
// server), trials (`trial` messages, wave creatures), new world objects, the agent flag in the synced
// player state, and play tokens bound to their session (D-security).
// 7: the 2026-11-13 run, shared by all of its lanes: the wild sites (D-world-1..3: nine sites whose
// walls and steps the server blocks movement, shots and NPC sight at, which an older client neither
// has nor draws, and `you.sites`), out-of-combat regeneration decided by the server, the relaxed
// tutorial's steps, the tracked mission (`track`), the residents' `speak` / `speech` messages, the moon
// Lumen (D-sky-1..3: a fifth body id in travel, its own gravity the server validates jumps and falls
// against, three creature kinds, mission L1), three weapon families appended to the catalogue, and the
// build tree (#81: `tree` messages, movement bonuses the server derives from the saved nodes).
// 8: the 2026-11-23 expansion run, shared by all of its lanes: the writer's story (21 story missions,
// mission chains, eleven new characters and their world objects), the worlds lane (regions, wildlife,
// Granny Gust appended to the NPC catalogue, public world events, open races, the Portus duel ring, seven
// more wild sites the server collides with) and the sixth body Scoria (D-planet-1: a new body id in
// travel, lava burns the server applies, five Kilnborn kinds incl. the Kilnwright boss, missions S1–S3,
// three wild sites). An older client has none of these ids, kinds or messages.
export const PROTOCOL_VERSION = 8;

// ---- HTTP: entering the world -------------------------------------------------------------

export interface PlayRequest {
  body: BodyId;
  /** The client's PROTOCOL_VERSION. */
  v: number;
  /** Room id of the party leader (or a member) on this body, to land in the same copy. The server only honours it for party members. */
  partyLeaderRoomId?: string;
  /** Load-test rooms only (requires the load-test secret server-side). */
  loadtest?: boolean;
  /** A brand-new character's starter (STARTERS index), palette and look (STARTER_LOOKS index). */
  starter?: number;
  palette?: number;
  look?: number;
  /** Admins only: the admin's private sandbox copy of `body`, where nothing is saved (D-admin-3). */
  sandbox?: boolean;
  /** An AI agent is playing (net/agents.ts; the `x-firstlight-agent: 1` header says the same). */
  agent?: boolean;
}

export type PlayResponse =
  | { ok: true; reservation: SeatReservation }
  | { ok: false; queue: { position: number; etaSeconds: number } }
  | { ok: false; error: string; body?: BodyId; version?: number };

/** Mirrors Colyseus' ISeatReservation. */
export interface SeatReservation {
  name: string;
  roomId: string;
  sessionId: string;
  processId: string;
  publicAddress?: string;
  reconnectionToken?: string;
}

// ---- Client → server messages --------------------------------------------------------------

export interface InputMsg {
  seq: number;
  /** Predicted position and facing after applying this input. */
  x: number;
  y: number;
  z: number;
  fx: number;
  fy: number;
  fz: number;
  anim: number;
  /** Client clock (ms) when the input was sampled. */
  t: number;
}

export interface FireMsg {
  slot: number;
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  /**
   * Client clock (ms) of the shot. Unused by the server (reserved): hits are rewound by the fixed
   * NET.REWIND_MS window, not by this time, which a client could forge.
   */
  t: number;
  /** 0..1 draw/charge for bows and charged melee. */
  charge?: number;
  /** Release of a held RMB on a weapon with a `special` (Ember Kunai: the Ember Seal fireball). The
   *  server times the hold from the `charge` message and enforces the cooldown. */
  seal?: boolean;
}

export type ClientMessages = {
  input: InputMsg;
  fire: FireMsg;
  /** `t`: client clock (ms) of the swing; unused by the server (reserved, like FireMsg.t). */
  melee: { slot: number; t: number; heavy?: boolean };
  block: { on: boolean };
  /** Start/stop drawing a bow or charging a heavy swing (the server times the draw). */
  charge: { on: boolean };
  /** Scope/aim down sights on or off (spread and the scoped flag). */
  scope: { on: boolean };
  /** Swap two inventory slots (0–3 hotbar, 4–19 backpack). */
  move: { from: number; to: number };
  reload: { slot: number };
  equip: { slot: number };
  use: { slot: number; targetId?: string };
  pickup: { pileId: string; itemIndex?: number };
  drop: { slot: number };
  /** Use a world object (quests lane): shop keeper, guide, mission pickup, egg part. `code` for keypads. */
  interact: { target: string; code?: string };
  /** Portus Exchange: buy `qty` (stackables only) of an item tier. Level gates are shown, not enforced. */
  buy: { itemId: string; tier?: 1 | 2 | 3; qty?: number };
  /** Sell the item in an inventory slot (0–3 hotbar, 4–19 backpack); `qty` defaults to the whole stack. */
  sell: { slot: number; qty?: number };
  /** Wear the cosmetic in an inventory slot, or take off a cosmetic slot. */
  wear: { slot?: number; remove?: CosmeticSlot };
  /** Ask for the Hall of Firsts and other quest state after joining (replies with `hall`). */
  questSync: Record<string, never>;
  logout: { start: boolean };
  phrase: { id: number };
  /** Ask for a travel ticket while standing in a portal. `viaPad` is unused (reserved): the server finds the portal from the position. */
  travel: { to: BodyId; viaPad?: number };
  fastTravel: { pad: number };
  respawn: { starter: number; palette: number; look?: number };
  /** Switch the living character's look (one of its starter's STARTER_LOOKS; cosmetic). */
  look: { look: number };
  party: { action: "invite" | "accept" | "decline" | "leave" | "kick"; target?: string };
  mission: { action: "accept" | "abandon"; id: string };
  title: { medalId: string | null };
  ping: { t: number };
  /** Horses (content/horse.ts): H sends "whistle" (dismount / mount if close / call the horse), E near it sends "ride". */
  horse: { action: "whistle" | "ride" | "dismount" };
  /** Onboarding: an attack aimed at the training dummies in Portus (camera ray; the server tests the hit). */
  train: { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number };
  /** Onboarding: skip it (no more XP, no Spark medal; it never comes back). */
  onboarding: { action: "skip" };
  /** Cast a spell from the spellbook (content/spells.ts; at most 5 a second). Refusals answer `denied {action: "cast", reason, req?}`. */
  cast: CastMsg;
  /**
   * Ask for the spells already under way near you (sent once the client's handlers exist, like
   * `supportSync`): each Glasswing Ward that is up comes back as a `spell` event with `late`.
   */
  spellSync: Record<string, never>;
  /**
   * An AI agent (a resident) says an authored line (content/residentLines.ts) by id; the server
   * fills its slots and checks them (no free text: DECISIONS "No text chat"). `to`: the session it
   * answers. Agents only; at most one line every 2 s.
   */
  speak: SpeakMsg;
  /** The mission the player tracks (#69; null: none chosen). The hunt pointer's `huntTargets` follow it. Session-only, at most 5 quest ops a second. */
  track: { id: string | null };
  /**
   * The build tree (content/tree.ts, #81; at most 5 a second): take a node, or clear the tree for
   * coins in a safe zone. Refusals answer `denied {action: "tree", reason}`: "unknown", "taken",
   * "locked" (the node above isn't taken), "points", "dead", "nothing", "safe zone", "coins", "try again" (the save failed; nothing changed).
   */
  tree: { action: "spend"; node: string } | { action: "respec" };
  /**
   * The duel ring in Portus (content/duels.ts; at most 5 a second): accept or decline the offer you were
   * made. `offer` is the offer's id from the `duel` message: an answer to an older offer, one past its
   * deadline, or one while either player has stepped out of the ring is refused (`denied {action: "duel"}`).
   */
  duel: { action: "accept" | "decline"; offer: number };
  /** Ask again for what was sent on join before the handlers existed (at most 2 a second each): your race and the course's board. */
  raceSync: Record<string, never>;
  /** The duel ring's state and board. */
  duelSync: Record<string, never>;
  /** Every world event on the body, as one `worldEvents` snapshot. */
  worldEventSync: Record<string, never>;
};

export interface SpeakMsg {
  line: string;
  to?: string;
  place?: string;
  dist?: number;
  dir?: string;
}

/**
 * Cast a spell. The server checks the level gate, aether, cooldown and the attack rules (not dead,
 * not in a safe zone, not protected, swimming or riding), then does everything itself:
 * - `skipstep`: blinks the caster up to 10 m along `dx,dy,dz` (projected onto the ground) and sends
 *   the caster a `correct` with the new position, like any server move.
 * - `frostbloom`, `glasswing`: around / on the caster; the aim is ignored.
 * - `wishfall`: lands on `tx,ty,tz` (put on the ground, then searched back toward the caster until
 *   the ground point is within 30 m of the caster's feet and nothing stands between the caster's
 *   head and it). Without a target point: where the ray from the caster's head along `dx,dy,dz`
 *   first meets the ground or something solid within 30 m.
 * Everyone nearby then gets `spell` events. Refusal reasons: "locked" (level gate), "cooldown", "aether",
 * "safe zone", "protected", "swimming", "mounted", "dead", "dir", "blocked" (Skipstep with a wall
 * right ahead, Wishfall with no clear ground in range; nothing is spent).
 */
export interface CastMsg {
  spell: SpellId;
  /** Aim direction (the camera's forward), any length from 0.5 to 1.5. */
  dx: number;
  dy: number;
  dz: number;
  /** Wishfall only: the ground point to hit. */
  tx?: number;
  ty?: number;
  tz?: number;
  /**
   * The client's own number for this cast (a non-negative integer that rises with every cast of the
   * session). A refusal carries it back (`denied.req`) and `you.spells.req` is the last one dealt
   * with, so a client with several casts in flight knows which answer is whose.
   */
  req?: number;
}

/**
 * A spell happened (sent to clients within 160 m, and always to the caster). `x,y,z` is where:
 * - skipstep `cast`: from `x,y,z` to `tx,ty,tz`.
 * - frostbloom `cast`: the ring's centre, radius `r`; `hit` lists who was slowed for `ms`.
 * - wishfall `cast`: the warning ring `id` at `x,y,z`, radius `r`, landing in `ms`; `impact`: it landed.
 * - glasswing `cast`: a shell on `by` for `ms` with `hp`; `absorb`: it took `amount` from `from`
 *   (`hp` left); `end`: gone (`broke` when it ran out of HP).
 */
export interface SpellEvent {
  spell: SpellId;
  phase: "cast" | "impact" | "absorb" | "end";
  by: string;
  x: number;
  y: number;
  z: number;
  tx?: number;
  ty?: number;
  tz?: number;
  r?: number;
  ms?: number;
  id?: number;
  hit?: string[];
  hp?: number;
  amount?: number;
  from?: string;
  broke?: boolean;
  /**
   * A snapshot of something already under way when you arrived (the answer to `spellSync`): a
   * ward's `cast` with the time and shell it has left. Draw it; it is not a new cast.
   */
  late?: boolean;
}

// ---- Server → client events (broadcast or direct) -------------------------------------------

export type ServerMessages = {
  /** `kb`: knockback strength (m/s) along the unit shove direction kx/ky/kz (the victim's client applies it). */
  hit: { attacker: string; target: string; amount: number; weak: boolean; kind: "player" | "npc"; x: number; y: number; z: number; kb: number; kx: number; ky: number; kz: number };
  /** A melee swing (animation and sound for everyone nearby). */
  swing: { by: string; weapon: number; heavy: boolean; hits: number };
  /** The server refused an action (`reason` is short and human-readable). */
  /** A request was refused. `req`: the number a `cast` was sent with, when it had one. */
  denied: { action: string; reason: string; req?: number; /** mission refusals: the giver's name and body (2026-11-23) */ who?: string; where?: string; /** "requires": the step to finish first */ needs?: string };
  /** Admins: the real character is saved and may move into the sandbox now (join it through /api/play with `sandbox`). */
  sandbox: { home: BodyId };
  /** To the attacker only: a hit landed on an NPC that took no damage (spawning, evading, a shield). */
  immune: { target: string; reason: "spawning" | "evading" | "invulnerable" | "shield" | "arena" };
  /** Movement snap-back: the authoritative position for input `seq`. */
  correct: { x: number; y: number; z: number; seq: number };
  /** A portal travel ticket was issued: leave and join `to` through /api/play. */
  travelOk: { to: BodyId };
  /** Reborn: leave and join `body` (Portus) as the new character. */
  reborn: { body: BodyId };
  /** Logout finished; the server closes the connection with CLOSE.LOGGED_OUT. */
  loggedOut: Record<string, never>;
  /** Rewards for an NPC kill (or a boss's personal loot). */
  npcKill: { id: string; kind: number; xp: number; coins: number };
  shot: { by: string; weapon: number; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number; hit?: [number, number, number] };
  projectile: { id: number; by: string; weapon: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number };
  explode: { id: number; x: number; y: number; z: number; radius: number; weapon: number };
  death: { victim: string; killer: string | null; killerName: string; aliveMs: number; level: number; pileId: string };
  /** A breakable prop shattered: pre-fractured `variant`, impact direction (unit), push strength `f`. */
  broke: { id: string; archetype: number; variant: number; ix: number; iy: number; iz: number; f?: number };
  rebuilt: { id: string };
  toast: { text: string; kind: "info" | "xp" | "coins" | "medal" | "warn" };
  phrase: { by: string; id: number };
  announce: { text: string };
  pong: { t: number; serverTime: number };
  you: YouState;
  kicked: { reason: string };
  updating: { seconds: number };
  /** Hall of Firsts lines (all engraved plaques), on questSync and whenever a new first is claimed. */
  hall: { lines: HallLine[] };
  medal: { id: string };
  missionDone: { id: string; xp: number; coins: number };
  /** The tracked hunt mission's NPCs within reach whose kill would count (missions.ts huntCredit): what the mission pointer follows. Sent when the list changes. */
  huntTargets: { id: string; npcs: string[] };
  /** A `track` was accepted: the hunt targets follow `id` from now on (a throttled one is `denied {action: "track"}`). */
  tracked: { id: string | null };
  /** Result of buy/sell/wear (a toast carries the human text). */
  shop: { ok: boolean; action: "buy" | "sell" | "wear"; reason?: string };
  /** A personal puzzle light changed state, for its solver only. */
  lamp: { id: string; on: boolean };
  /** Admin staged scene: travel to `body`, then send `admin {cmd:"stage", args:{n}}` again. */
  stage: { n: number; body: BodyId };
  /** Open a client panel (keypad for the E7 safe). */
  prompt: { kind: "keypad"; target: string };
  /** Horse events for effects and sounds (state carries the horse itself). */
  horse: { owner: string; event: "summon" | "mount" | "dismount" | "thrown" | "leave"; x: number; y: number; z: number };
  /** Onboarding: a training dummy took a hit (`down` once it has ONBOARDING.HITS_PER_DUMMY). */
  train: { dummy: number; hits: number; down: boolean };
  /** Onboarding finished: `xp` paid in total (50 when done, less when skipped). */
  onboarding: { state: "done" | "skipped"; xp: number };
  /** A race / defend / collect attempt changed state (quests/trials.ts); sent to its runner only. */
  trial: TrialMsg;
  /** A spell was cast, landed, or a ward changed (content/spells.ts). */
  spell: SpellEvent;
  /**
   * Hunt news for everyone else in the room (the client's event feed, D-ui-3): `name` won a gleam
   * (`mission`: T1–T3) or opened the Gleam Vault. Display name only. Older clients ignore it.
   */
  news: { kind: "gleam" | "vault"; name: string; mission?: string };
  /** A resident said a line (`speak`), rendered by the server, to everyone within 30 m. `to`: the session it answers. Older clients ignore it. */
  speech: { by: string; text: string; to?: string; line: string };
  /** A world event (content/worldEvents.ts) started, moved, changed or ended. Older clients ignore it. */
  worldEvent: WorldEventMsg;
  /**
   * Every world event on the body (live ones and those just finished): on join, on reconnect and on
   * `worldEventSync`. It replaces the client's set: an event not in it is gone.
   */
  worldEvents: { events: WorldEventMsg[] };
  /** Your run on the body's open race course (content/races.ts), on every ring and at the end. Older clients ignore it. */
  race: RaceMsg;
  /** The open race course's board: the saved best times (people only) and this world copy's session bests. On join and on change. */
  raceBoard: RaceBoardMsg;
  /** The duel ring in Portus: its state for everyone on the body (offer, countdown, fight, over, idle). Older clients ignore it. */
  duel: DuelMsg;
  /** The duel ring's board: wins this session, most first. */
  duelBoard: { rows: { name: string; wins: number }[] };
};

/**
 * The duel ring's state. `a` and `b` are the two in it (session ids and names); `accepted` lists who
 * has accepted an offer; `at` is the server time (ms epoch) the countdown ends (countdown) or the
 * offer / fight runs out (offer, fight). `over`: `winner` (null: a draw), `reason`.
 */
export interface DuelMsg {
  state: "idle" | "offer" | "countdown" | "fight" | "over";
  /** The offer's id (offer, countdown, fight, over): a `duel` answer names it. */
  offer?: number;
  a?: { id: string; name: string };
  b?: { id: string; name: string };
  accepted?: string[];
  at?: number;
  winner?: string | null;
  reason?: "ko" | "time" | "left" | "declined";
}

/**
 * A run on the open race course. `next` is the index of the ring to pass next (of `of` rings),
 * `startedAt` the server time (ms epoch) the clock started, `ms` the finished time, `best` whether it
 * beat your saved best, `ranked` whether it can be on the board (agents and test accounts can't).
 */
export interface RaceMsg {
  course: string;
  /** "idle": no run of yours on the course (on reconnect and on `raceSync`; the strip clears). */
  state: "running" | "done" | "failed" | "idle";
  next: number;
  of: number;
  startedAt: number;
  limitMs: number;
  ms?: number;
  best?: boolean;
  ranked?: boolean;
  /** Failed: "time", "died", "left", "moved" (the server put you somewhere: a teleport, fast travel). */
  reason?: string;
}

export interface RaceBoardMsg {
  course: string;
  name: string;
  rows: { name: string; ms: number }[];
  /** Fastest runs in this world copy since it opened (agents marked). */
  session: { name: string; ms: number; agent?: boolean }[];
}

/**
 * One world event as everyone on the body sees it. `pos` is where it is now (the landing spot, the
 * ring's centre, the herd's middle); `from` is where a skyfall's trail starts, `to` a herd's goal.
 * `endsAt` (server ms epoch): when a falling cache lands, or when the event ends if nobody comes.
 * `progress`/`goal`: guards down, waves cleared, or herd left of how many. `xp`/`coins`: on `done`,
 * sent to each paid player alone, their share.
 */
export interface WorldEventMsg {
  id: string;
  kind: "skyfall" | "surge" | "herd";
  name: string;
  blurb: string;
  state: "falling" | "waiting" | "live" | "done" | "failed" | "gone";
  pos: [number, number, number];
  radius: number;
  level: number;
  /** The wild site it is near (its name), if any. */
  near: string | null;
  endsAt: number;
  progress: number;
  goal: number;
  /** Surge: players inside the ring now. */
  inside?: number;
  from?: [number, number, number];
  to?: [number, number, number];
  xp?: number;
  coins?: number;
}

/**
 * A timed-objective attempt (missions race / defend / collect). `leftMs` is the clock left when sent
 * (it stands still while `paused`), `endsAt` the server time (ms epoch) the running clock reaches 0,
 * so the client counts down on its synced server clock whatever the delivery delay (older servers
 * omit it: count from receipt), `limitMs` the whole clock (0 = untimed). `progress`/`goal` as in YouState.missions. `next` is the world object the
 * attempt leads to now (the next ring, the beacon, or null for collect: the nearest shard).
 */
export interface TrialMsg {
  id: string;
  kind: "race" | "defend" | "collect";
  state: "running" | "paused" | "done" | "failed" | "idle";
  progress: number;
  goal: number;
  leftMs: number;
  limitMs: number;
  next: string | null;
  /** Why it failed: "time", "died", "left", "abandoned" (or why it went idle: "dropped", a lost socket ended it). */
  reason?: string;
  /** Running and timed only: server time (ms epoch) when the clock runs out if nothing changes. */
  endsAt?: number;
}

/** Private per-player state sent only to its owner. */
export interface YouState {
  xp: number;
  xpToNext: number;
  coins: number;
  hotbar: (InvItem | null)[];
  backpack: (InvItem | null)[];
  /** `counts`: kills per hunt target (hunts only), so a full quota stops being pointed at. Optional: older servers don't send it. */
  missions: { id: string; progress: number; goal: number; done: boolean; counts?: number[] }[];
  medals: string[];
  pads: number[]; // discovered pad indices on this body
  /** Medal worn as a title (null = none). */
  title?: string | null;
  /** Worn cosmetic ids by slot. */
  worn?: Partial<Record<CosmeticSlot, string>>;
  logoutEndsAt: number | null;
  protectedUntil: number;
  /** Horses are on in this room (server flag FEATURE_HORSES; set by the horse system). */
  horses?: boolean;
  /** M11 extra #5 sources and world triggers are enabled. */
  cosmeticsExtras?: boolean;
  /** This life opened the Gleam Vault (content/gleams.ts; once per life). */
  gleamVault?: boolean;
  /** Onboarding in progress (Portus only): hits on each training dummy. Absent once done or skipped. */
  onboarding?: { hits: number[] };
  /** Admin accounts only: the admin-mode switches (content/admin.ts). */
  adminMode?: AdminModeState;
  /** The spellbook: aether, cooldowns and an active ward (content/spells.ts; set by the spell system). */
  spells?: SpellsYou;
  /** Wild sites this life has found (content/wildSites.ts ids, every body): the map and journal show them. */
  sites?: string[];
  /** The build tree (content/tree.ts, #81): nodes taken, points left, what a respec costs. Set by the tree system. */
  tree?: TreeYou;
}

export interface InvItem {
  id: string; // item def id, e.g. "carbine"
  tier: 1 | 2 | 3;
  qty: number;
  /** Rounds left in the magazine, or heat. */
  mag?: number;
  /** Unique look for a standard item (items.ts SKINS), e.g. the Ferryman's Oar is a Riverstaff II. */
  skin?: string;
}

export const PHRASES = ["Truce?", "Help!", "Follow me", "Boss here", "Thanks", "GG"] as const;
