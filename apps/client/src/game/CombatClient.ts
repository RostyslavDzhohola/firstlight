// Client side of combat: weapon input, local predicted visuals, server events → effects and HUD,
// inventory keys, pickups, death and rebirth.

import * as THREE from "three/webgpu";
import { isBlocked, partyState } from "../social/store.ts";
import { HORSE_WHISTLE } from "@firstlight/shared/content/horse";
import { flags } from "../config.ts";
import { horsesEnabled, usableAnywhere } from "./mount.ts";
import { WEAPONS, WEAPON_BY_ID, type TierStats, type WeaponDef } from "@firstlight/shared/content/weapons";
import { BODIES, zoneAt } from "@firstlight/shared";
import { PHRASES } from "@firstlight/shared/net/protocol";
import { PF } from "@firstlight/shared/net/schema";
import { Effects, weaponColor } from "../render/effects.ts";
import { Hud, type YouPlus } from "../ui/hud.ts";
import { zoneInfo } from "../ui/zoneLabel.ts";
import { PhraseWheel } from "../ui/phraseWheel.ts";
import type { Game } from "./Game.ts";
import { setStarterMove } from "./PlayerController.ts";
import { buildStats } from "@firstlight/shared/content/tree";
import { easeShare } from "./frameClock.ts";
import { openSaveProgress } from "../ui/account.ts";
import { closeDeath, type DeathInfo } from "../ui/death.ts";
import { DeathFlow } from "./deathFlow.ts";
import { offerNudge, offersSave, SaveNudge, saveReady } from "../ui/saveOffer.ts";
import { saveStatus } from "../net/auth.ts";
import { attackDeniedText, holsteredText, immuneText, NoticeGate } from "./notices.ts";
import { heavyName, heavyRelease, SpecialCooldown } from "./specialCooldown.ts";
import { bannerCovers } from "../ui/moments.ts";
import { say, subtitleMs } from "../audio/speech.ts";
import { uiSettings } from "../ui/uiSettings.ts";

const NUDGED_KEY = "fl.saveNudged";
const _v = new THREE.Vector3();
const _head = new THREE.Vector3();
const _up = new THREE.Vector3();
const _from = new THREE.Vector3();

/** Why the server refused a `use` (Patchkit, Prism Bubble), as player-facing text. */
const USE_DENIED: Record<string, string> = {
  cooldown: "Not ready yet",
  busy: "Already patching",
  "out of reach": "Too far — get within 4 m",
  "no target": "Nobody to patch there",
  "no line of sight": "Something's in the way",
  duel: "Not across the duel ring's line",
};

export class CombatClient {
  readonly effects: Effects;
  readonly hud: Hud;
  private lastFire = 0;
  private chargeStart = 0;
  /** The server's one special cooldown (Ember Seal, axe chop, hammer slam), mirrored locally. */
  private readonly special = new SpecialCooldown();
  /** Whether the current RMB hold is a seal / a heavy charge, and when a released heavy goes out (0: none). */
  private sealHeld = false;
  private heavyHeld = false;
  private heavyDueAt = 0;
  private wasRmb = false;
  /** Right mouse last frame while saddle-locked (the Patchkit's self-patch there). */
  private saddleRmb = false;
  private blocking = false;
  private scoped = false;
  /** Unzoomed field of view (Settings → Field of view). */
  baseFov = 75;
  /** Dying and rising again, across a rejoin (saving from the death screen moves us to the account's room). */
  readonly death = new DeathFlow<DeathInfo>({
    showScreen: (info) => this.hud.death({ ...info, save: this.saveOnDeath(info.level) }),
    closeScreen: () => closeDeath(),
    freeze: (on) => {
      this.game.player.frozen = on;
    },
    // Through the room we're in now, never the one that showed the death (Codex review).
    sendRespawn: (choice) => {
      const room = this.game.net.room;
      if (!room) return false;
      room.send("respawn", choice);
      return true;
    },
    // The death screen may have closed long before the server confirmed the respawn: the pause flow
    // kept the screen "away" while we were dead and must hear that it no longer is.
    changed: () => this.game.menu?.blockersChanged(),
  });
  get deadUntilRespawn(): boolean {
    return this.death.dead;
  }
  /** Onboarding hook (game/OnboardingClient.ts): handles an attack inside a safe zone; true = handled. */
  training: ((def: WeaponDef, tier: TierStats, now: number) => boolean) | null = null;
  /** Onboarding hook: the tutorial is up (tips or its last card); the "Progress not saved" toast waits for it. */
  tutorialBusy: (() => boolean) | null = null;
  /** OnboardingClient hook: the dummy step is on, so the holstered notice points at the dummies (#31). */
  dummyStep: (() => boolean) | null = null;
  /** The "Progress not saved" toast (once per tab session) and the best level seen (Esc menu → Save progress). */
  readonly saveNudge = new SaveNudge(sessionStorage.getItem(NUDGED_KEY) === "1");
  /** Refusal notices: each reason once per press of an attack button. */
  private readonly deniedGate = new NoticeGate();
  private gateRmb = false;
  private readonly wheel: PhraseWheel;
  private loadingEl: HTMLElement | null = null;

