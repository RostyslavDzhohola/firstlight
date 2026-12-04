import { describe, expect, it } from "vitest";
import { BODIES, createTerrain, padDirs, type BodyId } from "@firstlight/shared";
import { placeDir } from "@firstlight/shared/content/places";
import { POLE_ANCHOR, siteDir, townDir } from "@firstlight/shared/planet/townFrame";
import { anchorDir } from "@firstlight/shared/planet/pads";
import { CHART, contourInterval, hexRgb, rampColour } from "./mapChartStyle.ts";
import { fogField, newFogMask, revealAround } from "./mapFog.ts";
import { atlasResolution, bakeAtlas, bakeFace, HEIGHT_SCALE, outpostRaster, renderView, rgba, sampleAtlas, sampleHeight, siteRaster, TOWN_CLASS, townRaster } from "./mapRaster.ts";
import { PLAN_COLOURS } from "./mapChartStyle.ts";
import { mapView, offsetDir, project } from "./mapView.ts";

const arcadia = createTerrain("arcadia");
// A coarse atlas keeps the test fast; the game bakes ~384 texels per face in a worker.
const atlas = bakeAtlas(arcadia, 48);

describe("map raster", () => {
  it("bakes ~2 m texels on the planets and finer ones for the Portus town", () => {
    expect(atlasResolution(BODIES.portus.radius)).toBe(320);
    expect(atlasResolution(BODIES.arcadia.radius)).toBe(384);
    expect(atlasResolution(BODIES.hollowmere.radius)).toBe(480);
    expect(atlasResolution(BODIES.meridian.radius)).toBe(512);
  });

  it("paints lakes as water and the land as land", () => {
    const lake = placeDir("glasswater_lake");
    const [r, g, b] = rgba(sampleAtlas(atlas, lake[0], lake[1], lake[2]));
    expect(b).toBeGreaterThan(r + 30);
    const pad = placeDir("dawnpad");
    const [pr, pg, pb, pa] = rgba(sampleAtlas(atlas, pad[0], pad[1], pad[2]));
    expect(pa).toBe(255);
    expect(pg).toBeGreaterThan(pb); // grass, not water
    expect(g).toBeGreaterThan(0);
    expect(pr).toBeGreaterThanOrEqual(0);
  });

  it("draws a view: the centre is the atlas colour there, off the globe is transparent", () => {
    const c = placeDir("dawnpad");
    const v = mapView(c, 0, 30, 64, 64); // the whole globe (radius 30 px) in a 64 px square
    const out = new Uint32Array(64 * 64);
    renderView(atlas, v, out, { radius: BODIES.arcadia.radius, plain: true });
    const centre = out[32 * 64 + 32]!;
    const at = (() => {
      // pixel (32, 32)'s centre is half a pixel off the view centre
      const a = 0.5 / 30, b = -0.5 / 30, z = Math.sqrt(1 - a * a - b * b);
      return [a * v.e[0] + b * v.n[0] + z * v.c[0], a * v.e[1] + b * v.n[1] + z * v.c[1], a * v.e[2] + b * v.n[2] + z * v.c[2]];
    })();
    expect(centre).toBe(sampleAtlas(atlas, at[0]!, at[1]!, at[2]!));
    expect(rgba(out[0]!)[3]).toBe(0);
    expect(rgba(out[63 * 64 + 63]!)[3]).toBe(0);
  });

  it("lays out the Portus town plan: paved plaza, stone keep, roofed market hall, oak crowns", () => {
    const t = townRaster();
    const at = (e: number, n: number) => t.cls[Math.floor((n + t.half) / t.cell) * t.n + Math.floor((e + t.half) / t.cell)];
    expect(at(-5, -3)).toBe(TOWN_CLASS.paving);
    expect(at(0, 52.6)).toBe(TOWN_CLASS.stone);
    expect(at(10.6, 27.6)).toBe(TOWN_CLASS.roof);
    expect(at(0.4, -29.5)).toBe(TOWN_CLASS.tree);
    expect(at(0, -80)).toBe(TOWN_CLASS.none); // the fields south of the walls
  });

  it("lays out each planet's pad outpost plan round its main pad, and draws it on that body's views (D42)", () => {
    const a = outpostRaster("arcadia");
    const at = (t: typeof a, e: number, n: number) => t.cls[Math.floor((n + t.half) / t.cell) * t.n + Math.floor((e + t.half) / t.cell)];
    expect(at(a, 2, 5)).toBe(TOWN_CLASS.paving); // the pad's apron
    expect(at(a, -0.5, 42.5)).toBe(TOWN_CLASS.roof); // the barn
    expect(at(a, 25.5, 7.5)).toBe(TOWN_CLASS.tree); // the east oak
    expect(at(a, 40, -40)).toBe(TOWN_CLASS.none);
    expect(siteRaster("hollowmere")!.anchor.up).toEqual(padDirs(BODIES.hollowmere)[0]);
    expect(siteRaster("portus")!.anchor).toBe(POLE_ANCHOR);
    // On an Arcadia view centred on the main pad, north up: the barn's roof 42.5 m up the image.
    const small = bakeAtlas(arcadia, 16);
    const R = BODIES.arcadia.radius;
    const pad = padDirs(BODIES.arcadia)[0]!;
    const v = mapView([pad[0], pad[1], pad[2]], 0, R, 160, 160);
    const out = new Uint32Array(160 * 160);
    renderView(small, v, out, { radius: R, town: a });
    const barn = siteDir(a.anchor, -0.5, 42.5, R);
    // The barn's pixel in the view's own frame (the view's north need not be the site's).
    const q = project(v, barn);
    expect(rgba(out[Math.floor(q.y) * 160 + Math.floor(q.x)]!)).toEqual([...PLAN_COLOURS[TOWN_CLASS.roof]!, 255]);
  });

  it("puts the town plan on Portus views in the town's own orientation (north up = the castle)", () => {
    const portus = createTerrain("portus");
    const small = bakeAtlas(portus, 16);
    const t = townRaster();
    const R = BODIES.portus.radius;
    // 1 px = 1 m around the plaza, north-up.
    const v = mapView([0, 1, 0], 0, R, 160, 160);
    const out = new Uint32Array(160 * 160);
    renderView(small, v, out, { radius: R, town: t });
    const keep = out[(80 - 53) * 160 + 80]!; // 52.6 m north = up
    const south = out[(80 + 53) * 160 + 80]!;
    expect(rgba(keep)).toEqual([...PLAN_COLOURS[TOWN_CLASS.stone]!, 255]);
    expect(rgba(south)).not.toEqual(rgba(keep));
    const k = townDir(0, 52.6, R);
    expect(k[2]).toBeGreaterThan(0); // the keep is toward +Z: the compass's north
  });

  it("keeps the ground's height beside its colour, to a sixteenth of a metre", () => {
    const peak = anchorDir(BODIES.arcadia, BODIES.arcadia.peaks[0]!.at);
    const pad = placeDir("dawnpad");
    const hp = sampleHeight(atlas, peak[0], peak[1], peak[2]), hd = sampleHeight(atlas, pad[0], pad[1], pad[2]);
    expect(hp).toBeGreaterThan(hd + 40); // Kestrel Peak stands over the pad
    expect(Math.abs(hd - arcadia.rawHeight(pad[0], pad[1], pad[2]))).toBeLessThan(1.5); // the pad's plateau, between texels
    expect(Number.isInteger(atlas.heights[0]![0]! as number)).toBe(true);
    expect(HEIGHT_SCALE).toBe(16);
  });

  it("tints by height and shades hills from the north-west", () => {
    // The ramp runs from the shore's sand through meadow green to snow.
    const c: [number, number, number] = [0, 0, 0];
    expect(rampColour(CHART.arcadia, 0, c).map(Math.round)).toEqual([...hexRgb(CHART.arcadia.land[0]![1])]);
    expect(rampColour(CHART.arcadia, 500, c).map(Math.round)).toEqual([...hexRgb(CHART.arcadia.land.at(-1)![1])]);
    const [r, g, b] = rampColour(CHART.arcadia, 5, [0, 0, 0]);
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
    // On a peak, the slope facing the light (north-west) is brighter than the one facing away.
    const fine = bakeAtlas(arcadia, 128);
    const peak = anchorDir(BODIES.arcadia, BODIES.arcadia.peaks[0]!.at) as [number, number, number];
    const R = BODIES.arcadia.radius;
    const luma = (d: readonly number[]) => {
      const [pr, pg, pb] = rgba(sampleAtlas(fine, d[0]!, d[1]!, d[2]!));
      return pr + pg + pb;
    };
    let lit = 0, shaded = 0;
    for (const m of [30, 40, 50, 60]) {
      lit += luma(offsetDir(peak, -m, m, R));
      shaded += luma(offsetDir(peak, m, -m, R));
    }
    expect(lit).toBeGreaterThan(shaded * 1.15);
  });

  it("draws contour lines and the shoreline per view, at an interval that suits the zoom", () => {
    expect(contourInterval(0.3)).toBe(2);
    expect(contourInterval(1)).toBe(5);
    expect(contourInterval(2.7)).toBe(10);
    expect(contourInterval(5)).toBe(20);
    const R = BODIES.arcadia.radius;
    const peak = anchorDir(BODIES.arcadia, BODIES.arcadia.peaks[0]!.at) as [number, number, number];
    const v = mapView(peak, 0, R, 200, 200); // 1 m per pixel round Kestrel Peak
    const plain = new Uint32Array(200 * 200), lined = new Uint32Array(200 * 200);
    renderView(atlas, v, plain, { radius: R, plain: true });
    renderView(atlas, v, lined, { radius: R });
    let changed = 0, darker = 0;
    for (let k = 0; k < plain.length; k++) {
      if (plain[k] === lined[k]) continue;
      changed++;
      const a = rgba(plain[k]!), b = rgba(lined[k]!);
      if (b[0] + b[1] + b[2] < a[0] + a[1] + a[2]) darker++;
    }
    // A 95 m peak at a 5 m interval: a good many line pixels, but lines, not a fill.
    expect(changed).toBeGreaterThan(400);
    expect(changed).toBeLessThan(200 * 200 * 0.25);
    expect(darker / changed).toBeGreaterThan(0.9);
    // Round a lake the shore is inked: a water pixel next to land takes the shore colour's side.
    const lake = placeDir("glasswater_lake") as [number, number, number];
    const lv = mapView(lake, 0, R, 240, 240);
    const lp = new Uint32Array(240 * 240), ll = new Uint32Array(240 * 240);
    renderView(atlas, lv, lp, { radius: R, plain: true });
    renderView(atlas, lv, ll, { radius: R });
    const shore = hexRgb(CHART.arcadia.shore);
    let inked = 0;
    for (let k = 0; k < lp.length; k++) {
      const c2 = rgba(ll[k]!);
      if (lp[k] !== ll[k] && Math.abs(c2[0] - shore[0]) + Math.abs(c2[1] - shore[1]) + Math.abs(c2[2] - shore[2]) < 110) inked++;
    }
    expect(inked).toBeGreaterThan(150);
  });

  it("veils what the player hasn't seen and leaves the seen ground as it is", () => {
    const R = BODIES.arcadia.radius;
    const pad = padDirs(BODIES.arcadia)[0]! as [number, number, number];
    const mask = newFogMask(33);
    revealAround(mask, pad, 135, R);
    const v = mapView(pad, 0, R / 2, 400, 400); // 2 m per pixel: 400 m either side of the pad
    const clear = new Uint32Array(400 * 400), fogged = new Uint32Array(400 * 400);
    renderView(atlas, v, clear, { radius: R });
    renderView(atlas, v, fogged, { radius: R, fog: fogField(mask) });
    const at = (px: number, py: number) => py * 400 + px;
    // Where you stand, and 60 m out: untouched.
    expect(fogged[at(200, 200)]).toBe(clear[at(200, 200)]);
    expect(fogged[at(230, 200)]).toBe(clear[at(230, 200)]);
    // 300 m out: the veil's paper, with a little of the ground showing through.
    const paper = hexRgb(CHART.arcadia.veil);
    for (const k of [at(50, 200), at(200, 350), at(360, 40)]) {
      const c2 = rgba(fogged[k]!);
      expect(fogged[k]).not.toBe(clear[k]);
      expect(Math.abs(c2[0] - paper[0]) + Math.abs(c2[1] - paper[1]) + Math.abs(c2[2] - paper[2])).toBeLessThan(90);
      expect(c2[3]).toBe(255);
    }
    // The edge is soft: some pixels are partly veiled.
    let partial = 0;
    for (let k = 0; k < clear.length; k++) {
      const a = rgba(clear[k]!), b = rgba(fogged[k]!), d = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
      const full = Math.abs(b[0] - paper[0]) + Math.abs(b[1] - paper[1]) + Math.abs(b[2] - paper[2]);
      if (d > 20 && full > 60) partial++;
    }
    expect(partial).toBeGreaterThan(200);
  });

  it("gives gentle country a readable chart: tonal steps where the land lies, and shading from landforms, not bumps", () => {
    const lum = (c: readonly number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    const col: [number, number, number] = [0, 0, 0];
    const at = (body: BodyId, h: number) => lum(rampColour(CHART[body], h, col));
    // Hollowmere's fens lie within ~15 m of the water: the ramp spends its contrast there (it read as mud at ~20).
    expect(at("hollowmere", 15) - at("hollowmere", 1.5)).toBeGreaterThan(30);
    expect(at("hollowmere", 15) - at("hollowmere", 36)).toBeGreaterThan(30); // and the hills step back down to mauve
    // Scoria: pale ash on the flats against dark basalt on the rises.
    expect(at("scoria", 5) - at("scoria", 36)).toBeGreaterThan(55);
    // Shading: on Hollowmere, neighbouring land texels differ less than the old fine-span shading made
    // them (metre-scale bumps), while whole hillsides still differ.
    const terrain = createTerrain("hollowmere");
    const n = 96;
    const face = bakeFace(terrain, 4, n);
    const water = BODIES.hollowmere.waterLevel;
    let rough = 0, pairs = 0, lo = 255, hi = 0;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i + 1 < n; i++) {
        const k = j * n + i;
        if (face.height[k]! / HEIGHT_SCALE < water + 1 || face.height[k + 1]! / HEIGHT_SCALE < water + 1) continue;
        const a = lum(rgba(face.colour[k]!)), b = lum(rgba(face.colour[k + 1]!));
        rough += Math.abs(a - b);
        pairs++;
        lo = Math.min(lo, a);
        hi = Math.max(hi, a);
      }
    }
    expect(pairs).toBeGreaterThan(1000);
    expect(rough / pairs).toBeLessThan(7); // texel-to-texel: calm
    expect(hi - lo).toBeGreaterThan(70); // across the face: relief you can read
  });
});
