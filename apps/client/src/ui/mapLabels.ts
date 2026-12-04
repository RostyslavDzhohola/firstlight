// Canvas-independent label placement. Markers stay at their projected positions; labels can stack
// above/below or flip sides. A crowded map drops lower-priority names rather than overwriting them.
// Labels carry their own height (the chart's type scale, D-map-5); an area name (a region, a lake)
// sits centred on its point or not at all; `keepOut` boxes (the rose, the scale bar) stay clear.
// Labels that share a `group` are one name with several places it could go (a region's patches):
// the first that fits, in `rank` order, is the only one shown.

export interface MapLabel {
  id: string;
  x: number;
  y: number;
  width: number;
  /** Box height in pixels (default 16: a 12 px name). */
  height?: number;
  /** Portals/pads = 3, shops/NPCs = 2, landmarks = 1, area names = 0. */
  priority: number;
  /** An area name: centred on (x, y), never moved, dropped when something is in the way. It may cover markers. */
  area?: boolean;
  /** At most one label of a group is placed: the lowest `rank` (default 0) that fits. */
  group?: string;
  rank?: number;
}

export interface PlacedMapLabel extends MapLabel {
  left: number;
  top: number;
  height: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const DEFAULT_HEIGHT = 16;

export function layoutMapLabels(
  labels: readonly MapLabel[], width: number, height: number,
  markers: readonly { x: number; y: number; radius: number }[] = labels.map((p) => ({ ...p, radius: 6 })),
  keepOut: readonly Box[] = [],
): PlacedMapLabel[] {
  const margin = 6, gap = 4;
  const placed: PlacedMapLabel[] = [];
  const groups = new Set<string>();
  const place = (label: MapLabel, left: number, top: number, lh: number) => {
    placed.push({ ...label, left, top, height: lh });
    if (label.group !== undefined) groups.add(label.group);
  };
  const hits = (left: number, top: number, w: number, h: number, boxes: readonly Box[], g: number) =>
    boxes.some((p) => left < p.left + p.width + g && left + w + g > p.left && top < p.top + p.height + g && top + h + g > p.top);
  for (const label of [...labels].sort((a, b) => b.priority - a.priority || (a.rank ?? 0) - (b.rank ?? 0) || a.id.localeCompare(b.id))) {
    if (label.group !== undefined && groups.has(label.group)) continue;
    const lh = label.height ?? DEFAULT_HEIGHT;
    if (label.width > width - margin * 2 || height < lh + margin * 2) continue;
    if (label.area) {
      const left = label.x - label.width / 2, top = label.y - lh / 2;
      if (left < margin || top < margin || left + label.width > width - margin || top + lh > height - margin) continue;
      if (hits(left, top, label.width, lh, placed, gap) || hits(left, top, label.width, lh, keepOut, gap)) continue;
      place(label, left, top, lh);
      continue;
    }
    // Beside its marker first (right, left, above), then stacked further out above and below, then the same to either side.
    const step = lh + 4;
    const side = label.width / 2 + 14;
    const above = label.y - lh - 10;
    const tries: [number, number][] = [[label.x + side, label.y - lh / 2], [label.x - side, label.y - lh / 2]];
    for (const center of [label.x, label.x + side - 2, label.x - side + 2]) for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) tries.push([center, above + k * step]);
    for (const [center, y] of tries) {
      const left = Math.max(margin, Math.min(width - margin - label.width, center - label.width / 2));
      const top = Math.max(margin, Math.min(height - margin - lh, y));
      if (markers.some((m) => m.x + m.radius >= left && m.x - m.radius <= left + label.width && m.y + m.radius >= top && m.y - m.radius <= top + lh)) continue;
      if (hits(left, top, label.width, lh, placed, gap) || hits(left, top, label.width, lh, keepOut, gap)) continue;
      place(label, left, top, lh);
      break;
    }
  }
  return placed;
}
