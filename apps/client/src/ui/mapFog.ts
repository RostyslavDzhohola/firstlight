// Fog of war for the map (D-map-6): which parts of a body this player has been near. Client-only:
// one coarse bit mask per body on the six cube-sphere faces (cells about 24 m across), kept in
// localStorage per player and per body, revealed in a disc round the player as they move. The map
// atlas worker turns the mask into a soft veil when it draws a view (mapRaster.renderView); the map
// hides the names of places still under it. The pure parts (mask, reveal, the padded field the
// renderer samples, the codec) are unit-tested; FogStore is the storage and the change feed. Storage
// stays bounded: FOG_KEEP_PLAYERS players' masks at most, whatever the index key holds.

import { BODIES, faceOf, faceUV, FACES, type BodyId, type Face } from "@firstlight/shared";
import type { V3 } from "../social/compassMath.ts";

/** Ground metres a fog cell spans, about. */
export const FOG_CELL = 24;
/** How far the player sees for the chart (m): the minimap's disc stays clear inside it. */
export const FOG_REVEAL = 135;
/** The fog is lifted again once the player has moved this far (m) since the last time (game/MapClient.ts). */
export const FOG_STEP = 6;
/** Players whose fog is kept on one device; the oldest is dropped (each body's mask is ≤ 4.1 KB of text). */
export const FOG_KEEP_PLAYERS = 4;

/** Cells per face edge, or 0 where there is no fog: Portus (the hub every player starts in) is always charted. */
export function fogResolution(body: BodyId): number {
  const def = BODIES[body];
  if (def.padLayout === "none") return 0;
  return Math.max(8, Math.min(64, Math.round((def.radius * Math.PI) / 2 / FOG_CELL)));
}

export interface FogMask {
  /** Cells per face edge. */
  n: number;
  /** 6·n² bits, face-major then row (v) then column (u); 1 = seen. */
  bits: Uint8Array;
}

export function newFogMask(n: number): FogMask {
  return { n, bits: new Uint8Array(Math.ceil((6 * n * n) / 8)) };
}

const getBit = (bits: Uint8Array, k: number) => (bits[k >> 3]! >> (k & 7)) & 1;

const dirCache = new Map<number, Float32Array>();
/** Unit directions of every cell centre for an n-per-edge mask (shared by every body with that n). */
function cellDirs(n: number): Float32Array {
  let d = dirCache.get(n);
  if (d) return d;
  d = new Float32Array(6 * n * n * 3);
  let o = 0;
  for (let f = 0; f < 6; f++) {
    const b = FACES[f]!;
    for (let j = 0; j < n; j++) {
      const v = ((j + 0.5) * 2) / n - 1;
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) * 2) / n - 1;
        const x = b.n[0] + u * b.tu[0] + v * b.tv[0], y = b.n[1] + u * b.tu[1] + v * b.tv[1], z = b.n[2] + u * b.tu[2] + v * b.tv[2];
        const l = 1 / Math.sqrt(x * x + y * y + z * z);
        d[o++] = x * l;
        d[o++] = y * l;
        d[o++] = z * l;
      }
    }
  }
  dirCache.set(n, d);
  return d;
}

const uv: [number, number] = [0, 0];
/** Bit index of the cell containing a unit direction. */
export function fogCell(n: number, x: number, y: number, z: number): number {
  const face = faceOf(x, y, z);
  faceUV(face, x, y, z, uv);
  const i = Math.max(0, Math.min(n - 1, Math.floor(((uv[0] + 1) / 2) * n)));
  const j = Math.max(0, Math.min(n - 1, Math.floor(((uv[1] + 1) / 2) * n)));
  return (face * n + j) * n + i;
}

/** Has the cell under `dir` been seen? */
export function fogSeen(mask: FogMask, dir: readonly number[]): boolean {
  return getBit(mask.bits, fogCell(mask.n, dir[0]!, dir[1]!, dir[2]!)) === 1;
}

/**
 * Mark every cell whose centre lies within `reach` metres (over the ground) of `dir` as seen, and
 * the cell under `dir` itself. Returns how many cells were new.
 */
export function revealAround(mask: FogMask, dir: readonly number[], reach: number, radius: number): number {
  const n = mask.n;
  const dirs = cellDirs(n);
  const x = dir[0]!, y = dir[1]!, z = dir[2]!;
  const minDot = Math.cos(Math.min(Math.PI, reach / radius));
  let fresh = 0;
  const set = (k: number) => {
    if (getBit(mask.bits, k)) return;
    mask.bits[k >> 3]! |= 1 << (k & 7);
    fresh++;
  };
  for (let k = 0, o = 0; k < 6 * n * n; k++, o += 3) {
    if (dirs[o]! * x + dirs[o + 1]! * y + dirs[o + 2]! * z >= minDot) set(k);
  }
  set(fogCell(n, x, y, z));
  return fresh;
}

