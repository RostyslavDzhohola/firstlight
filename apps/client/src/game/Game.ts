import { cosmeticWarmupHook } from "../render/Cosmetics.ts";
import { trialWarmupHook } from "../world/TrialMarkers.ts";
import { listenHuntTargets } from "./huntTargets.ts";
import { listenTrials } from "./trialState.ts";
// Game orchestration: renderer, current body, local player, network, remote avatars, combat,
// portals, piles, HUD and the main loop.

import * as THREE from "three/webgpu";
import { BODIES, CAMERA_SOLID_KINDS, natureSolids, padDirs, type BodyId, type NatureSolids } from "@firstlight/shared";
import { config, flags } from "../config.ts";
import { Net, TravelRedirect, type Snapshot } from "../net/Net.ts";
import { AvatarView, avatarWarmupHook, preloadAvatars } from "../render/Avatars.ts";
import { rezSwitch } from "../render/rez.ts";
import { skyLifeFor, type SkyLife } from "../render/skyLife.ts";
import { BODY_TONE, setTone } from "../render/post.ts";
import { avatarTexturesFollowTier, setAvatarTextureLowRes } from "../render/avatars/assets.ts";
import type { ArtPacks } from "../render/artpacks/ArtPacks.ts";
import { createArtPacks } from "../render/artpacks/env.ts";
import { webgpuSecondChance } from "../render/rendererStart.ts";
import { WORLD_READY_CAP_MS, WORLD_TOPUP_CAP_MS, worldReady, type WorldReadiness } from "./worldReady.ts";
import { HorseView, horseWarmupHook, preloadHorse } from "../render/Horses.ts";
import "../render/avatars/system.ts";
import { Bench, benchConfig } from "../render/bench.ts";
import { BlobShadows } from "../render/blobShadows.ts";
import { ParticleSystem, type BurstOptions } from "../render/particles.ts";
import { PerfOverlay, type PerfExtras } from "../render/PerfOverlay.ts";
import { Environment } from "../render/environment.ts";
import { MENU_GRADE } from "../render/post.ts";
import { reprobe, runProbe, type ProbeWorld } from "../render/probe.ts";
import { createRenderer, type RenderCtx } from "../render/renderer.ts";
import { installShaderMonitor, shaderMonitorFrame, warmup } from "../render/warmup.ts";
import { avatarChest, updateOccluderFade } from "../render/occluderFade.ts";
import type { Hud } from "../ui/hud.ts";
import { Menu } from "../ui/menu.ts";
import { coversWorld } from "../ui/pauseFlow.ts";
import { bindUi } from "../ui/bind.ts";
import { pickDisplayName } from "../ui/account.ts";
import { hideLoading, loadingFrac, setLoading, setLoadingBadge, stepProgress, WARMUP_FROM, WEBGL2_FALLBACK_LINE, WEBGPU_SLOW_LINE, warmupProgress } from "../ui/loading.ts";
import { getAccountInfo, invalidatePlayToken, isDevGuest } from "../net/auth.ts";
import { beacon, funnelStep, markWorld } from "../net/beacon.ts";
import { PilesView } from "../world/PilesView.ts";
import { breakablesLayoutPending } from "../world/Breakables.ts";
import { Planet } from "../world/Planet.ts";
import { Portals } from "../world/Portals.ts";
import { CLOSE } from "@firstlight/shared/net/social";
import { SANDBOX_REFUSALS } from "./AdminModeClient.ts";
import { ArrivalWatch, closeAction, ConnectionLost, StorageBackoff, waitFor } from "./arrival.ts";
import { HitStop } from "./hitStop.ts";
import { BootGate, isVersionRefusal, RendererUnavailable, shouldKeepReconnecting } from "./boot.ts";
import { CombatClient } from "./CombatClient.ts";
import { GameAudio } from "../audio/Audio.ts";
import { stopSpeech } from "../audio/speech.ts";
import { Input } from "./input.ts";
import { installControls } from "./controls.ts";
import { HOTKEYS } from "./keys.ts";
import { PhotoMode } from "./PhotoMode.ts";
import { CORRECT_KEEP_HEADING_M, PlayerController } from "./PlayerController.ts";
import { otherView, type ViewMode } from "./view.ts";
import { uiSettings } from "../ui/uiSettings.ts";
import { FRAME_MAX_RIDE_S, FRAME_MAX_S, frameClock } from "./frameClock.ts";
import { bothSolids, stepOut } from "./stepOut.ts";
import { CLIENT_SYSTEMS, type ClientSystem } from "./systems.ts";
import { installSocial, partyRoomOn, removedFromWorld } from "../social/index.ts";
import { goHome } from "../home/leave.ts";
import { TravelQueue } from "./travelQueue.ts";
import { PLAIN_STARTER } from "@firstlight/shared/content/weapons";


/** ?bench runs without a server unless ?online is also given; ?offline forces it anywhere. */
const OFFLINE = flags.has("offline") || (flags.has("bench") && !flags.has("online"));
/** `?nofade`: trees and props between the camera and the player stay solid (A/B, kill switch). */
const NO_FADE = flags.has("nofade");
const FX_DEMO = flags.has("fxdemo");
const CPU_SLOW = Math.max(1, Math.min(8, Number(flags.get("cpuslow")) || 1));