  constructor(private readonly game: Game) {
    this.effects = new Effects(game.ctx.scene);
    this.hud = new Hud();
    this.wheel = new PhraseWheel((id) => this.game.net.room?.send("phrase", { id }));
  }

  /** Attach room message handlers (call after each join). */
  attach() {
    const room = this.game.net.room!;
    const me = room.sessionId;
    // Body systems are created after the schema player arrives. They may use a `you` received
    // during that wait, but must never mistake the previous room's HUD state for this room's.
    this.hud.you = null;
    room.onMessage("you", (m: YouPlus) => {
      const prevLevel = this.hud.you?.level ?? m.level;
      this.hud.setYou(m);
      this.saveNudge.levelUp(m.level, prevLevel);
      this.death.onYou(!!m.dead);
    });
    room.onMessage("toast", (m: { text: string; kind: string }) => {
      // A level-up, a finished mission, a medal or a gleam has its own banner and sound (MomentsClient, D-ui-2).
      if (bannerCovers(m.text)) return;
      this.hud.toast(m.text, m.kind);
      this.game.audio.play(m.kind === "xp" ? "levelUp" : m.kind === "coins" ? "coins" : "ui");
    });
    room.onMessage("denied", (m: { action: string; reason: string }) => {
      // A seal or heavy the server refused (released too early after lag, safe zone…) didn't start the
      // cooldown: give the local one back. Its own "cooldown" refusal means the server's clock still runs.
      if (m.action === "fire" || m.action === "melee") this.special.refused(performance.now(), m.reason);
      if (m.reason === "level gate") this.hud.toast("Your level is too low to use that tier", "warn");
      else if (m.action === "logout") this.hud.toast("Can't log out in combat — wait 10 s", "warn");
      else if (m.action === "use" && USE_DENIED[m.reason]) this.hud.toast(USE_DENIED[m.reason]!, "warn");
      else {
        // A refused attack says why (a refused Hexquill bolt used to show nothing at all).
        const text = attackDeniedText(m.action, m.reason, this.game.bodyId, !!this.dummyStep?.());
        if (text && this.deniedGate.allow(text)) this.hud.toast(text, "warn");
      }
    });
    // A hit that landed and did nothing (spawning, evading home, a shield) isn't a miss: say why.
    room.onMessage("immune", (m: { reason: string }) => {
      const text = immuneText(m.reason);
      if (text && this.deniedGate.allow(text)) this.hud.toast(text, "warn");
    });
    // Support items: Patchkit channel (server-timed; damage interrupts it) and Prism Bubbles.
    room.onMessage("channel", (m: { kind: string; ms: number; target: string }) => {
      const who = m.target === me ? "" : ` ${(room.state as any).players?.get(m.target)?.name ?? "an ally"}`;
      this.hud.toast(`Patching up${who}…`, "info");
      this.game.self?.trigger("attack");
    });
    room.onMessage("channelEnd", (m: { ok: boolean; reason?: string }) => {
      if (!m.ok) this.hud.toast(m.reason === "interrupted" ? "Patchkit interrupted — kit kept" : m.reason === "out of sight" ? "Lost sight of them — kit kept" : m.reason === "duel" ? "They're duelling — kit kept" : "Patchkit cancelled — kit kept", "warn");
    });
    room.onMessage("bubble", (m: { id: number; x: number; y: number; z: number; r: number; ms: number }) => {
      const at = new THREE.Vector3(m.x, m.y, m.z);
      this.effects.bubble(m.id, at, m.r, m.ms);
      this.game.audio.play("bubble", at);
    });
    room.onMessage("bubblePop", (m: { id: number }) => this.effects.popBubble(m.id));
    // Bubbles deployed before we arrived (late join, reconnect): ask now that the handlers exist.
    room.send("supportSync", {});
    room.onMessage("hit", (m: { attacker: string; target: string; amount: number; weak: boolean; x: number; y: number; z: number; kb?: number; kx?: number; ky?: number; kz?: number }) => {
      if (m.attacker === me && m.target !== me) {
        this.hud.hit(m.weak);
        this.game.audio.play(m.weak ? "crit" : "hitmark");
        const s = this.toScreen(_v.set(m.x, m.y, m.z), 1.9);
        if (s) this.hud.damageNumber(s.x, s.y, m.amount, m.weak);
      }
      if (m.attacker === me || m.target === me) this.game.audio.fight(); // the music's combat layer
      if (m.target === me) {
        if (m.kb && (m.kx || m.ky || m.kz)) this.game.player.knockback(new THREE.Vector3(m.kx, m.ky, m.kz), m.kb);
        this.hud.hurt();
        this.game.audio.play("hurt");
      } else this.game.audio.play("impact", new THREE.Vector3(m.x, m.y, m.z), 0.7);
    });
    room.onMessage("shot", (m: { by: string; weapon: number; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number; hit?: [number, number, number]; chain?: [number, number, number][] }) => {
      if (m.by === me) return; // drawn locally already
      const shooter = (room.state as any).players?.get(m.by);
      const from = shooter ? this.muzzleOf(shooter) : new THREE.Vector3(m.ox, m.oy, m.oz);
      const to = m.hit ? new THREE.Vector3(...m.hit) : new THREE.Vector3(m.ox + m.dx * 60, m.oy + m.dy * 60, m.oz + m.dz * 60);
      const color = weaponColor(m.weapon);
      this.game.audio.play(this.game.audio.weaponSound(m.weapon), from);
      this.effects.tracer(from, to, color);
      if (m.chain) for (let i = 1; i < m.chain.length; i++) this.effects.tracer(new THREE.Vector3(...m.chain[i - 1]!), new THREE.Vector3(...m.chain[i]!), color, 1.5);
      this.effects.flash(from, color, 0.3);
    });
    room.onMessage("projectile", (m: { id: number; by: string; weapon: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number }) => {
      this.effects.spawnProjectile(m.id, m.weapon, new THREE.Vector3(m.x, m.y, m.z), new THREE.Vector3(m.vx, m.vy, m.vz), m.g);
      this.game.audio.play(this.game.audio.weaponSound(m.weapon), m.by === me ? null : new THREE.Vector3(m.x, m.y, m.z));
    });
    room.onMessage("explode", (m: { id: number; x: number; y: number; z: number; radius: number; weapon: number }) => {
      if (m.id) this.effects.endProjectile(m.id);
      const at = new THREE.Vector3(m.x, m.y, m.z);
      if (m.radius > 0) {
        this.effects.explosion(at, m.radius, weaponColor(m.weapon));
        if (WEAPONS[m.weapon]?.id === "ember_seal") this.effects.emberBurst(at, m.radius);
        this.game.audio.play("explosion", at);
      } else {
        this.effects.impact(at, weaponColor(m.weapon));
        this.game.audio.play(this.game.audio.impactSound(m.weapon), at, 0.6);
      }
    });
    room.onMessage("swing", (m: { by: string; weapon: number }) => {
      if (m.by === me) return;
      const p = (room.state as any).players?.get(m.by);
      if (!p) return;
      const pos = new THREE.Vector3(p.x, p.y, p.z);
      this.effects.arc(pos, new THREE.Vector3(p.fx, p.fy, p.fz), pos.clone().normalize(), WEAPONS[m.weapon]?.range ?? 2, weaponColor(m.weapon));
      this.game.audio.play(this.game.audio.swingSound(m.weapon), pos);
    });
    room.onMessage("phrase", (m: { by: string; id: number }) => {
      if (m.by !== me && isBlocked(m.by)) return; // no speech bubbles from blocked players
      const p = m.by === me ? this.game.player.pos : (() => { const s = (room.state as any).players?.get(m.by); return s ? new THREE.Vector3(s.x, s.y, s.z) : null; })();
      if (!p) return;
      const s = this.toScreen(p.clone(), 2.3);
      if (!s) return;
      // Others' bubbles carry their name; party members also their slot (colour + number).
      const speaker = m.by === me ? null : (room.state as any).players?.get(m.by);
      const slot = partyState().members.findIndex((x) => x.sessionId === m.by) + 1;
      this.hud.bubble(s.x, s.y, PHRASES[m.id] ?? "", { name: speaker?.name, slot: slot > 0 && slot <= 4 ? (slot as 1 | 2 | 3 | 4) : undefined });
    });
    // A resident's line (#82): a bubble over it for everyone near, held long enough to read, a
    // subtitle as well when it answers you, and its recording from where it stands (lines without
    // slots are spoken: audio/speech.ts).
    room.onMessage("speech", (m: { by: string; text: string; to?: string; line?: string }) => {
      if (isBlocked(m.by)) return;
      const speaker = (room.state as any).players?.get(m.by);
      if (!speaker) return;
      const at = new THREE.Vector3(speaker.x, speaker.y, speaker.z);
      const ms = m.line ? subtitleMs(m.line, m.text) : Math.min(9000, 2500 + m.text.length * 45);
      const s = this.toScreen(at.clone(), 2.3);
      if (s) this.hud.bubble(s.x, s.y, m.text, { name: speaker.name, ms });
      // A spoken line's subtitle is say()'s, held while its recording plays; free text gets a reading time.
      const name = String(speaker.name).replace(/_/g, " ");
      if (m.line) say(this.game.audio, m.line, { name: m.to === me ? name : null, at: at.addScaledVector(at.clone().normalize(), 1.6), key: m.by }); // from its head
      else if (m.to === me && uiSettings.get().subtitles) this.hud.subtitle(name, m.text, ms);
    });
    room.onMessage("death", (m: { victim: string; killer: string | null; killerName: string; aliveMs: number; level: number; pileId: string }) => {
      if (m.victim !== me) return;
      if (!this.death.dead) {
        this.game.photo?.exit(this.game.ctx.camera);
        this.game.audio.play("death");
      }
      const k = m.killer ? (room.state as any).players?.get(m.killer) : null;
      // A rejoined room re-sends this for a dead character: DeathFlow keeps the screen and re-sends the pick.
      void this.death.onDeath({ ...m, body: this.game.bodyId, killerStarter: k?.starter, killerLook: k?.look, killerLevel: k?.level });
    });
    room.onMessage("reborn", () => {
      this.death.onReborn();
      // The server keeps us dead until we reach Portus: never drop this (it may come mid-rejoin).
      void this.game.travel("portus", { mustHappen: true });
    });
    room.onMessage("loggedOut", () => {
      void this.game.loggedOut();
    });
    room.onMessage("announce", (m: { text: string }) => this.hud.toast(m.text, "medal"));
    room.onMessage("updating", () => this.hud.toast("Server updating — reconnecting in a moment…", "warn"));
  }

