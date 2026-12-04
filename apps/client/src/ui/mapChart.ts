// What the map (M) draws over the ground, in the chart's hand (D-map-5): names in ink with a paper
// halo, or on small paper plates for the things you act on; one family of inked markers; the rose,
// the scale bar and the globe's graticule. Canvas only: the placement is mapLabels.ts, the colours
// mapChartStyle.ts, the ground mapRaster.ts.

import { CHART_CSS } from "./mapChartStyle.ts";
import { project, type MapView, type Projected } from "./mapView.ts";

const DISPLAY = "\"Barlow Semi Condensed\", \"Avenir Next Condensed\", system-ui, sans-serif";
const DEG = Math.PI / 180;

export type LabelKind = "region" | "water" | "lava" | "place" | "peak" | "town" | "pad" | "padNew" | "portal" | "guide" | "lair" | "site" | "mission" | "waypoint" | "party" | "event";

export interface LabelStyle {
  weight: number;
  /** Pixels at 1280 wide; one less on a phone-width map. */
  size: number;
  colour: string;
  /** On a paper plate (things you act on) rather than haloed on the ground. */
  plate: boolean;
  italic?: boolean;
  /** Upper case, letter-spaced (region names). */
  caps?: boolean;
}

/** The type scale: nothing under 13 px; regions largest and faintest, plates for what you can go to or use. */
export const LABELS: Record<LabelKind, LabelStyle> = {
  region: { weight: 600, size: 14, colour: CHART_CSS.region, plate: false, caps: true },
  water: { weight: 600, size: 14, colour: CHART_CSS.water, plate: false, italic: true },
  lava: { weight: 600, size: 14, colour: CHART_CSS.lava, plate: false, italic: true },
  place: { weight: 600, size: 14, colour: CHART_CSS.place, plate: false },
  peak: { weight: 600, size: 14, colour: CHART_CSS.place, plate: false },
  town: { weight: 600, size: 14, colour: CHART_CSS.place, plate: false },
  pad: { weight: 700, size: 14, colour: CHART_CSS.travel, plate: true },
  padNew: { weight: 600, size: 14, colour: CHART_CSS.inkSoft, plate: true },
  portal: { weight: 700, size: 14, colour: CHART_CSS.travel, plate: true },
  guide: { weight: 600, size: 14, colour: CHART_CSS.mission, plate: true },
  lair: { weight: 700, size: 14, colour: CHART_CSS.danger, plate: true },
  site: { weight: 600, size: 14, colour: CHART_CSS.mission, plate: true },
  mission: { weight: 700, size: 14, colour: CHART_CSS.mission, plate: true },
  waypoint: { weight: 700, size: 14, colour: "#a3187c", plate: true },
  party: { weight: 700, size: 14, colour: CHART_CSS.ink, plate: true },
  event: { weight: 700, size: 14, colour: CHART_CSS.ink, plate: true },
};

export function labelFont(s: LabelStyle, compact: boolean): string {
  return `${s.italic ? "italic " : ""}${s.weight} ${s.size - (compact ? 1 : 0)}px ${DISPLAY}`;
}

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string };

function setType(ctx: Ctx, s: LabelStyle, compact: boolean) {
  ctx.font = labelFont(s, compact);
  if ("letterSpacing" in ctx) ctx.letterSpacing = s.caps ? "2px" : "0px";
}

/** The text as drawn (region names in capitals) and its box for the placer. */
export function measureLabel(ctx: Ctx, text: string, s: LabelStyle, compact: boolean): { text: string; width: number; height: number } {
  setType(ctx, s, compact);
  const t = s.caps ? text.toUpperCase() : text;
  const pad = s.plate ? 14 : 6;
  return { text: t, width: Math.ceil(ctx.measureText(t).width) + pad, height: s.size + (s.plate ? 8 : 5) };
}

