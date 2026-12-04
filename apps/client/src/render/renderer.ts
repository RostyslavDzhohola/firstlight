// Renderer creation, backend detection, quality tiers + settings API, and the post pipeline (TSL
// RenderPipeline). Low/Medium are identical on WebGPU and WebGL2; High/Ultra extras are WebGPU-only
// (SPEC §7.1). Systems subscribe with ctx.onChange() and re-apply when the resolved settings change.

import * as THREE from "three/webgpu";
import { flags } from "../config.ts";
import { buildPost, MENU_GRADE, postUniforms, setGrade, type AoOverride, type GradeParams, type PostBuild } from "./post.ts";
import {
  clearStored, emptyStored, FEATURES, floorDrop, killSwitches, loadStored, resolveSettings, saveStored, TIERS,
  urlExtras, urlScale, urlTier, validAutoExtras, validAutoTier, type Extra, type Feature, type ResolvedSettings, type StoredGfx, type Tier,
} from "./quality.ts";
import { createFramePath, effectivePixelRatio } from "./frameSize.ts";
import { startRenderer, type BackendStatus, type StartStage } from "./rendererStart.ts";
import { shareInstancingPrograms } from "./sharedPrograms.ts";
import { GpuTimer, ResolutionLadder } from "./timing.ts";
import { compileForPass, passCallDepth, saveRenderState, type CompileProgress, type GuardedRenderer, type PassCompileRenderer } from "./compilePass.ts";
import { frameCounterDraw, frameCounterTick } from "./frameCounter.ts";
import { installLeanShadows, type ShadowNodesRenderer } from "./leanShadow.ts";
import { installShadowPass } from "./shadowPass.ts";
import { traceGlCalls } from "./glTrace.ts";
import { installToneMapping } from "./toneMap.ts";

export { TIERS, FEATURES, type Tier, type Feature, type ResolvedSettings };

export type SettingsListener = (s: ResolvedSettings, prev: ResolvedSettings | null) => void;

export interface RenderCtx {
  renderer: THREE.WebGPURenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pipeline: THREE.RenderPipeline;
  webgpu: boolean;
  /** GPU adapter / WebGL renderer string (best effort, may be empty). */
  gpuName: string;
  /** How the backend started: a WebGL2 fallback's reason, a late WebGPU answer, the second chance (D-renderer-2). */
  readonly start?: BackendStatus;
  /** Current resolved settings. */
  readonly settings: ResolvedSettings;
  readonly tier: Tier;
  readonly ladder: ResolutionLadder;
  readonly gpu: GpuTimer;
  /**
   * Pin a tier (persisted unless `persist: false`). `extras` (the probe's measurements) applies those
   * extras for this session instead of the saved ones (D-framerate-3).
   */
  setTier(t: Tier, opts?: { persist?: boolean; auto?: boolean; extras?: readonly Extra[] }): void;
  /** Return to the automatic (probed) tier. */
  setAutoTier(): void;
  /**
   * Apply a probe result: the tier and the extras it measured headroom for (none when omitted).
   * `persist: false` (invalid probe) uses it for this session only; `clearPinned` also drops a
   * user-pinned tier (F3 "re-probe"). Applies settings once.
   */
  setProbedTier(t: Tier, opts?: { persist?: boolean; clearPinned?: boolean; extras?: readonly Extra[] }): void;
  /** True when no tier is pinned and no saved probe result matches this backend + GPU. */
  needsProbe(): boolean;
  /**
   * The ladder wants to drop a tier (auto mode, resolution at the floor). Listeners get the
   * change as a function and should run it behind the loading overlay + warm-up
   * (Game.applyGraphics). With no listener it's applied immediately (may hitch).
   */
  onTierDrop(cb: (from: Tier, to: Tier, apply: () => void) => void): () => void;
  /** GPU device lost. With no listener a reload prompt is shown. */
  onDeviceLost(cb: (info: { api: string; message: string; reason: string | null }) => void): () => void;
  /** Forget all saved graphics settings (tolerates disabled storage). Caller reloads. */
  resetSettings(): void;
  setFeature(f: Feature, on: boolean | null): void;
  /**
   * Bench-only (`?bench=passes`, #52): features forced off and a GTAO override, for this session
   * only; never saved. An empty set and null restore the normal settings.
   */
  setBenchOverrides(o: { off: ReadonlySet<Feature>; ao: AoOverride | null }): void;
  /** User render scale (null = tier default). F3 can choose an absolute scale outside the cap. */
  setRenderScale(s: number | null, source?: "settings" | "f3"): void;
  setGrade(g: GradeParams): void;
  /** Photo mode: add depth of field to the post pipeline (rebuilds it). */
  setPhotoPost(on: boolean): void;
  setPhotoParams(p: { focus: number; aperture: number; bokeh: number }): void;
  onChange(cb: SettingsListener): () => void;
  /** Effective pixel ratio after DPR cap × render scale × ladder, never above devicePixelRatio. */
  pixelRatio(): number;
  /** Ask for the drawing-buffer size to follow the window and pixel ratio: applied right before the next draw (D-view-3). */
  resize(): void;
  /** Draw a frame: a pending size first, then the post pipeline. */
  render(): void;
  /** Compile the scene for the context its frames use (the post pipeline's scene pass): warm-up. */
  compileScene(onProgress?: CompileProgress): Promise<unknown>;
  /** Per-frame bookkeeping after render (GPU timer, ladder). */
  afterFrame(now: number, frameMs: number): void;
  stored(): StoredGfx;
}