  /**
   * The "Progress not saved" toast is held while the tutorial is up, a menu has the mouse, the player
   * is dead, or a travel or rejoin is under way (no room, or the loading screen is up).
   */
  private nudgeHeld(): boolean {
    this.loadingEl ??= document.getElementById("loading");
    return !!this.tutorialBusy?.() || !this.game.input.captured || this.deadUntilRespawn || !this.game.net.room || this.loadingEl?.hidden === false;
  }

  /**
   * After the first level-up (after the tutorial when it paid the level), a guest gets a toast with a
   * key hint, once per tab session. Never a card: the player is playing and the game holds the mouse;
   * the save card opens from the Esc menu (HANDOFF 5c). Saved players, dev guests and offline runs get nothing.
   */
  private showNudge() {
    sessionStorage.setItem(NUDGED_KEY, "1");
    const t = this.hud.toast("Progress not saved", "info", { title: "Guest", sub: "Esc → Save progress", sprite: "chest", ms: 9000 });
    t.dataset.e2e = "save-toast";
  }

  /** The death screen's "Save so your medals and name stay" line, for a guest who can save. */
  private async saveOnDeath(level: number): Promise<(() => Promise<"saved" | "dismissed">) | null> {
    if (!offersSave(await saveStatus()) || !saveReady(Math.max(level, this.saveNudge.best))) return null;
    return () => openSaveProgress({ level });
  }