/** A placed name: a paper plate with an ink edge, or ink on a paper halo. `tint` replaces the style's colour (party, events). */
export function drawLabel(ctx: Ctx, text: string, left: number, top: number, width: number, height: number, s: LabelStyle, compact: boolean, tint?: string) {
  setType(ctx, s, compact);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cx = left + width / 2, cy = top + height / 2 + 0.5;
  if (s.plate) {
    ctx.beginPath();
    ctx.roundRect(left + 0.5, top + 0.5, width - 1, height - 1, 3);
    ctx.fillStyle = CHART_CSS.plate;
    ctx.shadowColor = "rgba(20, 14, 6, .45)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(31, 26, 20, .55)";
    ctx.stroke();
    if (tint) {
      // A colour chip at the plate's left edge keeps tinted names legible on paper.
      ctx.fillStyle = tint;
      ctx.fillRect(left + 1, top + 1, 3, height - 2);
    }
    ctx.fillStyle = tint ? CHART_CSS.ink : s.colour;
    ctx.fillText(text, cx + (tint ? 1.5 : 0), cy);
  } else {
    ctx.lineJoin = "round";
    ctx.lineWidth = s.caps ? 3 : 3.5;
    ctx.strokeStyle = s.caps ? "rgba(244, 236, 216, .38)" : CHART_CSS.halo;
    ctx.strokeText(text, cx, cy);
    ctx.fillStyle = s.colour;
    ctx.fillText(text, cx, cy);
  }
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

// ---------------------------------------------------------------- markers

const ink = (ctx: Ctx, w = 1.6) => {
  ctx.lineWidth = w;
  ctx.strokeStyle = CHART_CSS.ink;
  ctx.lineJoin = "round";
};

/** A landing pad: a ringed disc. Home (pad 0) is warm with a roof; an undiscovered one is an open dashed ring. */
export function padIcon(ctx: Ctx, x: number, y: number, state: "home" | "known" | "new", here: boolean, r = 8) {
  if (here) {
    ctx.beginPath();
    ctx.arc(x, y, r + 5, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = CHART_CSS.paper;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = state === "home" ? CHART_CSS.padHome : state === "known" ? CHART_CSS.pad : "rgba(244, 236, 216, .78)";
  ctx.fill();
  ink(ctx, 1.8);
  if (state === "new") ctx.setLineDash([3, 2.5]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (state === "home") {
    // A little house: this pad has the outpost.
    ctx.beginPath();
    const k = r / 8; // drawn for the map's 8 px pad; the minimap's is smaller
    ctx.moveTo(x - 4 * k, y + 3.5 * k);
    ctx.lineTo(x - 4 * k, y - 0.5 * k);
    ctx.lineTo(x, y - 4.5 * k);
    ctx.lineTo(x + 4 * k, y - 0.5 * k);
    ctx.lineTo(x + 4 * k, y + 3.5 * k);
    ctx.closePath();
    ctx.fillStyle = CHART_CSS.ink;
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = state === "known" ? CHART_CSS.ink : "rgba(31, 26, 20, .4)";
    ctx.fill();
  }
}

/** A portal: an inked ring of light. */
export function portalIcon(ctx: Ctx, x: number, y: number, r = 7.5) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = CHART_CSS.ink;
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = CHART_CSS.portal;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r - 3.5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(210, 252, 255, .9)";
  ctx.fill();
}

/** Someone with missions ("!") or a shop (a coin). */
export function personIcon(ctx: Ctx, x: number, y: number, glyph: "!" | "coin", r = 7.5) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = CHART_CSS.guide;
  ctx.fill();
  ink(ctx);
  ctx.stroke();
  if (glyph === "!") {
    ctx.fillStyle = CHART_CSS.ink;
    ctx.fillRect(x - 1.2, y - 4.5, 2.4, 5.6);
    ctx.fillRect(x - 1.2, y + 2.4, 2.4, 2.4);
  } else {
    ctx.beginPath();
    ctx.arc(x, y, r - 3.2, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

/** A boss lair: a red horned diamond. */
export function lairIcon(ctx: Ctx, x: number, y: number, r = 9) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = CHART_CSS.lair;
  ctx.fill();
  ink(ctx, 1.8);
  ctx.stroke();
  ctx.fillStyle = CHART_CSS.ink;
  ctx.beginPath();
  ctx.arc(x - 2.6, y - 0.5, 1.5, 0, Math.PI * 2);
  ctx.arc(x + 2.6, y - 0.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - 2.2, y + 3, 4.4, 1.4);
}

/** A summit: a shaded triangle with a light cap. */
export function peakIcon(ctx: Ctx, x: number, y: number, r = 8) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y + r * 0.62);
  ctx.lineTo(x - r, y + r * 0.62);
  ctx.closePath();
  ctx.fillStyle = "#8a7a66";
  ctx.fill();
  ink(ctx);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.42, y - r * 0.3);
  ctx.lineTo(x, y - r * 0.05);
  ctx.lineTo(x - r * 0.42, y - r * 0.3);
  ctx.closePath();
  ctx.fillStyle = CHART_CSS.paper;
  ctx.fill();
}

/** A wild site: a bronze doorway. */
export function siteIcon(ctx: Ctx, x: number, y: number, r = 8) {
  ctx.beginPath();
  ctx.moveTo(x - r * 0.85, y + r * 0.8);
  ctx.lineTo(x - r * 0.85, y - r * 0.2);
  ctx.arc(x, y - r * 0.2, r * 0.85, Math.PI, 0);
  ctx.lineTo(x + r * 0.85, y + r * 0.8);
  ctx.closePath();
  ctx.fillStyle = CHART_CSS.site;
  ctx.fill();
  ink(ctx);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.3, y + r * 0.8);
  ctx.lineTo(x - r * 0.3, y);
  ctx.arc(x, y, r * 0.3, Math.PI, 0);
  ctx.lineTo(x + r * 0.3, y + r * 0.8);
  ctx.closePath();
  ctx.fillStyle = CHART_CSS.ink;
  ctx.fill();
}

