// Map terrain raster (pure: runs in world/mapAtlas.worker.ts, tested in node). Each body gets an
// atlas on the six cube-sphere faces, baked once from the shared height function: the chart's colour
// (a height tint in the planet's key hue, the named regions' ground showing through in the lowlands,
// hill-shaded from the north-west; water by depth) and the height itself. Views are then drawn from
// it per pixel (the globe for the map (M), the north-up tile the minimap scrolls), and what must stay
// crisp at every zoom is drawn per view from the heights: contour lines, the shoreline, and the veil
// over ground this player hasn't seen (mapFog.ts). A body's structure site has its plan (paving,
// walls and towers, roofs, trees) drawn over that from a 0.5 m raster in the site's frame: the Portus
// town round the pole, a planet's pad-0 outpost round its main pad (D42). The look is mapChartStyle.ts (D-map-5).

import { BODIES, faceOf, faceUV, FACES, padDirs, type BodyId, type Face, type Terrain } from "@firstlight/shared";
import { OUTPOSTS, type OutpostBody } from "@firstlight/shared/content/padOutposts";
import { TOWN_LAYOUT, TOWN_PREFABS, type TownPrefab } from "@firstlight/shared/content/portusTown";
import { lavaAt } from "@firstlight/shared/planet/lava";
import { OUTPOST_GROUND_HALF, outpostGroundDistance } from "@firstlight/shared/planet/outpostGround";
import { valueNoise } from "@firstlight/shared/planet/regionNoise";
import { REGION_BLEND, REGION_KINDS, regionHit, type RegionHit } from "@firstlight/shared/planet/regions";
import { POLE_ANCHOR, siteAnchor, siteCoords, type SiteAnchor } from "@firstlight/shared/planet/townFrame";
import { townGroundDistance } from "@firstlight/shared/planet/townGround";
import { CHART, contourInterval, hexRgb, PAPER, PLAN_COLOURS, rampColour, type ChartStyle } from "./mapChartStyle.ts";
import { sampleFog, type FogField } from "./mapFog.ts";
import type { MapView } from "./mapView.ts";

export interface Atlas {
  body: BodyId;
  /** Texels per face edge. */
  n: number;
  /** Six faces of n×n RGBA texels packed little-endian (r | g << 8 | b << 16 | a << 24); null until baked. */
  faces: (Uint32Array | null)[];
  /** Six faces of n×n ground heights, HEIGHT_SCALE steps per metre above the radius; null until baked. */
  heights: (Int16Array | null)[];
}

/** Height steps per metre in the atlas (±2 km at 1/16 m). */
export const HEIGHT_SCALE = 16;

/** Texels per face edge: ~0.75 m on Portus (the town), 2–3 m on the planets; 128…512. */
export function atlasResolution(radius: number): number {
  const texel = radius <= 200 ? 0.75 : radius <= 600 ? 2 : radius <= 800 ? 2.5 : 3;
  return Math.max(128, Math.min(512, Math.round((radius * Math.PI) / 2 / texel / 32) * 32));
}

// ---------------------------------------------------------------- colour helpers

const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
const pack = (r: number, g: number, b: number) => ((255 << 24) | (clampByte(b) << 16) | (clampByte(g) << 8) | clampByte(r)) >>> 0;
/** `c` pulled `t` of the way to (r, g, b). */
const toward = (c: number, r: number, g: number, b: number, t: number) => {
  const cr = c & 255, cg = (c >>> 8) & 255, cb = (c >>> 16) & 255;
  return ((255 << 24) | ((cb + (b - cb) * t) << 16) | ((cg + (g - cg) * t) << 8) | (cr + (r - cr) * t)) >>> 0;
};
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Unpacked channels of a texel (for tests and the main thread). */
export function rgba(c: number): [number, number, number, number] {
  return [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24];
}

/** The height the ramp and the contours count from: the water on a wet body, the radius on a dry one. */
export function chartBase(body: BodyId): number {
  const water = BODIES[body].waterLevel;
  return water > -30 ? water : 0;
}

// ---------------------------------------------------------------- bake

