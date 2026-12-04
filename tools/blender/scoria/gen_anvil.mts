// Anvil Rest's layout (D-planet-1): places the prefabs build_anvil.py made round Scoria's pad 0 and writes
// the shared data (packages/shared/src/content/scoriaOutpost.ts) and the client's asset folder
// (apps/client/public/assets-dev/outposts/scoria: GLB, two layer strips, manifest). Bases come from the
// shared terrain, so the outpost stands where the server's colliders are.
//
//   node tools/blender/scoria/gen_anvil.mts <build dir>       (build.sh runs it)

import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const S = (p: string) => join(ROOT, "packages/shared/src", p);
const { BODIES } = (await import(S("planet/bodies.ts"))) as typeof import("../../../packages/shared/src/planet/bodies.ts");
const { createTerrain } = (await import(S("planet/terrain.ts"))) as typeof import("../../../packages/shared/src/planet/terrain.ts");
const { padDirs, anchorDir } = (await import(S("planet/pads.ts"))) as typeof import("../../../packages/shared/src/planet/pads.ts");
const { siteAnchor, siteCoords, siteDir } = (await import(S("planet/townFrame.ts"))) as typeof import("../../../packages/shared/src/planet/townFrame.ts");

const BUILD = process.argv[2] ?? "/tmp/fl-planet/anvil";
const info = JSON.parse(readFileSync(join(BUILD, "anvil.json"), "utf8")) as {
  prefabs: { name: string; cls: string; tris: [number, number]; height: number; radius: number; solids: number[][] }[];
  layers: string[];
  layerSize: number;
  slots: unknown[];
};
const body = BODIES.scoria;
const R = body.radius;
const terrain = createTerrain("scoria");
const anchor = siteAnchor(padDirs(body)[0]!);
const idx = (name: string) => {
  const i = info.prefabs.findIndex((p) => p.name === name);
  if (i < 0) throw new Error(`no prefab ${name}`);
  return i;
};
const ground = (e: number, n: number) => {
  const d = siteDir(anchor, e, n, R);
  return terrain.groundHeight(d[0], d[1], d[2]);
};
/** Bearing (degrees from north toward east) from pad 0 to a direction on the body. */
const bearingTo = (dir: readonly number[]) => {
  const c = siteCoords(anchor, dir[0]! * R, dir[1]! * R, dir[2]! * R, R);
  return ((Math.atan2(c[0], c[1]) * 180) / Math.PI + 360) % 360;
};
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r2 = (x: number) => Math.round(x * 100) / 100;

type Item = [number, number, number, number, number, number];
const layout: Item[] = [];
const notes: string[] = [];
/** An item at (east, north), yaw facing the pad (or given), base on the ground at its centre (or the highest under its footprint). */
function put(name: string, e: number, n: number, note: string, opts: { yaw?: number; base?: number; foot?: number } = {}) {
  const yaw = opts.yaw ?? -((Math.atan2(e, n) * 180) / Math.PI);
  let base = opts.base;
  if (base === undefined) {
    if (opts.foot) {
      base = -Infinity;
      for (let k = 0; k < 8; k++) base = Math.max(base, ground(e + Math.cos(k) * opts.foot, n + Math.sin(k) * opts.foot));
      base = Math.max(base, ground(e, n));
    } else base = ground(e, n);
  }
  layout.push([idx(name), r3(e), r3(n), r2(((yaw % 360) + 360) % 360), 1, r3(base)]);
  notes.push(note);
}

const padH = terrain.padHeights[0]!;
put("s_pad", 0, 0, "s_pad", { yaw: 0, base: padH });
put("s_gate", 0, 8.5, "portal gate", { yaw: 0, base: padH - 0.2 });

