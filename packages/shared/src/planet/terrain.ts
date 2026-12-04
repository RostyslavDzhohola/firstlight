// Deterministic planet terrain, shared by the client renderer and the server.
// `rawHeight` is the procedural field; the rendered mesh samples it at grid vertices, and
// `groundHeight` returns the height of the rendered triangle under a direction, so feet never
// float or sink on either side.

import { createNoise3, fbm, type Noise3 } from "../noise.ts";
import { hash01 } from "../rng.ts";
import { BODIES, quadsPerFace, type BodyDef, type BodyId } from "./bodies.ts";
import { FACES, faceOf, faceUV, gridDir, type Face } from "./cubesphere.ts";
import { anchorDir, padDirs, PAD_FLAT_INNER, PAD_FLAT_OUTER, type Dir } from "./pads.ts";

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

interface ResolvedFeature {
  dir: Dir;
  radius: number;
  amount: number; // lake depth or peak height
  /** Peaks: a volcano's crater (radius, depth). Lakes: a solid (cooled) lake's floor above the water. */
  crater?: { radius: number; depth: number };
  solid?: number;
}

/** A river resolved: its endpoints, the unit normal of its great circle, and its arc length (radians). */
interface ResolvedRiver {
  a: Dir;
  b: Dir;
  n: Dir;
  arc: number;
  width: number;
  depth: number;
  start: number;
  crossings: readonly number[];
}

/** A river crossing's half width (m along the river) where its causeway stands dry over the lava. */
export const CROSSING_HALF = 5;

function cross(a: Dir, b: Dir): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/**
 * Portus: the town floor is flat out to this chord distance (m) from the arrival point (+Y): the
 * walls stand at 43–46 m, the castle's far towers at 64 m (content/portusTown.ts, D38).
 */
export const PORTUS_TOWN_FLAT = 72;

/** On a lava body the ground stays above the lava out to this far (m) from every pad, blending back by the outer. */
export const DRY_PAD_INNER = 70;
export const DRY_PAD_OUTER = 100;
/** …and stands at least this far (m) above it there: well clear of the lava's glowing shore band. */
export const DRY_PAD_ABOVE = 2.5;

export interface Terrain {
  body: BodyDef;
  /** Quads per face edge. */
  n: number;
  /** Procedural height (metres above the radius) for a unit direction. */
  rawHeight(x: number, y: number, z: number): number;
  /** Height at grid vertex (face, i, j); cached. */
  vertexHeight(face: Face, i: number, j: number): number;
  /** Height of the rendered surface under a unit direction. */
  groundHeight(x: number, y: number, z: number): number;
  /** Ground height for any position (normalised internally). */
  groundHeightAt(px: number, py: number, pz: number): number;
  /** Heights of the flat pad platforms, by pad index. */
  padHeights: readonly number[];
}

