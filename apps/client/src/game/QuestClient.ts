// Client side of quests and economy, created per body: world props and prompts (E), the shop (one per safe zone),
// guide, journal (J), map (M) and keypad panels, the mission tracker, cosmetics on avatars, name
// and title plates, the Hall of Firsts wall, billboard lamps, and the admin console (`) with
// staged scenes (`stage <n>`, or `?stage=<n>` in the URL for an admin window).

import { SHOP_SPOT_BY_ID } from "@firstlight/shared/content/shops";
import { EGG_BY_ID } from "@firstlight/shared/content/secrets";
import * as THREE from "three/webgpu";
import type { BodyId } from "@firstlight/shared";
import type { HallLine } from "@firstlight/shared/content/secrets";
import { inReach, objectPos, objectsOn, surfaceDistance, type WorldObjectDef } from "@firstlight/shared/content/world";
import { PF } from "@firstlight/shared/net/schema";
import { flags } from "../config.ts";
import type { AvatarView } from "../render/Avatars.ts";
import { CosmeticRig, Nameplates } from "../render/Cosmetics.ts";
import { PlateBars } from "../render/plates.ts";
import { MapPanel } from "../ui/map.ts";
import { AdminConsole, CharacterPanel, CuratorPanel, GuidePanel, guideBody, JournalPanel, KeypadPanel, MissionTracker, Panel } from "../ui/panels.ts";
import { missionsFrom } from "@firstlight/shared/content/missions";
import { openStepsFrom } from "@firstlight/shared/content/chains";
import { gleamsWon } from "@firstlight/shared/content/gleams";
import { ShopPanel } from "../ui/shop.ts";
import { QuestWorld } from "../world/QuestWorld.ts";
import type { Game } from "./Game.ts";
import { HOTKEYS, hits } from "./keys.ts";
import { trialSeen } from "./trialState.ts";
import { missionTrack, stepTrackKey, TrackSync } from "./missionTrack.ts";
import { MISSIONS_KEY } from "../ui/missionsPanel.ts";
import { uiSettings } from "../ui/uiSettings.ts";
import { worldPrompt } from "./worldPrompt.ts";
import { pickInteract } from "./interactTarget.ts";
import type { ClientSystem } from "./systems.ts";
import { CHARACTER_BY_OBJECT, SPOKEN_BY_ID } from "@firstlight/shared/content/dialogue";
import { NpcTalk, type Talker } from "./npcTalk.ts";

/** Survives body changes: the latest Hall of Firsts and a staged scene waiting for travel to finish. */
let hall: HallLine[] = [];
let pendingStage: { n: number; all: boolean } | null = null;
let urlStageSent = false;

const DENIED: Record<string, string> = {
  "fastTravel:stand on a pad": "Stand on a pad (inside its safe ring) to fast travel",
  "fastTravel:undiscovered": "You haven't discovered that pad yet — walk onto it once",
  "fastTravel:cooldown": "The pad is recharging — try again in a moment",
  "mission:too far": "Talk to the guide at the main pad to take missions",
  "mission:done this life": "You've done that mission in this life",
  "mission:active": "You're already on that mission",
  "mission:wrong planet": "That guide's missions are on another planet",
  "mission:giver elsewhere": "Sela Marchbank gives the trials of the Three Gleams in Portus Plaza",
  "mission:giver too far": "Stand next to Sela Marchbank to take a trial",
  "mission:requires": "That step waits for the one before it",
  "title:not earned": "You haven't earned that medal yet",
};

export class QuestClient implements ClientSystem {
  private readonly game: Game;
  private readonly world: QuestWorld;
  private readonly shop: ShopPanel;
  private readonly guide: GuidePanel | null;
  private readonly curator: CuratorPanel | null;
  /** The story characters' panel (chain steps; ui/panels.ts CharacterPanel). */
  private readonly character: CharacterPanel;
  private readonly journal: JournalPanel;
  private readonly keypad: KeypadPanel;
  private readonly map: MapPanel;
  private readonly tracker: MissionTracker;
  private readonly plates = new Nameplates();
  /** Health bars under the plates (render/plates.ts). */
  private readonly plateBars = new PlateBars();
  private readonly console: AdminConsole;
  private readonly rigs = new Map<AvatarView, CosmeticRig>();
  private readonly interactables: { item: WorldObjectDef; def: WorldObjectDef; pos: [number, number, number]; dist: number }[];
  private readonly inReachNow: QuestClient["interactables"] = [];
  private lastYou: unknown = null;
  private t = 0;
  private readonly onKey = (e: KeyboardEvent) => this.key(e);
  /** The server hears which mission is tracked (#69): its hunt targets follow it. */
  private readonly offTrack: () => void;
  private readonly trackSync: TrackSync;
  /** The guides, Sela and the shopkeepers talk (npcTalk.ts). */
  private readonly talk: NpcTalk;
  private readonly talkers: Talker[];

