/**
 * Decides what the strokes mean. Everything here is in metres, and nothing is a wall just
 * because it is a line: it must be drawn thick, or be one of a pair of faces a wall apart.
 */
import { add, cross, dot, lerp, scale, sub, unit } from '@/geometry/vector';
import type { Point } from '@/shared/models/types';
import { parseLength } from '@/shared/units';
import type { DetectedOpening, DetectedWall, Evidence, Interpretation, Segment } from './types';

const RULES = {
  /** A stroke at least this wide is a wall drawn solid. */
  solid: 0.06,
  thinnest: 0.06,
  thickest: 0.45,
  shortest: 0.25,
  opening: { min: 0.5, max: 3, unmarked: 1.5 },
  angle: (2.5 * Math.PI) / 180,
};

/** A segment described by its direction, its distance from the origin and its extent. */
interface Line {
  u: Point;
  offset: number;
  from: number;
  to: number;
  width: number;
}

const normal = (u: Point): Point => ({ x: -u.y, y: u.x });
const pointOn = (line: Pick<Line, 'u' | 'offset'>, t: number): Point =>
  add(scale(line.u, t), scale(normal(line.u), line.offset));
const lengthOf = (line: Line) => line.to - line.from;

function toLine({ a, b, width }: Segment): Line {
  let u = unit(a, b);
  if (u.x < -1e-6 || (Math.abs(u.x) <= 1e-6 && u.y < 0)) u = scale(u, -1);
  // Snap nearly square strokes so that slightly skewed scans still line up.
  if (Math.abs(u.y) < Math.sin(RULES.angle)) u = { x: 1, y: 0 };
  if (Math.abs(u.x) < Math.sin(RULES.angle)) u = { x: 0, y: 1 };
  const [from, to] = [dot(u, a), dot(u, b)].sort((x, y) => x - y) as [number, number];
  return { u, offset: dot(normal(u), lerp(a, b, 0.5)), from, to, width };
}

const parallel = (a: Line, b: Line) => Math.abs(cross(a.u, b.u)) < Math.sin(RULES.angle);
const overlap = (a: Line, b: Line) => Math.min(a.to, b.to) - Math.max(a.from, b.from);

/** Joins pieces of the same stroke. */
function merge(lines: Line[], gap: number): Line[] {
  const out: Line[] = [];
  for (const line of [...lines].sort((a, b) => lengthOf(b) - lengthOf(a))) {
    let current = { ...line };
    for (let i = out.length - 1; i >= 0; i--) {
      const other = out[i] as Line;
      const near = Math.max(0.025, Math.min(other.width, current.width) / 2);
      const alike = Math.abs(other.width - current.width) < 0.08;
      if (!parallel(other, current) || !alike) continue;
      if (Math.abs(other.offset - current.offset) > near || overlap(other, current) < -gap)
        continue;
      const [a, b] = [lengthOf(other), lengthOf(current)];
      current = {
        u: a >= b ? other.u : current.u,
        offset: (other.offset * a + current.offset * b) / (a + b || 1),
        from: Math.min(other.from, current.from),
        to: Math.max(other.to, current.to),
        width: Math.max(other.width, current.width),
      };
      out.splice(i, 1);
    }
    out.push(current);
  }
  return out;
}

interface Candidate extends Line {
  confidence: number;
  reason: string;
}