/** Light from the north-west, 45° up (the cartographic convention); slopes are exaggerated by the style's `relief`. */
const LIGHT = { e: -0.5, n: 0.5, up: Math.SQRT1_2 };
/**
 * Slopes are read at two spans and mixed: a broad one (±BROAD texels, about 30 m) that shows the
 * landforms, and a fine one (±FINE) that keeps cliff edges crisp. The fine span alone shaded the
 * ground's metre-scale bumps, and gentle country (Hollowmere's fens) read as noise.
 */
const BROAD = 6;
const FINE = 2;
const BROAD_SHARE = 0.68;
/** Texels of height baked beyond each face edge, so slopes read across the seam. */
const APRON = BROAD;
/** The region tint is looked up every REGION_STEP texels and blended between. */
const REGION_STEP = 4;

export interface FaceBake {
  colour: Uint32Array;
  height: Int16Array;
}

/** The regions' tint on a coarse grid over one face: r, g, b (sRGB) and amount per grid point; null where the body has none. */
function regionGrid(body: BodyId, face: Face, n: number, style: ChartStyle): { g: number; data: Float32Array } | null {
  const kinds = REGION_KINDS[body];
  if (!kinds.length || style.regionTint <= 0) return null;
  const b = FACES[face]!;
  const g = Math.ceil(n / REGION_STEP) + 1;
  const data = new Float32Array(g * g * 4);
  const hit: RegionHit = { cell: 0, kind: 0, other: 0, edge: 0 };
  const paper = hexRgb(PAPER);
  // Each kind's ground, lifted toward paper (a third of the way, more where the grounds are dark): printed, not painted.
  const lift = style.regionLift ?? 0.34;
  const tints = kinds.map((k) => {
    const c = hexRgb(k.ground);
    return [c[0] + (paper[0] - c[0]) * lift, c[1] + (paper[1] - c[1]) * lift, c[2] + (paper[2] - c[2]) * lift, Math.min(0.62, style.regionTint * (0.55 + 0.9 * k.groundAmt))] as const;
  });
  for (let j = 0; j < g; j++) {
    const v = (Math.min(n, j * REGION_STEP) * 2) / n - 1;
    for (let i = 0; i < g; i++) {
      const u = (Math.min(n, i * REGION_STEP) * 2) / n - 1;
      regionHit(body, b.n[0] + u * b.tu[0] + v * b.tv[0], b.n[1] + u * b.tu[1] + v * b.tv[1], b.n[2] + u * b.tu[2] + v * b.tv[2], hit);
      const a = tints[hit.kind]!, o = tints[hit.other]!;
      const t = 0.5 * (1 - smooth(hit.edge / REGION_BLEND));
      const k = (j * g + i) * 4;
      for (let c = 0; c < 4; c++) data[k + c] = a[c]! + (o[c]! - a[c]!) * t;
    }
  }
  return { g, data };
}

