// Lava burns (Scoria, D-planet-1): server-authoritative. Every LAVA.tickMs, whoever stands in lava
// on a lava body takes a share of their max HP (more when swimming in it), and the PF.BURNING flag
// tells their client to warn them; a death in it is "killed by the lava". Creatures burn too, except
// the Kilnborn (and the Hearth's boss), who are made of the stuff. Safe zones protect as ever
// (dealDamage's rules), and the pads and Anvil Rest stand on dry ground (terrain.ts DRY_PAD_*).

import { lavaAt, lavaImmune, LAVA } from "@firstlight/shared/planet/lava";
import { NPC_DEFS } from "@firstlight/shared/content/npcs";
import { PF } from "@firstlight/shared/net/schema";
import { dealDamage } from "./combat.ts";
import type { BodyRoom } from "./BodyRoom.ts";
import type { RoomSystem } from "./systems.ts";

export function createLavaSystem(room: BodyRoom): RoomSystem | null {
  const body = room.bodyDef;
  if (!body.lava) return null;
  const R = body.radius;
  let next = 0;
  /** Feet (at radius `len`) on the ground there, or under the lava's surface (swimming in it). */
  const inIt = (len: number, ground: number, hover: number) =>
    len - (R + ground) <= LAVA.footClearance + hover || (ground < body.waterLevel && len - R < body.waterLevel + LAVA.footClearance + hover);
  return {
    tick(_dtMs, now) {
      if (now < next) return;
      next = now + LAVA.tickMs;
      const share = LAVA.tickMs / 1000;
      // Connected players and lingering bodies alike (host.players(), the set NPCs can hurt): a body
      // left behind after an unsafe logout burns like anyone else.
      for (const a of room.host.players()) {
        const p = a.state;
        const len = Math.hypot(p.x, p.y, p.z);
        const ground = room.terrain.groundHeightAt(p.x, p.y, p.z);
        const burning = !a.dead && inIt(len, ground, 0) && lavaAt(body, p.x, p.y, p.z, ground);
        p.flags = burning ? p.flags | PF.BURNING : p.flags & ~PF.BURNING;
        if (!burning) continue;
        const rate = p.flags & PF.SWIMMING ? LAVA.deepPerSecond : LAVA.wadePerSecond;
        a.worldHurt = { cause: LAVA.killerName, at: now };
        dealDamage(room.host, null, a, p.maxHp * rate * share, false);
      }
      for (const n of room.npcActors.values()) {
        const def = NPC_DEFS[n.state.kind];
        if (!def || lavaImmune(def) || n.state.hp <= 0) continue;
        const s = n.state;
        const ground = room.terrain.groundHeightAt(s.x, s.y, s.z);
        if (!inIt(Math.hypot(s.x, s.y, s.z), ground, def.hover ?? 0)) continue;
        if (!lavaAt(body, s.x, s.y, s.z, ground)) continue;
        dealDamage(room.host, null, n, s.maxHp * LAVA.creaturePerSecond * share, false);
      }
    },
  };
}