/** Pairs thin strokes that could be the two faces of a wall. */
function pairFaces(thin: Line[]): { walls: Candidate[]; unused: Line[] } {
  const free = [...thin].sort((a, b) => lengthOf(b) - lengthOf(a));
  const walls: Candidate[] = [];
  const unused: Line[] = [];
  while (free.length) {
    const face = free.shift() as Line;
    let best = -1;
    let shared = 0;
    free.forEach((other, i) => {
      const apart = Math.abs(other.offset - face.offset);
      if (!parallel(face, other) || apart < RULES.thinnest || apart > RULES.thickest) return;
      const both = overlap(face, other);
      if (both >= RULES.shortest && both >= lengthOf(other) * 0.6 && both > shared) {
        best = i;
        shared = both;
      }
    });
    if (best < 0) {
      unused.push(face);
      continue;
    }
    const other = free.splice(best, 1)[0] as Line;
    const even = shared / lengthOf(face);
    walls.push({
      u: face.u,
      offset: (face.offset + other.offset) / 2,
      from: Math.max(face.from, other.from),
      to: Math.min(face.to, other.to),
      width: Math.abs(other.offset - face.offset),
      confidence: even > 0.9 ? 0.8 : 0.55,
      reason: even > 0.9 ? 'Two matching lines' : 'Two lines of different lengths',
    });
    // A long face can belong to several walls; give what's left of it another chance.
    for (const [from, to] of [
      [face.from, other.from],
      [other.to, face.to],
    ] as const) {
      if (to - from >= RULES.shortest) free.push({ ...face, from, to });
    }
  }
  return { walls, unused };
}

/** Lines lying inside the wall band between two positions along it. */
function within(lines: Line[], wall: Line, from: number, to: number): Line[] {
  return lines.filter(
    (line) =>
      parallel(line, wall) &&
      Math.abs(line.offset - wall.offset) <= wall.width / 2 + 0.03 &&
      overlap(line, { ...wall, from, to }) >= (to - from) * 0.7 &&
      lengthOf(line) <= (to - from) * 1.3,
  );
}

/** The share of a quarter circle that is actually drawn. */
function arcCover(
  isInk: Evidence['isInk'],
  hinge: Point,
  toward: Point,
  side: Point,
  radius: number,
): number {
  const samples = [15, 25, 35, 45, 55, 65, 75];
  const hits = samples.filter((degrees) => {
    const r = (degrees * Math.PI) / 180;
    const p = add(hinge, scale(add(scale(toward, Math.cos(r)), scale(side, Math.sin(r))), radius));
    return isInk(p, 0.04);
  });
  return hits.length / samples.length;
}

function readDoor(isInk: Evidence['isInk'], line: Line, from: number, to: number) {
  const [a, b] = [pointOn(line, from), pointOn(line, to)];
  const n = normal(line.u);
  const back = scale(line.u, -1);
  const width = to - from;
  let best = {
    cover: 0,
    style: 'single' as 'single' | 'double',
    hinge: 'start' as 'start' | 'end',
    swing: 'inward' as 'inward' | 'outward',
  };
  for (const sign of [1, -1]) {
    const side = scale(n, sign);
    const swing = sign > 0 ? ('inward' as const) : ('outward' as const);
    for (const hinge of ['start', 'end'] as const) {
      const cover =
        hinge === 'start'
          ? arcCover(isInk, a, line.u, side, width)
          : arcCover(isInk, b, back, side, width);
      if (cover > best.cover) best = { cover, style: 'single', hinge, swing };
    }
    const pair = Math.min(
      arcCover(isInk, a, line.u, side, width / 2),
      arcCover(isInk, b, back, side, width / 2),
    );
    if (pair > best.cover) best = { cover: pair, style: 'double', hinge: 'start', swing };
  }
  return best;
}

interface Found {
  wall: Candidate;
  openings: Omit<DetectedOpening, 'wall'>[];
}