export class Game {
  ctx!: RenderCtx;
  planet!: Planet;
  player!: PlayerController;
  input!: Input;
  readonly net = new Net();
  readonly avatars = new Map<string, AvatarView>();
  /** Players who left: their avatars de-rez (render/rez.ts) for a moment, then go. */
  private readonly leaving = new Set<AvatarView>();
  /** Scratch: the players who joined this frame (they rez in nearest first, AvatarView.rezArrivals). */
  private readonly arrivals: AvatarView[] = [];
  /** Traffic between the sky planets, shooting stars, the aurora (render/skyLife.ts). */
  private skyLife: SkyLife | null = null;
  self!: AvatarView;
  perf!: PerfOverlay;
  particles!: ParticleSystem;
  /** Day/night cycle and weather (render side). */
  env!: Environment;
  blobs!: BlobShadows;
  bench: Bench | null = null;
  /** HD art packs after arrival (render/artpacks, D-artpacks): paused behind every loading screen. */
  packs!: ArtPacks;
  photo!: PhotoMode;
  combat!: CombatClient;
  audio!: GameAudio;
  hud!: Hud;
  menu!: Menu;
  portals: Portals | null = null;
  /** The body's natural solids (D-solid-1): the player's collider, warmed ahead of the player. */
  nature: NatureSolids | null = null;
  piles: PilesView | null = null;
  bodyId: BodyId = "portus";
  /** In the admin's sandbox (D-admin-3): every join asks for it until Back to normal. */
  sandbox: { home: BodyId } | null = null;
  /** An admin-mode command to send once the sandbox is entered (AdminModeClient). */
  sandboxPending: Record<string, unknown> | null = null;
  systems: ClientSystem[] = [];
  private last = performance.now();
  private lastRefresh = 0;
  private running = false;
  private travelling = false;
  /** A server-ordered move (rebirth in Portus) that arrived during another transition waits for it. */
  private readonly travelQueue = new TravelQueue<BodyId>();
  private portalCooldownUntil = 0;
  /** Hit-stop (content §0, local only): a landed hit holds our avatar's pose for a beat (game/hitStop.ts). */
  readonly hitStop = new HitStop();
  /** Scratch: the player's chest for the occluder fade. */
  private readonly fadeChest = new THREE.Vector3();
  /** The chosen camera view (uiSettings, D-view-fp-1); the player follows it once it exists. */
  private viewChoice: ViewMode = "third";
  /** First person: the avatar's eye and the sphere round its head that the occluder fade cuts away. */
  private readonly eyeAt = new THREE.Vector3();
  private readonly headCut = { centre: new THREE.Vector3(), radius: 0 };
  private reconnecting = false;
  /** Rejoins after "saving failed" closes: bounded, and not reset by a successful join. */
  private readonly storageBackoff = new StorageBackoff();
  /** Logged out, removed or "connection lost" screen: room closes are not ours to act on. */
  private stopped = false;
  /** A graphics re-warm is running (the loop is paused); a room close waits for it to finish. */
  private rewarming = false;
  private pendingClose: number | null = null;
  /** Renderer + UI exist: a retried first boot (S6) only enters the world again. */
  private uiReady = false;
  private firstChoice: { starter: number; palette: number; look?: number } | undefined;
  private probed = false;
  private nextFxDemo = 0;
  /** Per-frame scratch (the loop allocates nothing in steady state). */
  private readonly inputMsg = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, anim: 0 };
  private readonly remoteSnap: Snapshot = { t: 0, x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, anim: 0 };
  private readonly perfExtras: PerfExtras = {};

  async start(body: BodyId) {
    if (this.uiReady) return this.retryArrival(body); // the first attempt failed after the UI was up
    setLoading("Starting the renderer…", 0.05);
    const container = document.getElementById("game")!;
    try {
      // A slow WebGPU start says so in plain words; it has 20 s before WebGL2 takes over (D-showcase-1).
      this.ctx = await createRenderer(container, {
        onStage: (s) => setLoading(s === "webgpu-slow" ? WEBGPU_SLOW_LINE : WEBGL2_FALLBACK_LINE, 0.05),
      });
    } catch (e) {
      throw new RendererUnavailable(e); // nothing was attached yet: a retry starts clean
    }
    installShaderMonitor(this.ctx);
    // The funnel (#85): error reports carry the renderer from here on; a WebGL2 fallback says why.
    beacon().gfx = { backend: this.ctx.webgpu ? "webgpu" : "webgl2", tier: this.ctx.tier };
    if (this.ctx.start?.fallback) funnelStep("fallback", undefined, String(this.ctx.start.fallback));
    this.packs = createArtPacks(this.ctx.renderer);
    setAvatarTextureLowRes(this.ctx.tier === "low"); // 512² character textures on Low
    void preloadAvatars(); // character GLBs stream in while we connect and build the world
    void preloadHorse(); // 147 KB: horses are in the warm-up, so they never compile mid-game
    console.info(`[gfx] backend ${this.ctx.webgpu ? "WebGPU" : "WebGL2"}, tier ${this.ctx.tier}${this.ctx.settings.auto ? " (auto)" : ""}, gpu "${this.ctx.gpuName}"`);
    setLoadingBadge(`${this.ctx.webgpu ? "WebGPU" : "WebGL2"} · ${this.ctx.tier}${this.ctx.settings.auto ? " (auto)" : ""}`);
    this.ctx.renderer.domElement.classList.add("fl-game-canvas"); // touch.css: a gameplay surface (touch-action: none)
    this.input = new Input(this.ctx.renderer.domElement);
    // Behind a loading screen (first arrival, travel, rejoin, re-warm) panel and world keys wait.
    this.input.suspendedWhile = () => !this.running || this.travelling;
    installControls(this); // gamepad, touch overlay, glyphs, menu focus navigation (D-controls-5, -6)
    this.photo = new PhotoMode({
      ctx: this.ctx,
      input: this.input,
      planetGrade: () => this.env.currentGrade(),
      env: () => this.env,
      terrain: () => this.planet.terrain,
      anchor: () => this.player.pos,
    });
    this.audio = new GameAudio();
    this.audio.resume();
    if (!flags.has("zzfx")) void this.audio.loadSamples(config.sfxBase); // ZzFX plays until (or unless) they land
    this.ctx.renderer.domElement.addEventListener("mousedown", () => this.audio.resume());
    window.addEventListener("keydown", () => this.audio.resume(), { once: true });
    this.perf = new PerfOverlay(this.ctx);
    this.perf.actions = {
      setTier: (t) => void this.applyGraphics(() => (t === "auto" ? this.ctx.setAutoTier() : this.ctx.setTier(t))),
      setFeature: (f, on) => void this.applyGraphics(() => this.ctx.setFeature(f, on)),
      setScale: (s) => this.ctx.setRenderScale(s),
      reprobe: () => void this.reprobe(),
      reset: () => {
        this.ctx.resetSettings();
        location.reload();
      },
    };
    // A ladder floor drop changes the tier mid-game: apply it behind the loading screen + warm-up.
    this.ctx.onTierDrop((_from, _to, apply) => void this.applyGraphics(apply));
    this.particles = new ParticleSystem(this.ctx.scene);
    this.env = new Environment(this.ctx, this.audio, this.particles);
    this.blobs = new BlobShadows(this.ctx.scene);
    const applyFx = () => {
      this.particles.applySettings(this.ctx.settings);
      this.blobs.applySettings(this.ctx.settings);
      this.applyCharsVisibility();
      if (rezSwitch.on !== this.ctx.settings.on.rez) {
        // Off: what is running ends now, not when its clock runs out (review A2).
        rezSwitch.on = this.ctx.settings.on.rez;
        AvatarView.settleRez(rezSwitch.on, this.leaving);
      }
      this.portals?.applySettings(this.ctx.settings);
      this.skyLife?.applySettings(this.ctx.settings);
      this.piles?.applySettings(this.ctx.settings);
    };
    applyFx();
    this.ctx.onChange(applyFx);
    this.combat = new CombatClient(this);
    this.hud = this.combat.hud;
    this.menu = new Menu(this);
    // Look rule 1: muted grade while a menu or panel is up, the body's grade in play (also with the
    // pointer free after Esc → back to the game).
    this.menu.onState = (s) => {
      if (this.running && !this.photo.active) this.setMenuMode(coversWorld(s));
      // Frames under the menu or a full-screen overlay don't move the resolution (D-view-4).
      this.ctx.ladder.setSuspended(coversWorld(s));
    };
    installSocial(this);
    bindUi(this);
    document.getElementById("landing")!.style.display = "none";
    this.uiReady = true;
    const automated = flags.has("autoplay") || OFFLINE;
    // First visit: choose a starter (and the display name, once per account) before entering the world.
    // Dev guests and automated runs skip the name.
    const info = !isDevGuest() && !automated ? await getAccountInfo().catch(() => null) : null;
    const needsName = !!info && !info.displayName;
    // A saved account signing in on a new browser already has a character: no starter pick.
    if (info?.character && !localStorage.getItem("fl.starter")) {
      localStorage.setItem("fl.starter", String(info.character.starter));
      localStorage.setItem("fl.palette", String(info.character.palette));
      localStorage.setItem("fl.look", String(info.character.look ?? 0));
    }
    if (!localStorage.getItem("fl.starter") && !automated) {
      hideLoading();
      this.firstChoice = (await this.hud.characterPick({ askName: needsName ? { suggested: info!.name } : undefined })) ?? undefined;
      funnelStep("pick");
    } else if (needsName) {
      hideLoading(); // the name card sits in #ui, under the loading screen
      await pickDisplayName({ suggested: info!.name, dismissible: true });
    }
    await this.firstArrival(body);
  }

  /** Retry after a failed first arrival (S6): the renderer and UI are up, enter the world again. */
  private async retryArrival(body: BodyId) {
    document.getElementById("landing")!.style.display = "none"; // Retry may come from the start page
    await this.firstArrival(body);
  }

  private async firstArrival(body: BodyId) {
    try {
      await this.enterBody(body, this.firstChoice);
    } catch (e) {
      // Kicked, banned or playing elsewhere while arriving: stop here; the boot (main.ts runBoot)
      // puts the removal screen up.
      if (e instanceof ConnectionLost && e.action === "removed") this.stop();
      throw e;
    }
    this.handOver();
  }

  /** First arrival done: start the loop and give the player control. */
  private handOver() {
    this.running = true;
    // The loop starts only now: presses made during the first load are dropped, not played on the
    // first frame (a C pressed on the loading screen rolled at once; Codex review). Held keys stay.
    this.input.endFrame();
    if (!this.bench) this.input.lock();
    this.ctx.renderer.setAnimationLoop((now) => this.frame(now));
    markWorld(this.ctx.webgpu ? "webgpu" : "webgl2", this.ctx.tier); // the funnel's "world on screen" (#85)
    // On WebGL2 because WebGPU didn't start: ask WebGPU once more at a quiet moment (D-renderer-2).
    if (this.ctx.start) void webgpuSecondChance(this.ctx.start);
  }

  /** ?fxdemo: a burst every 0.8 s around the focus, cycling colours (particle look check). */
  private fxDemo(now: number, focus: THREE.Vector3) {
    this.nextFxDemo = now + 800;
    const up = focus.clone().normalize();
    const side = new THREE.Vector3(1, 0, 0).cross(up);
    if (side.lengthSq() < 1e-6) side.set(0, 0, 1).cross(up);
    side.normalize().applyAxisAngle(up, (now / 1000) % (Math.PI * 2));
    const p = focus.clone().addScaledVector(side, 3).addScaledVector(up, 1);
    const colors = [0x36f9f6, 0xffb86b, 0xff7edb, 0x9cff6b, 0xffd166];
    this.burst(p, colors[Math.floor(now / 800) % colors.length]!, 80);
  }

  /** Look rule 1: muted grade while a menu/lobby is open, the body's saturated grade otherwise. */
  setMenuMode(on: boolean) {
    if (this.env) this.env.menu = on;
    this.ctx.setGrade(on || !this.planet ? MENU_GRADE : this.planet.look.grade);
  }

  /** Reusable "digital matter is light" burst for spawns, deaths, loot and teleports. */
  burst(position: THREE.Vector3, color: THREE.ColorRepresentation, count: number, opts?: BurstOptions): number {
    return this.particles.burst(position, color, count, opts);
  }

  private spawnPoint(): THREE.Vector3 {
    const body = this.planet.body;
    const d = padDirs(body)[0]!;
    const h = this.planet.terrain.groundHeight(d[0], d[1], d[2]);
    return new THREE.Vector3(d[0], d[1], d[2]).multiplyScalar(body.radius + h);
  }

  /**
   * Go to another body. `mustHappen`: a move the server ordered (rebirth) that runs after the current
   * transition instead of being dropped (a rejoin may still be arriving; Codex review round 2).
   */
  async travel(body: BodyId, opts: { mustHappen?: boolean } = {}) {
    if (this.travelQueue.ask(body, this.travelling, !!opts.mustHappen) !== "go") return;
    this.travelling = true;
    this.audio.play("portal");
    let failure: unknown = null;
    try {
      await this.enterBody(body);
    } catch (e) {
      console.warn("[travel] arrival failed", e);
      failure = e ?? new Error("travel failed");
    } finally {
      this.travelling = false;
      this.portalCooldownUntil = performance.now() + 3000;
    }
    if (failure) this.arrivalFailed(failure);
    this.afterTransition();
  }

  /** Into the admin's sandbox copy of this body (the server said yes and saved the real character). */
  enterSandbox(home: BodyId) {
    this.sandbox = { home };
    void this.travel(this.bodyId);
  }

  /** Back to normal: out of the sandbox, into the real world as the real character, where it was. */
  leaveSandbox() {
    const home = this.sandbox?.home ?? this.bodyId;
    this.sandbox = null;
    this.sandboxPending = null;
    void this.travel(home);
  }

  /** A transition ended: make the move that waited for it (if the game still runs). */
  private afterTransition() {
    const next = this.travelQueue.take(this.stopped);
    if (next) void this.travel(next, { mustHappen: true });
  }

  /** Stop acting on the world (logged out, removed, connection given up): menus own the screen. */
  private stop() {
    this.running = false;
    this.stopped = true;
    document.exitPointerLock?.();
  }

  /**
   * An arrival (travel, resume, reconnect) didn't make it (S5): removed → say so and stop; refused at
   * /api/play → its screen is up; otherwise the reconnect path (never a stuck loading screen).
   */
  private arrivalFailed(e: unknown) {
    if (e instanceof ConnectionLost && e.action === "removed") {
      hideLoading();
      removedFromWorld(e.code!);
      this.stop();
      return;
    }
    if (isVersionRefusal(e)) return this.versionChanged();
    if (!shouldKeepReconnecting(e)) {
      hideLoading();
      this.stop();
      return;
    }
    if (e instanceof ConnectionLost && e.action === "rejoin-fresh") invalidatePlayToken();
    void this.reconnect();
  }

  /** The server was updated under us and this page can't follow (the one automatic reload is used up). */
  private versionChanged() {
    hideLoading();
    this.stop();
    funnelStep("version");
    this.menu.showNotice("A NEW VERSION IS OUT", "The game was updated while you played. Reload to play the new version; your character is safe.", "Reload", () => location.reload());
  }

  /** Rejoin after an unexpected disconnect: backoff 1.5 s → 30 s, then a "lost connection" screen. */
  private async reconnect() {
    if (this.reconnecting) return;
    this.reconnecting = true;
    this.travelling = true;
    let delay = 1500;
    try {
      for (let attempt = 0; attempt < 7; attempt++) {
        setLoading(attempt ? `Reconnecting… (try ${attempt + 1})` : "Reconnecting…", 0.1);
        await new Promise((r) => setTimeout(r, delay));
        try {
          await this.enterBody(this.bodyId);
          return;
        } catch (e) {
          console.warn("rejoin failed", e);
          if (isVersionRefusal(e)) return this.versionChanged();
          if ((e instanceof ConnectionLost && e.action === "removed") || !shouldKeepReconnecting(e)) {
            hideLoading();
            if (e instanceof ConnectionLost && e.code !== null) removedFromWorld(e.code);
            this.stop();
            return;
          }
          if (e instanceof ConnectionLost && e.action === "rejoin-fresh") invalidatePlayToken();
          delay = Math.min(30_000, delay * 2);
        }
      }
      hideLoading();
      this.stop();
      funnelStep("lost");
      this.menu.showNotice("CONNECTION LOST", "Couldn't reach the server. Your character is safe.", "Try again", () => void this.resume());
    } finally {
      this.reconnecting = false;
      this.travelling = false;
      this.afterTransition();
    }
  }

  /**
   * Our room closed while playing (SPEC §5; server world/hub.ts). Net only reports rooms we didn't
   * leave; during an arrival the ArrivalWatch handles them instead.
   */
  private onRoomClosed(code: number) {
    if (this.travelling || this.stopped) return;
    if (this.rewarming) {
      this.pendingClose = code; // acted on when the re-warm finishes (never warm into no connection)
      return;
    }
    // The sandbox ended under us (admin rights gone): back to the real character.
    if (code === CLOSE.SANDBOX_OVER && this.sandbox) return this.leaveSandbox();
    const action = closeAction(code);
    if (action === "ignore") return; // logged out: that screen is up
    // Kicked, banned or playing elsewhere: the social screens say so; never auto-rejoin.
    if (action === "removed") {
      removedFromWorld(code);
      this.stop();
      return;
    }
    if (action === "storage") {
      // The server couldn't save us (and keeps us out until it can): rejoin later, a few times at most.
      const wait = this.storageBackoff.next(Date.now());
      if (wait === null) {
        this.stop();
        this.menu.showNotice("SAVING TROUBLE", "The server can't save characters right now. Your last save is safe; try again in a few minutes.", "Try again", () => void this.resume());
        return;
      }
      setLoading("The server couldn't save just now. Rejoining shortly…", 0.1);
      setTimeout(() => void this.reconnect(), wait);
      return;
    }
    if (action === "rejoin-fresh") invalidatePlayToken(); // saved/signed in: rejoin as the account
    void this.reconnect();
  }

  /** A re-warm paused the loop; act on a room close that arrived meanwhile. */
  private endRewarm() {
    this.rewarming = false;
    const code = this.pendingClose;
    this.pendingClose = null;
    if (code !== null) this.onRoomClosed(code);
  }

  /**
   * Logged out (the server saved us and closes the room): back to the home page (6a), by reloading
   * into it (leave.ts). The leave is a courtesy, so a hung socket can't keep the player here.
   */
  async loggedOut() {
    this.stop();
    await Promise.race([this.net.leave(), new Promise((r) => setTimeout(r, 2500))]);
    goHome("logged-out");
  }

  async resume() {
    this.menu.hideAll();
    this.stopped = false;
    this.travelling = true;
    try {
      await this.enterBody(this.bodyId);
    } catch (e) {
      console.warn("resume failed", e);
      this.travelling = false;
      this.running = true;
      this.arrivalFailed(e);
      return this.afterTransition();
    }
    this.travelling = false;
    this.running = true;
    this.last = performance.now();
    this.input.lock();
    this.afterTransition();
  }

  async enterBody(body: BodyId, choice?: { starter: number; palette: number; look?: number }): Promise<void> {
    setLoading(`Travelling to ${body[0]!.toUpperCase()}${body.slice(1)}…`, 0.15);
    this.packs.pause(); // the arrival's own downloads first; HD packs resume after the hand-over
    await this.net.leave();
    for (const s of this.systems) s.dispose();
    this.systems = [];
    stopSpeech(this.audio); // nobody from the last body talks on, and nothing they were loading plays here
    for (const a of this.avatars.values()) a.dispose();
    this.avatars.clear();
    for (const a of this.leaving) a.dispose();
    this.leaving.clear();
    this.portals?.dispose();
    this.piles?.dispose();
    this.planet?.dispose();
    this.bodyId = body;
    this.planet = new Planet(this.ctx, body);
    this.env.setBody(body, 0, this.planet.look, this.planet.rig);
    this.particles.setMoteColor(this.planet.look.mote);
    if (!this.player) {
      this.player = new PlayerController(this.planet.terrain, this.planet.body.waterLevel);
      this.player.view = this.viewChoice;
      this.player.onViewChange = (v) => this.chooseView(v); // scrolled all the way in or out
    }
    this.player.setTerrain(this.planet.terrain, this.planet.body.waterLevel);
    // The body's structures (Portus' town, a planet's outpost and waystones) block like the server's,
    // and so do its natural solids (trunks, boulders, spires, big rocks: D-solid-1).
    this.player.setStructures(this.planet.town?.moveColliders ?? null);
    const nature = (this.nature = natureSolids(this.planet.terrain));
    const terrain = this.planet.terrain;
    const groundR = (x: number, y: number, z: number) => terrain.body.radius + terrain.groundHeight(x, y, z);
    const pocketSolids = this.planet.town ? bothSolids(this.planet.town.collider, nature) : nature;
    this.player.setNature({
      resolve: (pos, out) => nature.resolve(pos, out),
      raycast: (o, d, maxT) => nature.raycast(o.x, o.y, o.z, d.x, d.y, d.z, maxT),
      cameraRay: (o, d, maxT) => nature.raycast(o.x, o.y, o.z, d.x, d.y, d.z, maxT, CAMERA_SOLID_KINDS),
      // Out of a pocket of the structures and the natural solids together, as the server checks moves (#34).
      stepOut: (pos) => stepOut(pocketSolids, groundR, pos),
    });
    this.portals = new Portals(this.ctx.scene, body, this.planet.terrain);
    this.portals.applySettings(this.ctx.settings);
    setTone(BODY_TONE[body]); // the body's filmic curve and split toning, over its grade (render/post.ts)
    this.skyLife = skyLifeFor(this.ctx.scene, this.planet.look.skyPlanets, body);
    this.skyLife.applySettings(this.ctx.settings);
    this.audio.setMusic(body);
    this.piles = new PilesView(this.ctx.scene);
    this.piles.applySettings(this.ctx.settings);

    // Nothing stored (a new player who skipped the pick): the plain Traveller (#80).
    const stored = { starter: Number(localStorage.getItem("fl.starter") ?? PLAIN_STARTER), palette: Number(localStorage.getItem("fl.palette") ?? 0), look: Number(localStorage.getItem("fl.look") ?? 0) || 0 };
    // S5: from the join until control is handed over, a close of the new room aborts the arrival
    // (ConnectionLost at the next check) instead of hanging or warming into no connection.
    let watch: ArrivalWatch | null = null;
    const alive = (stage: string) => watch?.check(stage);
    if (OFFLINE) {
      const p = this.spawnPoint();
      this.player.teleport(p.x, p.y, p.z);
      // Systems that work without a room (e.g. breakable props) still exist offline and in ?bench.
      this.systems = CLIENT_SYSTEMS.filter((f) => f.offline).map((f) => f(this)).filter((x): x is ClientSystem => !!x);
    } else {
      setLoading("Connecting…", 0.3);
      let room;
      try {
        // Party members land in the copy a member is already in (D12 headroom); an admin's sandbox is private.
        room = await this.net.join(body, { ...(choice ?? stored), ...(this.sandbox ? { sandbox: true } : { partyLeaderRoomId: partyRoomOn(body) }) });
      } catch (e) {
        // No travel ticket for this body: the character is elsewhere (e.g. logged out on a planet).
        if (e instanceof TravelRedirect && e.body !== body) return this.enterBody(e.body, choice);
        // The sandbox was refused (no longer an admin, the real character dead or fighting): the real world.
        if (this.sandbox && e instanceof Error && SANDBOX_REFUSALS[e.message]) {
          const home = this.sandbox.home;
          this.sandbox = null;
          this.sandboxPending = null;
          this.hud.toast(SANDBOX_REFUSALS[e.message]!, "warn");
          return this.enterBody(home, choice);
        }
        throw e;
      }
      const w = (watch = new ArrivalWatch());
      this.net.onLeaveRoom = w.onClose; // until the hand-over below
      localStorage.setItem("fl.body", body);
      this.combat.attach();
      listenHuntTargets(room); // before anything else can arrive unheard (huntTargets.ts)
      listenTrials(room, () => Date.now() + this.net.serverOffset); // the same for race / defend / collect attempts, stamped on the server clock (trialState.ts)
      const me = await waitFor(() => (room.state as any).players?.get(room.sessionId), { stage: "waiting for our player", timeoutMs: 15_000, watch: w });
      this.player.teleport(me.x, me.y, me.z);
      this.net.onCorrect = (x, y, z) => {
        // A near placement (a Skipstep, a refused move) is no arrival: the own avatar doesn't rez in (#78).
        if (Math.hypot(x - this.player.pos.x, y - this.player.pos.y, z - this.player.pos.z) <= CORRECT_KEEP_HEADING_M) this.self?.blinked();
        this.player.correct(x, y, z);
      };
      this.systems = CLIENT_SYSTEMS.map((f) => f(this)).filter((x): x is ClientSystem => !!x);
    }

    // Build the world round the spawn before handing control over (D-load-6): every chunk the
    // streaming wants, then the grass round the camera (placed now, so it fills where the player looks).
    this.player.placeCamera(this.ctx.camera);
    const world = stepProgress(0.4, 0.8);
    await this.buildWorld(WORLD_READY_CAP_MS, (r) => setLoading(r.text, world.at(r.frac)), () => alive("building the world"));
    // The natural solids round the arrival, built behind the loading screen (play builds the rest
    // ahead of the player, one chunk a frame at most), one chunk per macrotask so the loading
    // screen keeps drawing. They clear the breakables' spots: wait (bounded) for the fracture
    // worker's copy of that layout rather than place it here in one 50–90 ms task (Codex review).
    const layout = breakablesLayoutPending(this.bodyId);
    if (layout) await Promise.race([layout, new Promise((r) => setTimeout(r, 10_000))]);
    for (let i = 0; i < 12 && this.nature.warm(this.player.pos.x, this.player.pos.y, this.player.pos.z, 120, 1) > 0; i++) await new Promise((r) => setTimeout(r, 0));
    setLoading("Loading characters…", 0.8);
    // The wild sites' GLB (~100–250 KB) resolves null on failure too: their colliders draw as stone.
    await Promise.all([preloadAvatars(), preloadHorse(), this.planet.props.ready, this.planet.wildSites?.ready]); // resolve null on failure: capsules / box horses
    alive("loading characters");
    if (this.planet.town) {
      // The castle town (Portus) or the pad outpost (a planet) is in the scene before the probe and
      // the warm-up (falls back to plain colliders). Bounded: a download with no byte for 45 s aborts
      // and the site shows its stone fallback by 50 s, so the probe and the warm-up always see what
      // will be drawn (no late meshes, no live builds); a later asset waits for the next loading
      // screen (D-load-6). With the outpost's models the plain pad discs go.
      setLoading(this.planet.body.terrain.kind === "hub" ? "Raising the town…" : "Raising the outpost…", 0.81);
      await this.planet.town.ready;
      alive("raising the town");
      this.portals?.setPadModels(this.planet.town.drawsModels);
    }
    if (!this.self) {
      this.self = new AvatarView(choice?.palette ?? stored.palette, choice?.starter ?? stored.starter, choice?.look ?? stored.look);
      this.self.root.name = "selfAvatar";
      this.self.root.userData.ownAvatar = true; // dissolves with the camera close to it (D-view-5)
    }
    if (rezSwitch.on) this.self.prepareRez(); // its rez light is drawn (dark) by the warm-up below
    this.ctx.scene.add(this.self.root);
    {
      const p = this.player.pos, f = this.player.facing;
      this.self.set(p.x, p.y, p.z, f.x, f.y, f.z, this.player.anim, 0);
    }
    this.player.placeCamera(this.ctx.camera);
    this.applyCharsVisibility();
    const updateWorld = () => this.updateWorldForWarmup();

    // Quality probe on first visit (SPEC §7.3), then the warm-up protocol (SPEC §4.1).
    const wantProbe = !this.probed && !flags.has("tier") && !flags.has("noprobe") &&
      (flags.has("reprobe") || (this.ctx.needsProbe() && !flags.has("bench")));
    if (wantProbe) {
      this.probed = true;
      const tuningLine = "Tuning graphics for this computer…";
      setLoading(tuningLine, 0.82);
      const tuning = stepProgress(0.82, 0.9); // its warm-ups and measurements move the bar (D-load-1)
      try {
        const r = await runProbe(this.ctx, this.probeWorld(() => alive("tuning graphics")), (f) => setLoading(tuningLine, tuning.at(f)));
        console.info(`[gfx] probe → ${r.tier}${r.valid ? "" : " (not saved)"}`, r);
        this.ctx.setProbedTier(r.tier, { persist: r.valid, extras: r.extras });
      } catch (e) {
        console.warn("[gfx] probe failed, staying on medium", e);
        this.ctx.setProbedTier("medium", { persist: false });
      }
      alive("tuning graphics");
    }
    // The probe (or a tier change made while travelling) can lift a session that started on Low (D-load-6).
    await avatarTexturesFollowTier(this.ctx.tier);
    // A tier that doesn't take a live HD pack gets the shipped textures back before the warm-up uploads them.
    this.packs.setTier(this.ctx.tier);
    // The bench crowd exists before warm-up so its shaders compile behind the loading screen.
    const benchCfg = benchConfig();
    if (benchCfg && !this.bench) {
      const spawn = this.player.pos.clone();
      this.bench = new Bench({
        ctx: this.ctx,
        terrain: this.planet.terrain,
        particles: this.particles,
        spawn,
        stats: () => this.planet.stats(),
        body: this.bodyId,
        packs: () => this.packs.state(),
      }, benchCfg);
      this.player.frozen = true;
      this.applyCharsVisibility();
      this.env.setBenchMode(this.bodyId, this.planet.look);
      this.bench.update(0, performance.now(), this.ctx.camera);
    }
    // The loader counts the warm-up's work ("Preparing shaders 120/242") up to 100% (D-load-1).
    // After a probe the bar is further on: start from there, never behind it.
    const shaders = warmupProgress(Math.max(WARMUP_FROM, loadingFrac()));
    const first = shaders.start();
    setLoading(first.text, first.frac);
    await warmup(this.ctx, {
      frames: 4,
      hooks: [this.warmupHook()],
      beforeFrame: updateWorld,
      label: `arrival:${this.bodyId}`,
      onProgress: (p) => {
        const line = shaders.update(p);
        setLoading(line.text, line.frac);
      },
    });
    alive("warming up shaders");
    // The first-visit probe can change the tier (more grass, further): top it up first (D-load-6).
    await this.buildWorld(WORLD_TOPUP_CAP_MS, null, () => alive("building the world"));
    // Hand-over: from here a close is a mid-game disconnect (no await until the caller resumes play).
    if (watch) this.net.onLeaveRoom = (code) => this.onRoomClosed(code);
    hideLoading();
    // The player materialises as the world appears (render/rez.ts); a portal they stand by answers.
    if (!this.bench) {
      this.self.rez("in");
      this.portals?.pulseNear(this.player.pos);
    }
    // HD art packs download in play: after a short delay and the site download, if it is still running (D-artpacks).
    this.packs.resume({ after: this.planet.town?.settled });
  }

  /**
   * Stream the world behind the loading screen until it is built (worldReady: every chunk the
   * streaming wants, the grass round the camera) or `capMs` runs out (D-load-6). `show` gets the
   * loader line; null keeps the current one.
   */
  private async buildWorld(capMs: number, show: ((r: WorldReadiness) => void) | null, alive: () => void) {
    const t0 = performance.now();
    this.planet.eager = true;
    try {
      for (let polls = 0; ; polls++) {
        const p = this.bench ? this.bench.focus : this.player.pos; // the warm-up's focus (updateWorldForWarmup)
        this.planet.update(p.x, p.y, p.z, this.ctx.camera, performance.now());
        const b = this.planet.buildState(p.x, p.y, p.z);
        const r = worldReady(b, performance.now() - t0, capMs);
        show?.(r);
        if (r.done) {
          const line = `[world] ${this.bodyId}: ${b.loaded}/${b.chunks} chunks, ${b.grass} grass cells left, ${((performance.now() - t0) / 1000).toFixed(1)} s`;
          if (r.timedOut) console.warn(`${line}: handed over unfinished after ${capMs / 1000} s`);
          else if (polls > 0) console.info(line);
          return;
        }
        await new Promise((r) => setTimeout(r, 25));
        alive();
      }
    } finally {
      this.planet.eager = false;
    }
  }

  private warmupHook() {
    // every palette's skinned toon variant, weapons and LOD proxies compile behind the loading screen
    const cosmetics = cosmeticWarmupHook(this.ctx.scene, () => this.player.pos);
    const avatars = avatarWarmupHook(this.ctx.scene, () => this.player.pos);
    const horses = horseWarmupHook(this.ctx.scene, () => this.player.pos); // the six coat materials
    const trials = trialWarmupHook(this.ctx.scene, () => this.player.pos); // race rings, beacons, shards
    return {
      forceAll: (on: boolean) => {
        this.planet.props.setForceAll(on);
        this.planet.town?.setForceAll(on);
        avatars.forceAll(on);
        cosmetics.forceAll(on);
        horses.forceAll(on);
        trials.forceAll(on);
      },
    };
  }

  /** Apply a graphics change, then re-run the warm-up behind the loading screen. */
  async applyGraphics(change: () => void) {
    change();
    if (!this.running || this.travelling) return;
    this.running = false;
    this.rewarming = true;
    setLoading("Applying graphics settings…", 0.5);
    this.swapInLateSite();
    this.packs.pause();
    const shaders = warmupProgress(0.5);
    try {
      await avatarTexturesFollowTier(this.ctx.tier); // a session that started on Low: 1024² now (D-load-6)
      this.packs.setTier(this.ctx.tier); // a tier without a live pack: the shipped textures, before the warm-up
      // A tier or grass change cleared the grass: back before the warm-up, so it draws what play will.
      await this.buildWorld(WORLD_TOPUP_CAP_MS, null, () => {});
      await warmup(this.ctx, {
        frames: 3,
        hooks: [this.warmupHook()],
        beforeFrame: () => this.updateWorldForWarmup(),
        label: "graphics",
        onProgress: (p) => {
          const line = shaders.update(p);
          setLoading(line.text, line.frac);
        },
      });
    } finally {
      hideLoading();
      this.running = true;
      this.last = performance.now();
      this.packs.resume({ after: this.planet.town?.settled });
      this.endRewarm();
    }
  }

  /** A loading screen on this body: a site asset that came after the arrival's deadline goes in now, before the warm-up (D-load-6). */
  private swapInLateSite() {
    if (this.planet.town?.swapInLate()) this.portals?.setPadModels(this.planet.town.drawsModels);
  }

  private updateWorldForWarmup() {
    const f = this.bench ? this.bench.focus : this.player.pos;
    this.env.update(1 / 60);
    this.planet.update(f.x, f.y, f.z, this.ctx.camera, performance.now());
    this.env.afterCamera(this.ctx.camera, 1 / 60);
    this.skyLife?.update(this.ctx.camera);
    this.particles.update(1 / 60, this.ctx.camera.position, performance.now());
  }

  /**
   * The world as the probe draws it: streamed before every frame, and after each tier switch the
   * grass that tier sizes filled back in (up to WORLD_TOPUP_CAP_MS) before its warm-up and measurement.
   */
  private probeWorld(alive: () => void): ProbeWorld {
    return {
      update: () => this.updateWorldForWarmup(),
      settle: () => this.buildWorld(WORLD_TOPUP_CAP_MS, null, alive),
    };
  }

  private async reprobe() {
    // Only from live play (performance panel): leave menus, logged-out and notice screens alone.
    if (!this.running || this.travelling) return;
    this.running = false;
    this.rewarming = true;
    const tuningLine = "Tuning graphics for this computer…";
    setLoading(tuningLine, 0.5);
    this.swapInLateSite();
    this.packs.pause();
    const tuning = stepProgress(0.5, 0.75);
    const shaders = warmupProgress(0.75);
    try {
      // The probe and the warm-up draw the world as play does: each tier's grass back in before it
      // is warmed and measured (it used to run on bare ground; review finding 1).
      await reprobe(this.ctx, {
        world: this.probeWorld(() => {}),
        hooks: [this.warmupHook()],
        afterTier: async () => {
          await avatarTexturesFollowTier(this.ctx.tier); // D-load-6
          this.packs.setTier(this.ctx.tier);
        },
        onTuning: (f) => setLoading(tuningLine, tuning.at(f)),
        onWarmup: (p) => {
          const line = shaders.update(p);
          setLoading(line.text, line.frac);
        },
      });
    } finally {
      hideLoading();
      this.running = true;
      this.last = performance.now();
      this.packs.resume({ after: this.planet.town?.settled });
      this.endRewarm();
    }
  }

  private applyCharsVisibility() {
    const on = this.ctx.settings.on.chars;
    if (this.self) this.self.root.visible = on && !this.bench;
    for (const a of this.avatars.values()) a.root.visible = on;
    for (const a of this.bench?.crowdViews() ?? []) a.root.visible = on;
  }

  private frame(refreshAt: number) {
    const now = performance.now();
    const rawMs = now - this.last;
    // Browser refresh timestamps are independent of delays within the animation callback.
    const refreshMs = this.lastRefresh ? refreshAt - this.lastRefresh : 0;
    this.lastRefresh = refreshAt;
    // A slow frame advances in full up to 250 ms (200 ms riding), in ≤ 50 ms movement steps: 4 fps keeps real time (#33).
    const { dt } = frameClock(rawMs, this.player?.mounted ? FRAME_MAX_RIDE_S : FRAME_MAX_S);
    this.last = now;
    if (!this.running || this.travelling) {
      // Presses made behind a loading screen are dropped, not kept for the first frame back (a C
      // pressed while travelling rolled the moment the world appeared).
      this.input.endFrame();
      return this.env.silence();
    }
    // `?bench=passes` draws its own measured frames: no game frame may render in between (#52).
    if (this.bench?.holding) {
      this.input.endFrame();
      return;
    }
    const cpu0 = performance.now();
    // Stick look turns at its held rate over this frame's game time (review #6: no half-speed turning at low fps).
    this.input.integrateLook(dt);

    let focus: THREE.Vector3;
    if (this.bench) {
      this.bench.update(dt, now, this.ctx.camera);
      focus = this.bench.focus;
    } else {
      // Photo mode (Shift+P): the body stays put (and can still be hurt) while the camera flies.
      if (this.input.hit(HOTKEYS.photo)) this.photo.toggle(this.ctx.camera);
      if (this.input.hit(HOTKEYS.view) && !this.photo.active) this.chooseView(otherView(this.player.view));
      if (!this.photo.active) this.player.update(dt, this.input, this.combat.aiming(), now);
      this.nature?.warm(this.player.pos.x, this.player.pos.y, this.player.pos.z, 120, 1);
      const p = this.player.pos;
      const f = this.player.facing;
      const m = this.inputMsg;
      m.x = p.x; m.y = p.y; m.z = p.z;
      m.fx = f.x; m.fy = f.y; m.fz = f.z;
      m.anim = this.player.anim;
      this.net.sendInput(now, m);
      const b = this.player.bodyFacing; // drawn: eased where first person snaps the gameplay facing
      this.self.set(p.x, p.y, p.z, b.x, b.y, b.z, this.player.anim, this.hitStop.frozen(now) ? 0 : dt);
      focus = this.photo.active ? this.photo.pos : p;
    }

    // Remote players.
    const state = this.net.room?.state as any;
    for (const [id, view] of this.net.remotes) {
      const s = this.net.sample(view, now, undefined, this.remoteSnap);
      if (!s) continue;
      let a = this.avatars.get(id);
      if (!a) {
        const st = state?.players?.get(id);
        a = new AvatarView(st?.palette ?? (id.charCodeAt(0) % 6), st?.starter ?? 0, st?.look ?? 0);
        a.root.visible = this.ctx.settings.on.chars;
        this.avatars.set(id, a);
        this.ctx.scene.add(a.root);
        a.set(s.x, s.y, s.z, s.fx, s.fy, s.fz, s.anim, 0);
        // Someone who arrives while we are here materialises, and the portal they came through (if
        // any) pulses. Whoever was in the room when we joined or reconnected is simply there.
        if (!view.seeded) {
          this.arrivals.push(a);
          this.portals?.pulseNear(a.root.position);
        }
      }
      a.set(s.x, s.y, s.z, s.fx, s.fy, s.fz, s.anim, dt);
    }
    if (this.arrivals.length) {
      AvatarView.rezArrivals(this.arrivals, this.ctx.camera);
      this.arrivals.length = 0;
    }
    for (const [id, a] of this.avatars) {
      if (!this.net.remotes.has(id)) {
        // Gone (left, or through a portal): the avatar de-rezzes where it stood, then is freed.
        this.avatars.delete(id);
        this.portals?.pulseNear(a.root.position);
        if (a.root.visible && a.rez("out")) this.leaving.add(a);
        else a.dispose();
      }
    }
    for (const a of this.leaving) {
      if (a.stepRez(dt)) {
        a.dispose();
        this.leaving.delete(a);
      }
    }

    this.env.update(dt);
    this.planet.update(focus.x, focus.y, focus.z, this.ctx.camera, now, dt);
    this.portals?.update(dt, focus, this.planet.loadRadius * 0.9);
    this.piles?.update(state, dt);
    this.combat.update(dt, now);
    for (const s of this.systems) s.update(dt, now);
    if (!this.bench && now > this.portalCooldownUntil) {
      const to = this.photo.active ? null : this.portals?.check(this.player.pos);
      if (to && to !== this.bodyId) {
        // The server must authorise portal travel (it records a travel ticket for /api/play).
        this.portalCooldownUntil = now + 1500;
        if (OFFLINE) void this.travel(to);
        else
          void this.net.requestTravel(to).then((ok) => {
            if (ok) void this.travel(to);
          });
      }
    }
    this.headCut.radius = 0;
    if (this.photo.active) this.photo.update(dt, this.ctx.camera);
    else if (!this.bench) {
      // First person follows the drawn head (its face socket); dead, the camera pulls out (game/view.ts).
      const p = this.player;
      p.dead = !!this.combat.deadUntilRespawn;
      // (Also in third person: squeezed against a wall it frames from the eyes too, PlayerController CLOSE_IN.)
      const r = this.self ? this.self.firstPersonHead(this.eyeAt, this.headCut.centre) : 0;
      p.setHead(r > 0 ? this.eyeAt : null);
      p.placeCamera(this.ctx.camera, dt);
      // Nearly in: the body stays and only the head is cut away; on the way the near-camera fade dissolves it all.
      if (p.eyeBlend > 0.85) this.headCut.radius = r;
    }
    // Trees, rocks and props between the camera and the player dissolve (not in photo mode or the bench).
    // The cone aims at the drawn avatar's chest bone: in the saddle that's ~0.8 m higher than on foot.
    const chest = this.self ? avatarChest(this.self.root, this.self.socket("back")?.parent ?? null, this.fadeChest) : null;
    updateOccluderFade(this.ctx.camera, chest, !this.photo.active && !this.bench && !NO_FADE, this.headCut.radius > 0 ? this.headCut : null);
    this.audio.updateListener(this.ctx.camera);
    if (FX_DEMO && now >= this.nextFxDemo) this.fxDemo(now, focus);
    this.env.afterCamera(this.ctx.camera, dt);
    this.skyLife?.update(this.ctx.camera);
    this.particles.update(dt, this.ctx.camera.position, now);
    if (this.ctx.settings.on.chars) {
      this.blobs.begin();
      if (!this.bench && this.self) this.addBlob(this.player.pos);
      for (const a of this.avatars.values()) this.addBlob(a.root.position);
      for (const h of HorseView.all) if (h.root.parent && h.root.visible) this.addBlob(h.root.position, 1.0);
      if (this.bench) for (const b of this.bench.crowdBlobs()) this.blobs.add(b.x, b.y, b.z, b.r);
      this.blobs.end();
    }
    if (this.input.hit(HOTKEYS.perf)) this.perf.toggle();
    this.packs.frame(); // an HD pack's next upload slice, or its swap (one per frame)
    this.ctx.render();
    let cpuMs = performance.now() - cpu0;
    if (CPU_SLOW > 1) {
      // ?cpuslow=N (F11 weak-laptop profile): emulate an N× slower CPU on the main thread by
      // busy-waiting (N−1)× this frame's CPU time, like DevTools CPU throttling.
      const until = performance.now() + cpuMs * (CPU_SLOW - 1);
      while (performance.now() < until) { /* spin */ }
      cpuMs *= CPU_SLOW;
    }
    this.ctx.afterFrame(now, refreshMs);
    this.bench?.record(rawMs, cpuMs);
    shaderMonitorFrame();
    const x = this.perfExtras;
    x.cpuMs = cpuMs;
    if (this.perf.shown) {
      const st = this.planet.stats();
      x.chunks = st.chunks;
      x.visibleChunks = st.visibleChunks;
      x.water = st.water;
      x.grass = st.grassBlades;
      x.props = st.props;
      x.particles = this.particles.liveCount;
      x.entities = this.avatars.size + 1 + (this.bench?.crowdViews().length ?? 0);
      x.ping = this.net.rtt;
      x.body = this.env.describe();
    }
    this.perf.frame(now, rawMs / 1000, x);
    this.input.endFrame();
  }

  /** The stored view choice changed (bind.ts, from uiSettings): the camera follows it. */
  setView(v: ViewMode) {
    this.viewChoice = v;
    if (this.player) this.player.view = v;
  }

  /** The player picked a view (V, the pad, the touch button, the scroll wheel): store it; setView follows. */
  chooseView(v: ViewMode) {
    this.setView(v);
    if (uiSettings.get().view !== v) uiSettings.set({ view: v });
  }

  /** Contact shadow under a character (or horse, r = 1) standing within 6 m of the ground. */
  private addBlob(pos: THREE.Vector3, r = 0.55) {
    const l = pos.length();
    const g = this.planet.terrain.groundHeight(pos.x / l, pos.y / l, pos.z / l) + this.planet.body.radius;
    const lift = l - g;
    if (lift > 6) return;
    const k = g / l;
    this.blobs.add(pos.x * k, pos.y * k, pos.z * k, r * (1 - lift / 8));
  }
}

let game: Game | null = null;
let boot: BootGate | null = null;

/**
 * Play (and Retry after a failed boot, S6). The Game is created once; its start() is retryable
 * (a failed renderer start attaches nothing, a failed arrival is entered again), and the gate runs
 * it until it succeeds once, sharing an attempt between double clicks.
 */
export async function startGame() {
  if (!game) {
    game = new Game();
    (window as unknown as { __game: Game }).__game = game;
  }
  const g = game;
  boot ??= new BootGate(() => {
    // Start where the character was last seen (the server redirects if that's stale).
    const wanted = flags.get("body") ?? benchConfig()?.body ?? localStorage.getItem("fl.body") ?? "portus";
    return g.start(wanted in BODIES ? (wanted as BodyId) : "portus");
  });
  await boot.start();
}

export { THREE };
