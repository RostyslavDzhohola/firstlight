// Record every spoken line (packages/shared/src/content/dialogue.ts SPOKEN_LINES) with Kokoro-82M,
// a free local text-to-speech model (Apache-2.0 weights; docs/ASSETS.md "Voices"), and write the
// files the game plays: apps/client/public/voice/<id>.webm and apps/client/src/audio/voiceLines.json.
//
//   node tools/voice/generate.ts            # only lines whose text changed or whose file is missing
//   node tools/voice/generate.ts --all      # every line
//   node tools/voice/generate.ts --only lark.greet.1,mission.A1
//   node tools/voice/generate.ts --wavs <dir>  # finish the raw takes a stopped run left in <dir> (its jobs.json)
//   node tools/voice/generate.ts --adopt    # list files recorded by a run that stopped before its manifest
//                                           # (or by two runs side by side): no recording, current text
//   node tools/voice/generate.ts --reencode [--only a,b] # no recording: re-encode the shipped files with VOICE_CODEC
//                                           # (after a change of codec or bitrate), the old ones removed
//
// Setup, once: `node tools/voice/setup.ts` (its header lists the prerequisites: Node 24, Python
// 3.11–3.13, FFmpeg with libopus). It builds the model environment outside the repo, in
// FL_VOICE_HOME (default ~/.cache/firstlight-voice), and downloads the model only when it is missing.
//
// Each take is run through the cast's effect (bosses) and a gentle compressor, trimmed, levelled to
// TARGET_LUFS (EBU R128) under a −1.5 dBFS limiter (lowered when the encoder overshoots) and encoded
// with VOICE_CODEC (tools/voice/lib.ts: mono Opus in WebM at VOICE_KBPS).

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SPOKEN_BY_ID, SPOKEN_LINES, textKey } from "../../packages/shared/src/content/dialogue.ts";
import { decode, RATE, wav } from "../sfx/lib.ts";
import { CAST, langOf } from "./cast.ts";
import { PEAK_DBFS, stale, TARGET_LUFS, trimSpeech, VOICE_BANDS, VOICE_CODEC, VOICE_EXT, VOICE_KBPS, voiceHome, type VoiceManifest } from "./lib.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const FILES = join(ROOT, "apps/client/public/voice");
const MANIFEST = join(ROOT, "apps/client/src/audio/voiceLines.json");
const HOME = voiceHome();
const PY = join(HOME, "venv/bin/python");
const MODELS = join(HOME, "models");
/** Lines per model run: each run loads the model (a few seconds), each chunk is saved before the next. */
const CHUNK = 12;
const COMPRESS = "acompressor=threshold=-24dB:ratio=3:attack=8:release=120:makeup=2";
const MODEL = "Kokoro-82M v1.0 (kokoro-onnx 0.6.1, kokoro-v1.0.onnx fp32)";

/** EBU R128 integrated loudness of a file (LUFS) and its sample peak (dBFS), as ffmpeg measures them. */
function ebu(f: string): { lufs: number; peak: number } {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", f, "-af", "ebur128=peak=sample", "-f", "null", "-"], { encoding: "utf8" });
  const summary = r.stderr.slice(r.stderr.lastIndexOf("Summary:"));
  const m = /I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(summary);
  if (!m) throw new Error(`no loudness for ${f}`);
  return { lufs: Number(m[1]), peak: Number(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(summary)?.[1] ?? -Infinity) };
}

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i < 0 ? undefined : (process.argv[i + 1] ?? "");
};
const all = process.argv.includes("--all");
const only = arg("only")?.split(",").filter(Boolean);
const adopt = process.argv.includes("--adopt");
const reencode = process.argv.includes("--reencode");

mkdirSync(FILES, { recursive: true });
const file = (id: string) => join(FILES, `${id}.${VOICE_EXT}`);
const readManifest = (): VoiceManifest => (existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : { model: MODEL, kbps: VOICE_KBPS, ext: VOICE_EXT, lines: {} });
const ids = new Set(SPOKEN_LINES.map((l) => l.id));