/** Bake one face of a body's atlas (n×n texels at texel centres). */
export function bakeFace(terrain: Terrain, face: Face, n: number): FaceBake {
  const body = terrain.body;
  const R = body.radius;
  const water = body.waterLevel;
  const base = chartBase(body.id);
  const style = CHART[body.id];
  const RELIEF = style.relief;
  const shallow = hexRgb(style.shallow), deep = hexRgb(style.deep), shadow = hexRgb(style.shadow), lit = hexRgb(style.light);
  const b = FACES[face]!;
  const m = n + 2 * APRON;
  const heights = new Float32Array(m * m);
  for (let j = 0; j < m; j++) {
    const v = ((j - APRON + 0.5) * 2) / n - 1;
    for (let i = 0; i < m; i++) {
      const u = ((i - APRON + 0.5) * 2) / n - 1;
      const x = b.n[0] + u * b.tu[0] + v * b.tv[0], y = b.n[1] + u * b.tu[1] + v * b.tv[1], z = b.n[2] + u * b.tu[2] + v * b.tv[2];
      const l = 1 / Math.sqrt(x * x + y * y + z * z);
      heights[j * m + i] = terrain.rawHeight(x * l, y * l, z * l);
    }
  }
  const regions = regionGrid(body.id, face, n, style);
  const colour = new Uint32Array(n * n);
  const height = new Int16Array(n * n);
  const col: [number, number, number] = [0, 0, 0];
  for (let j = 0; j < n; j++) {
    const v = ((j + 0.5) * 2) / n - 1;
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) * 2) / n - 1;
      const k = j * n + i;
      const hk = (j + APRON) * m + i + APRON;
      const h = heights[hk]!;
      height[k] = Math.max(-32768, Math.min(32767, Math.round(h * HEIGHT_SCALE)));
      let d0 = b.n[0] + u * b.tu[0] + v * b.tv[0], d1 = b.n[1] + u * b.tu[1] + v * b.tv[1], d2 = b.n[2] + u * b.tu[2] + v * b.tv[2];
      const dl = 1 / Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2);
      d0 *= dl;
      d1 *= dl;
      d2 *= dl;
      if (h < water || (body.lava && lavaAt(body, d0, d1, d2, h))) {
        const s = smooth(Math.max(0.05, water - h) / style.waterDepth);
        colour[k] = pack(shallow[0] + (deep[0] - shallow[0]) * s, shallow[1] + (deep[1] - shallow[1]) * s, shallow[2] + (deep[2] - shallow[2]) * s);
        continue;
      }
      // Slope in metres per metre, the broad span mixed with the fine one.
      const q = 1 + u * u + v * v;
      const mu = (R * (2 / n) * Math.sqrt(1 + v * v)) / q;
      const mv = (R * (2 / n) * Math.sqrt(1 + u * u)) / q;
      const dhu = (BROAD_SHARE * (heights[hk + BROAD]! - heights[hk - BROAD]!)) / (2 * BROAD * mu) + ((1 - BROAD_SHARE) * (heights[hk + FINE]! - heights[hk - FINE]!)) / (2 * FINE * mu);
      const dhv = (BROAD_SHARE * (heights[hk + BROAD * m]! - heights[hk - BROAD * m]!)) / (2 * BROAD * mv) + ((1 - BROAD_SHARE) * (heights[hk + FINE * m]! - heights[hk - FINE * m]!)) / (2 * FINE * mv);
      // Face axes carried onto the tangent plane, and the compass frame (north toward +Z).
      const tuD = b.tu[0] * d0 + b.tu[1] * d1 + b.tu[2] * d2;
      const tvD = b.tv[0] * d0 + b.tv[1] * d1 + b.tv[2] * d2;
      const ux = b.tu[0] - tuD * d0, uy = b.tu[1] - tuD * d1, uz = b.tu[2] - tuD * d2;
      const vx = b.tv[0] - tvD * d0, vy = b.tv[1] - tvD * d1, vz = b.tv[2] - tvD * d2;
      const lu = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1, lv = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
      const gx = (dhu * ux) / lu + (dhv * vx) / lv, gy = (dhu * uy) / lu + (dhv * vy) / lv, gz = (dhu * uz) / lu + (dhv * vz) / lv;
      let nx = -d2 * d0, ny = -d2 * d1, nz = 1 - d2 * d2; // +Z minus its normal part (compassMath.northAt)
      if (Math.abs(d2) > 0.99999) {
        nx = -d1 * d0;
        ny = 1 - d1 * d1;
        nz = -d1 * d2;
      }
      const ln = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= ln;
      ny *= ln;
      nz *= ln;
      const ex = ny * d2 - nz * d1, ey = nz * d0 - nx * d2, ez = nx * d1 - ny * d0; // north × up
      const ge = gx * ex + gy * ey + gz * ez;
      const gn = gx * nx + gy * ny + gz * nz;
      const slope2 = ge * ge + gn * gn;

      rampColour(style, h - base, col);
      if (regions) {
        // The named regions' ground in the lowlands, fading out up the hills.
        const fx = (i + 0.5) / REGION_STEP, fy = (j + 0.5) / REGION_STEP;
        const gi = Math.min(regions.g - 2, fx | 0), gj = Math.min(regions.g - 2, fy | 0);
        const ax = Math.min(1, fx - gi), ay = Math.min(1, fy - gj);
        const o = (gj * regions.g + gi) * 4, o2 = o + regions.g * 4;
        const rd = regions.data;
        const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
        const amt = (rd[o + 3]! * w00 + rd[o + 7]! * w10 + rd[o2 + 3]! * w01 + rd[o2 + 7]! * w11) * (1 - smooth((h - base - 16) / 22)) * smooth((h - base - 0.4) / 1.2);
        if (amt > 0.01) {
          col[0] += (rd[o]! * w00 + rd[o + 4]! * w10 + rd[o2]! * w01 + rd[o2 + 4]! * w11 - col[0]) * amt;
          col[1] += (rd[o + 1]! * w00 + rd[o + 5]! * w10 + rd[o2 + 1]! * w01 + rd[o2 + 5]! * w11 - col[1]) * amt;
          col[2] += (rd[o + 2]! * w00 + rd[o + 6]! * w10 + rd[o2 + 2]! * w01 + rd[o2 + 6]! * w11 - col[2]) * amt;
        }
      }
      const shade = (-RELIEF * ge * LIGHT.e - RELIEF * gn * LIGHT.n + LIGHT.up) / (LIGHT.up * Math.sqrt(1 + RELIEF * RELIEF * slope2));
      if (shade < 1) {
        const t = Math.min(0.5, (1 - shade) * 0.62);
        col[0] += (shadow[0] - col[0]) * t;
        col[1] += (shadow[1] - col[1]) * t;
        col[2] += (shadow[2] - col[2]) * t;
      } else {
        const t = Math.min(0.42, (shade - 1) * 0.75);
        col[0] += (lit[0] - col[0]) * t;
        col[1] += (lit[1] - col[1]) * t;
        col[2] += (lit[2] - col[2]) * t;
      }
      colour[k] = pack(col[0], col[1], col[2]);
    }
  }
  return { colour, height };
}