  private muzzleOf(p: { x: number; y: number; z: number; fx: number; fy: number; fz: number }): THREE.Vector3 {
    const pos = new THREE.Vector3(p.x, p.y, p.z);
    const up = pos.clone().normalize();
    const f = new THREE.Vector3(p.fx, p.fy, p.fz);
    const right = new THREE.Vector3().crossVectors(f, up).normalize();
    return pos.addScaledVector(up, 1.35).addScaledVector(f, 0.5).addScaledVector(right, 0.25);
  }

  private toScreen(world: THREE.Vector3, upOffset = 0): { x: number; y: number } | null {
    const p = world.clone().addScaledVector(world.clone().normalize(), upOffset).project(this.game.ctx.camera);
    if (p.z > 1) return null;
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight };
  }

  currentWeapon(): { def: WeaponDef; tier: number } {
    const you = this.hud.you;
    const item = you?.hotbar[you.selected];
    const def = (item && WEAPON_BY_ID.get(item.id)) || WEAPONS[0]!;
    return { def, tier: item?.tier ?? 1 };
  }

  /** Left mouse with a support item: a Patchkit patches the ally in the crosshair; tonics and the Bubble are used. */
  private useSupport(def: WeaponDef) {
    const room = this.game.net.room;
    const slot = this.game.hud.you?.selected ?? 0;
    if (def.id === "patchkit") {
      const ally = this.allyInCrosshair(def.range);
      if (ally) room?.send("use", { slot, targetId: ally });
      else this.game.hud.toast("No ally in reach — right-click to patch yourself", "info");
      return;
    }
    room?.send("use", { slot });
  }

  /** The whistle in hand works like H (the server explains a refusal, safe zones included). */
  private whistle() {
    if (horsesEnabled(this.game.hud.you, flags.has("nohorses"))) this.game.net.room?.send("horse", { action: "whistle" });
  }

  /** Lower any guard and scope and cancel a charge or draw in progress (nothing fires on release). */
  private dropMouseActions() {
    const room = this.game.net.room;
    if (this.blocking) room?.send("block", { on: false });
    if (this.scoped) room?.send("scope", { on: false });
    if (this.wasRmb) room?.send("charge", { on: false });
    this.game.self?.setLocalFlags(0);
    this.blocking = this.scoped = this.wasRmb = this.sealHeld = this.heavyHeld = false;
    this.heavyDueAt = 0;
  }

  aiming(): boolean {
    const { def } = this.currentWeapon();
    return this.game.input.rmb && def.delivery !== "melee" && !this.game.player.saddleLocked;
  }

  update(dt: number, now: number) {
    const g = this.game;
    const room = g.net.room;
    const input = g.input;
    this.effects.update(dt, now);
    // A fresh press of either attack button (the right one charges heavies): refusals may show again.
    if (input.lmbPressed || (input.rmb && !this.gateRmb)) this.deniedGate.press();
    this.gateRmb = input.rmb;
    // Due a moment after the level-up's own toasts; eligibility and the hold are checked again right before it shows.
    if (this.saveNudge.poll(this.nudgeHeld(), now)) void offerNudge(this.saveNudge, { status: saveStatus, held: () => this.nudgeHeld(), show: () => this.showNudge() });
    if (!room) return;
    const meState = (room.state as any).players?.get(room.sessionId);
    if (meState) {
      g.hud.setHp(meState.hp, meState.maxHp);
      g.hud.setIdentity(meState.name, meState.starter, meState.palette, meState.look ?? 0);
      setStarterMove(meState.starter, g.hud.you?.tree?.nodes); // predict the pace and roll the server validates (starters.ts, tree.ts)
      // The label shows what the server enforces (its flag); the shared zone function says where.
      const p = g.player.pos;
      g.hud.setZone(zoneInfo(g.bodyId, zoneAt(BODIES[g.bodyId], p.x, p.y, p.z), !!(meState.flags & PF.SAFE)));
      g.hud.setLogout(g.hud.you?.logoutEndsAt ?? null, Date.now() + g.net.serverOffset);
      g.hud.setBurning(!!(meState.flags & PF.BURNING) && !(meState.flags & PF.DEAD));
    }
    this.updatePickupPrompt();
    // Photo mode owns the keys (G cycles its filters there), and the body takes no actions.
    if (g.photo?.active) return;
    // The phrase wheel (G) owns the mouse and number keys while it is open: drop block/scope and any
    // charge, so nothing fires or stays raised when it closes.
    if (this.wheel.update(input, now, !this.deadUntilRespawn)) {
      this.dropMouseActions();
      return;
    }
    // Mouse combat needs the input captured (the pointer locked, or a gamepad or touch player in the
    // game: Input.captured, D-controls-5). Whenever it's gone (menu, panel, the hint state), cancel
    // any guard, scope or charge in progress: Input reports the right button released when the lock
    // goes, which would otherwise land a charged heavy now, or on the next lock.
    if (!input.captured) {
      this.dropMouseActions();
      this.saddleRmb = false;
    }
    // Alt cancelled (a pad unplugged mid-charge, focus lost), not let go: drop the charge, draw or
    // guard; the release branch below must not launch a heavy (review #3).
    if (input.altCancelled) this.dropMouseActions();
    // Keys work in the "Click to look around" state too (Input.inPlay, D-controls-4).
    if (this.deadUntilRespawn || !input.inPlay) return;

    // Hotbar and utility keys.
    for (let i = 0; i < 4; i++) if (input.pressed.has(`Digit${i + 1}`)) room.send("equip", { slot: i });
    if (input.pressed.has("KeyR")) room.send("reload", { slot: g.hud.you?.selected ?? 0 });
    if (input.pressed.has("KeyE")) this.tryPickup();

    if (!input.captured) {
      const cam = g.ctx.camera;
      if (Math.abs(cam.fov - this.baseFov) > 0.1) {
        cam.fov += (this.baseFov - cam.fov) * easeShare(14, dt);
        cam.updateProjectionMatrix();
      }
      return;
    }

    const { def, tier } = this.currentWeapon();
    const t = def.tiers[tier - 1]!;
    const rmb = input.rmb;
    const cam = g.ctx.camera;

    if (g.player.saddleLocked) {
      // No weapons from the saddle, or just off it (horses; the server refuses them too): lower any
      // guard, scope or draw. Tonics, Patchkits and Prism Bubbles still work (the server takes them
      // anywhere), and the whistle in hand gets you off.
      if (this.blocking) room.send("block", { on: false });
      if (this.scoped) room.send("scope", { on: false });
      if (this.wasRmb) room.send("charge", { on: false });
      this.blocking = this.scoped = this.wasRmb = this.sealHeld = this.heavyHeld = false;
      this.heavyDueAt = 0;
      g.self?.setLocalFlags(0);
      if (Math.abs(cam.fov - this.baseFov) > 0.1) {
        cam.fov += (this.baseFov - cam.fov) * easeShare(14, dt);
        cam.updateProjectionMatrix();
      }
      // Patchkit: right mouse patches yourself here too (edge-triggered).
      const rmbEdge = rmb && !this.saddleRmb;
      this.saddleRmb = rmb;
      if (g.photo?.active) return;
      if (def.id === "patchkit" && rmbEdge) {
        room.send("use", { slot: g.hud.you?.selected ?? 0 });
        return;
      }
      if (!input.lmbPressed) return;
      if (usableAnywhere(def)) this.useSupport(def);
      else if (def.id === HORSE_WHISTLE) this.whistle();
      else if (g.player.mounted) g.hud.toast("No weapons from the saddle: E to get off", "warn");
      return;
    }
    this.saddleRmb = false;

    // Right mouse: block (blades/staff), charge (axe/hammer), draw (bow), aim/scope (guns).
    if (def.delivery === "melee") {
      const heavyCapable = t.heavy !== undefined;
      if (!heavyCapable && t.block && rmb !== this.blocking) {
        this.blocking = rmb;
        room.send("block", { on: rmb });
      }
      if (heavyCapable) {
        // The server times the charge from this message (heavy without it is refused). A heavy still
        // cooling down (the axe chop, the hammer slam: the server's special cooldown) doesn't charge.
        if (rmb && !this.wasRmb) {
          this.heavyHeld = !t.cooldown || this.special.ready(now);
          if (this.heavyHeld) {
            this.chargeStart = now;
            room.send("charge", { on: true });
          } else g.hud.toast(`${heavyName(def)} recharging`, "warn");
        }
        if (!rmb && this.wasRmb && this.heavyHeld) {
          this.heavyHeld = false;
          const r = heavyRelease(now, this.chargeStart, this.lastFire, t, this.special);
          if (r.send) this.heavyDueAt = r.at;
          else room.send("charge", { on: false });
        }
      }
      // A released heavy goes out once the light-attack gate is open (nothing is sent or animated before).
      if (this.heavyDueAt && now >= this.heavyDueAt) {
        this.heavyDueAt = 0;
        if (heavyCapable) {
          g.net.flushInput(now); // the server swings along the facing it has: this frame's
          room.send("melee", { slot: g.hud.you?.selected ?? 0, t: Date.now(), heavy: true });
          g.self?.trigger("heavy"); // own avatar animates now; remote views follow the server's swing
          this.lastFire = now;
          if (t.cooldown) this.special.started(now, t.cooldown * buildStats(g.hud.you?.tree?.nodes).heavyCooldown); // Riposte (tree), as combat.ts
        }
      }
    } else {
      this.heavyDueAt = 0; // switched off the melee weapon: a released heavy is dropped
      const wantScope = rmb && (def.id === "stillshot" || def.id === "longbow" || def.id === "crossbow" || def.delivery === "hitscan" || def.delivery === "pellets");
      if (wantScope !== this.scoped) {
        this.scoped = wantScope;
        room.send("scope", { on: wantScope });
      }
      if (def.delivery === "arrow" && rmb && !this.wasRmb) {
        this.chargeStart = now;
        room.send("charge", { on: true }); // the server times the draw
      }
      if (def.special) this.handSeal(def, t, rmb, now);
      // Patchkit: right mouse patches yourself (left mouse: the ally in the crosshair).
      if (def.id === "patchkit" && rmb && !this.wasRmb) room.send("use", { slot: g.hud.you?.selected ?? 0 });
    }
    this.wasRmb = rmb;
    // Own avatar: hold the guard / aim pose from local input instead of waiting for the server flags.
    g.self?.setLocalFlags((this.blocking ? PF.BLOCKING : 0) | (this.scoped || this.aiming() ? PF.SCOPED : 0));
    const zoom = this.scoped ? (t.zoom ?? 1.35) : 1;
    const targetFov = this.baseFov / zoom;
    if (Math.abs(cam.fov - targetFov) > 0.1) {
      cam.fov += (targetFov - cam.fov) * easeShare(14, dt);
      cam.updateProjectionMatrix();
    }

    // Left mouse: attack.
    if (!input.lmb && !input.lmbPressed) return;
    if (def.id === HORSE_WHISTLE) {
      if (input.lmbPressed) this.whistle();
      return;
    }
    // Safe zones holster weapons; support items still work there (the server takes them anywhere).
    if (meState && meState.flags & PF.SAFE && !usableAnywhere(def)) {
      if (this.training?.(def, t, now)) return; // onboarding: the Portus training dummies take swings
      // The same text and gate as the server's "safe zone" refusal: one notice per press (notices.ts).
      const text = holsteredText(g.bodyId, !!this.dummyStep?.());
      if (input.lmbPressed && this.deniedGate.allow(text)) g.hud.toast(text, "warn");
      return;
    }
    const semi = def.delivery !== "hitscan" || def.id === "stillshot";
    if (semi && !input.lmbPressed) return;
    // Both hands are on a hand seal: no throws while it is held (a throw would break it; D-balance-7).
    if (this.sealHeld) return;
    if (now - this.lastFire < t.rate * 1000) return;
    this.lastFire = now;
    const slot = g.hud.you?.selected ?? 0;
    // own avatar: swing / shot / cast / throw picked from the held item, without the round trip
    if (def.delivery !== "none") g.self?.trigger("attack");
    if (def.delivery === "melee") {
      g.net.flushInput(now); // the server swings along the facing it has: this frame's (review finding 1)
      room.send("melee", { slot, t: Date.now(), heavy: false });
      g.audio.play(g.audio.swingSound(WEAPONS.indexOf(def)));
      const up = g.player.up();
      this.effects.arc(g.player.pos, g.player.facing, up, def.range, weaponColor(WEAPONS.indexOf(def)));
      return;
    }
    if (usableAnywhere(def)) {
      this.useSupport(def);
      return;
    }
    if (def.delivery === "none") {
      room.send("use", { slot });
      return;
    }
    const origin = cam.getWorldPosition(new THREE.Vector3());
    const dir = cam.getWorldDirection(new THREE.Vector3());
    const charge = def.delivery === "arrow" ? Math.min(1, (now - this.chargeStart) / ((t.draw ?? 1) * 1000 * buildStats(g.hud.you?.tree?.nodes).draw)) : 1;
    room.send("fire", { slot, ox: origin.x, oy: origin.y, oz: origin.z, dx: dir.x, dy: dir.y, dz: dir.z, t: Date.now(), charge });
    if (def.delivery === "arrow" && rmb) {
      // Still holding the draw: the server's timer restarts after each shot, so restart ours too.
      this.chargeStart = now;
      room.send("charge", { on: true });
    }
    // Local predicted tracer for hitscan weapons, stopped by terrain or the first intact prop.
    if (def.delivery === "hitscan" || def.delivery === "pellets" || def.delivery === "chain") {
      const range = def.falloffTo ?? def.range;
      const hitT = Math.min(this.rayTerrain(origin, dir, range), this.rayProps(origin, dir, range));
      const to = origin.clone().addScaledVector(dir, hitT);
      const muzzle = g.player.pos.clone().addScaledVector(g.player.up(), 1.35).addScaledVector(g.player.facing, 0.5);
      const color = weaponColor(WEAPONS.indexOf(def));
      this.effects.tracer(muzzle, to, color, def.delivery === "chain" ? 1.6 : 1);
      g.audio.play(g.audio.weaponSound(WEAPONS.indexOf(def)));
      this.effects.flash(muzzle, color, 0.3);
    }
  }

  /**
   * A weapon's special on the right mouse button (the Ember Kunai's Ember Seal): hold for the tier's
   * hand-seal time (the server times it from `charge`), release to cast. Released early, or still
   * cooling down, nothing is cast.
   */
  private handSeal(def: WeaponDef, t: TierStats, rmb: boolean, now: number) {
    const g = this.game;
    const room = g.net.room!;
    const meState = (room.state as any).players?.get(room.sessionId);
    if (rmb && !this.wasRmb) {
      if (!this.special.ready(now)) {
        g.hud.toast(`${WEAPON_BY_ID.get(def.special!)?.name ?? "Seal"} recharging`, "warn");
        this.sealHeld = false;
        return;
      }
      if (meState && meState.flags & PF.SAFE) {
        g.hud.toast("Weapons are holstered in safe zones", "warn");
        this.sealHeld = false;
        return;
      }
      this.sealHeld = true;
      this.chargeStart = now;
      room.send("charge", { on: true });
      g.self?.trigger("cast");
      const up = g.player.up();
      this.effects.sealCharge(g.player.pos.clone().addScaledVector(up, 1.25).addScaledVector(g.player.facing, 0.35), g.player.facing, (t.heavyTime ?? 0.4) * 1000);
    }
    if (!rmb && this.wasRmb && this.sealHeld) {
      this.sealHeld = false;
      if (now - this.chargeStart < (t.heavyTime ?? 0.4) * 1000) {
        room.send("charge", { on: false });
        return;
      }
      const cam = g.ctx.camera;
      const origin = cam.getWorldPosition(new THREE.Vector3());
      const dir = cam.getWorldDirection(new THREE.Vector3());
      room.send("fire", { slot: g.hud.you?.selected ?? 0, ox: origin.x, oy: origin.y, oz: origin.z, dx: dir.x, dy: dir.y, dz: dir.z, t: Date.now(), seal: true });
      g.self?.trigger("cast");
      this.special.started(now, t.cooldown ?? 8); // a refusal soon after undoes it
      this.lastFire = now;
    }
  }

  /** The live player nearest the crosshair ray within `range` metres of us (Patchkit target), or null. */
  private allyInCrosshair(range: number): string | null {
    const room = this.game.net.room;
    if (!room) return null;
    const cam = this.game.ctx.camera;
    const o = cam.getWorldPosition(new THREE.Vector3());
    const d = cam.getWorldDirection(new THREE.Vector3());
    const mine = this.game.player.pos;
    const chest = new THREE.Vector3();
    let best: string | null = null;
    let bestOff = 1.0;
    (room.state as any).players?.forEach((p: any, id: string) => {
      if (id === room.sessionId || p.flags & PF.DEAD) return;
      chest.set(p.x, p.y, p.z);
      if (chest.distanceTo(mine) > range + 0.5) return;
      chest.addScaledVector(_v.copy(chest).normalize(), 1.0);
      // Not through the ground, a prop or a structure (the server checks the same line: lineOfSight).
      const myChest = mine.clone().addScaledVector(mine.clone().normalize(), 1.0);
      const to = chest.clone().sub(myChest);
      const len = to.length();
      if (len > 0.01) {
        to.divideScalar(len);
        if (this.rayTerrain(myChest, to, len) < len) return;
        if ((this.game.player.getColliders()?.raycast?.(myChest, to, len) ?? Infinity) < len) return;
        if ((this.game.player.getStructures()?.raycast?.(myChest, to, len) ?? Infinity) < len) return;
      }
      chest.sub(o);
      const t = chest.dot(d);
      if (t <= 0) return;
      const off = chest.addScaledVector(d, -t).length();
      if (off < bestOff) {
        bestOff = off;
        best = id;
      }
    });
    return best;
  }

  /**
   * Distance to the first intact prop along the camera ray, ignoring the stretch behind the head
   * (like the server's propOnRay: props between the camera and the shooter don't catch the aim).
   */
  private rayProps(o: THREE.Vector3, d: THREE.Vector3, max: number): number {
    const props = this.game.player.getColliders();
    const town = this.game.player.getStructures(); // the sites' walls stop tracers too (D38, D43)
    if (!props?.raycast && !town?.raycast) return Infinity;
    const p = this.game.player.pos;
    const head = _head.copy(p).addScaledVector(_up.copy(p).normalize(), 1.6);
    const skip = Math.max(0, head.sub(o).dot(d));
    if (skip >= max) return Infinity;
    _from.copy(o).addScaledVector(d, skip);
    const t = Math.min(props?.raycast?.(_from, d, max - skip) ?? Infinity, town?.raycast?.(_from, d, max - skip) ?? Infinity);
    return skip + t;
  }

  private rayTerrain(o: THREE.Vector3, d: THREE.Vector3, max: number): number {
    const terrain = this.game.planet.terrain;
    const R = terrain.body.radius;
    for (let t = 0; t <= max; t += 1.5) {
      _v.copy(o).addScaledVector(d, t);
      const l = _v.length();
      if (l < R + terrain.groundHeight(_v.x / l, _v.y / l, _v.z / l)) return t;
    }
    return max;
  }

  private nearestPile(): { id: string; owner: string; dist: number } | null {
    const room = this.game.net.room;
    if (!room) return null;
    let best: { id: string; owner: string; dist: number } | null = null;
    (room.state as any).piles?.forEach((p: any, id: string) => {
      const d = this.game.player.pos.distanceTo(_v.set(p.x, p.y, p.z));
      if (d <= 3.2 && (!best || d < best.dist)) best = { id, owner: p.owner, dist: d };
    });
    return best;
  }

  private updatePickupPrompt() {
    const p = this.deadUntilRespawn ? null : this.nearestPile(); // no world prompt behind the death card (D-polish-10)
    this.game.hud.setPrompt(p ? `E — take everything from ${p.owner}'s pile` : null);
  }

  private tryPickup() {
    const p = this.nearestPile();
    if (p) this.game.net.room?.send("pickup", { pileId: p.id });
  }

  dispose() {
    this.effects.dispose();
    this.wheel.dispose();
  }
}
