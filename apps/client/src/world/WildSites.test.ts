// The wild sites' meshes (WildSites.ts): what an instance builds per site (draped floors, LODs merged
// with them) is its own and goes with it on travel; the GLB's geometries are a shared cache and stay.

import { describe, expect, it, vi } from "vitest";
import * as THREE from "three/webgpu";
import { createTerrain } from "@firstlight/shared";
import { wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import type { ResolvedSettings } from "../render/quality.ts";
import { readFileSync } from "node:fs";
import { loadSiteGeometry, WildSites } from "./WildSites.ts";

const tri = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 4));
  return g;
};

describe("wild sites on travel", () => {
  it("dispose() frees the draped and merged geometry it made, never the shared GLB cache's", async () => {
    const terrain = createTerrain("arcadia");
    const places = wildSitePlacements(terrain);
    expect(places.length).toBeGreaterThan(0);
    // A stand-in for the planet's GLB: every prefab with its LOD1, its draped floor and its glow.
    const cache = new Map<string, THREE.BufferGeometry>();
    for (const p of places) for (const suffix of ["", "_lod1", "_floor", "_glow"]) cache.set(`${p.prefab.name}${suffix}`, tri());
    const shared = new Set(cache.values());
    const freed = new Set<THREE.BufferGeometry>();
    const spy = vi.spyOn(THREE.BufferGeometry.prototype, "dispose").mockImplementation(function (this: THREE.BufferGeometry) {
      freed.add(this);
    });
    try {
      const sites = new WildSites(terrain, { tier: "medium" } as ResolvedSettings, Promise.resolve(cache));
      await sites.ready;
      expect(sites.sites.length).toBe(places.length);
      const built = new Set<THREE.BufferGeometry>();
      for (const s of sites.sites) for (const m of [...s.lod, s.glow]) if (m && !shared.has(m.geometry)) built.add(m.geometry);
      expect(built.size).toBeGreaterThan(0); // the merged LODs (and draped glows) are new geometry
      sites.dispose();
      for (const g of built) expect(freed.has(g)).toBe(true);
      for (const g of shared) expect(freed.has(g)).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("site colours", () => {
  // D-polish-12: the lift for the lit surface is the material's (shaders.test.ts); the geometry keeps
  // the colours as built, so the baked lamplight and the glow read them unchanged, however often a
  // planet is entered and left.
  it("the loaded geometry carries the GLB's own colours, lit and glow, and a second visit gets the same cache", async () => {
    const file = new URL("../../public/assets-dev/sites/sites_hollowmere.glb", import.meta.url);
    const bytes = readFileSync(file);
    const fetched = vi.fn(async () => new Response(bytes));
    vi.stubGlobal("fetch", fetched);
    vi.stubGlobal("ProgressEvent", class {}); // three's FileLoader reports progress with one; Node has none
    try {
      const url = "http://sites.test/sites_hollowmere.glb";
      const geo = (await loadSiteGeometry("hollowmere", url))!;
      expect(geo).toBeTruthy();
      const names = [...geo.keys()];
      for (const suffix of ["h_crypt", "h_crypt_lod1", "h_crypt_floor", "h_crypt_glow"]) expect(names).toContain(suffix);
      // The Weeping Crypt's slate as built: albedo about 0.06 (lifted it would be over 0.13), and lamplight in the alpha.
      const snapshot = new Map<string, Float64Array>();
      for (const [name, g] of geo) {
        const c = g.getAttribute("color");
        expect(c, name).toBeTruthy();
        const v = new Float64Array(c.count * 4);
        for (let i = 0; i < c.count; i++) v.set([c.getX(i), c.getY(i), c.getZ(i), c.getW(i)], i * 4);
        snapshot.set(name, v);
      }
      const dark = (name: string) => {
        const v = snapshot.get(name)!;
        let n = 0;
        for (let i = 0; i < v.length; i += 4) if (Math.max(v[i]!, v[i + 1]!, v[i + 2]!) < 0.1) n++;
        return n / (v.length / 4);
      };
      expect(dark("h_crypt")).toBeGreaterThan(0.3);
      expect(dark("h_crypt_lod1")).toBeGreaterThan(0.3);
      // A visit builds its own meshes from the cache and leaves; the next visit finds the cache as it was.
      const terrain = createTerrain("hollowmere");
      const settings = { tier: "medium" } as ResolvedSettings;
      for (let visit = 0; visit < 2; visit++) {
        const sites = new WildSites(terrain, settings, loadSiteGeometry("hollowmere", url));
        await sites.ready;
        expect(sites.sites.length).toBeGreaterThan(0);
        sites.dispose();
      }
      expect(fetched).toHaveBeenCalledTimes(1);
      const again = (await loadSiteGeometry("hollowmere", url))!;
      expect(again).toBe(geo);
      for (const [name, g] of again) {
        const c = g.getAttribute("color"), v = snapshot.get(name)!;
        let same = c.count * 4 === v.length;
        for (let i = 0; same && i < c.count; i++) same = c.getX(i) === v[i * 4] && c.getY(i) === v[i * 4 + 1] && c.getZ(i) === v[i * 4 + 2] && c.getW(i) === v[i * 4 + 3];
        expect(same, name).toBe(true);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
