// The chart's look (D-map-5), pure data: an explorer's printed chart of each body. Land is tinted by
// height (hypsometric ramps in each planet's own key hue), water by depth, both over paper; ink is a
// warm near-black. The map atlas (mapRaster.ts) bakes and draws the ground with these; the map's
// canvas (mapChart.ts), the minimap and the legend take their ink, paper and marker colours from
// here too, so the three agree.

import type { BodyId } from "@firstlight/shared";

export type RGB = readonly [number, number, number];

export const hexRgb = (hex: number): RGB => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const css = (hex: number, a = 1) => (a >= 1 ? `#${hex.toString(16).padStart(6, "0")}` : `rgba(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255}, ${a})`);

export interface ChartStyle {
  /** Height ramp: [metres above the ramp's base, sRGB hex], rising. The base is the water level, or 0 on a dry body. */
  land: readonly (readonly [number, number])[];
  /** Water (or lava) from the shore to `waterDepth` metres down. */
  shallow: number;
  deep: number;
  waterDepth: number;
  /** The shoreline and the contour lines. */
  shore: number;
  contour: number;
  /** Hill shading: how far slopes are exaggerated, what the shaded side is pulled toward, and the lit side. */
  relief: number;
  shadow: number;
  light: number;
  /** The veil over ground this player hasn't seen. */
  veil: number;
  /** How far the named regions' ground colours tint the lowlands (0..1). */
  regionTint: number;
  /** How far each region's ground colour is lifted toward paper before it tints (default 0.34; more where the grounds are dark). */
  regionLift?: number;
}

const WATER = { shallow: 0xa9d6dc, deep: 0x4f8fb0, waterDepth: 9, shore: 0x2f5f7c };

export const CHART: Record<BodyId, ChartStyle> = {
  // The hub: mown green round the town, paler up the rise.
  portus: {
    land: [[-14, 0x9bb884], [-4, 0xaac48e], [3, 0xbccf99], [12, 0xd0d5a4], [26, 0xdbd0a6]],
    ...WATER, contour: 0x5f6b3c, relief: 1.1, shadow: 0x2e4a3a, light: 0xfff6d8, veil: 0xd9cfb2, regionTint: 0,
  },
  // Meadow green to straw to bare stone, snow on Kestrel Peak.
  arcadia: {
    land: [[0, 0xe6dcae], [1.2, 0xb4cf8c], [5, 0xa2c680], [11, 0xb7cd88], [19, 0xd3d294], [32, 0xd9c08e], [50, 0xc3a886], [68, 0xb3a497], [80, 0xf4f1ea]],
    ...WATER, contour: 0x6b5a34, relief: 2.6, shadow: 0x2c3f4a, light: 0xfff6d8, veil: 0xdcd2b4, regionTint: 0.42,
  },
  // Wet moss at the water's edge, pale reed and straw across the fens, mauve stone above the mist.
  // The fens lie within a few metres of the water, so the ramp spends its contrast down there.
  hollowmere: {
    land: [[0, 0x7d9278], [1.5, 0xa3b790], [4.5, 0xbccaa0], [9, 0xd3d6ac], [15, 0xe0d6b2], [24, 0xd0b9ae], [36, 0xb39fb8], [52, 0x9c8fbe], [68, 0xbdb2d6], [82, 0xeee8f6]],
    shallow: 0x8fbdb6, deep: 0x35576e, waterDepth: 8, shore: 0x26404e,
    contour: 0x4c4458, relief: 2.6, shadow: 0x2a2440, light: 0xfbf6e4, veil: 0xcfc9bc, regionTint: 0.4, regionLift: 0.52,
  },
  // Salt and sand below, the mesas stepping up through orange to oxblood.
  meridian: {
    land: [[0, 0xf3ead6], [1.5, 0xecd6a8], [6, 0xe6c088], [13, 0xdca468], [22, 0xcf8650], [34, 0xbd6a42], [50, 0xa55238], [75, 0x8a4032], [105, 0x6f322a]],
    shallow: 0xa6dcd6, deep: 0x4a98a4, waterDepth: 8, shore: 0x2c6470,
    contour: 0x7a3a22, relief: 2.6, shadow: 0x4a2530, light: 0xfff4dc, veil: 0xe2d4b6, regionTint: 0.38,
  },
  // Grey regolith: dark maria low, bright uplands.
  lumen: {
    land: [[-16, 0x6f6c68], [-6, 0x86837e], [2, 0x9f9c96], [10, 0xb7b3ac], [22, 0xcfcbc3], [40, 0xe6e2da]],
    ...WATER, contour: 0x4c4a48, relief: 2.6, shadow: 0x26262e, light: 0xffffff, veil: 0xcfccc4, regionTint: 0.35,
  },
  // Pale ash on the flats stepping down to dark basalt on the rises, rust on the volcano's flanks; the "water" is lava.
  scoria: {
    land: [[0, 0x3a2a24], [1.2, 0x7d756d], [5, 0xa59c91], [12, 0x90877f], [22, 0x736b66], [36, 0x5b5350], [55, 0x4d4543], [80, 0x5c443a], [140, 0x74483a], [215, 0x4a3530], [255, 0x2c2523]],
    shallow: 0xf07a1c, deep: 0xffd45a, waterDepth: 4, shore: 0x2a1410,
    contour: 0x2a2422, relief: 2.6, shadow: 0x16121a, light: 0xf2e6d6, veil: 0xc9c0b0, regionTint: 0,
  },
};