  constructor(game: Game) {
    this.game = game;
    const body = game.bodyId;
    const terrain = game.planet.terrain;
    this.world = new QuestWorld(game.ctx.scene, body, terrain);
    this.world.setHall(hall);
    this.interactables = objectsOn(body)
      .filter((o) => o.trigger === "interact")
      .map((def) => ({ item: def, def, pos: objectPos(def, (x, y, z) => terrain.groundHeight(x, y, z)), dist: 0 }));
    this.shop = new ShopPanel(game);
    this.guide = guideBody(body) ? new GuidePanel(game, body) : null;
    this.curator = body === "portus" ? new CuratorPanel(game) : null;
    this.character = new CharacterPanel(game);
    this.journal = new JournalPanel(game);
    this.keypad = new KeypadPanel(game);
    this.map = new MapPanel(game);
    this.tracker = new MissionTracker(game.hud, () => {
      if (!Panel.current) this.journal.show("missions");
    });
    this.console = new AdminConsole(game);
    this.talk = new NpcTalk(game);
    this.talkers = this.interactables.filter((o) => CHARACTER_BY_OBJECT.has(o.def.id)).map((o) => ({ id: o.def.id, pos: o.pos }));
    for (const p of [this.shop, this.guide, this.curator, this.character]) {
      if (!p) continue;
      p.onClosed = () => this.talk.farewell();
      p.onAccept = (id) => this.talk.offer(id);
    }
    window.addEventListener("keydown", this.onKey);

    const room = game.net.room!;
    room.onMessage("hall", (m: { lines: HallLine[] }) => {
      hall = m.lines;
      this.world.setHall(hall);
    });
    room.onMessage("lamp", (m: { id: string; on: boolean }) => this.world.setLamp(m.id, m.on));
    room.onMessage("prompt", (m: { kind: string; target: string }) => {
      if (m.kind === "keypad") this.keypad.show(m.target);
    });
    room.onMessage("stage", (m: { n: number; body: BodyId }) => {
      pendingStage = { n: m.n, all: false };
      void this.game.travel(m.body);
    });
    room.onMessage("denied", (m: { action: string; reason: string; who?: string; where?: string; needs?: string }) => {
      if (m.action === "track") return this.trackSync.denied(); // retried quietly with the latest choice
      // Story steps (chains.ts): who gives it and where, or which step comes first.
      const story = m.action === "mission" && m.who && m.who !== "Sela Marchbank" && m.reason.startsWith("giver") ? (m.reason === "giver elsewhere" ? `${m.who} gives that one, ${m.where === "portus" ? "in Portus" : `on ${m.where![0]!.toUpperCase()}${m.where!.slice(1)}`}` : `Stand next to ${m.who} to take that one`) : null;
      const text = story ?? (m.reason === "requires" && m.needs ? `That step waits for “${m.needs}”` : DENIED[`${m.action}:${m.reason}`]);
      if (text) this.game.hud.toast(text, "warn");
    });
    for (const t of ["medal", "shop"]) room.onMessage(t, () => {});
    // A story step done: its giver's completion line, heard wherever you are (ui/moments.ts shows it).
    room.onMessage("missionDone", (m: { id: string }) => this.talk.completed(m.id));
    room.send("questSync", {});
    // Review #3: one send in flight, the latest choice wins, refusals and lost sends are retried.
    const sync = (this.trackSync = new TrackSync((id) => room.send("track", { id })));
    room.onMessage("tracked", (m: { id: string | null }) => sync.acked(m.id));
    sync.reset(missionTrack.chosen);
    this.offTrack = missionTrack.onChange((id) => sync.want(id));
    if (pendingStage) {
      room.send("admin", { cmd: "stage", args: { n: pendingStage.n, all: pendingStage.all } });
      pendingStage = null;
    }
  }