export function bakeAtlas(terrain: Terrain, n = atlasResolution(terrain.body.radius)): Atlas {
  const faces: (Uint32Array | null)[] = [], heights: (Int16Array | null)[] = [];
  for (let f = 0; f < 6; f++) {
    const face = bakeFace(terrain, f as Face, n);
    faces.push(face.colour);
    heights.push(face.height);
  }
  return { body: terrain.body.id, n, faces, heights };
}

// ---------------------------------------------------------------- site plans (the Portus town, a pad outpost)

/** Town plan classes: nothing, paving, walls and towers, roofs, tree crowns. */
export const TOWN_CLASS = { none: 0, paving: 1, stone: 2, roof: 3, tree: 4 } as const;
const TOWN_COLOURS = PLAN_COLOURS.map((c) => (c ? pack(c[0], c[1], c[2]) : 0));

export interface TownRaster {
  cell: number;
  half: number;
  n: number;
  cls: Uint8Array;
  /** The site's frame: the Portus pole, or a planet's main pad. */
  anchor: SiteAnchor;
}

/** The Portus town plan in the town frame (east/north metres at the pole), 0.5 m cells. */
export function townRaster(cell = 0.5, half = 96): TownRaster {
  return planRaster(TOWN_LAYOUT, TOWN_PREFABS, townGroundDistance, POLE_ANCHOR, cell, half);
}

/** A planet's pad-0 outpost plan in its site frame (east/north metres from the main pad), 0.5 m cells. */
export function outpostRaster(body: OutpostBody, cell = 0.5): TownRaster {
  const site = OUTPOSTS[body];
  return planRaster(site.layout, site.prefabs, (e, n) => outpostGroundDistance(body, e, n), siteAnchor(padDirs(BODIES[body])[0]!), cell, OUTPOST_GROUND_HALF);
}

/** The plan raster of `body`'s structure site, or null. */
export function siteRaster(body: BodyId): TownRaster | null {
  if (body === "portus") return townRaster();
  return body in OUTPOSTS ? outpostRaster(body as OutpostBody) : null;
}

type PlanItem = readonly [prefab: number, east: number, north: number, yaw: number, scale: number, ...rest: number[]];