/** Ink and paper for everything drawn over the ground (names, plates, the rose, the scale bar). */
export const INK = 0x1f1a14;
export const PAPER = 0xf4ecd8;
export const CHART_CSS = {
  ink: css(INK),
  inkSoft: css(INK, 0.62),
  paper: css(PAPER),
  halo: css(PAPER, 0.92),
  plate: css(PAPER, 0.94),
  /** Names by kind. */
  place: "#2a2118",
  water: "#17506e",
  lava: "#7a1d06",
  danger: "#9c1f24",
  mission: "#8a4a00",
  travel: "#0d5f66",
  region: css(INK, 0.46),
  /** Marker fills. */
  pad: "#2cc9c2",
  padHome: "#ffcf8a",
  portal: "#22b8c8",
  guide: "#ffc94d",
  lair: "#e0434e",
  site: "#c98a45",
  star: "#ffc94d",
  you: "#ffffff",
  /** The brass of the rose and the frame (the UI's dawn accent). */
  brass: "#f3ae5b",
} as const;

/** The site plans drawn over the ground (the Portus town, a pad outpost): paving, walls, roofs, trees. */
export const PLAN_COLOURS: readonly (RGB | null)[] = [null, hexRgb(0xeadfc4), hexRgb(0x5a534e), hexRgb(0xb9563c), hexRgb(0x5c8f58)];

/** Contour interval (m) for a view at `mpp` ground metres per pixel: lines stay a few pixels apart on a hillside. */
export function contourInterval(mpp: number): number {
  for (const i of [2, 5, 10, 20, 50]) if (i >= mpp * 3.5) return i;
  return 100;
}

/** The ramp's colour at `h` metres above its base, written to `out` (sRGB 0..255). */
export function rampColour(style: ChartStyle, h: number, out: [number, number, number]): [number, number, number] {
  const land = style.land;
  let i = 1;
  while (i < land.length - 1 && h > land[i]![0]) i++;
  const a = land[i - 1]!, b = land[i]!;
  const t = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
  const ca = a[1], cb = b[1];
  out[0] = ((ca >> 16) & 255) + (((cb >> 16) & 255) - ((ca >> 16) & 255)) * t;
  out[1] = ((ca >> 8) & 255) + (((cb >> 8) & 255) - ((ca >> 8) & 255)) * t;
  out[2] = (ca & 255) + ((cb & 255) - (ca & 255)) * t;
  return out;
}
