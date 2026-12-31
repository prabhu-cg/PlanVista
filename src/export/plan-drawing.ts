/**
 * A floor as flat shapes in metres. The thumbnail, the PNG and JPEG images and the PDF report
 * all draw this one description, so they agree with each other and with the plan's dimensions.
 */
import { labelPoint } from '@/geometry/polygon';
import { findAsset } from '@/assets/catalogue';
import { footprint } from '@/geometry/furniture';
import { dimensionLine, openingSpan } from '@/geometry/hit';
import { roomLabelPoint } from '@/geometry/operations';
import { wallOutline } from '@/geometry/outline';
import { stairLayout } from '@/geometry/stairs';
import { add, scale, unit } from '@/geometry/vector';
import type { Floor, Point } from '@/shared/models/types';
import { formatArea, formatLength, type Units } from '@/shared/units';

/** Print colours: a drawing on white paper, whatever theme the app is in. */
export const ink = {
  paper: '#ffffff',
  room: '#f6efdc',
  wall: '#333230',
  line: '#333230',
  muted: '#8a867d',
  furniture: '#ffffff',
} as const;

export type Shape =
  | { kind: 'polygon'; points: Point[]; fill?: string; stroke?: string; dashed?: boolean }
  | { kind: 'line'; points: Point[]; stroke: string; dashed?: boolean }
  /** `size` is the letter height in metres, so text scales with the drawing. */
  | { kind: 'text'; at: Point; text: string; size: number; color: string; bold?: boolean };

export interface Box {
  min: Point;
  max: Point;
}

export function planBounds(floor: Floor): Box {
  const points = [
    ...floor.walls.flatMap((w) => wallOutline(w, floor.walls)),
    ...floor.furniture.flatMap(footprint),
    ...(floor.stairs ?? []).flatMap((s) => stairLayout(s, floor).treads.flatMap((t) => t.outline)),
    ...floor.annotations.map((a) => a.position),
    ...floor.dimensions.flatMap((d) => {
      const { a, b } = dimensionLine(d);
      return [a, b];
    }),
  ];
  if (!points.length) return { min: { x: 0, y: 0 }, max: { x: 1, y: 1 } };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    min: { x: Math.min(...xs), y: Math.min(...ys) },
    max: { x: Math.max(...xs), y: Math.max(...ys) },
  };
}

/** Within a label's reach of a shape's bounding box. */
function near(p: Point, shape: Point[], reach = 0.6) {
  const xs = shape.map((q) => q.x);
  const ys = shape.map((q) => q.y);
  return (
    p.x > Math.min(...xs) - reach &&
    p.x < Math.max(...xs) + reach &&
    p.y > Math.min(...ys) - reach &&
    p.y < Math.max(...ys) + reach
  );
}

/** Outside width and depth of a floor's walls, in metres. */
export function overallSize(floor: Floor): { width: number; depth: number } | null {
  if (!floor.walls.length) return null;
  const { min, max } = planBounds({
    ...floor,
    furniture: [],
    stairs: [],
    annotations: [],
    dimensions: [],
  });
  return { width: max.x - min.x, depth: max.y - min.y };
}

function openingShapes(floor: Floor): Shape[] {
  return floor.openings.flatMap((opening): Shape[] => {
    const span = openingSpan(floor, opening.id);
    if (!span) return [];
    const u = unit(span.wall.start, span.wall.end);
    const n = { x: -u.y, y: u.x };
    const half = span.wall.thickness / 2;
    const { a, b } = span;
    const across = (p: Point, d: number) => add(p, scale(n, d));
    const shapes: Shape[] = [
      {
        kind: 'polygon',
        points: [across(a, half), across(b, half), across(b, -half), across(a, -half)],
        fill: ink.paper,
        stroke: ink.line,
      },
    ];
    const line = (points: Point[], dashed = false) =>
      shapes.push({ kind: 'line', points, stroke: ink.line, dashed });
    if (opening.kind === 'window') line([a, b]);
    else if (opening.style === 'sliding') {
      const mid = scale(add(a, b), 0.5);
      line([across(a, 0.03), across(mid, 0.03)]);
      line([across(mid, -0.03), across(b, -0.03)]);
    } else {
      const side = opening.swing === 'inward' ? 1 : -1;
      const leaves =
        opening.style === 'double'
          ? [
              { hinge: a, toward: u, width: opening.width / 2 },
              { hinge: b, toward: scale(u, -1), width: opening.width / 2 },
            ]
          : opening.hinge === 'start'
            ? [{ hinge: a, toward: u, width: opening.width }]
            : [{ hinge: b, toward: scale(u, -1), width: opening.width }];
      for (const leaf of leaves) {
        const root = across(leaf.hinge, half * side);
        const arc = Array.from({ length: 13 }, (_, i) => {
          const t = (i / 12) * (Math.PI / 2);
          return add(
            root,
            add(
              scale(leaf.toward, Math.cos(t) * leaf.width),
              scale(n, Math.sin(t) * leaf.width * side),
            ),
          );
        });
        line([root, arc[arc.length - 1] as Point]);
        line(arc, true);
      }
    }
    return shapes;
  });
}

