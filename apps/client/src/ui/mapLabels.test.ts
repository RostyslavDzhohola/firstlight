import { expect, it } from "vitest";
import { layoutMapLabels } from "./mapLabels.ts";

it("separates the Portus cluster, placing portals before shops and landmarks", () => {
  const labels = [
    { id: "plaza", x: 240, y: 240, width: 80, priority: 1 },
    { id: "exchange", x: 242, y: 243, width: 100, priority: 2 },
    { id: "arcadia", x: 238, y: 241, width: 90, priority: 3 },
    { id: "hollowmere", x: 243, y: 242, width: 110, priority: 3 },
    { id: "meridian", x: 241, y: 238, width: 95, priority: 3 },
  ];
  const placed = layoutMapLabels(labels, 480, 480);
  expect(placed.map((p) => p.id)).toEqual(["arcadia", "hollowmere", "meridian", "exchange", "plaza"]);
  for (const [i, a] of placed.entries()) for (const b of placed.slice(i + 1)) {
    expect(a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top).toBe(true);
  }
});

it("keeps rim labels inside the rectangular panel and away from their markers", () => {
  const placed = layoutMapLabels([
    { id: "flats", x: 24, y: 235, width: 125, priority: 1 },
    { id: "billboard", x: 30, y: 238, width: 130, priority: 1 },
    { id: "right", x: 459, y: 4, width: 120, priority: 2 },
    { id: "bottom", x: 456, y: 479, width: 120, priority: 2 },
  ], 480, 480);
  expect(placed).toHaveLength(4);
  for (const p of placed) {
    expect(p.left).toBeGreaterThanOrEqual(6);
    expect(p.top).toBeGreaterThanOrEqual(6);
    expect(p.left + p.width).toBeLessThanOrEqual(474);
    expect(p.top + p.height).toBeLessThanOrEqual(474);
    expect(p.x < p.left - 6 || p.x > p.left + p.width + 6 || p.y < p.top - 6 || p.y > p.top + p.height + 6).toBe(true);
  }
});

it("hides low-priority names when there is no room, independent of input order", () => {
  const labels = [
    { id: "landmark", x: 40, y: 40, width: 64, priority: 1 },
    { id: "portal", x: 40, y: 40, width: 64, priority: 3 },
  ];
  expect(layoutMapLabels(labels, 80, 60).map((p) => p.id)).toEqual(["portal"]);
  expect(layoutMapLabels([...labels].reverse(), 80, 60)).toEqual(layoutMapLabels(labels, 80, 60));
  expect(layoutMapLabels([{ ...labels[0]!, width: 100 }], 80, 40)).toEqual([]);
});

it("gives taller names their own height and stacks them without overlap", () => {
  const placed = layoutMapLabels([
    { id: "a", x: 200, y: 200, width: 90, height: 22, priority: 3 },
    { id: "b", x: 203, y: 202, width: 90, height: 22, priority: 2 },
    { id: "c", x: 198, y: 199, width: 90, height: 19, priority: 1 },
  ], 480, 480);
  expect(placed.map((p) => p.height)).toEqual([22, 22, 19]);
  for (const [i, a] of placed.entries()) for (const b of placed.slice(i + 1)) {
    expect(a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top).toBe(true);
  }
});

it("centres an area name on its point, or leaves it out: it never moves and never covers another name", () => {
  const region = { id: "region", x: 240, y: 240, width: 140, height: 20, priority: 0, area: true };
  const [alone] = layoutMapLabels([region], 480, 480, []);
  expect(alone).toMatchObject({ left: 170, top: 230, height: 20 });
  // A pad's plate was placed first (higher priority) where the region name would go: the region goes.
  const pad = { id: "pad", x: 240, y: 262, width: 80, height: 22, priority: 3 };
  expect(layoutMapLabels([region, pad], 480, 480, [{ x: 240, y: 262, radius: 8 }]).map((p) => p.id)).toEqual(["pad"]);
  // Half off the panel: out.
  expect(layoutMapLabels([{ ...region, x: 30 }], 480, 480, [])).toEqual([]);
  // Markers may sit under an area name (it is faint and wide).
  expect(layoutMapLabels([region], 480, 480, [{ x: 240, y: 240, radius: 8 }])).toHaveLength(1);
});

it("keeps names off the chart's furniture (the rose, the scale bar)", () => {
  const rose = { left: 400, top: 0, width: 80, height: 90 };
  const [p] = layoutMapLabels([{ id: "pad", x: 440, y: 60, width: 70, height: 22, priority: 3 }], 480, 480, [{ x: 440, y: 60, radius: 8 }], [rose]);
  expect(p).toBeDefined();
  expect(p!.left + p!.width <= rose.left - 4 || p!.top >= rose.top + rose.height + 4).toBe(true);
  expect(layoutMapLabels([{ id: "r", x: 440, y: 45, width: 60, height: 20, priority: 0, area: true }], 480, 480, [], [rose])).toEqual([]);
});

it("shows a grouped name once: on the first of its places, in rank order, that has room", () => {
  // Four patches of one region and three of another, as the map hands them over (rank = distance from the middle).
  const patch = (id: string, group: string, x: number, y: number, rank: number) => ({ id, group, rank, x, y, width: 120, height: 14, priority: 0, area: true });
  const labels = [
    patch("region:7", "region:ashwood", 700, 120, 320),
    patch("region:2", "region:ashwood", 410, 300, 15),
    patch("region:9", "region:ashwood", 120, 480, 330),
    patch("region:4", "region:ashwood", 640, 520, 300),
    patch("region:1", "region:glowcap", 420, 310, 25), // nearest the middle, but ashwood's name is there
    patch("region:5", "region:glowcap", 200, 200, 220),
    patch("region:8", "region:glowcap", 760, 400, 370),
    { id: "lake:fen", x: 300, y: 420, width: 90, height: 14, priority: 1, area: true }, // ungrouped names are untouched
  ];
  const placed = layoutMapLabels(labels, 800, 600, []);
  expect(placed.map((p) => p.id).sort()).toEqual(["lake:fen", "region:2", "region:5"]);
  expect(placed.filter((p) => p.group === "region:ashwood")).toHaveLength(1);
  expect(placed.filter((p) => p.group === "region:glowcap")).toHaveLength(1);
  // Nothing to fall back to: the name is left out rather than laid over another.
  expect(layoutMapLabels(labels.filter((l) => l.id !== "region:5" && l.id !== "region:8"), 800, 600, []).map((p) => p.id).sort()).toEqual(["lake:fen", "region:2"]);
});