function planRaster(layout: readonly PlanItem[], prefabs: readonly TownPrefab[], groundDistance: (e: number, n: number) => number, anchor: SiteAnchor, cell: number, half: number): TownRaster {
  const n = Math.round((2 * half) / cell);
  const cls = new Uint8Array(n * n);
  const cellOf = (m: number) => Math.floor((m + half) / cell);
  const centre = (i: number) => -half + (i + 0.5) * cell;
  const mark = (c: number, e0: number, e1: number, n0: number, n1: number, inside: (e: number, nn: number) => boolean) => {
    const i0 = Math.max(0, cellOf(e0)), i1 = Math.min(n - 1, cellOf(e1));
    const j0 = Math.max(0, cellOf(n0)), j1 = Math.min(n - 1, cellOf(n1));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inside(centre(i), centre(j))) cls[j * n + i] = c;
  };
  // Paving: what the town ground raster calls paved (and isn't a structure, marked over it below).
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (groundDistance(centre(i), centre(j)) <= 0) cls[j * n + i] = TOWN_CLASS.paving;
  // Tree crowns first, then walls and roofs over them (footprints of solids that reach the ground).
  for (const pass of ["tree", "build"] as const) {
    for (const [pi, ie, inn, yaw, s] of layout) {
      const pf = prefabs[pi]!;
      if (pass === "tree") {
        if (pf.cls !== "tree") continue;
        const r = pf.radius * s * 0.85;
        mark(TOWN_CLASS.tree, ie - r, ie + r, inn - r, inn + r, (e, nn) => (e - ie) ** 2 + (nn - inn) ** 2 <= r * r);
        continue;
      }
      const c = pf.cls === "building" ? TOWN_CLASS.roof : pf.cls === "static" && pf.height >= 3 ? TOWN_CLASS.stone : 0;
      if (!c) continue;
      const a = (yaw * Math.PI) / 180;
      const rE = Math.cos(a), rN = Math.sin(a); // right
      const fE = Math.sin(a), fN = -Math.cos(a); // front
      for (const [shape, cx, cz, hx, hz, y0, , sy] of pf.solids) {
        if (y0 > 0.5) continue;
        const ce = ie + (rE * cx + fE * cz) * s, cn = inn + (rN * cx + fN * cz) * s;
        if (shape === 1) {
          const r = hx * s;
          mark(c, ce - r, ce + r, cn - r, cn + r, (e, nn) => (e - ce) ** 2 + (nn - cn) ** 2 <= r * r);
          continue;
        }
        const bb = (sy * Math.PI) / 180;
        const xE = Math.cos(bb) * rE - Math.sin(bb) * fE, xN = Math.cos(bb) * rN - Math.sin(bb) * fN;
        const zE = Math.sin(bb) * rE + Math.cos(bb) * fE, zN = Math.sin(bb) * rN + Math.cos(bb) * fN;
        const ex = hx * s, ez = hz * s, ext = Math.hypot(ex, ez);
        mark(c, ce - ext, ce + ext, cn - ext, cn + ext, (e, nn) => {
          const de = e - ce, dn = nn - cn;
          return Math.abs(de * xE + dn * xN) <= ex && Math.abs(de * zE + dn * zN) <= ez;
        });
      }
    }
  }
  return { cell, half, n, cls, anchor };
}

// ---------------------------------------------------------------- sampling and views

/** Colour of a face that isn't baked yet. */
export const UNBAKED = ((255 << 24) | (34 << 16) | (28 << 8) | 24) >>> 0;

const uvScratch: [number, number] = [0, 0];
/** Where the last `locate` landed: the face, its coordinates (−1..1) and the bilinear texel corners and weights. */
const at = { face: 0 as Face, u: 0, v: 0, k00: 0, k10: 0, k01: 0, k11: 0, ax: 0, ay: 0 };

function locate(n: number, x: number, y: number, z: number) {
  const face = faceOf(x, y, z);
  faceUV(face, x, y, z, uvScratch);
  at.face = face;
  at.u = uvScratch[0];
  at.v = uvScratch[1];
  let fx = ((uvScratch[0] + 1) / 2) * n - 0.5, fy = ((uvScratch[1] + 1) / 2) * n - 0.5;
  fx = fx < 0 ? 0 : fx > n - 1 ? n - 1 : fx;
  fy = fy < 0 ? 0 : fy > n - 1 ? n - 1 : fy;
  const i0 = fx | 0, j0 = fy | 0;
  const i1 = i0 + 1 < n ? i0 + 1 : i0, j1 = j0 + 1 < n ? j0 + 1 : j0;
  at.ax = fx - i0;
  at.ay = fy - j0;
  at.k00 = j0 * n + i0;
  at.k10 = j0 * n + i1;
  at.k01 = j1 * n + i0;
  at.k11 = j1 * n + i1;
}

