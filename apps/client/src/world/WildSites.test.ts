// The wild sites' meshes (WildSites.ts): what an instance builds per site (draped floors, LODs merged
// with them) is its own and goes with it on travel; the GLB's geometries are a shared cache and stay.

import { describe, expect, it, vi } from "vitest";
import * as THREE from "three/webgpu";
import { createTerrain } from "@firstlight/shared";
import { wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import type { ResolvedSettings } from "../render/quality.ts";
import { WildSites } from "./WildSites.ts";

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