/** A named spot: an inked dot. */
export function placeDot(ctx: Ctx, x: number, y: number, r = 3) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = CHART_CSS.ink;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = CHART_CSS.halo;
  ctx.stroke();
}

/** You: a cone of light along the camera's heading under a white arrow along your facing (radians clockwise from up). */
export function youIcon(ctx: Ctx, x: number, y: number, facing: number, look: number, r = 12) {
  ctx.save();
  ctx.translate(x, y);
  ctx.save();
  ctx.rotate(look);
  const cone = ctx.createRadialGradient(0, 0, 4, 0, 0, 58);
  cone.addColorStop(0, "rgba(255, 246, 216, .62)");
  cone.addColorStop(1, "rgba(255, 246, 216, 0)");
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 58, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
  ctx.closePath();
  ctx.fillStyle = cone;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(31, 26, 20, .5)";
  ctx.stroke();
  ctx.rotate(facing);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.72, r * 0.8);
  ctx.lineTo(0, r * 0.38);
  ctx.lineTo(-r * 0.72, r * 0.8);
  ctx.closePath();
  ink(ctx, 2.6);
  ctx.stroke();
  ctx.fillStyle = CHART_CSS.you;
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- furniture

/** Parallels and meridians every 30° on the near side of the globe (north is +Z, as on the compass). */
export function drawGraticule(ctx: Ctx, v: MapView) {
  const p: Projected = { x: 0, y: 0, z: 0 };
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(31, 26, 20, .16)";
  ctx.beginPath();
  const line = (at: (t: number) => [number, number, number]) => {
    let pen = false;
    for (let t = 0; t <= 360; t += 4) {
      project(v, at(t * DEG), p);
      if (p.z <= 0.02) {
        pen = false;
        continue;
      }
      if (pen) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
      pen = true;
    }
  };
  for (let lat = -60; lat <= 60; lat += 30) {
    const k = Math.cos(lat * DEG), s = Math.sin(lat * DEG);
    line((t) => [k * Math.cos(t), k * Math.sin(t), s]);
  }
  for (let lon = 0; lon < 180; lon += 30) {
    const k = Math.cos(lon * DEG), s = Math.sin(lon * DEG);
    line((t) => [k * Math.cos(t), s * Math.cos(t), Math.sin(t)]);
  }
  ctx.stroke();
}