function colourHere(t: Uint32Array): number {
  const c00 = t[at.k00]!, c10 = t[at.k10]!, c01 = t[at.k01]!, c11 = t[at.k11]!;
  const w00 = (1 - at.ax) * (1 - at.ay), w10 = at.ax * (1 - at.ay), w01 = (1 - at.ax) * at.ay, w11 = at.ax * at.ay;
  // Weights sum to 1, so every channel stays within 0..255.
  const r = ((c00 & 255) * w00 + (c10 & 255) * w10 + (c01 & 255) * w01 + (c11 & 255) * w11 + 0.5) | 0;
  const g = (((c00 >>> 8) & 255) * w00 + ((c10 >>> 8) & 255) * w10 + ((c01 >>> 8) & 255) * w01 + ((c11 >>> 8) & 255) * w11 + 0.5) | 0;
  const bl = (((c00 >>> 16) & 255) * w00 + ((c10 >>> 16) & 255) * w10 + ((c01 >>> 16) & 255) * w01 + ((c11 >>> 16) & 255) * w11 + 0.5) | 0;
  return ((255 << 24) | (bl << 16) | (g << 8) | r) >>> 0;
}

function heightHere(t: Int16Array): number {
  return ((t[at.k00]! * (1 - at.ax) + t[at.k10]! * at.ax) * (1 - at.ay) + (t[at.k01]! * (1 - at.ax) + t[at.k11]! * at.ax) * at.ay) / HEIGHT_SCALE;
}

/** Bilinear atlas colour at a unit direction. */
export function sampleAtlas(atlas: Atlas, x: number, y: number, z: number): number {
  locate(atlas.n, x, y, z);
  const t = atlas.faces[at.face];
  return t ? colourHere(t) : UNBAKED;
}

/** Nearest-texel atlas colour (for views where a texel is smaller than a pixel). */
export function sampleAtlasNearest(atlas: Atlas, x: number, y: number, z: number): number {
  locate(atlas.n, x, y, z);
  const t = atlas.faces[at.face];
  return t ? t[at.ay >= 0.5 ? (at.ax >= 0.5 ? at.k11 : at.k01) : at.ax >= 0.5 ? at.k10 : at.k00]! : UNBAKED;
}

/** Ground height (m above the radius) at a unit direction, blended between texels; NaN where the face isn't baked. */
export function sampleHeight(atlas: Atlas, x: number, y: number, z: number): number {
  locate(atlas.n, x, y, z);
  const t = atlas.heights[at.face];
  return t ? heightHere(t) : NaN;
}

export interface RenderOptions {
  /** The body's site plan to overlay (the Portus town, a pad outpost). */
  town?: TownRaster | null;
  /** Body radius (m), for the site frame and the view's scale. */
  radius: number;
  /** Darken toward the globe's rim (the whole-planet view). */
  limb?: boolean;
  /** What this player has seen (mapFog.fogField); absent = everything. */
  fog?: FogField | null;
  /** Leave the contour lines and the shoreline off (the plain tint, for tests). */
  plain?: boolean;
}

const townAt: [number, number] = [0, 0];
/** How much of the ground shows through the veil. */
const VEIL_GHOST = 0.13;

/**
 * Draw `view` (its w × h is the target size in pixels) into `out` (w·h packed RGBA). Pixels off
 * the globe stay transparent.
 */