/** Cells seen. */
export function fogCount(mask: FogMask): number {
  const total = 6 * mask.n * mask.n;
  let seen = 0;
  for (let k = 0; k < total; k++) seen += getBit(mask.bits, k);
  return seen;
}

/** Share of the body seen, 0..1 (cells are near enough equal in area for a progress figure). */
export function fogShare(mask: FogMask): number {
  return fogCount(mask) / (6 * mask.n * mask.n);
}

/** Add everything `from` has seen to `into` (same resolution); returns how many cells were new. */
export function mergeFog(into: FogMask, from: FogMask): number {
  if (into.n !== from.n) return 0;
  const before = fogCount(into);
  for (let i = 0; i < into.bits.length; i++) into.bits[i]! |= from.bits[i]!;
  return fogCount(into) - before;
}

export function revealAll(mask: FogMask): void {
  mask.bits.fill(255);
}

// ---------------------------------------------------------------- the field the renderer samples

export interface FogField {
  n: number;
  /** Six faces of (n+2)² values 0..255 (seen = 255) with a one-cell border copied from the neighbouring faces. */
  data: Uint8Array;
}

/**
 * The mask as six bordered grids, so a bilinear read near a face edge blends with the cell across
 * it and the veil has no seams. A border cell takes the value of the cell its centre falls in.
 */
export function fogField(mask: FogMask): FogField {
  const n = mask.n, m = n + 2;
  const data = new Uint8Array(6 * m * m);
  for (let f = 0; f < 6; f++) {
    const b = FACES[f]!;
    for (let j = -1; j <= n; j++) {
      for (let i = -1; i <= n; i++) {
        let k: number;
        if (i >= 0 && j >= 0 && i < n && j < n) k = (f * n + j) * n + i;
        else {
          const u = ((i + 0.5) * 2) / n - 1, v = ((j + 0.5) * 2) / n - 1;
          k = fogCell(n, b.n[0] + u * b.tu[0] + v * b.tv[0], b.n[1] + u * b.tu[1] + v * b.tv[1], b.n[2] + u * b.tu[2] + v * b.tv[2]);
        }
        data[(f * m + j + 1) * m + i + 1] = getBit(mask.bits, k) ? 255 : 0;
      }
    }
  }
  return { n, data };
}

/** How clearly the ground at face coordinates (u, v in −1..1) has been seen, 0..1, blended between cells. */
export function sampleFog(field: FogField, face: Face | number, u: number, v: number): number {
  const n = field.n, m = n + 2;
  // Cell centres sit at integer + 0.5; shift by the border.
  const fx = ((u + 1) / 2) * n + 0.5, fy = ((v + 1) / 2) * n + 0.5;
  const i0 = Math.max(0, Math.min(m - 2, Math.floor(fx))), j0 = Math.max(0, Math.min(m - 2, Math.floor(fy)));
  const ax = Math.max(0, Math.min(1, fx - i0)), ay = Math.max(0, Math.min(1, fy - j0));
  const o = (face * m + j0) * m + i0;
  const d = field.data;
  return ((d[o]! * (1 - ax) + d[o + 1]! * ax) * (1 - ay) + (d[o + m]! * (1 - ax) + d[o + m + 1]! * ax) * ay) / 255;
}

// ---------------------------------------------------------------- codec and storage

/** The mask as text for localStorage: `<n>:<base64 of the bits>`. */
export function encodeFog(mask: FogMask): string {
  let s = "";
  for (let i = 0; i < mask.bits.length; i++) s += String.fromCharCode(mask.bits[i]!);
  return `${mask.n}:${btoa(s)}`;
}

/** A stored mask, or null when it is missing, damaged or made for another resolution. */
export function decodeFog(text: string | null | undefined, n: number): FogMask | null {
  if (!text) return null;
  const at = text.indexOf(":");
  if (at < 0 || Number(text.slice(0, at)) !== n) return null;
  try {
    const raw = atob(text.slice(at + 1));
    const mask = newFogMask(n);
    if (raw.length !== mask.bits.length) return null;
    for (let i = 0; i < raw.length; i++) mask.bits[i] = raw.charCodeAt(i);
    return mask;
  } catch {
    return null;
  }
}

