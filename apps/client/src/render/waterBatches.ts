// Streamed liquid meshes. Each 2×2 tile owns at most four patches, and the draw range contains
// only indices from patches that pass the same horizon and frustum tests as the original meshes.
import * as THREE from "three/webgpu";
import type { WaterMeshData } from "../world/terrain.worker.ts";
import { mergeWaterPatches } from "./water.ts";

export interface WaterPatch {
  readonly data: WaterMeshData;
  readonly bounds: THREE.Sphere;
  readonly tile: WaterTile;
  horizonVisible: boolean;
}

interface WaterTile {
  readonly key: string;
  readonly patches: Set<WaterPatch>;
  mesh: THREE.Mesh | null;
  ranges: (Uint16Array | Uint32Array)[];
  mask: number;
}

export class WaterBatches {
  private readonly tiles = new Map<string, WaterTile>();
  private readonly dirty = new Set<WaterTile>();
  private readonly boundsScratch = new THREE.BufferGeometry();
  private readonly projection = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();

  constructor(private readonly group: THREE.Group, private material: THREE.Material) {}

  setMaterial(material: THREE.Material) {
    this.material = material;
    for (const { mesh } of this.tiles.values()) if (mesh) mesh.material = material;
  }

  add(face: number, cx: number, cy: number, data: WaterMeshData): WaterPatch {
    const key = `${face}:${cx >> 1}:${cy >> 1}`;
    let tile = this.tiles.get(key);
    if (!tile) {
      tile = { key, patches: new Set(), mesh: null, ranges: [], mask: -1 };
      this.tiles.set(key, tile);
    }
    // Same position-derived sphere as createWaterMesh, computed once when a worker result arrives.
    this.boundsScratch.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
    this.boundsScratch.computeBoundingSphere();
    const bounds = this.boundsScratch.boundingSphere!.clone();
    this.boundsScratch.deleteAttribute("position");
    const patch = { data, bounds, tile, horizonVisible: true };
    tile.patches.add(patch);
    this.dirty.add(tile);
    return patch;
  }

  remove(patch: WaterPatch) {
    patch.tile.patches.delete(patch);
    this.dirty.add(patch.tile);
  }

  private detach(tile: WaterTile) {
    if (!tile.mesh) return;
    this.group.remove(tile.mesh);
    tile.mesh.geometry.dispose();
    tile.mesh = null;
  }

  /** Rebuild only dirty tiles, after applying this frame's unloads. */
  rebuild() {
    for (const tile of this.dirty) {
      this.detach(tile);
      if (!tile.patches.size) {
        this.tiles.delete(tile.key);
        continue;
      }
      const patches = Array.from(tile.patches, (patch) => patch.data);
      const geometry = mergeWaterPatches(patches);
      if (!geometry) continue;
      const index = geometry.index!;
      const original = (index.array as Uint16Array | Uint32Array).slice();
      let offset = 0;
      tile.ranges = patches.map(({ indices }) => {
        const range = original.subarray(offset, offset + indices.length);
        offset += indices.length;
        return range;
      });
      index.setUsage(THREE.DynamicDrawUsage);
      tile.mask = (1 << patches.length) - 1; // the fresh buffer already holds every patch
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 2;
      mesh.name = `water:tile${tile.key}`;
      this.group.add(mesh);
      tile.mesh = mesh;
    }
    this.dirty.clear();
  }

  /** Run after three has updated the scene camera, before it builds the render list. */
  cull(camera: THREE.Camera) {
    if (!this.group.visible || !this.tiles.size) return;
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projection, camera.coordinateSystem, camera.reversedDepth);
    for (const tile of this.tiles.values()) {
      const mesh = tile.mesh;
      if (!mesh) continue;
      let mask = 0;
      let i = 0;
      for (const patch of tile.patches) {
        // Water and terrain are authored in world coordinates and the planet groups are at identity.
        if (patch.horizonVisible && this.frustum.intersectsSphere(patch.bounds)) mask |= 1 << i;
        i++;
      }
      mesh.visible = mask !== 0;
      if (mask === 0 || mask === tile.mask) continue;
      tile.mask = mask;
      const index = mesh.geometry.index!;
      // Read the current array: three promotes 16-bit indices to 32-bit on WebGPU's first upload.
      const target = index.array as Uint16Array | Uint32Array;
      let count = 0;
      for (let j = 0; j < tile.ranges.length; j++) {
        if (!(mask & (1 << j))) continue;
        const source = tile.ranges[j]!;
        target.set(source, count);
        count += source.length;
      }
      index.clearUpdateRanges();
      index.addUpdateRange(0, count);
      index.needsUpdate = true;
      mesh.geometry.setDrawRange(0, count);
    }
  }

  dispose() {
    for (const tile of this.tiles.values()) this.detach(tile);
    this.tiles.clear();
    this.dirty.clear();
  }
}
