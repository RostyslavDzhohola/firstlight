import { describe, expect, it } from "vitest";
import * as THREE from "three/webgpu";
import { BODY_IDS, PROP_DEFS, PROP_KINDS, PROP_STYLES } from "@firstlight/shared";
import { scatterBytes, testScatterAssets, testVegetationAssets } from "./vegetationAsset.testutil.ts";
import { hasScatter, propModels, propVariant, scatterModels, vegetationModels, vegetationVariant } from "./vegetationModels.ts";
import { PropSystem } from "./props.ts";
import { scatterMaterial, validateScatter } from "./scatter.ts";

// Scoria's own scatter (D-planet-7): its four prop kinds draw the forge-world's models from
// scatter/scatter_scoria.glb, at the placements and colliders the shared props already give them.
describe("Scoria scatter", () => {
  it("maps every kind Scoria places, and no other body", () => {
    for (const rule of PROP_STYLES.scoria) expect(scatterModels("scoria", rule.kind), rule.kind).toBeTruthy();
    expect(hasScatter("scoria")).toBe(true);
    // Every other body keeps the vegetation pack, variant for variant.
    for (const body of BODY_IDS) if (body !== "scoria") {
      expect(hasScatter(body)).toBe(false);
      for (const kind of PROP_KINDS) {
        expect(propModels(body, kind)).toEqual(vegetationModels(body, kind));
        for (const yaw of [0.1, 1.3, 2.9]) expect(propVariant(body, kind, yaw)).toBe(vegetationVariant(body, kind, yaw));
      }
    }
  });

  it("ships a small meshopt GLB with no textures", () => {
    const bytes = scatterBytes("scoria");
    expect(bytes.length).toBeLessThanOrEqual(250_000);
    const doc = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
    expect(doc.extensionsRequired).toContain("EXT_meshopt_compression");
    expect(doc.images ?? []).toHaveLength(0);
  });

  it("holds both levels of every model, sized to the colliders it stands in for", async () => {
    const assets = await testScatterAssets("scoria");
    expect(() => validateScatter("scoria", assets)).not.toThrow();
    const box = new THREE.Box3();
    for (const rule of PROP_STYLES.scoria) for (const name of scatterModels("scoria", rule.kind)!) {
      const l0 = assets.get(`${name}_L0`)!, l1 = assets.get(`${name}_L1`)!;
      const t0 = l0.getAttribute("position").count, t1 = l1.getAttribute("position").count;
      expect(t1, name).toBeLessThan(t0);
      box.setFromBufferAttribute(l0.getAttribute("position") as THREE.BufferAttribute);
      const def = PROP_DEFS[rule.kind];
      // Base at the ground (a little sunk), height within the kind's, footprint near its collider
      // (a tree's dead limbs reach further than its trunk; only the trunk collides).
      expect(box.min.y, name).toBeLessThan(0.05);
      expect(box.max.y, name).toBeGreaterThan(def.height * 0.6);
      expect(box.max.y, name).toBeLessThan(def.height * 1.25);
      expect(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z), name).toBeLessThan(rule.kind === "deadtree" ? 3.2 : Math.max(def.radius * 3, 2.3));
    }
  });

  it("glows only where the paint is ember (cracks and seams), never on obsidian", async () => {
    const assets = await testScatterAssets("scoria");
    const glowing = (name: string) => {
      const c = assets.get(`${name}_L0`)!.getAttribute("color");
      let n = 0;
      for (let i = 0; i < c.count; i++) if (c.getW(i) > 0.5) { n++; expect(c.getX(i)).toBeGreaterThan(c.getZ(i) * 4); }
      return n;
    };
    for (const name of scatterModels("scoria", "deadtree")!) expect(glowing(name), name).toBeGreaterThan(0);
    for (const name of scatterModels("scoria", "spire")!) expect(glowing(name), name).toBe(0);
  });

  it("draws one instanced mesh per model and level on Scoria, with the scatter materials", async () => {
    const assets = await testVegetationAssets();
    const sys = new PropSystem("scoria", assets);
    await sys.ready;
    const meshes = sys.group.children as THREE.InstancedMesh[];
    const models = new Set(PROP_STYLES.scoria.flatMap((r) => scatterModels("scoria", r.kind)!));
    expect(meshes).toHaveLength(models.size * 2);
    for (const m of meshes) {
      const [, kind] = m.name.split(":") as [string, (typeof PROP_KINDS)[number]];
      expect(m.material).toBe(scatterMaterial(kind));
      expect(m.geometry.getAttribute("iCenter")).toBeTruthy();
    }
    // Each placed prop lands in its own variant's mesh, at the packed position and scale.
    const yaw = Math.fround(0.7);
    sys.addChunk("c", new Float32Array([PROP_KINDS.indexOf("spire"), 0, 900, 0, 1.2, yaw]), new THREE.Vector3(0, 900, 0), 3);
    sys.update(new THREE.Vector3(0, 905, 0), 1000);
    const hit = meshes.filter((m) => m.count > 0);
    expect(hit.map((m) => m.name)).toEqual([`prop:spire:${propVariant("scoria", "spire", yaw)}:L0`]);
    const s = new THREE.Vector3(), mtx = new THREE.Matrix4();
    hit[0]!.getMatrixAt(0, mtx);
    s.setFromMatrixScale(mtx);
    expect(s.x).toBeCloseTo(1.2, 5);
    sys.dispose();
  });
});