export function planShapes(floor: Floor, units: Units, { labels = true } = {}): Shape[] {
  const shapes: Shape[] = floor.rooms.map((room) => ({
    kind: 'polygon',
    points: room.polygon,
    fill: ink.room,
  }));
  const furniture = [...floor.furniture].sort(
    (a, b) => a.position.z + a.size.height - (b.position.z + b.size.height),
  );
  for (const item of furniture) {
    const points = footprint(item);
    const overhead = findAsset(item.catalogueKey)?.mount === 'ceiling';
    // A ceiling light over a room's middle would run through the room's name.
    if (labels && overhead && floor.rooms.some((r) => near(labelPoint(r.polygon), points))) {
      continue;
    }
    shapes.push({
      kind: 'polygon',
      points,
      stroke: ink.muted,
      fill: overhead || item.size.height < 0.03 ? undefined : ink.furniture,
      dashed: overhead,
    });
  }
  for (const stair of floor.stairs ?? []) {
    const layout = stairLayout(stair, floor);
    for (const tread of layout.treads) {
      shapes.push({ kind: 'polygon', points: tread.outline, stroke: ink.muted });
    }
    shapes.push({ kind: 'line', points: layout.path, stroke: ink.line });
  }
  for (const wall of floor.walls) {
    shapes.push({ kind: 'polygon', points: wallOutline(wall, floor.walls), fill: ink.wall });
  }
  shapes.push(...openingShapes(floor));
  if (!labels) return shapes;

  for (const d of floor.dimensions) {
    const { a, b } = dimensionLine(d);
    shapes.push(
      { kind: 'line', points: [d.start, a, b, d.end], stroke: ink.muted },
      {
        kind: 'text',
        at: scale(add(a, b), 0.5),
        text: formatLength(Math.hypot(d.end.x - d.start.x, d.end.y - d.start.y), units),
        size: 0.18,
        color: ink.line,
      },
    );
  }
  for (const room of floor.rooms) {
    const at = roomLabelPoint(room);
    shapes.push(
      { kind: 'text', at, text: room.name, size: 0.2, color: ink.line, bold: true },
      {
        kind: 'text',
        at: { x: at.x, y: at.y + 0.28 },
        text: formatArea(room.area, units),
        size: 0.18,
        color: ink.line,
      },
    );
  }
  for (const note of floor.annotations) {
    shapes.push({ kind: 'text', at: note.position, text: note.text, size: 0.2, color: ink.line });
  }
  const size = overallSize(floor);
  if (size) {
    const { min, max } = planBounds(floor);
    const [y, x] = [max.y + 0.5, max.x + 0.5];
    shapes.push(
      {
        kind: 'line',
        points: [
          { x: min.x, y },
          { x: max.x, y },
        ],
        stroke: ink.muted,
      },
      {
        kind: 'line',
        points: [
          { x, y: min.y },
          { x, y: max.y },
        ],
        stroke: ink.muted,
      },
      {
        kind: 'text',
        at: { x: (min.x + max.x) / 2, y: y + 0.25 },
        text: `Overall width ${formatLength(max.x - min.x, units)}`,
        size: 0.2,
        color: ink.line,
      },
      {
        kind: 'text',
        at: { x: x + 0.1, y: (min.y + max.y) / 2 },
        text: formatLength(max.y - min.y, units),
        size: 0.2,
        color: ink.line,
      },
    );
  }
  return shapes;
}

/** The area a drawing of `shapes` needs, allowing for the width of text. */
export function shapeBounds(shapes: Shape[]): Box {
  const points = shapes.flatMap((s) =>
    s.kind === 'text'
      ? [
          { x: s.at.x - s.text.length * s.size * 0.3, y: s.at.y - s.size },
          { x: s.at.x + s.text.length * s.size * 0.3, y: s.at.y + s.size },
        ]
      : s.points,
  );
  if (!points.length) return { min: { x: 0, y: 0 }, max: { x: 1, y: 1 } };
  return {
    min: { x: Math.min(...points.map((p) => p.x)), y: Math.min(...points.map((p) => p.y)) },
    max: { x: Math.max(...points.map((p) => p.x)), y: Math.max(...points.map((p) => p.y)) },
  };
}
