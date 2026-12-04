// World events (lane worlds, 2026-11-23): public happenings the server starts now and then somewhere
// on a body, for everyone there. Three kinds:
//   skyfall: a cache falls from the sky with a trail and lands near a wild site, guarded; when the
//            guards are down it opens and everyone who helped gets a share.
//   surge:   a ring near a wild site; the first player to step in starts its waves, which grow with
//            how many players stand inside; clearing every wave pays all inside the ring.
//   herd:    a woolback migration walks from one spot to another with Dusk Wolves stalking it; keep
//            enough of the herd alive to the end and everyone who helped gets a share.
// The scheduler and the rules are the server's (apps/server/src/world/worldEvents.ts); the client
// draws the banner, the trail, the ring, the compass and map markers from `worldEvent` messages.
// Numbers are in docs/content.md §3.10; the shares are priced by `pnpm balance` (tools/balance).
//
// Which body runs which kinds is the one table WORLD_EVENT_BODIES: a body missing from it (Portus,
// or a new body until someone adds its row) never has events.

import type { BodyId } from "../planet/bodies.ts";
import { xpToNext } from "./progression.ts";

export type WorldEventKind = "skyfall" | "surge" | "herd";
export const WORLD_EVENT_KINDS: readonly WorldEventKind[] = ["skyfall", "surge", "herd"];

export interface WorldEventFlavour {
  /** Shown on the banner, the marker and the feed: "Starcrate Fall". */
  name: string;
  /** One line under it. */
  blurb: string;
}

export interface WorldEventBody {
  kinds: readonly WorldEventKind[];
  /** Skyfall: the guards round the cache (NPC content ids); the first is the captain. */
  guards: readonly string[];
  /** Surge: the creatures its waves draw from, in order. */
  waves: readonly string[];
  /** Per-kind name and blurb on this body. */
  flavour: Partial<Record<WorldEventKind, WorldEventFlavour>>;
}

/** The switch per body: kinds, creatures and names. Bodies not listed have no events. */
export const WORLD_EVENT_BODIES: Partial<Record<BodyId, WorldEventBody>> = {
  arcadia: {
    kinds: ["skyfall", "surge", "herd"],
    guards: ["pixel_lancer", "hopbit", "sparkfly", "hopbit"],
    waves: ["hopbit", "sparkfly", "bomblet", "linewyrm"],
    flavour: {
      skyfall: { name: "Starcrate Fall", blurb: "A crate of old prizes is coming down, trailing sparks" },
      surge: { name: "Glitch Surge", blurb: "The ground flickers: something is spawning in waves" },
      herd: { name: "Woolback Migration", blurb: "A herd is crossing, and the Dusk Wolves are following" },
    },
  },
  hollowmere: {
    kinds: ["skyfall", "surge", "herd"],
    guards: ["bonewalker", "gnawer", "bone_archer", "gnawer"],
    waves: ["bonewalker", "gnawer", "bone_archer", "marsh_wisp"],
    flavour: {
      skyfall: { name: "Lantern Coffer", blurb: "A coffer wrapped in lantern-light is falling into the fen" },
      surge: { name: "Restless Night", blurb: "The dead are rising in rings: hold the ground" },
      herd: { name: "Woolback Migration", blurb: "A herd is crossing the fen, and the Dusk Wolves are following" },
    },
  },
  meridian: {
    kinds: ["skyfall", "surge", "herd"],
    guards: ["enforcer", "associate", "collector", "associate"],
    waves: ["associate", "collector", "auditor", "enforcer"],
    flavour: {
      skyfall: { name: "Freight Pod Drop", blurb: "An unmarked freight pod is coming down hot" },
      surge: { name: "Audit Sweep", blurb: "Oversight is sweeping a block: clear it out" },
      herd: { name: "Woolback Migration", blurb: "A herd is crossing the flats, and the Dusk Wolves are following" },
    },
  },
  lumen: {
    kinds: ["skyfall", "surge"],
    guards: ["glimmerhop", "dustmoth", "glimmerhop"],
    waves: ["glimmerhop", "dustmoth"],
    flavour: {
      skyfall: { name: "Moonfall Shard", blurb: "A shard of something bright is falling onto the moon" },
      surge: { name: "Dust Surge", blurb: "The regolith stirs: things are climbing out" },
    },
  },
  // Scoria (D-planet-1): round its three wild sites, on dry basalt (never in the lava: goodSpot). No
  // herd: no woolbacks or Dusk Wolves live there.
  scoria: {
    kinds: ["skyfall", "surge"],
    guards: ["glassback", "slagling", "kiln_hound", "slagling"],
    waves: ["slagling", "kiln_hound", "bellows_priest", "glassback"],
    flavour: {
      skyfall: { name: "Cinder Coffer", blurb: "A forge-coffer is coming down through the ash, trailing sparks" },
      surge: { name: "Slag Stir", blurb: "The cooled slag is waking in rings: hold the ground" },
    },
  },
};

/** The kinds a body runs (none on a body without a row). */
export function worldEventKinds(body: BodyId): readonly WorldEventKind[] {
  return WORLD_EVENT_BODIES[body]?.kinds ?? [];
}

export function worldEventFlavour(body: BodyId, kind: WorldEventKind): WorldEventFlavour {
  return WORLD_EVENT_BODIES[body]?.flavour[kind] ?? { name: kind, blurb: "" };
}

/**
 * Each player's share of a finished event, as a part of the XP from its level to the next (like a
 * site's discovery, content/wildSites.ts), rounded to 5, and coins per level. Priced against farming
 * by `pnpm balance` (bands.ts EVENT_RATE: 0.5–2× farming XP per minute over WORLD_EVENT_MINUTES).
 * Big next to a site's discovery because an event comes once every 4–8 minutes per world, at random.
 */
export const WORLD_EVENT_SHARE: Record<WorldEventKind, { xp: number; coinsPerLevel: number }> = {
  skyfall: { xp: 0.6, coinsPerLevel: 6 },
  surge: { xp: 0.7, coinsPerLevel: 7 },
  herd: { xp: 0.65, coinsPerLevel: 6 },
};

/** How long taking part usually takes (minutes: the walk there and the event), for the balance model. */
export const WORLD_EVENT_MINUTES: Record<WorldEventKind, number> = { skyfall: 3.5, surge: 4, herd: 4 };

export function worldEventXp(kind: WorldEventKind, level: number): number {
  return Math.round((WORLD_EVENT_SHARE[kind].xp * xpToNext(level)) / 5) * 5;
}

export function worldEventCoins(kind: WorldEventKind, level: number): number {
  return Math.round(WORLD_EVENT_SHARE[kind].coinsPerLevel * level);
}
