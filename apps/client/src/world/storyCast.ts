// How the writer's story cast looks (2026-11-23, lane story-build; docs/story/characters.json): each
// on the shared humanoid rig (AvatarView: palette, starter, look), wearing catalogue cosmetics, with
// one cheap prop of primitives that makes them readable at a glance (Bramwell's brass loupe and
// ledger, Maren's copper goggles, Rowan's mallet…). Their role is the label's second line.

import * as THREE from "three/webgpu";
import type { SocketName } from "../render/Avatars.ts";

export interface CastLook {
  /** AvatarView palette (0 Ivory, 1 Sand, 2 Midnight, 3 Moss, 4 Ember, 5 Dusk), starter, look. */
  palette: number;
  starter: number;
  look: number;
  /** Catalogue cosmetics worn (items.ts), as a CosmeticRig list. */
  wear: string;
  role: string;
  /** The prop and the socket it hangs from (one the cosmetics leave free). */
  prop: { socket: SocketName; build: () => THREE.Object3D };
}

type Mat = (color: number, opts?: { metal?: number; rough?: number; emissive?: number; opacity?: number }) => THREE.Material;

let mat: Mat = (color) => new THREE.MeshStandardNodeMaterial({ color });
/** QuestWorld hands over its shared material cache. */
export function useMaterials(m: Mat) {
  mat = m;
}

function part(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = true;
  return o;
}
const group = (...parts: THREE.Object3D[]) => {
  const g = new THREE.Group();
  g.add(...parts);
  return g;
};

const brass = () => mat(0xc9a46a, { metal: 0.7, rough: 0.35 });
const copper = () => mat(0xb8733d, { metal: 0.75, rough: 0.35 });
const wood = () => mat(0x6b4a32, { rough: 0.85 });

/** Two round lenses on a strap (worn up on the brow): goggles, or one loupe. */
function lenses(n: 1 | 2, rim: THREE.Material, glass: number) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0.03 : (i - 0.5) * 0.09;
    g.add(part(new THREE.TorusGeometry(0.035, 0.011, 6, 14), rim, x, 0.09, 0.02));
    g.add(part(new THREE.CircleGeometry(0.03, 14), mat(glass, { emissive: 0.25, opacity: 0.85 }), x, 0.09, 0.025));
  }
  return g;
}