function detectGpuName(renderer: THREE.WebGPURenderer, webgpu: boolean): string {
  try {
    const b = renderer.backend as unknown as {
      adapter?: { info?: { vendor?: string; architecture?: string; description?: string; device?: string; isFallbackAdapter?: boolean } };
      gl?: WebGL2RenderingContext;
    };
    if (webgpu) {
      const i = b.adapter?.info;
      if (!i) return "";
      return [i.vendor, i.architecture, i.device, i.description, i.isFallbackAdapter ? "fallback-adapter" : ""].filter(Boolean).join(" ");
    }
    const gl = b.gl;
    if (!gl) return "";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  } catch {
    return "";
  }
}

/** Software rasterisers and blocklisted adapters go straight to Low (replaces detect-gpu, see report). */
export function isSoftwareRenderer(name: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen|fallback-adapter|lavapipe/i.test(name);
}

/** `onStage`: the loader's cues while the backend starts (WebGPU still starting, WebGL2 taking over). */
export async function createRenderer(container: HTMLElement, opts: { onStage?: (stage: StartStage) => void } = {}): Promise<RenderCtx> {
  // WebGPU gets a deadline; past it (or on a rejected init) a fresh WebGL2 renderer starts instead,
  // and later visits on this device skip WebGPU for a while (rendererStart.ts, D-renderer-1).
  const { renderer, status: start } = await startRenderer({
    onStage: opts.onStage,
    // A new options object per renderer: three writes its WebGL fallback hook into it.
    create: (forceWebGL) =>
      new THREE.WebGPURenderer({
        antialias: false,
        forceWebGL,
        powerPreference: "high-performance",
        trackTimestamp: !flags.has("notimer"),
      } as ConstructorParameters<typeof THREE.WebGPURenderer>[0]),
    forceWebGL: flags.has("webgl"),
    forceWebGPU: flags.has("webgpu"),
    isWebGPU: (r) => !!(r.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend,
  });
  const webgpu = !!(renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend;
  // Characters and horses cast shadows through one shadow build per rig, not one per look, palette
  // and coat; for the renderer's whole life, before its first shadow render (#39, D-load-3).
  // `?fullshadow` keeps three's own shadow nodes for every material (A/B runs).
  if (!flags.has("fullshadow")) installLeanShadows(renderer as unknown as ShadowNodesRenderer);
  // The sun shadow pass without its second matrix walk and its per-frame cache-key churn (#49,
  // D-framerate-2). `?oldshadowpass` keeps three's own pass (A/B runs).
  if (!flags.has("oldshadowpass")) installShadowPass();
  // One vertex program per material shape for instanced and skinned meshes, not one per mesh (D-perf-4).
  if (!flags.has("uboinstancing")) shareInstancingPrograms(renderer);
  // `?gltrace` (#39 diagnostics): log the WebGL calls that block on the GPU process.
  const traceGl = (renderer.backend as { gl?: object }).gl;
  if (flags.has("gltrace") && !webgpu && traceGl) traceGlCalls(traceGl);
  const tm = flags.get("tonemap");
  renderer.toneMapping = tm === "agx" ? THREE.AgXToneMapping : tm === "aces" ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  // Neutral with its toe as a uniform (render/toneMap.ts): the environment softens it by day.
  installToneMapping(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.3, 6000);
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false;
  const gpuName = detectGpuName(renderer, webgpu);

  let stored = loadStored();
  const kills = killSwitches();
  const forcedTier = urlTier();
  const forcedScale = urlScale();
  const forcedExtras = urlExtras();
  const listeners = new Set<SettingsListener>();
  const ladder = new ResolutionLadder();
  ladder.enabled = !flags.has("noladder") && !flags.has("bench");
  const gpu = new GpuTimer(renderer as unknown as ConstructorParameters<typeof GpuTimer>[0]);
  ladder.hasGpuTimer = gpu.available;
  const backendName = webgpu ? "webgpu" : "webgl2";
  const tierDropListeners = new Set<(from: Tier, to: Tier, apply: () => void) => void>();
  const deviceLostListeners = new Set<(info: { api: string; message: string; reason: string | null }) => void>();

  let tier: Tier = forcedTier ?? stored.tier ?? validAutoTier(stored, backendName, gpuName) ?? "medium";
  let auto = !forcedTier && !stored.tier;
  /** Extras for this session only (the probe measuring, an unsaved probe result); null: the saved ones. */
  let sessionExtras: readonly Extra[] | null = null;
  /** Extras on top of the tier: the URL's, else (automatic tier only) the session's or the saved ones. */
  const extrasNow = (): readonly Extra[] => forcedExtras ?? (auto ? (sessionExtras ?? validAutoExtras(stored, backendName, gpuName)) : []);
  let settings = resolveSettings(tier, auto, webgpu, stored, kills, extrasNow());
  let post: PostBuild | null = null;
  /** Call depth of the current post build's scene pass (compilePass.ts), learned on first use. */
  let passDepth: number | null = null;
  /** The scene-pass probe render failed once: plain compileAsync for the rest of the session. */
  let passCompileOff = false;
  let postKey = "";
  let photo = false;
  /** Session-only bench overrides (setBenchOverrides): never persisted. */
  let benchOff: ReadonlySet<Feature> = new Set();
  let aoOverride: AoOverride | null = null;
  const killsNow = (): Set<Feature> => (benchOff.size ? new Set([...kills, ...benchOff]) : kills);

  const postKeyOf = (s: ResolvedSettings) =>
    [s.on.bloom, s.on.ao, s.on.traa, s.on.fxaa, s.on.grade, s.on.grain, s.on.vignette, s.post.ao, s.post.bloomScale, photo, aoOverride ? `${aoOverride.samples}@${aoOverride.scale}/${aoOverride.denoise ?? ""}` : ""].join(",");

  /** Build the post pipeline for the current settings (`force`: also when they haven't changed). */
  function rebuildPost(force = false) {
    const key = postKeyOf(settings);
    if (post && key === postKey && !force) return;
    post?.dispose();
    post = buildPost(scene, camera, settings, photo, aoOverride);
    passDepth = null;
    postKey = key;
    pipeline.outputNode = post.outputNode;
    pipeline.needsUpdate = true;
  }

  function apply() {
    const prev = settings;
    settings = resolveSettings(tier, auto, webgpu, stored, killsNow(), extrasNow());
    renderer.shadowMap.enabled = settings.on.shadows && settings.shadows.mode === "map";
    rebuildPost();
    ctx.resize();
    for (const l of listeners) {
      try {
        l(settings, prev);
      } catch (e) {
        console.error("[gfx] settings listener failed", e);
      }
    }
  }

  const ctx: RenderCtx = {
    renderer,
    scene,
    camera,
    pipeline,
    webgpu,
    gpuName,
    start,
    get settings() {
      return settings;
    },
    get tier() {
      return tier;
    },
    ladder,
    gpu,
    setTier(t, opts = {}) {
      if (!TIERS.includes(t)) return;
      tier = t;
      auto = opts.auto ?? false;
      sessionExtras = opts.extras ?? null;
      if (opts.persist !== false && !auto) {
        stored = { ...stored, tier: t };
        saveStored(stored);
      }
      ladder.reset();
      apply();
    },
    setAutoTier() {
      stored = { ...stored, tier: null };
      saveStored(stored);
      tier = forcedTier ?? validAutoTier(stored, backendName, gpuName) ?? "medium";
      auto = !forcedTier;
      sessionExtras = null;
      ladder.reset();
      apply();
    },
    setProbedTier(t, opts = {}) {
      if (opts.clearPinned) stored = { ...stored, tier: null };
      const extras = [...(opts.extras ?? [])];
      if (opts.persist !== false) stored = { ...stored, autoTier: t, autoBackend: backendName, autoGpu: gpuName, autoExtras: extras };
      if (opts.clearPinned || opts.persist !== false) saveStored(stored);
      sessionExtras = opts.persist !== false ? null : extras;
      // The probe switches tiers while measuring; always land on the effective choice.
      tier = forcedTier ?? stored.tier ?? t;
      auto = !forcedTier && !stored.tier;
      ladder.reset();
      apply();
    },
    needsProbe() {
      return !forcedTier && !stored.tier && validAutoTier(stored, backendName, gpuName) === null;
    },
    onTierDrop(cb) {
      tierDropListeners.add(cb);
      return () => tierDropListeners.delete(cb);
    },
    onDeviceLost(cb) {
      deviceLostListeners.add(cb);
      return () => deviceLostListeners.delete(cb);
    },
    resetSettings() {
      clearStored();
      stored = emptyStored();
    },
    setFeature(f, on) {
      const features = { ...stored.features };
      if (on === null) delete features[f];
      else features[f] = on;
      stored = { ...stored, features };
      saveStored(stored);
      apply();
    },
    setBenchOverrides(o) {
      benchOff = new Set(o.off);
      aoOverride = o.ao;
      apply();
    },
    setRenderScale(s, source = "f3") {
      stored = { ...stored, renderScale: s, capRenderScale: source === "settings" && s !== null ? true : undefined };
      saveStored(stored);
      apply();
    },
    setGrade(g) {
      setGrade(g);
    },
    setPhotoPost(on) {
      photo = on;
      rebuildPost();
    },
    setPhotoParams(p) {
      postUniforms.dofFocus.value = p.focus;
      postUniforms.dofFocal.value = p.aperture;
      postUniforms.dofBokeh.value = p.bokeh;
    },
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    pixelRatio() {
      const explicitScale = forcedScale ?? (stored.capRenderScale ? null : settings.userScale);
      return effectivePixelRatio({
        width: innerWidth,
        height: innerHeight,
        dpr: devicePixelRatio || 1,
        dprCap: settings.dprCap,
        renderScale: settings.renderScale,
        maxPixels: settings.maxPixels,
        ladderScale: ladder.scale,
        explicitScale: explicitScale ?? undefined,
        settingsScale: stored.capRenderScale ? settings.userScale ?? undefined : undefined,
      });
    },
    resize() {
      drawPath.resize();
    },
    render() {
      frameCounterTick(); // ?framecount (#23): this frame's number, for both counters; a no-op without the flag
      drawPath.render();
      frameCounterDraw(renderer); // ?framecount: the canvas counter, after everything else; a no-op without the flag
    },
    compileScene(onProgress) {
      const r = renderer as unknown as PassCompileRenderer;
      if (passCompileOff) return r.compileAsync(scene, camera, null, onProgress);
      const sp = post?.scenePass ?? null;
      if (sp && passDepth === null) {
        // Learn the scene pass's call depth from one render with the scene hidden (background and
        // post quads only); it depends on the pipeline's render-to-texture steps (FXAA, TRAA, …).
        // three restores its renderer state only when that render doesn't throw: save and restore it
        // here, and after a failure stop trusting this pipeline (rebuilt, compiled the old way).
        const state = saveRenderState(renderer as unknown as GuardedRenderer, scene, camera);
        let failed = false;
        try {
          passDepth = passCallDepth(r, sp.renderTarget, () =>
            drawPath.drawWith(() => {
              scene.visible = false;
              pipeline.render();
            }),
          );
        } catch (e) {
          failed = true;
          console.warn("[warmup] the scene-pass probe render failed; compiling without the pass context this session", e);
        } finally {
          state.restore(failed);
        }
        if (failed) {
          passCompileOff = true;
          rebuildPost(true);
          return r.compileAsync(scene, camera, null, onProgress);
        }
      }
      return compileForPass(r, scene, camera, sp, passDepth, onProgress);
    },
    afterFrame(now, frameMs) {
      drawPath.afterFrame(now, frameMs);
    },
    stored() {
      return stored;
    },
  };

  // The one owner of the drawing-buffer size (D-view-3): ladder steps (from afterFrame, after the
  // frame's draw), the window's resize event and settings changes only ask; draws apply it first.
  // Sizes the canvas now (nothing drawn yet), and sets ladder.onChange and the resize listener.
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  const drawPath = createFramePath({
    target: renderer,
    camera,
    viewport: () => ({ width: innerWidth, height: innerHeight, pixelRatio: ctx.pixelRatio() }),
    draw: () => pipeline.render(),
    ladder,
    gpu,
    targetMs: () => settings.gpuTargetMs,
    events: window,
  });
  const onVisibility = () => {
    gpu.resetLadderSamples();
    ladder.setHidden(document.hidden);
  };
  document.addEventListener("visibilitychange", onVisibility);
  onVisibility();
  ladder.onFloor = () => {
    // At the ladder floor drop the probe's extras first (D-framerate-3), then a tier, but only when
    // the tier is automatic. The drop is saved as the automatic choice, so the next session starts
    // there instead of walking down again.
    const next = floorDrop(tier, auto, settings.extras, forcedExtras !== null);
    if (!next) return;
    const from = tier;
    const lower = next.tier;
    const dropExtras = next.dropExtras;
    let done = false;
    const change = () => {
      if (done || tier !== from || !auto) return;
      done = true;
      if (dropExtras) {
        console.info(`[gfx] resolution ladder at floor, dropping the extras on ${from} (${settings.extras.join(", ")})`);
        ctx.setProbedTier(from, { extras: [] });
        return;
      }
      console.info(`[gfx] resolution ladder at floor, dropping tier ${from} → ${lower}`);
      ctx.setProbedTier(lower);
    };
    if (tierDropListeners.size === 0) change();
    else for (const l of tierDropListeners) l(from, lower, change);
  };

  // Device lost (macOS sleep, driver reset): tell listeners, else offer a reload.
  (renderer as unknown as { onDeviceLost: (info: { api: string; message: string; reason: string | null }) => void }).onDeviceLost = (info) => {
    console.error("[gfx] GPU device lost", info);
    if (deviceLostListeners.size) {
      for (const l of deviceLostListeners) l(info);
      return;
    }
    showReloadPrompt();
  };

  setGrade(MENU_GRADE);
  rebuildPost();
  renderer.shadowMap.enabled = settings.on.shadows && settings.shadows.mode === "map";
  return ctx;
}

function showReloadPrompt() {
  if (document.getElementById("gfx-lost")) return;
  const el = document.createElement("div");
  el.id = "gfx-lost";
  el.style.cssText =
    "position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:#07060dcc;color:#ece8f6;font:16px ui-sans-serif,system-ui,sans-serif;text-align:center";
  el.innerHTML = `<div><p>The graphics device was reset (this can happen after the computer sleeps).</p><button style="font:inherit;padding:10px 28px;border-radius:999px;cursor:pointer">Reload</button></div>`;
  el.querySelector("button")!.addEventListener("click", () => location.reload());
  document.body.appendChild(el);
}