  private isAdmin(): boolean {
    const room = this.game.net.room;
    const me = (room?.state as any)?.players?.get(room?.sessionId ?? "");
    return !!me && (me.flags & PF.ADMIN) !== 0;
  }

  private key(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (this.game.combat.deadUntilRespawn || !this.game.net.room) return;
    if (hits(HOTKEYS.adminConsole, e.code, e.shiftKey) && this.isAdmin()) {
      e.preventDefault();
      this.console.toggle();
      return;
    }
    if (this.console.isOpen || Panel.current) return; // panels close themselves (Esc / their key)
    if (!this.game.input.inPlay || this.game.photo?.active) return;
    if (e.code === "KeyM") this.map.open();
    else if (e.code === "KeyJ") this.journal.show();
    else if (e.code === MISSIONS_KEY.code && !e.shiftKey && !e.repeat) uiSettings.set({ missionsCollapsed: !uiSettings.get().missionsCollapsed });
    else if (e.code === MISSIONS_KEY.code && e.shiftKey) {
      // Shift+L: track the next open mission (the panel can't be clicked while the mouse looks around); once per press.
      stepTrackKey(missionTrack, this.game.hud.you?.missions ?? [], e);
    }
  }

  private pileNear(): boolean {
    const state = this.game.net.room?.state as any;
    let near = false;
    const p = this.game.player.pos;
    state?.piles?.forEach((pl: any) => {
      if (Math.hypot(p.x - pl.x, p.y - pl.y, p.z - pl.z) <= 3.2) near = true;
    });
    return near;
  }

  /** The object E takes: of those in reach, the one under the crosshair (game/interactTarget.ts, D-view-6). */
  private targetObject(active: Set<string>): WorldObjectDef | null {
    const p = this.game.player.pos;
    const at: [number, number, number] = [p.x, p.y, p.z];
    const cands = this.inReachNow;
    cands.length = 0;
    for (const o of this.interactables) {
      if (o.def.egg && EGG_BY_ID.get(o.def.egg)?.extra && !this.game.hud.you?.cosmeticsExtras) continue;
      if (o.def.mission && !active.has(o.def.mission)) continue;
      if (!inReach(o.pos, at, o.def.range, 0.3)) continue;
      o.dist = surfaceDistance(o.pos, at);
      cands.push(o);
    }
    if (!cands.length) return null;
    const cam = this.game.ctx.camera;
    cam.getWorldPosition(_eye);
    cam.getWorldDirection(_look);
    return pickInteract(cands, _eye.toArray(_eyeA), _look.toArray(_lookA), this.game.player.firstPerson ? "first" : "third");
  }

  private promptFor(o: WorldObjectDef): string {
    return worldPrompt(o, this.game.hud.you);
  }

  private use(o: WorldObjectDef) {
    if (o.look === "character") {
      // A story character says what fits (npcTalk.ts storyLineIds); one who gives steps opens them.
      const pos = this.interactables.find((x) => x.def === o)?.pos;
      const said = pos ? this.talk.greet({ id: o.id, pos }) : null;
      if (!missionsFrom(o.id).length) return;
      this.character.who = o.id;
      this.character.line = (said && SPOKEN_BY_ID.get(said)?.text) || null;
      return this.character.open();
    }
    if (o.look === "keeper" || o.look === "guide" || o.look === "curator") {
      // The character greets you as their panel opens (game/npcTalk.ts); the guide's panel quotes it.
      const pos = this.interactables.find((x) => x.def === o)?.pos;
      const said = pos ? this.talk.greet({ id: o.id, pos }) : null;
      if (o.look === "keeper") {
        const spot = SHOP_SPOT_BY_ID.get(o.id);
        return spot ? this.shop.openAt(spot) : this.shop.open();
      }
      if (o.look === "guide" && this.guide) this.guide.line = (said && SPOKEN_BY_ID.get(said)?.text) || null;
      return o.look === "guide" ? this.guide?.open() : this.curator?.open();
    }
    if (o.look === "lantern" && o.egg === "E4") this.world.lightLantern(o.id);
    this.game.net.room?.send("interact", { target: o.id });
  }