// ---- the wall ring and its three gates: toward Sootbough (and Crucible Lake past it), toward Mount
// Bellows, and toward the Slag Causeway's side of the plain.
const WALL = 34;
const bellows = bearingTo(anchorDir(body, body.peaks[0]!.at));
const crucible = bearingTo(anchorDir(body, body.lakes[0]!.at));
const slagmere = bearingTo(anchorDir(body, body.lakes[1]!.at));
const sep = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
// Out toward Sootbough and Crucible Lake, toward Mount Bellows' flank, and toward Slagmere.
const gates = [Math.round(crucible), Math.round(bellows + 26), Math.round(slagmere)].map((g) => (g + 360) % 360).sort((a, b) => a - b);
console.log("bearings: Bellows", bellows.toFixed(1), "Crucible", crucible.toFixed(1), "Slagmere", slagmere.toFixed(1), "gates", gates);
for (const g of gates) {
  const r = (g * Math.PI) / 180;
  put("s_ringgate", Math.sin(r) * WALL, Math.cos(r) * WALL, "wall gate", { yaw: -g, foot: 3.2 });
}
const GATE_HALF = 3.5; // the gate's pillars reach 3.5 m either side of its centre
for (let i = 0; i < gates.length; i++) {
  const a0 = gates[i]! + (GATE_HALF / WALL) * (180 / Math.PI);
  const a1 = (i + 1 < gates.length ? gates[i + 1]! : gates[0]! + 360) - (GATE_HALF / WALL) * (180 / Math.PI);
  const arc = (((a1 - a0) * Math.PI) / 180) * WALL;
  const segs = Math.max(1, Math.ceil((arc - 4.2) / 3.9) + 1);
  const step = segs > 1 ? (arc - 4.2) / (segs - 1) : 0;
  const centres: number[] = [];
  for (let k = 0; k < segs; k++) centres.push(a0 + ((2.1 + k * step) / WALL) * (180 / Math.PI));
  for (const c of centres) {
    const r = (c * Math.PI) / 180;
    put("s_ringwall", Math.sin(r) * WALL, Math.cos(r) * WALL, "wall", { yaw: -c, foot: 2.1 });
  }
  for (let k = 0; k + 1 < centres.length; k++) {
    const c = (centres[k]! + centres[k + 1]!) / 2;
    const r = (c * Math.PI) / 180;
    put("s_ringpost", Math.sin(r) * WALL, Math.cos(r) * WALL, "wall post", { yaw: -c, foot: 0.8 });
  }
}

// ---- inside: the forge hall, two houses, the shop, the great anvil, the cairn, braziers, banners.
/** (east, north) at `m` metres on a bearing. */
const at = (bearing: number, m: number): [number, number] => [Math.sin((bearing * Math.PI) / 180) * m, Math.cos((bearing * Math.PI) / 180) * m];
/** A bearing for a building: the one nearest `want` that keeps `clear` degrees from every gate and the portal side. */
const freeBearing = (want: number, clear: number, taken: number[]) => {
  for (let d = 0; d < 180; d += 3) for (const b of [want + d, want - d]) {
    const x = ((b % 360) + 360) % 360;
    if (gates.every((g) => sep(x, g) > clear) && sep(x, 0) > 32 && taken.every((t) => sep(x, t) > clear * 1.6)) return x;
  }
  throw new Error("no free bearing");
};
const taken: number[] = [];
const hallB = freeBearing(300, 26, taken); taken.push(hallB);
put("s_hall", ...at(hallB, 21), "the Forge Hall", { foot: 5 });
const shopB = freeBearing(150, 16, taken); taken.push(shopB);
const shopAt = at(shopB, 16);
put("s_shop", ...shopAt, "shop stall: the Cooling Rack");
const shopItem = layout.length - 1;
const houseB = freeBearing(60, 18, taken); taken.push(houseB);
put("s_house", ...at(houseB, 22), "house", { foot: 3 });
const lodgeB = freeBearing(220, 18, taken); taken.push(lodgeB);
put("s_lodge", ...at(lodgeB, 22), "lodge", { foot: 3.4 });
const anvilB = freeBearing(180, 12, taken);
put("s_anvil", ...at(anvilB, 15), "the great anvil");
put("s_cairn", 8, -7, "the lava-ward cairn (Orla's)");
for (const b of [40, 110, 200, 250, 320]) {
  const x = freeBearing(b, 7, []);
  put("s_brazier", ...at(x, 12.6), "brazier");
}
put("s_banner", -10.8, -1, "banner W", { yaw: 90 });
put("s_banner", 10.8, 1.5, "banner E", { yaw: -90 });
put("s_ingots", ...at(hallB + 18, 17), "ingot stack");
put("s_waystone", 0, -9.6, "pad waystone (other pads)", { yaw: 180 });
const waystone = idx("s_waystone");
layout.pop(); notes.pop(); // the waystone stands at the other pads only

// The keeper stands 1.1 m behind the counter (away from the pad).
const sl = Math.hypot(shopAt[0], shopAt[1]);
const keeper: [number, number] = [r3(shopAt[0] + (shopAt[0] / sl) * 1.1), r3(shopAt[1] + (shopAt[1] / sl) * 1.1)];