/** The globe's edge: a brass rim with a soft halo of air outside it. */
export function drawGlobeRim(ctx: Ctx, cx: number, cy: number, r: number) {
  const air = ctx.createRadialGradient(cx, cy, r, cx, cy, r + 26);
  air.addColorStop(0, "rgba(243, 174, 91, .26)");
  air.addColorStop(1, "rgba(243, 174, 91, 0)");
  ctx.beginPath();
  ctx.arc(cx, cy, r + 26, 0, Math.PI * 2);
  ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
  ctx.fillStyle = air;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255, 226, 170, .85)";
  ctx.stroke();
}

/**
 * The rose's radius, how far its centre sits from the top and right edges, and the half-width of the
 * square names keep out of: the "N" rides round the ring at r + 16, so it stays inside both the panel
 * and that square whichever way the map is turned.
 */
export const ROSE = { r: 24, inset: 52, clear: 48 };

/** The compass rose: eight points, north in brass, turned with the map. */
export function drawRose(ctx: Ctx, x: number, y: number, rot: number, r = ROSE.r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r + 7, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(244, 236, 216, .9)";
  ctx.shadowColor = "rgba(20, 14, 6, .5)";
  ctx.shadowBlur = 6;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(31, 26, 20, .6)";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r - 7, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(31, 26, 20, .3)";
  ctx.stroke();
  ctx.rotate(-rot * DEG);
  const point = (a: number, len: number, wide: number, light: string, dark: string) => {
    ctx.save();
    ctx.rotate(a * DEG);
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(wide, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(-wide, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = light;
    ctx.fill();
    ctx.restore();
  };
  for (const a of [45, 135, 225, 315]) point(a, r * 0.55, 3, "#b9ad92", "#6d6352");
  for (const a of [90, 180, 270]) point(a, r * 0.86, 4.2, "#f4ecd8", CHART_CSS.ink);
  point(0, r, 4.6, "#ffd28a", "#c9741c");
  ctx.restore();
  // The letter stays upright; it rides round the ring with north.
  const a = -rot * DEG, d = r + 16;
  ctx.font = `700 13px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = "rgba(11, 15, 20, .85)";
  ctx.strokeText("N", x + Math.sin(a) * d, y - Math.cos(a) * d + 0.5);
  ctx.fillStyle = "#ffd28a";
  ctx.fillText("N", x + Math.sin(a) * d, y - Math.cos(a) * d + 0.5);
}

const NICE = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];

/** The bar's length in metres and pixels for a view at `mpp` metres per pixel (at most `maxPx` wide). */
export function scaleBar(mpp: number, maxPx = 140): { metres: number; px: number } {
  let m = NICE[0]!;
  for (const n of NICE) if (n / mpp <= maxPx) m = n;
  return { metres: m, px: m / mpp };
}

export const fmtDist = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 1 : 0)} km` : `${Math.round(m)} m`);

/** A four-part ink-and-paper scale bar with its length; returns the box it covers. */
export function drawScaleBar(ctx: Ctx, x: number, y: number, mpp: number, maxPx = 140): { left: number; top: number; width: number; height: number } {
  const { metres, px } = scaleBar(mpp, maxPx);
  const box = { left: x - 9, top: y - 24, width: px + 18, height: 36 };
  ctx.beginPath();
  ctx.roundRect(box.left + 0.5, box.top + 0.5, box.width - 1, box.height - 1, 3);
  ctx.fillStyle = "rgba(244, 236, 216, .9)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(31, 26, 20, .55)";
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? CHART_CSS.paper : CHART_CSS.ink;
    ctx.fillRect(x + (px * i) / 4, y, px / 4, 5);
  }
  ctx.strokeStyle = CHART_CSS.ink;
  ctx.strokeRect(x + 0.5, y + 0.5, px - 1, 4);
  ctx.fillStyle = CHART_CSS.ink;
  ctx.font = `700 13px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(fmtDist(metres), x + px / 2, y - 5);
  return box;
}