/** Walls in line with a gap between them are one wall with a door or window in it. */
function bridge(walls: Candidate[], thin: Line[], isInk: Evidence['isInk']): Found[] {
  const found: Found[] = [];
  const ordered = [...walls].sort((a, b) => a.from - b.from);
  for (const wall of ordered) {
    const host = found.find(
      ({ wall: other }) =>
        parallel(other, wall) &&
        Math.abs(other.offset - wall.offset) <= Math.max(other.width, wall.width) / 2 &&
        wall.from - other.to <= RULES.opening.max,
    );
    if (!host) {
      found.push({ wall: { ...wall }, openings: [] });
      continue;
    }
    const [from, to] = [host.wall.to, wall.from];
    const gap = to - from;
    let opening: Found['openings'][number] | null = null;
    if (gap >= RULES.opening.min) {
      const jambs = { from: pointOn(host.wall, from), to: pointOn(host.wall, to) };
      const door = readDoor(isInk, host.wall, from, to);
      const base = { ...jambs, style: door.style, hinge: door.hinge, swing: door.swing };
      if (door.cover >= 0.7) {
        const confidence = 0.5 + door.cover * 0.4;
        opening = { ...base, kind: 'door', confidence, reason: 'Door swing' };
      } else if (within(thin, host.wall, from, to).length) {
        opening = {
          ...base,
          kind: 'window',
          style: 'single',
          confidence: 0.8,
          reason: 'Lines across the gap',
        };
      } else if (gap <= RULES.opening.unmarked) {
        opening = {
          ...base,
          kind: 'door',
          style: 'single',
          confidence: 0.3,
          reason: 'A gap with no door or window symbol',
        };
      } else {
        found.push({ wall: { ...wall }, openings: [] });
        continue;
      }
    }
    const [a, b] = [lengthOf(host.wall), lengthOf(wall)];
    host.wall = {
      ...host.wall,
      to: Math.max(host.wall.to, wall.to),
      offset: (host.wall.offset * a + wall.offset * b) / (a + b),
      width: Math.max(host.wall.width, wall.width),
      confidence: Math.min(host.wall.confidence, wall.confidence),
    };
    if (opening) host.openings.push(opening);
  }
  // Windows that run unbroken inside a wall, as in two-line drawings.
  for (const item of found) {
    for (const line of thin) {
      const { wall } = item;
      const inside =
        parallel(line, wall) &&
        Math.abs(line.offset - wall.offset) <= wall.width * 0.3 &&
        line.from > wall.from + 0.05 &&
        line.to < wall.to - 0.05 &&
        lengthOf(line) >= RULES.opening.min &&
        lengthOf(line) <= RULES.opening.max;
      const taken = item.openings.some(
        (o) => overlap(line, { ...wall, from: dot(wall.u, o.from), to: dot(wall.u, o.to) }) > 0,
      );
      if (inside && !taken && wall.reason.startsWith('Two')) {
        item.openings.push({
          kind: 'window',
          from: pointOn(wall, line.from),
          to: pointOn(wall, line.to),
          style: 'single',
          hinge: 'start',
          swing: 'inward',
          confidence: 0.7,
          reason: 'A line inside the wall',
        });
      }
    }
  }
  return found;
}

/** Extends or trims wall ends so that walls which nearly meet do meet. */
function joinCorners(found: Found[]) {
  for (const item of found) {
    for (const end of ['from', 'to'] as const) {
      const wall = item.wall;
      let best: { t: number; move: number } | null = null;
      for (const { wall: other } of found) {
        const turn = cross(wall.u, other.u);
        if (other === wall || Math.abs(turn) < 0.2) continue;
        // Where this wall's line meets the other's.
        const t = cross(sub(pointOn(other, other.from), pointOn(wall, 0)), other.u) / turn;
        const along = dot(other.u, pointOn(wall, t));
        const reach = (wall.width + other.width) / 2 + 0.08;
        const move = Math.abs(t - wall[end]);
        const touches = along >= other.from - reach && along <= other.to + reach;
        if (move <= reach && touches && (!best || move < best.move)) best = { t, move };
      }
      if (best) item.wall = { ...item.wall, [end]: best.t };
    }
  }
}

function joined(item: Found, all: Found[]): boolean {
  const ends = [pointOn(item.wall, item.wall.from), pointOn(item.wall, item.wall.to)];
  return all.some(
    ({ wall: other }) =>
      other !== item.wall &&
      !parallel(other, item.wall) &&
      ends.some((p) => {
        const t = dot(other.u, p);
        return (
          Math.abs(dot(normal(other.u), p) - other.offset) < 0.05 &&
          t > other.from - 0.05 &&
          t < other.to + 0.05
        );
      }),
  );
}