/** localStorage, or what stands in for it; `length` and `key` let the store find masks the index lost track of. */
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem"> & Partial<Pick<Storage, "length" | "key">>;

function defaultStore(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const PREFIX = "fl.fog.";
const INDEX_KEY = `${PREFIX}players`;
const BODY_IDS = Object.keys(BODIES) as BodyId[];
const key = (player: string, body: BodyId) => `${PREFIX}${player}.${body}`;
const cleanId = (id: string) => id.replace(/[^\w-]/g, "_").slice(0, 64) || "local";
const unit = (d: readonly number[]): V3 => {
  const l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
  return [d[0]! / l, d[1]! / l, d[2]! / l];
};
/** A guest who saved becomes their account within this long of the room closing (MERGED). */
const MERGE_WINDOW_MS = 120_000;

interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}
const realTimers: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) };

/**
 * One player's fog on this device. Masks load on first use and save at most every `saveEveryMs`,
 * with a trailing save after the last reveal and one on `flush` (travel, the page being hidden);
 * `onChange` fires when a body's mask gains cells.
 */
export class FogStore {
  private readonly masks = new Map<string, FogMask | null>();
  /** Cells seen per loaded mask, kept as cells are revealed (the map's "N% charted" reads it every draw). */
  private readonly counts = new Map<string, number>();
  private readonly dirty = new Set<string>();
  private readonly listeners = new Set<(body: BodyId, mask: FogMask) => void>();
  private savedAt = 0;
  private timer: unknown = null;
  private player = "local";
  private indexed = false;
  private mergeFrom: { id: string; until: number } | null = null;

  constructor(private readonly store: Store | null = defaultStore(), private readonly saveEveryMs = 4000, private readonly timers: Timers = realTimers) {}

  /** Whose fog this is (the account or guest id). Unsaved cells of the previous player are written first. */
  setPlayer(id: string, now = Date.now()) {
    const next = cleanId(id);
    if (next === this.player) return;
    this.flush();
    const from = this.mergeFrom;
    this.mergeFrom = null;
    this.player = next;
    this.masks.clear();
    this.counts.clear();
    this.indexed = false;
    if (from && from.id !== next && now <= from.until) this.mergePlayer(from.id, next);
    this.remember();
  }

  /**
   * The room closed because this guest was saved into an account (close code MERGED): the next
   * player set within two minutes is that account, and takes the guest's fog with it. Any other
   * change of player (logging out, another account) keeps the masks apart.
   */
  expectMerge(now = Date.now()) {
    this.mergeFrom = { id: this.player, until: now + MERGE_WINDOW_MS };
  }

  /** Add everything `fromId` charted to `toId`'s masks (every body), then drop `fromId`'s keys and its place in the index. */
  mergePlayer(fromId: string, toId: string) {
    const from = cleanId(fromId), to = cleanId(toId);
    const s = this.store;
    if (!s || from === to) return;
    for (const body of BODY_IDS) {
      const n = fogResolution(body);
      if (!n) continue;
      try {
        const old = decodeFog(s.getItem(key(from, body)), n);
        if (!old) continue;
        const mask = decodeFog(s.getItem(key(to, body)), n) ?? newFogMask(n);
        if (mergeFog(mask, old)) s.setItem(key(to, body), encodeFog(mask));
        s.removeItem(key(from, body));
      } catch {
        // Storage full or blocked: the guest's mask stays where it is (and is evicted with its player).
      }
    }
    this.forget(from);
    if (to === this.player) {
      this.masks.clear();
      this.counts.clear();
    }
  }

  /** The mask for `body`, or null where there is no fog (Portus). */
  get(body: BodyId): FogMask | null {
    const k = key(this.player, body);
    if (!this.masks.has(k)) {
      const n = fogResolution(body);
      let mask: FogMask | null = null;
      if (n) {
        try {
          mask = decodeFog(this.store?.getItem(k), n);
        } catch {
          mask = null;
        }
        mask ??= newFogMask(n);
        this.counts.set(k, fogCount(mask));
      }
      this.masks.set(k, mask);
    }
    return this.masks.get(k) ?? null;
  }

  /** Reveal round a point (any length); true when something new was seen. */
  reveal(body: BodyId, pos: readonly number[], reach = FOG_REVEAL, now = Date.now()): boolean {
    const mask = this.get(body);
    if (!mask) return false;
    const fresh = revealAround(mask, unit(pos), reach, BODIES[body].radius);
    if (!fresh) return false;
    const k = key(this.player, body);
    this.counts.set(k, (this.counts.get(k) ?? 0) + fresh);
    this.touched(body, mask, now);
    return true;
  }