  update(dt: number) {
    this.t += dt;
    const g = this.game;
    const you = g.hud.you;
    const active = new Set((you?.missions ?? []).filter((m) => !m.done).map((m) => m.id));
    this.talk.update(dt, this.talkers, !!Panel.current || !!g.combat.deadUntilRespawn);
    this.world.update(dt, { activeMissions: active, cosmeticsExtras: !!you?.cosmeticsExtras, gleams: you?.gleamVault ? 0 : gleamsWon(you?.missions ?? []), givers: this.giversFor(you?.missions ?? null) });
    const trial = trialSeen()?.msg;
    this.tracker.update(you, this.game.bodyId, trial && (trial.state === "running" || trial.state === "paused") ? trial.id : null);
    if (you !== this.lastYou) {
      this.lastYou = you;
      if (Panel.current && Panel.current !== this.map && Panel.current !== this.keypad) Panel.current.refresh();
    }

    // Prompts and E (piles win: the combat client picks those up).
    if (!g.combat.deadUntilRespawn && !Panel.current && !g.photo?.active && !this.pileNear()) {
      const o = this.targetObject(active);
      if (o) {
        g.hud.setPrompt(this.promptFor(o));
        if (g.input.inPlay && g.input.pressed.has("KeyE")) this.use(o);
      }
    }

    // A window opened with ?stage=<n> stages itself once the admin flag is known.
    const stageFlag = flags.get("stage");
    if (stageFlag && !urlStageSent && this.isAdmin()) {
      urlStageSent = true;
      g.net.room?.send("admin", { cmd: "stage", args: { n: Number(stageFlag), all: flags.has("all") } });
    }

    this.syncAvatars();
  }

  private giversKey: unknown = undefined;
  private giversNow: ReadonlySet<string> = new Set();
  /** The story characters on this body with a step the player can take now (their marker shows). */
  private giversFor(held: readonly { id: string; done: boolean }[] | null): ReadonlySet<string> {
    if (held === this.giversKey) return this.giversNow;
    this.giversKey = held;
    this.giversNow = new Set(held ? this.interactables.filter((o) => o.def.look === "character" && openStepsFrom(o.def.id, held).length > 0).map((o) => o.def.id) : []);
    return this.giversNow;
  }

  private rig(avatar: AvatarView): CosmeticRig {
    let r = this.rigs.get(avatar);
    if (!r) {
      r = new CosmeticRig(avatar);
      this.rigs.set(avatar, r);
    }
    return r;
  }

  private syncAvatars() {
    const g = this.game;
    const room = g.net.room;
    const players = (room?.state as any)?.players;
    if (!room || !players) return;
    const mine = players.get(room.sessionId);
    if (g.self && mine) this.rig(g.self).set(mine.cosmetics ?? "");
    const live = new Set<AvatarView>(g.self ? [g.self] : []);
    const plates: { id: string; pos: THREE.Vector3; name: string; title: string; agent: boolean }[] = [];
    for (const [id, a] of g.avatars) {
      const st = players.get(id);
      if (!st) continue;
      live.add(a);
      this.rig(a).set(st.cosmetics ?? "");
      if (!(st.flags & PF.DEAD)) plates.push({ id, pos: a.root.position, name: st.name, title: st.title ?? "", agent: !!st.agent });
    }
    for (const [avatar, r] of this.rigs) {
      if (live.has(avatar)) r.update(this.t);
      else {
        r.dispose();
        this.rigs.delete(avatar);
      }
    }
    this.plates.update(g.ctx.camera, plates, g.player.pos);
    this.plateBars.sync(g.ctx.camera, g.avatars, players, g.player.pos);
  }

  dispose() {
    window.removeEventListener("keydown", this.onKey);
    this.talk.dispose();
    this.offTrack();
    this.trackSync.dispose();
    Panel.current?.close(false);
    this.map.dispose();
    this.console.close();
    this.world.dispose();
    this.tracker.dispose();
    this.plates.dispose();
    this.plateBars.dispose();
    for (const r of this.rigs.values()) r.dispose();
    this.rigs.clear();
  }
}

const _eye = new THREE.Vector3();
const _look = new THREE.Vector3();
const _eyeA: [number, number, number] = [0, 0, 0];
const _lookA: [number, number, number] = [0, 0, 0];

export function createQuestClient(game: Game): ClientSystem | null {
  return game.net.room ? new QuestClient(game) : null;
}