const LENGTH = /^\d+([.,]\d+)?\s*(mm|cm|m)$|^\d+['′]\s*(\d+(\.\d+)?["″]?)?$|^\d{3,5}$/i;

export function interpret(evidence: Evidence): Interpretation {
  const lines = evidence.segments
    .filter((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) > Math.max(0.1, s.width * 1.2))
    .map(toLine);
  const solid = merge(
    lines.filter((l) => l.width >= RULES.solid && l.width <= RULES.thickest + 0.15),
    0.05,
  ).filter((l) => lengthOf(l) >= RULES.shortest);
  let thin = merge(
    lines.filter((l) => l.width < RULES.solid),
    0.05,
  );

  const solidWalls: Candidate[] = solid.map((l) => ({
    ...l,
    confidence: 0.9,
    reason: 'Drawn as a solid wall',
  }));
  // Fine lines lying across a gap in a solid wall belong to its window, not to a new wall.
  const acrossGaps = new Set(
    thin.filter((line) =>
      solid.some((a) => {
        if (!parallel(a, line) || Math.abs(line.offset - a.offset) > a.width / 2 + 0.03)
          return false;
        return (
          solid.some(
            (b) =>
              b !== a &&
              parallel(a, b) &&
              Math.abs(a.offset - b.offset) < a.width / 2 &&
              line.from >= a.to - 0.1 &&
              line.to <= b.from + 0.1,
          ) && lengthOf(line) <= RULES.opening.max
        );
      }),
    ),
  );
  const paired = pairFaces(thin.filter((l) => !acrossGaps.has(l) && lengthOf(l) >= RULES.shortest));
  thin = [...paired.unused, ...acrossGaps];

  // Bridge each family of parallel walls, then tidy the corners.
  const all = [...solidWalls, ...paired.walls];
  let found = bridge(all, thin, evidence.isInk);
  joinCorners(found);
  found = found.filter((item) => lengthOf(item.wall) >= RULES.shortest);

  const walls: DetectedWall[] = found.map((item) => {
    const alone = !joined(item, found);
    return {
      start: pointOn(item.wall, item.wall.from),
      end: pointOn(item.wall, item.wall.to),
      thickness: Math.round(item.wall.width * 100) / 100,
      confidence: alone ? Math.min(item.wall.confidence, 0.4) : item.wall.confidence,
      reason: alone ? 'Doesn’t connect to any other wall' : item.wall.reason,
    };
  });
  const openings = found.flatMap((item, wall) => item.openings.map((o) => ({ ...o, wall })));

  const dimensions: Interpretation['dimensions'] = [];
  const labels = [];
  for (const item of evidence.texts) {
    const text = item.text.trim();
    if (LENGTH.test(text)) {
      const plain = /^\d{3,5}$/.test(text) ? `${text} mm` : text.replace(',', '.');
      const read = parseLength(plain, /['′"″]/.test(text) ? 'imperial' : 'metric');
      const line = thin
        .filter((l) => lengthOf(l) >= 0.5)
        .map((l) => ({
          l,
          away: Math.abs(dot(normal(l.u), item.at) - l.offset),
          t: dot(l.u, item.at),
        }))
        .filter((c) => c.away < 0.5 && c.t > c.l.from && c.t < c.l.to)
        .sort((a, b) => a.away - b.away)[0];
      if (read && line) {
        dimensions.push({
          start: pointOn(line.l, line.l.from),
          end: pointOn(line.l, line.l.to),
          read,
          confidence: item.confidence,
        });
      }
    } else if (/^[A-Za-z][A-Za-z0-9 .&/'-]{2,30}$/.test(text) && item.confidence >= 0.6) {
      labels.push({ ...item, text });
    }
  }
  return { walls, openings, dimensions, labels };
}
