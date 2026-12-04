// Pools of furnace light on the ground round a creature whose model asks for one (ModelDef.pool: the
// Kilnwright). The game has no dynamic lights (each one would change every lit shader), so the light is
// painted: an additive disc laid on the ground under the creature, brightest at its feet and fading to
// nothing at the rim, flickering a little. One instanced mesh for all of them: one draw while any is in
// view, none otherwise. It stays in the group hidden, so the loading screen's warm-up compiles it.

import * as THREE from "three/webgpu";
import { float, length, sin, smoothstep, time, uv, vec2 } from "three/tsl";

/** How many pools can show at once (one boss per lair; spare for co-op copies). */
const CAP = 4;
/** Lift off the ground (m), with a polygon offset, so the disc never fights the terrain. */
const LIFT = 0.12;

export class HeatPools {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor() {
    const geo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    mat.name = "npc:heatPool";
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    mat.polygonOffsetUnits = -4;
    const d = length(uv().sub(vec2(0.5)).mul(2));
    // Bright at the feet, a long soft falloff; a slow uneven flicker like a furnace mouth.
    const fall = smoothstep(1, 0, d).pow(1.5);
    const flicker = sin(time.mul(7.3)).mul(0.05).add(sin(time.mul(2.9)).mul(0.07)).add(0.88);
    mat.colorNode = fall.mul(flicker);
    mat.opacityNode = float(1);
    this.mesh = new THREE.InstancedMesh(geo, mat, CAP);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    this.mesh.name = "npc:heatPools";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  begin() {
    this.n = 0;
  }

  /** A pool under the feet at `pos` (planet space, on the ground), facing `up`. */
  push(pos: THREE.Vector3, up: THREE.Vector3, pool: { color: number; radius: number; intensity: number }, k = 1) {
    if (this.n >= CAP || k <= 0) return;
    this.q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, up);
    this.p.copy(pos).addScaledVector(up, LIFT);
    this.s.setScalar(pool.radius);
    this.m.compose(this.p, this.q, this.s);
    this.mesh.setMatrixAt(this.n, this.m);
    this.mesh.setColorAt(this.n, this.c.set(pool.color).multiplyScalar(pool.intensity * k));
    this.n++;
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n === 0) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