export function createTerrain(bodyOrId: BodyDef | BodyId): Terrain {
  const body = typeof bodyOrId === "string" ? BODIES[bodyOrId] : bodyOrId;
  const R = body.radius;
  const p = body.terrain;
  const n = quadsPerFace(body);
  const nHills = createNoise3(body.seed);
  const nMask = createNoise3(body.seed + 17);
  const nRidge = createNoise3(body.seed + 31);
  const nDetail = createNoise3(body.seed + 47);

  const lakes: ResolvedFeature[] = body.lakes.map((l) => ({ dir: anchorDir(body, l.at), radius: l.radius, amount: l.depth, solid: l.solid }));
  const peaks: ResolvedFeature[] = body.peaks.map((k) => ({ dir: anchorDir(body, k.at), radius: k.radius, amount: k.height, crater: k.crater }));
  const rivers: ResolvedRiver[] = (body.rivers ?? []).map((r) => {
    const a = anchorDir(body, r.from), b = anchorDir(body, r.to);
    const c = cross(a, b);
    const l = Math.hypot(c[0], c[1], c[2]);
    const arc = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
    return { a, b, n: [c[0] / l, c[1] / l, c[2] / l], arc, width: r.width, depth: r.depth, start: r.start, crossings: r.crossings ?? [] };
  });
  const pads = body.terrain.kind === "hub" ? [] : padDirs(body);
  // Craters (Lumen): hashed directions and sizes, depth a share of the radius; a raised rim round each.
  const craters: ResolvedFeature[] = [];
  if (p.craters) {
    const c = p.craters;
    for (let i = 0; i < c.count; i++) {
      const u = 2 * hash01(body.seed, i, 1) - 1, a = 2 * Math.PI * hash01(body.seed, i, 2), s = Math.sqrt(1 - u * u);
      const r = c.minRadius + (c.maxRadius - c.minRadius) * hash01(body.seed, i, 3) ** 2;
      craters.push({ dir: [s * Math.cos(a), u, s * Math.sin(a)], radius: r, amount: r * c.depth });
    }
  }

  const distM = (d: Dir, x: number, y: number, z: number) => {
    const dx = d[0] - x;
    const dy = d[1] - y;
    const dz = d[2] - z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) * R;
  };

  function planetBase(x: number, y: number, z: number): number {
    const px = x * R;
    const py = y * R;
    const pz = z * R;
    let h = fbm(nHills, px / p.hillScale, py / p.hillScale, pz / p.hillScale, 4) * p.hillAmp;
    if (p.mountainAmp > 0) {
      const mask = smoothstep(p.maskThreshold, p.maskThreshold + 0.35, fbm(nMask, px / p.maskScale, py / p.maskScale, pz / p.maskScale, 2));
      if (mask > 0) {
        const r1 = 1 - Math.abs(nRidge(px / p.mountainScale, py / p.mountainScale, pz / p.mountainScale));
        const r2 = 1 - Math.abs(nRidge((px * 2.1) / p.mountainScale, (py * 2.1) / p.mountainScale, (pz * 2.1) / p.mountainScale));
        h += mask * (r1 * r1 * 0.75 + r2 * r2 * 0.25) * p.mountainAmp;
      }
    }
    h += nDetail(px / 17, py / 17, pz / 17) * p.detailAmp;
    h += p.offset;
    if (p.terrace > 0 && h > 1) {
      const s = h / p.terrace;
      const f = s - Math.floor(s);
      h = (Math.floor(s) + smoothstep(0.55, 0.85, f)) * p.terrace * 0.7 + h * 0.3;
    }
    for (const k of peaks) {
      const d = distM(k.dir, x, y, z);
      if (d < k.radius) {
        const t = 1 - d / k.radius;
        const ridge = 0.75 + 0.25 * (1 - Math.abs(nRidge(px / 22, py / 22, pz / 22)));
        if (k.crater) {
          // A volcano: a concave cone (steep near the top) with gullied flanks, cut off at the crater's
          // rim by a bowl with a flat floor `depth` below it, and a lip round the rim.
          const c = k.crater;
          const q = d / c.radius;
          const rim = k.amount * (1 - c.radius / k.radius) ** 1.7;
          let v = q < 1 ? rim - c.depth * (1 - smoothstep(0.45, 1, q)) : k.amount * t ** 1.7 * (0.9 + 0.1 * ridge);
          // The Hearth's lava channel (planet/lava.ts CHANNEL_INNER..OUTER): a shallow groove round the floor.
          if (q > 0.42 && q < 0.52) v -= 0.9 * Math.max(0, 1 - ((q - 0.47) / 0.035) ** 2);
          h += v + 7 * Math.exp(-((q - 1) * (q - 1)) / 0.04);
        } else {
          h += k.amount * t * t * (3 - 2 * t) * ridge;
        }
      }
    }
    for (const r of rivers) {
      // Signed distance (m) from the river's great circle, bent by a slow meander; only between its ends.
      const side = r.n[0] * x + r.n[1] * y + r.n[2] * z;
      if (Math.abs(side) * R > r.width * 2.2 + 40) continue;
      const ca = r.a[0] * x + r.a[1] * y + r.a[2] * z, cb = r.b[0] * x + r.b[1] * y + r.b[2] * z;
      const along = Math.atan2(Math.sqrt(Math.max(0, 1 - ca * ca)), ca) / r.arc;
      if (along < r.start - 0.05 || along > 1.02 || cb < Math.cos(r.arc) - 1e-6) continue;
      const s = Math.asin(Math.max(-1, Math.min(1, side))) * R + nRidge(px / 160, py / 160, pz / 160) * 34;
      const q = Math.abs(s) / r.width;
      if (q < 2.2) {
        let fadeIn = smoothstep(r.start - 0.05, r.start + 0.03, along);
        // A causeway: the bed rises to dry ground across the river for CROSSING_HALF either side.
        for (const t of r.crossings) {
          const m = Math.abs(along - t) * r.arc * R;
          fadeIn *= smoothstep(CROSSING_HALF, CROSSING_HALF + 4, m);
        }
        const bed = body.waterLevel - r.depth * (1 - Math.min(1, q * q)) + 0.2;
        const w = (1 - smoothstep(0.9, 2.2, q)) * fadeIn;
        h = h + (Math.min(h, bed) - h) * w;
      }
    }
    for (const c of craters) {
      const d = distM(c.dir, x, y, z);
      if (d < c.radius * 1.8) {
        const q = d / c.radius;
        const rim = Math.exp(-((q - 1) * (q - 1)) / 0.06) * c.amount * 0.35;
        h += (q < 1 ? -c.amount * (1 - q * q) : 0) + rim;
      }
    }
    if (body.lava) {
      // Lava never traps an arrival: the ground round every pad (Anvil Rest's walls and the roads out
      // of it included) stays above the lava out to DRY_PAD_INNER, blending back by DRY_PAD_OUTER.
      for (let i = 0; i < pads.length; i++) {
        const d = distM(pads[i]!, x, y, z);
        if (d < DRY_PAD_OUTER) {
          const w = 1 - smoothstep(DRY_PAD_INNER, DRY_PAD_OUTER, d);
          h = h + (Math.max(h, body.waterLevel + DRY_PAD_ABOVE) - h) * w;
        }
      }
    }
    for (const l of lakes) {
      const d = distM(l.dir, x, y, z);
      if (d < l.radius * 1.5) {
        const q = d / l.radius;
        const w = 1 - smoothstep(0.8, 1.5, q);
        if (l.solid !== undefined) {
          // Cooled glass: the basin filled flat just above the water (lava) level, faintly rippled.
          const floor = body.waterLevel + l.solid + nDetail(px / 9, py / 9, pz / 9) * 0.08;
          h = h + (floor - h) * w;
          continue;
        }
        const bed = -l.amount * (1 - q * q) + 0.5;
        const carved = Math.min(h, bed);
        h = h + (carved - h) * w;
      }
    }
    return h;
  }

  function hubBase(x: number, y: number, z: number): number {
    // The town floor around +Y: flat (exactly the radius) out to PORTUS_TOWN_FLAT, so the walled
    // town and its castle stand on the sphere as built; then a ring rim and gentle hills beyond.
    // From PORTUS_TOWN_FLAT + 60 m on it is the old bowl's outer terrain unchanged (D38).
    const d = Math.sqrt(x * x + (y - 1) * (y - 1) + z * z) * R;
    const F = PORTUS_TOWN_FLAT;
    if (d <= F) return 0;
    const px = x * R;
    const py = y * R;
    const pz = z * R;
    const hills = fbm(nHills, px / 60, py / 60, pz / 60, 3) * p.hillAmp;
    const rim = smoothstep(F, F + 20, d) * 7 - smoothstep(F + 26, F + 60, d) * 4;
    return rim + hills * smoothstep(F + 4, F + 50, d) + nDetail(px / 9, py / 9, pz / 9) * 0.15 * smoothstep(F, F + 12, d);
  }

  const base = body.terrain.kind === "hub" ? hubBase : planetBase;
  const padHeights = pads.map((d) => Math.max(base(d[0], d[1], d[2]), body.waterLevel + 1.5));

  function rawHeight(x: number, y: number, z: number): number {
    let h = base(x, y, z);
    for (let i = 0; i < pads.length; i++) {
      const d = distM(pads[i]!, x, y, z);
      if (d < PAD_FLAT_OUTER) {
        const w = 1 - smoothstep(PAD_FLAT_INNER, PAD_FLAT_OUTER, d);
        h = h + (padHeights[i]! - h) * w;
      }
    }
    if (body.plateau && pads.length) {
      // Anvil Rest's plateau (Scoria): the walled outpost stands level with its pad, a little relief in the stone.
      const d = distM(pads[0]!, x, y, z);
      const pl = body.plateau;
      if (d < pl.outer) {
        const w = 1 - smoothstep(pl.inner, pl.outer, d);
        const top = padHeights[0]! + (d > PAD_FLAT_INNER ? nDetail((x * R) / 23, (y * R) / 23, (z * R) / 23) * 0.35 * smoothstep(PAD_FLAT_INNER, PAD_FLAT_OUTER, d) : 0);
        h = h + (top - h) * w;
      }
    }
    return h;
  }

  // Vertex height cache keyed by (face, i, j).
  const stride = n + 1;
  const cache = new Map<number, number>();
  const tmp: [number, number, number] = [0, 0, 0];
  function vertexHeight(face: Face, i: number, j: number): number {
    const key = (face * stride + i) * stride + j;
    let h = cache.get(key);
    if (h === undefined) {
      gridDir(face, i, j, n, tmp);
      h = rawHeight(tmp[0], tmp[1], tmp[2]);
      if (cache.size > 400_000) cache.clear();
      cache.set(key, h);
    }
    return h;
  }

  const uv: [number, number] = [0, 0];
  const da: [number, number, number] = [0, 0, 0];
  const db: [number, number, number] = [0, 0, 0];
  const dc: [number, number, number] = [0, 0, 0];

  function groundHeight(x: number, y: number, z: number): number {
    const face = faceOf(x, y, z);
    faceUV(face, x, y, z, uv);
    const gx = ((uv[0] + 1) / 2) * n;
    const gy = ((uv[1] + 1) / 2) * n;
    const i = Math.min(n - 1, Math.max(0, Math.floor(gx)));
    const j = Math.min(n - 1, Math.max(0, Math.floor(gy)));
    const fx = gx - i;
    const fy = gy - j;
    // Triangles: (i,j)(i+1,j)(i+1,j+1) when fx >= fy, else (i,j)(i+1,j+1)(i,j+1). Same split as the mesh.
    let bi: number, bj: number, ci: number, cj: number;
    if (fx >= fy) {
      bi = i + 1; bj = j; ci = i + 1; cj = j + 1;
    } else {
      bi = i + 1; bj = j + 1; ci = i; cj = j + 1;
    }
    const ha = R + vertexHeight(face, i, j);
    const hb = R + vertexHeight(face, bi, bj);
    const hc = R + vertexHeight(face, ci, cj);
    gridDir(face, i, j, n, da);
    gridDir(face, bi, bj, n, db);
    gridDir(face, ci, cj, n, dc);
    const ax = da[0] * ha, ay = da[1] * ha, az = da[2] * ha;
    const e1x = db[0] * hb - ax, e1y = db[1] * hb - ay, e1z = db[2] * hb - az;
    const e2x = dc[0] * hc - ax, e2y = dc[1] * hc - ay, e2z = dc[2] * hc - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    // Ray from the centre along (x,y,z) hits the triangle plane at distance t.
    const t = (nx * ax + ny * ay + nz * az) / (nx * x + ny * y + nz * z);
    return t - R;
  }

  function groundHeightAt(px: number, py: number, pz: number): number {
    const l = Math.sqrt(px * px + py * py + pz * pz);
    return groundHeight(px / l, py / l, pz / l);
  }

  return { body, n, rawHeight, vertexHeight, groundHeight, groundHeightAt, padHeights };
}

/** Faces exported for chunk builders. */
export { FACES };