/**
 * Add entries and write the manifest: re-read from disk first, so two runs side by side (or a run
 * that was stopped) never drop each other's lines. Only spoken lines with a file are kept.
 */
function save(add: VoiceManifest["lines"]) {
  const m = readManifest();
  Object.assign(m.lines, add);
  const lines = Object.fromEntries(Object.entries(m.lines).filter(([id]) => ids.has(id) && existsSync(file(id))).sort(([x], [y]) => x.localeCompare(y)));
  writeFileSync(MANIFEST, `${JSON.stringify({ model: MODEL, kbps: VOICE_KBPS, ext: VOICE_EXT, lines }, null, 1)}\n`);
}

/** A raw take (24 kHz WAV) to the shipped file: effect, compressor, trim, level, limit, encode. Returns its length. */
function finish(id: string, raw: string, work: string): number {
  const fx = CAST[SPOKEN_LINES.find((x) => x.id === id)!.speaker].fx;
  // The cast's effect, then a gentle compressor so quiet words carry in a noisy fight.
  const shaped = join(work, `${id}.shaped.wav`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-af", [fx, COMPRESS].filter(Boolean).join(","), shaped]);
  const y = trimSpeech(decode(shaped));
  const trimmed = join(work, `${id}.trim.wav`);
  writeFileSync(trimmed, wav(y, RATE));
  encode(trimmed, TARGET_LUFS - ebu(trimmed).lufs, file(id));
  rmSync(shaped);
  rmSync(trimmed);
  return Math.round((y.length / RATE) * 1000);
}

/**
 * Level by `gain` dB under the limiter and encode with VOICE_CODEC. The encoder can overshoot the
 * limiter (a sibilant whisper did by 0.9 dB in MP3, low-rate Opus by up to 2 dB): measure the file
 * and limit lower by the overshoot and a little more until its peak is within VOICE_BANDS.peakMax
 * (five times at most). A retry also low-passes the take ever lower (4.4 kHz, then 4.0…): at 9 kbps Opus
 * rebuilds a sharp high burst (ruth.idle.1's last "t") 3–4 dB over the limiter whatever its level.
 */
function encode(src: string, gain: number, out: string) {
  let limit = PEAK_DBFS;
  for (let pass = 0; pass < 6; pass++) {
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-af", `volume=${gain.toFixed(2)}dB,${pass > 0 ? `lowpass=f=${Math.max(3000, 4800 - pass * 400)},` : ""}alimiter=limit=${limit.toFixed(2)}dB:level=false:attack=2:release=40`, "-ar", "24000", ...VOICE_CODEC, out]);
    const peak = ebu(out).peak;
    if (process.env.FL_VOICE_DEBUG) console.log(`  pass ${pass}: limit ${limit.toFixed(2)} → peak ${peak}`);
    if (peak <= VOICE_BANDS.peakMax) break;
    limit -= peak - VOICE_BANDS.peakMax + 0.3;
  }
}

/** The shipped file of a line in any format (the current one first), or null. */
function shipped(id: string): string | null {
  if (existsSync(file(id))) return file(id);
  const f = readdirSync(FILES).find((x) => x.slice(0, x.lastIndexOf(".")) === id);
  return f ? join(FILES, f) : null;
}

const current = readManifest();
if (adopt) {
  const add: VoiceManifest["lines"] = {};
  for (const l of SPOKEN_LINES) {
    if (current.lines[l.id] || !existsSync(file(l.id))) continue;
    const sec = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file(l.id)], { encoding: "utf8" }).trim());
    add[l.id] = { k: textKey(l.text), ms: Math.round(sec * 1000) };
  }
  save(add);
}
if (reencode) {
  // Each shipped file levelled again (the old encoder's loss moves loudness a little) and through the
  // encoder as it is now, then the old one goes.
  const work = join(tmpdir(), `fl-voice-${process.pid}`);
  mkdirSync(work, { recursive: true });
  let n = 0;
  for (const id of only ?? Object.keys(current.lines)) {
    const old = shipped(id);
    if (!old) continue;
    const wavIn = join(work, `${id}.wav`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", old, "-ar", "24000", "-ac", "1", wavIn]);
    encode(wavIn, TARGET_LUFS - ebu(wavIn).lufs, file(id));
    if (old !== file(id)) rmSync(old);
    rmSync(wavIn);
    n++;
  }
  rmSync(work, { recursive: true, force: true });
  console.log(`re-encoded ${n} files (${VOICE_EXT}, ${VOICE_KBPS} kbps)`);
}
const fromWavs = arg("wavs");
if (fromWavs) {
  // Takes a stopped run left behind: kept only where its jobs.json text is still the line's text.
  const jobs = JSON.parse(readFileSync(join(fromWavs, "jobs.json"), "utf8")) as { id: string; text: string; out: string }[];
  const add: VoiceManifest["lines"] = {};
  for (const j of jobs) {
    const l = SPOKEN_BY_ID.get(j.id);
    if (!l || l.text !== j.text || !existsSync(j.out)) continue;
    add[j.id] = { k: textKey(l.text), ms: finish(j.id, j.out, fromWavs) };
  }
  save(add);
  console.log(`kept ${Object.keys(add).length} takes from ${fromWavs}`);
}
const todo = adopt || fromWavs || reencode ? [] : (only ?? (all ? SPOKEN_LINES.map((l) => l.id) : stale(SPOKEN_LINES, current, textKey, (id) => existsSync(file(id)))));

if (todo.length) {
  if (!existsSync(PY) || !existsSync(join(MODELS, "kokoro-v1.0.onnx"))) throw new Error(`Kokoro is not set up in ${HOME}: run node tools/voice/setup.ts`);
  const work = join(tmpdir(), `fl-voice-${process.pid}`);
  mkdirSync(work, { recursive: true });
  console.log(`recording ${todo.length} lines with ${MODEL}`);
  // In chunks, each finished and saved before the next: a stopped run keeps what it made.
  for (let c = 0; c < todo.length; c += CHUNK) {
    const jobs = todo.slice(c, c + CHUNK).map((id) => {
      const l = SPOKEN_BY_ID.get(id);
      if (!l) throw new Error(`no spoken line ${id}`);
      const v = CAST[l.speaker];
      return { id, text: l.text, voice: v.voice, lang: langOf(v.voice), speed: v.speed, out: join(work, `${id}.wav`) };
    });
    writeFileSync(join(work, "jobs.json"), JSON.stringify(jobs));
    const r = spawnSync(PY, ["-I", join(ROOT, "tools/voice/kokoro_tts.py"), MODELS, join(work, "jobs.json")], { stdio: "inherit" });
    if (r.status !== 0) throw new Error(`kokoro_tts.py exited ${r.status}`);
    const add: VoiceManifest["lines"] = {};
    for (const j of jobs) add[j.id] = { k: textKey(j.text), ms: finish(j.id, j.out, work) };
    save(add);
    console.log(`saved ${Math.min(todo.length, c + CHUNK)}/${todo.length}`);
  }
  rmSync(work, { recursive: true, force: true });
}

// Drop files for lines that are no longer spoken, and any left in an older format (only on a full
// pass: a partial run may race another).
if (!only && !fromWavs) for (const f of readdirSync(FILES)) if (!f.endsWith(`.${VOICE_EXT}`) || !ids.has(f.slice(0, -VOICE_EXT.length - 1))) rmSync(join(FILES, f));
save({});
const lines = readManifest().lines;

const bytes = readdirSync(FILES).reduce((s, f) => s + statSync(join(FILES, f)).size, 0);
const ms = Object.values(lines).reduce((s, l) => s + l.ms, 0);
console.log(`${Object.keys(lines).length}/${SPOKEN_LINES.length} lines, ${(ms / 60000).toFixed(1)} min, ${(bytes / 1e6).toFixed(2)} MB in apps/client/public/voice`);
