import { describe, expect, it } from "vitest";
import { BODIES, createTerrain, padDirs, type BodyId } from "@firstlight/shared";
import { MISSIONS } from "@firstlight/shared/content/missions";
import { wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import { hitMarker, MAP_ZOOM, markerShown, missionTargets, staticMarkers } from "./mapMarkers.ts";
import { mapView, metresPerPixel, project } from "./mapView.ts";

describe("map markers", () => {
  for (const body of Object.keys(BODIES) as BodyId[]) {
    it(`${body}: every marker is a unit direction with a name`, () => {
      const ms = staticMarkers(body, createTerrain(body));
      expect(new Set(ms.map((m) => m.id)).size).toBe(ms.length);
      for (const m of ms) {
        expect(Math.hypot(...m.dir)).toBeCloseTo(1, 6);
        expect(m.label.length).toBeGreaterThan(2);
      }
    });
  }

  it("Portus: four portals, the Exchange, the Hall and the town's landmarks; no pads", () => {
    const ms = staticMarkers("portus", createTerrain("portus"));
    expect(ms.filter((m) => m.kind === "portal").map((m) => m.to).sort()).toEqual(["arcadia", "hollowmere", "meridian", "scoria"]);
    expect(ms.some((m) => m.label === "Portus Exchange")).toBe(true);
    expect(ms.some((m) => m.label === "the Keep")).toBe(true);
    expect(ms.some((m) => m.kind === "pad")).toBe(false);
  });

  it("planets: every pad, the portal home (and Arcadia's moon portal), the guide and the boss lair", () => {
    const ms = staticMarkers("arcadia", createTerrain("arcadia"));
    expect(ms.filter((m) => m.kind === "pad")).toHaveLength(padDirs(BODIES.arcadia).length);
    expect(ms.filter((m) => m.kind === "portal").map((m) => m.to)).toEqual(["portus", "lumen"]);
    // Labelled by where each goes (sky review 4: both said "Portal to Portus").
    expect(ms.filter((m) => m.kind === "portal").map((m) => m.label)).toEqual(["Portal to Portus", "Portal to Lumen"]);
    expect(staticMarkers("lumen", createTerrain("lumen")).filter((m) => m.kind === "portal").map((m) => m.label)).toEqual(["Portal to Arcadia"]);
    expect(ms.find((m) => m.kind === "guide")?.label).toBe("Lark · missions");
    expect(ms.find((m) => m.kind === "lair")?.label).toContain("Tidewrath");
    expect(ms.some((m) => m.kind === "peak" || m.label === "Kestrel Peak")).toBe(true);
    expect(ms.some((m) => /waypoint/i.test(m.label))).toBe(false); // that word is the player's marker
  });

  it("points each active mission on this body at its target", () => {
    const active = MISSIONS.filter((m) => m.body === "arcadia" && m.id !== "A1").map((m) => ({ id: m.id }));
    const t = missionTargets("arcadia", [...active, { id: "A1", done: true }]);
    expect(t.length).toBeGreaterThanOrEqual(2);
    expect(t.some((m) => m.id === "A1")).toBe(false);
    expect(missionTargets("hollowmere", active)).toEqual([]);
  });

  it("L1 on Lumen is marked at the Quietfall Wreck (its hunt's site)", () => {
    const terrain = createTerrain("lumen");
    const wreck = wildSitePlacements(terrain).find((w) => w.site.id === "quietfall_wreck")!;
    const [t] = missionTargets("lumen", [{ id: "L1" }], terrain);
    expect(t?.id).toBe("L1");
    expect(Math.hypot(t!.dir[0] - wreck.dir[0], t!.dir[1] - wreck.dir[1], t!.dir[2] - wreck.dir[2])).toBeLessThan(1e-6);
  });
});

describe("what the map shows, hovers and clicks", () => {
  const body = "arcadia";
  const R = BODIES[body].radius;
  const ms = staticMarkers(body, createTerrain(body));
  const pad0 = ms.find((m) => m.kind === "pad" && m.pad === 0)!;
  const guide = ms.find((m) => m.kind === "guide")!;
  const portal = ms.find((m) => m.kind === "portal")!;
  const lair = ms.find((m) => m.kind === "lair")!;
  const everything = () => true, nothing = () => false;
  /** The map centred on `m` at `mpp` metres per pixel, and a hit test at a marker's place on it. */
  const at = (centre: (typeof ms)[number], mpp: number) => {
    const v = mapView(centre.dir, 0, R / mpp, 1040, 700);
    expect(metresPerPixel(v, R)).toBeCloseTo(mpp, 6);
    return (target: (typeof ms)[number], seen: (d: readonly number[]) => boolean, dx = 0) => {
      const s = project(v, target.dir);
      return hitMarker(ms, (k) => project(v, k.dir), s.x + dx, s.y, (k) => markerShown(k, mpp, false, seen));
    };
  };

  it("hides the outpost's people and its portal by zoom, on a planet only", () => {
    expect(markerShown(guide, MAP_ZOOM.people, false, everything)).toBe(true);
    expect(markerShown(guide, MAP_ZOOM.people + 0.01, false, everything)).toBe(false);
    expect(markerShown({ kind: "shop", dir: guide.dir }, 2, false, everything)).toBe(false);
    expect(markerShown(portal, MAP_ZOOM.places, false, everything)).toBe(true);
    expect(markerShown(portal, MAP_ZOOM.places + 0.01, false, everything)).toBe(false);
    expect(markerShown(pad0, 50, false, nothing)).toBe(true); // pads always, fog or not
    // Portus shows everything at every zoom.
    expect(markerShown(guide, 9, true, everything)).toBe(true);
    expect(markerShown(portal, 9, true, everything)).toBe(true);
  });

  it("a hidden guide or portal can't take the click meant for the pad it stands by", () => {
    // Up close each is its own target.
    const close = at(pad0, 0.5);
    expect(close(guide, everything)).toBe(guide);
    expect(close(portal, everything)).toBe(portal);
    // On the whole globe they sit within a few pixels of the pad and are not drawn: the pad is hit
    // even with the pointer exactly on where the guide or the portal would be.
    const globe = at(pad0, 4);
    for (const hidden of [guide, portal]) {
      const v = mapView(pad0.dir, 0, R / 4, 1040, 700);
      expect(Math.hypot(project(v, hidden.dir).x - project(v, pad0.dir).x, project(v, hidden.dir).y - project(v, pad0.dir).y)).toBeLessThan(13);
      expect(globe(hidden, everything)).toBe(pad0);
    }
    // At mid zoom the portal is back and the people are not.
    const mid = at(pad0, 2);
    expect(markerShown(portal, 2, false, everything)).toBe(true);
    expect(mid(guide, everything)).not.toBe(guide);
  });

  it("a name under the fog can't be hovered or clicked until its ground is seen", () => {
    const near = at(lair, 0.5);
    expect(near(lair, nothing)).toBeNull();
    expect(near(lair, everything)).toBe(lair);
    // Seen ground is asked about by direction: only the lair's own ground lifts it.
    const onlyLair = (d: readonly number[]) => d === lair.dir;
    expect(near(lair, onlyLair)).toBe(lair);
    for (const m of ms.filter((k) => k.kind === "place" || k.kind === "peak" || k.kind === "lake")) {
      expect(markerShown(m, 0.5, false, nothing)).toBe(false);
      expect(markerShown(m, 0.5, false, everything)).toBe(true);
    }
    // Out of reach is a miss, and the far side of the globe is never hit.
    expect(near(lair, everything, 40)).not.toBe(lair);
    const back = mapView([-lair.dir[0], -lair.dir[1], -lair.dir[2]], 0, R / 4, 1040, 700);
    const s = project(back, lair.dir);
    expect(hitMarker([lair], (k) => project(back, k.dir), s.x, s.y, () => true)).toBeNull();
  });
});