export function renderView(atlas: Atlas, view: MapView, out: Uint32Array, opts: RenderOptions): void {
  const { e, n, c, ppr, w, h } = view;
  const town = opts.town ?? null;
  const tn = town?.n ?? 0;
  const R = opts.radius;
  const style = CHART[atlas.body];
  const water = BODIES[atlas.body].waterLevel;
  const base = chartBase(atlas.body);
  const interval = contourInterval(R / ppr);
  const fog = opts.fog ?? null;
  const lines = !opts.plain;
  // A face edge spans ~π/2 radians: bilinear only where texels are bigger than pixels.
  const bilinear = ppr * (Math.PI / 2) > atlas.n * 0.9;
  // Heights per pixel for the lines (NaN: off the globe, unbaked, or under a site plan), and the veil.
  const H = new Float32Array(w * h);
  const veil = fog ? new Uint8Array(w * h) : null;
  const grain = fog ? new Uint8Array(w * h) : null;
  const edgeScale = R / 60;
  for (let py = 0; py < h; py++) {
    const b = (h / 2 - py - 0.5) / ppr;
    for (let px = 0; px < w; px++) {
      const a = (px + 0.5 - w / 2) / ppr;
      const rr = a * a + b * b;
      const k = py * w + px;
      if (rr >= 1) {
        out[k] = 0;
        H[k] = NaN;
        continue;
      }
      const z = Math.sqrt(1 - rr);
      const x = a * e[0] + b * n[0] + z * c[0];
      const y = a * e[1] + b * n[1] + z * c[1];
      const zz = a * e[2] + b * n[2] + z * c[2];
      locate(atlas.n, x, y, zz);
      const tex = atlas.faces[at.face], ht = atlas.heights[at.face];
      let col = !tex ? UNBAKED : bilinear ? colourHere(tex) : tex[at.ay >= 0.5 ? (at.ax >= 0.5 ? at.k11 : at.k01) : at.ax >= 0.5 ? at.k10 : at.k00]!;
      H[k] = ht ? heightHere(ht) : NaN;
      if (town && x * town.anchor.up[0] + y * town.anchor.up[1] + zz * town.anchor.up[2] > 0.75) {
        siteCoords(town.anchor, x, y, zz, R, townAt);
        const i = Math.floor((townAt[0] + town.half) / town.cell), j = Math.floor((townAt[1] + town.half) / town.cell);
        if (i >= 0 && j >= 0 && i < tn && j < tn) {
          const t = town.cls[j * tn + i]!;
          if (t) {
            col = TOWN_COLOURS[t]!;
            H[k] = NaN;
          }
        }
      }
      out[k] = col;
      if (veil && tex) {
        const seen = sampleFog(fog!, at.face, at.u, at.v);
        if (seen < 0.999) {
          // A wandering edge where the veil thins (noise only there), and paper grain from the texel's own hash.
          const t = seen <= 0.001 ? 0 : smooth((seen + (valueNoise(x * edgeScale, y * edgeScale, zz * edgeScale) - 0.5) * 0.55 - 0.3) / 0.4);
          veil[k] = Math.round((1 - t) * 255);
          grain![k] = (Math.imul(at.k00 + at.face * 7919, 0x9e3779b1) >>> 24) & 255;
        }
      }
    }
  }
  const shore = hexRgb(style.shore), ink = hexRgb(style.contour), paper = hexRgb(style.veil);
  const surf = style.waterDepth * 0.09;
  for (let py = 0; py < h; py++) {
    const b = (h / 2 - py - 0.5) / ppr;
    for (let px = 0; px < w; px++) {
      const k = py * w + px;
      let col = out[k]!;
      if (!col) continue;
      const h0 = H[k]!;
      if (lines && h0 === h0) {
        const hr = px + 1 < w ? H[k + 1]! : NaN, hd = py + 1 < h ? H[k + w]! : NaN;
        const land = h0 >= water;
        if ((hr === hr && hr >= water !== land) || (hd === hd && hd >= water !== land)) col = toward(col, shore[0], shore[1], shore[2], 0.78);
        else if (land) {
          const l0 = Math.floor((h0 - base) / interval);
          const lr = hr === hr ? Math.floor((hr - base) / interval) : l0, ld = hd === hd ? Math.floor((hd - base) / interval) : l0;
          if (lr !== l0 || ld !== l0) col = toward(col, ink[0], ink[1], ink[2], Math.max(l0, lr, ld) % 5 === 0 ? 0.46 : 0.2);
        } else if (water - h0 < surf) col = toward(col, 255, 255, 255, 0.3);
      }
      if (veil && veil[k]) {
        const g = 0.955 + 0.06 * (grain![k]! / 255);
        col = toward(col, Math.min(255, paper[0] * g), Math.min(255, paper[1] * g), Math.min(255, paper[2] * g), (veil[k]! / 255) * (1 - VEIL_GHOST));
      }
      if (opts.limb) {
        const a = (px + 0.5 - w / 2) / ppr;
        const k2 = 0.66 + 0.34 * Math.sqrt(Math.max(0, 1 - a * a - b * b));
        col = ((255 << 24) | ((((col >>> 16) & 255) * k2) << 16) | ((((col >>> 8) & 255) * k2) << 8) | ((col & 255) * k2)) >>> 0;
      }
      out[k] = col;
    }
  }
}