export const CAST_LOOKS: Record<string, CastLook> = {
  // Portus
  bramwell_holt: {
    palette: 0, starter: 0, look: 0, wear: "", role: "Keeper of the Hall of Firsts",
    // A brass jeweller's loupe flipped up on the brow.
    prop: { socket: "face", build: () => lenses(1, brass(), 0xfff2c0) },
  },
  maren_kettle: {
    palette: 4, starter: 0, look: 0, wear: "", role: "Portal Glazier",
    // A pane of teal glass in her hand, copper-edged.
    prop: { socket: "hand_r", build: () => group(part(new THREE.BoxGeometry(0.34, 0.26, 0.015), mat(0x6fe0d0, { emissive: 0.35, opacity: 0.6 }), 0, 0.08, 0.05), part(new THREE.BoxGeometry(0.36, 0.02, 0.025), copper(), 0, 0.21, 0.05)) },
  },
  davy_calkin: {
    palette: 1, starter: 4, look: 0, wear: "woolly_beanie", role: "Harbour Bell-Runner",
    // A chalk-smudged canvas messenger bag at the hip.
    prop: { socket: "belt", build: () => group(part(new THREE.BoxGeometry(0.28, 0.22, 0.1), mat(0xd9c9a0, { rough: 0.95 }), 0.16, -0.05, 0.02), part(new THREE.BoxGeometry(0.29, 0.08, 0.11), mat(0xc8b48a, { rough: 0.95 }), 0.16, 0.05, 0.02)) },
  },
  // Arcadia
  rowan_bale: {
    palette: 3, starter: 2, look: 0, wear: "", role: "Fence-Mender",
    // A wooden mallet.
    prop: { socket: "hand_r", build: () => group(part(new THREE.CylinderGeometry(0.02, 0.025, 0.6, 6), wood(), 0, 0, 0), part(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 10), mat(0x8a6a43, { rough: 0.9 }), 0, 0.3, 0, 0, 0, Math.PI / 2)) },
  },
  pippa_fallow: {
    palette: 0, starter: 4, look: 0, wear: "", role: "Woolback Dyer and Kite-Tailor",
    // A diamond kite of marigold and indigo silk across her back.
    prop: { socket: "back", build: () => group(part(new THREE.PlaneGeometry(0.5, 0.5), mat(0xf2a93a, { rough: 0.8 }), 0, 0.05, -0.12, 0, Math.PI, Math.PI / 4), part(new THREE.PlaneGeometry(0.25, 0.25), mat(0x3b3fa8, { rough: 0.8 }), 0, 0.05, -0.125, 0, Math.PI, Math.PI / 4)) },
  },
  // Hollowmere
  maud_corbel: {
    palette: 5, starter: 0, look: 0, wear: "", role: "Bell-Tuner",
    // A bronze tuning fork.
    prop: { socket: "hand_r", build: () => group(part(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), brass(), 0, 0, 0), part(new THREE.BoxGeometry(0.012, 0.22, 0.012), brass(), -0.03, 0.18, 0), part(new THREE.BoxGeometry(0.012, 0.22, 0.012), brass(), 0.03, 0.18, 0), part(new THREE.BoxGeometry(0.072, 0.012, 0.012), brass(), 0, 0.08, 0)) },
  },
  gideon_rush: {
    palette: 1, starter: 1, look: 0, wear: "wide_straw_hat", role: "Retired Fen-Boatman",
    // A knotted ash punting-pole with a brass marsh-hook.
    prop: { socket: "hand_r", build: () => group(part(new THREE.CylinderGeometry(0.025, 0.03, 2.4, 6), mat(0x9a8566, { rough: 0.9 }), 0, 0.5, 0), part(new THREE.TorusGeometry(0.07, 0.012, 6, 12, Math.PI * 1.4), brass(), 0.05, 1.7, 0)) },
  },
  // Lumen
  tomas_kerr: {
    palette: 0, starter: 3, look: 1, wear: "", role: "Salvage Mechanic",
    // A heavy wrench.
    prop: { socket: "hand_r", build: () => group(part(new THREE.BoxGeometry(0.04, 0.42, 0.03), mat(0x8a8f98, { metal: 0.7, rough: 0.4 }), 0, 0.1, 0), part(new THREE.TorusGeometry(0.05, 0.018, 6, 10, Math.PI * 1.5), mat(0x8a8f98, { metal: 0.7, rough: 0.4 }), 0, 0.33, 0)) },
  },
  vera_halstead: {
    palette: 2, starter: 0, look: 0, wear: "", role: "Sky-Counter",
    // A folded brass quadrant.
    prop: { socket: "hand_r", build: () => group(part(new THREE.CircleGeometry(0.16, 12, 0, Math.PI / 2), brass(), 0, 0.02, 0.04, 0, 0, Math.PI / 4), part(new THREE.BoxGeometry(0.02, 0.18, 0.02), brass(), 0, 0.09, 0.04)) },
  },
  // Meridian
  nadia_pelham: {
    // A woman in a stripped slate Oversight jacket on the human Hexwick body (not Unit 7's armour, 2026-12-01).
    palette: 2, starter: 0, look: 0, wear: "", role: "Former Oversight Line-Auditor",
    // A steel clipboard.
    prop: { socket: "hand_l", build: () => group(part(new THREE.BoxGeometry(0.24, 0.32, 0.015), mat(0xb8bec8, { metal: 0.6, rough: 0.35 }), 0, 0.05, 0.05), part(new THREE.BoxGeometry(0.2, 0.25, 0.005), mat(0xf2efe6), 0, 0.03, 0.06)) },
  },
  // Scoria (2026-12-01): Orla Clinker (the guide) and Amos Tallow (the Cooling Rack) are the planet lane's.
  marta_braze: {
    palette: 4, starter: 4, look: 0, wear: "", role: "Foundry Scholar",
    // A leather tube of rubbing-paper slung across her back.
    prop: { socket: "back", build: () => group(part(new THREE.CylinderGeometry(0.07, 0.07, 0.75, 10), mat(0x6b4a32, { rough: 0.8 }), 0, 0.05, -0.14, 0, 0, Math.PI / 3), part(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10), brass(), -0.32, 0.24, -0.14, 0, 0, Math.PI / 3)) },
  },
  kester_shale: {
    palette: 5, starter: 4, look: 0, wear: "", role: "Obsidian Harvester",
    // A shard of black core-glass in his hand.
    prop: { socket: "hand_r", build: () => group(part(new THREE.OctahedronGeometry(0.13, 0), mat(0x14121a, { metal: 0.4, rough: 0.08 }), 0, 0.12, 0.03)) },
  },
  ruth_sinter: {
    palette: 0, starter: 1, look: 0, wear: "", role: "Heat-Watcher",
    // A brass pressure-whistle on its cord.
    prop: { socket: "belt", build: () => group(part(new THREE.CylinderGeometry(0.025, 0.03, 0.16, 8), brass(), 0.1, 0.08, 0.08, Math.PI / 2, 0, 0), part(new THREE.TorusGeometry(0.06, 0.006, 4, 12), mat(0x3a2c22), 0.1, 0.16, 0.04)) },
  },
  harlan_croft: {
    palette: 1, starter: 1, look: 0, wear: "", role: "Salt-Hauler",
    // Round twin-lens amber goggles pushed up on the brow.
    prop: { socket: "face", build: () => lenses(2, mat(0x5a4030, { rough: 0.8 }), 0xf2a93a) },
  },
};