  /** Lift the whole body's fog (tests and stills). */
  revealAll(body: BodyId) {
    const mask = this.get(body);
    if (!mask) return;
    revealAll(mask);
    this.counts.set(key(this.player, body), 6 * mask.n * mask.n);
    this.touched(body, mask, Date.now());
  }

  seen(body: BodyId, dir: readonly number[]): boolean {
    const mask = this.get(body);
    return !mask || fogSeen(mask, dir);
  }

  /** Share of `body` charted, 0..1 (1 where there is no fog). */
  share(body: BodyId): number {
    const mask = this.get(body);
    return mask ? (this.counts.get(key(this.player, body)) ?? 0) / (6 * mask.n * mask.n) : 1;
  }

  onChange(cb: (body: BodyId, mask: FogMask) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** Write what changed. A mask that couldn't be written (storage full or blocked) stays dirty for the next flush. */
  flush(now = Date.now()) {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
    this.savedAt = now;
    if (!this.dirty.size) return;
    this.remember(); // this player may have been evicted by another tab since: back in the index before its keys return
    for (const k of [...this.dirty]) {
      const mask = this.masks.get(k);
      if (mask) {
        try {
          this.store?.setItem(k, encodeFog(mask));
        } catch {
          continue;
        }
      }
      this.dirty.delete(k);
    }
  }

  private touched(body: BodyId, mask: FogMask, now: number) {
    this.dirty.add(key(this.player, body));
    const wait = this.savedAt + this.saveEveryMs - now;
    if (wait <= 0) this.flush(now);
    else this.timer ??= this.timers.set(() => {
      this.timer = null;
      this.flush();
    }, wait); // the last cells before standing still are saved too
    for (const l of this.listeners) l(body, mask);
  }

  /** Players with fog on this device, oldest first; null when the index is missing or damaged. */
  private index(): string[] | null {
    try {
      const raw: unknown = JSON.parse(this.store?.getItem(INDEX_KEY) ?? "null");
      return Array.isArray(raw) && raw.every((p) => typeof p === "string") ? [...new Set(raw as string[])] : null;
    } catch {
      return null;
    }
  }

  /** Players that own a mask key in storage, in storage order (for when the index can't say). */
  private owners(): string[] {
    const s = this.store;
    const out = new Set<string>();
    if (!s?.key || typeof s.length !== "number") return [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (!k || !k.startsWith(PREFIX) || k === INDEX_KEY) continue;
      const dot = k.lastIndexOf(".");
      if (dot > PREFIX.length) out.add(k.slice(PREFIX.length, dot));
    }
    return [...out];
  }

  /**
   * Put this player newest in the index and keep the newest FOG_KEEP_PLAYERS players' masks: the
   * rest are dropped, and so is any mask whose player the index doesn't list (a damaged index, a
   * tab that outlived its player's eviction), so the storage stays bounded.
   */
  private remember() {
    const s = this.store;
    if (!s) return;
    try {
      const known = this.index();
      if (this.indexed && known?.[known.length - 1] === this.player) return;
      const owners = this.owners();
      // No usable index: the players found in storage stand in for it (their order is the best guess left).
      const list = (known ?? owners).filter((p) => p !== this.player);
      list.push(this.player);
      const keep = new Set(list.slice(-FOG_KEEP_PLAYERS));
      for (const p of new Set([...list, ...owners])) if (!keep.has(p)) for (const body of BODY_IDS) s.removeItem(key(p, body));
      s.setItem(INDEX_KEY, JSON.stringify([...keep]));
      this.indexed = true;
    } catch {
      // Storage blocked: nothing is written this visit, so nothing needs evicting.
    }
  }

  private forget(player: string) {
    const s = this.store;
    if (!s) return;
    try {
      for (const body of BODY_IDS) s.removeItem(key(player, body));
      const known = this.index();
      if (known?.includes(player)) s.setItem(INDEX_KEY, JSON.stringify(known.filter((p) => p !== player)));
    } catch {
      // Storage blocked.
    }
  }
}

/** The session's fog. */
export const mapFog = new FogStore();
// The last cells charted before the tab closes or goes to the background are saved too.
if (typeof addEventListener === "function") {
  addEventListener("pagehide", () => mapFog.flush());
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") mapFog.flush();
  });
}
