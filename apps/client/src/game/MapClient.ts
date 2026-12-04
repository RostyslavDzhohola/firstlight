// Map lane client system (also offline): starts the body's map atlas bake on arrival, keeps the
// waypoint's light pillar in the world and clears the waypoint when you reach it, lifts the map's
// fog round you as you move (ui/mapFog.ts, D-map-6), and draws the HUD minimap. The map panel
// itself (M) lives with the quests client (ui/map.ts).

import { padDirs } from "@firstlight/shared";
import { wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import type { ClientSystem, ClientSystemFactory } from "./systems.ts";
import type { Game } from "./Game.ts";
import { mapAtlas } from "../ui/mapAtlas.ts";
import { mapFog } from "../ui/mapFog.ts";
import { Minimap } from "../ui/minimap.ts";
import { waypoints } from "../ui/waypoint.ts";
import { WaypointBeacon } from "../world/WaypointBeacon.ts";

/** The fog is looked at this often (ms), and lifted once you've moved this far (m) since the last time. */
const FOG_EVERY_MS = 400;
const FOG_STEP = 6;

class MapClient implements ClientSystem {
  readonly minimap: Minimap;
  private readonly beacon: WaypointBeacon;
  private readonly offs: (() => void)[] = [];
  private fogAt = 0;
  private fogFrom: [number, number, number] | null = null;
  private fogYou: unknown = null;
  private fogPlayer = "";

  constructor(private readonly game: Game) {
    const p = game.player.pos;
    const l = p.length() || 1;
    mapAtlas.bake(game.bodyId, [p.x / l, p.y / l, p.z / l]);
    this.beacon = new WaypointBeacon(game.ctx.scene, game.planet.terrain, game.planet.body.radius);
    this.beacon.set(waypoints.get(game.bodyId));
    this.offs.push(waypoints.onChange((body, dir) => {
      if (body === this.game.bodyId) this.beacon.set(dir);
    }));
    this.offs.push(mapFog.onChange((body, mask) => {
      if (body === this.game.bodyId) mapAtlas.fog(body, mask);
    }));
    this.minimap = new Minimap(game, game.hud.minimapSlot);
    // Stills and journeys: is the ground baked, and lift this body's fog.
    const win = window as unknown as { __fl?: unknown; __flMap?: unknown };
    if (win.__fl) win.__flMap = { ready: () => mapAtlas.baked === 6, revealAll: () => mapFog.revealAll(this.game.bodyId), share: () => mapFog.share(this.game.bodyId) };
  }

  /** Lift the fog round you, and round the pads and wild sites this character already knows. */
  private fog(now: number) {
    if (now - this.fogAt < FOG_EVERY_MS) return;
    this.fogAt = now;
    const g = this.game;
    const body = g.bodyId;
    const room = g.net.room;
    const players = (room?.state as { players?: Map<string, { userId: string }> } | undefined)?.players;
    const player = room ? (players?.get(room.sessionId)?.userId ?? "") : "local";
    if (!player) return; // our own player hasn't replicated yet
    if (player !== this.fogPlayer) {
      this.fogPlayer = player;
      mapFog.setPlayer(player);
      this.fogFrom = null;
      this.fogYou = null;
      const mask = mapFog.get(body);
      if (mask) mapAtlas.fog(body, mask);
    }
    const p = g.player.pos;
    const f = this.fogFrom;
    if (!f || Math.hypot(p.x - f[0], p.y - f[1], p.z - f[2]) >= FOG_STEP) {
      this.fogFrom = [p.x, p.y, p.z];
      mapFog.reveal(body, this.fogFrom);
    }
    const you = g.hud.you;
    if (you && you !== this.fogYou) {
      this.fogYou = you;
      const pads = padDirs(g.planet.body);
      for (const i of you.pads ?? []) if (pads[i]) mapFog.reveal(body, pads[i]!);
      const found = new Set(you.sites ?? []);
      if (found.size) for (const ws of wildSitePlacements(g.planet.terrain)) if (found.has(ws.site.id)) mapFog.reveal(body, ws.dir);
    }
  }

  update(_dt: number, now: number) {
    const g = this.game;
    const p = g.player.pos;
    if (waypoints.arrive(g.bodyId, [p.x, p.y, p.z], g.planet.body.radius)) g.hud.toast("Waypoint reached", "info");
    this.fog(now);
    this.beacon.update(g.ctx.camera.position);
    this.minimap.update();
  }

  dispose() {
    for (const off of this.offs) off();
    mapFog.flush();
    this.beacon.dispose();
    this.minimap.dispose();
  }
}

export const createMapClient: ClientSystemFactory = (game) => new MapClient(game);
createMapClient.offline = true;