// ---- paths: from the pad's edge out through each gate, and to the shop and the hall.
const paths = gates.map((g) => {
  const pts = [at(g, 10.6), at(g, WALL - 6), at(g, WALL + 6)].map(([e, n]) => [r3(e), r3(n)] as [number, number]);
  return { width: 2.4, mat: "MI_Paving", pts };
});
paths.push({ width: 2, mat: "MI_Paving", pts: [at(shopB, 10.6), at(shopB, 13.8)].map(([e, n]) => [r3(e), r3(n)] as [number, number]) });

// ---- shared data
const prefabs = info.prefabs.map((p) => ({ ...p, cls: p.cls }));
const glb = readFileSync(join(BUILD, "scoria_raw.glb"));
const data = { prefabs, layout, paths, wall: { radius: WALL, gates }, shop: { at: keeper, item: shopItem }, pad: idx("s_pad"), waystone };
const version = createHash("sha256").update(JSON.stringify(data)).update(glb).digest("hex").slice(0, 16);
const T: string[] = [];
T.push("// GENERATED by tools/blender/scoria/gen_anvil.mts from the Blender build (tools/blender/scoria/build.sh). Do");
T.push("// not edit by hand: change build_anvil.py or gen_anvil.mts and rebuild. Anvil Rest, Scoria's walled arrival");
T.push("// outpost (D-planet-1), in the same site format as the other outposts (padOutposts.ts).");
T.push("");
T.push('import type { OutpostSite } from "./padOutposts.ts";');
T.push("");
T.push("export const SCORIA_OUTPOST: OutpostSite = {");
T.push('  body: "scoria",');
T.push(`  version: "${version}",`);
T.push("  prefabs: [");
for (const p of prefabs) T.push(`    { name: "${p.name}", cls: "${p.cls}", tris: [${p.tris.join(", ")}], height: ${p.height}, radius: ${p.radius}, solids: [${p.solids.map((s) => `[${s.join(", ")}]`).join(", ")}] },`);
T.push("  ],");
T.push("  layout: [");
layout.forEach((it, i) => T.push(`    [${it.join(", ")}], // ${notes[i]}`));
T.push("  ],");
T.push("  paths: [");
for (const p of paths) T.push(`    { width: ${p.width}, mat: "${p.mat}", pts: [${p.pts.map((q) => `[${q[0]}, ${q[1]}]`).join(", ")}] },`);
T.push("  ],");
T.push(`  wall: { radius: ${WALL}, gates: [${gates.join(", ")}] },`);
T.push(`  shop: { at: [${keeper[0]}, ${keeper[1]}], item: ${shopItem} },`);
T.push(`  pad: ${idx("s_pad")},`);
T.push(`  waystone: ${waystone},`);
T.push("};");
T.push("");
writeFileSync(S("content/scoriaOutpost.ts"), T.join("\n"));

// ---- client assets
const OUT = join(ROOT, "apps/client/public/assets-dev/outposts/scoria");
mkdirSync(OUT, { recursive: true });
copyFileSync(join(BUILD, "scoria.glb"), join(OUT, "scoria.glb"));
const files: Record<string, { name: string; bytes: number; sha256: string }> = {};
for (const [k, name] of [["glb", "scoria.glb"], ["color", "scoria_color.webp"], ["normal", "scoria_normal.webp"]] as const) {
  if (k !== "glb") copyFileSync(join(BUILD, name), join(OUT, name));
  const b = readFileSync(join(OUT, name));
  files[k] = { name, bytes: statSync(join(OUT, name)).size, sha256: createHash("sha256").update(b).digest("hex") };
}
const manifest = {
  version, body: "scoria", files, layerSize: info.layerSize, layers: info.layers, slots: info.slots,
  prefabs: prefabs.length, items: layout.length, trianglesLod0: layout.reduce((s, it) => s + prefabs[it[0]]!.tris[0], 0),
};
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log(`ANVIL version ${version}: ${prefabs.length} prefabs, ${layout.length} items, ${manifest.trianglesLod0} LOD0 triangles; shop keeper at ${keeper}`);
const hs = layout.map((it) => it[5]);
console.log(`bases ${Math.min(...hs).toFixed(2)}..${Math.max(...hs).toFixed(2)} m (pad ${padH.toFixed(2)})`);
