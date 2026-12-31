/**
 * How walls connect. Walls are never split in the model: junctions are worked out here, so
 * a partition can meet a long wall half way while the wall keeps its identity and openings.
 */
import type { Point, Wall } from '@/shared/models/types';
import { signedArea } from './polygon';
import { EPS, projectOnSegment, same, segmentIntersection } from './vector';

/** Places along a wall where another wall touches or crosses it, by distance from start. */
export function junctions(wall: Wall, walls: Wall[]) {
  const length = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
  const found: { distance: number; point: Point; other: Wall }[] = [];
  for (const other of walls) {
    if (other.id === wall.id) continue;
    const points = [other.start, other.end].filter(
      (p) => projectOnSegment(p, wall.start, wall.end).distance <= EPS,
    );
    const crossing = segmentIntersection(wall.start, wall.end, other.start, other.end);
    if (crossing && !points.some((p) => same(p, crossing))) points.push(crossing);
    for (const point of points) {
      found.push({
        distance: projectOnSegment(point, wall.start, wall.end).t * length,
        point,
        other,
      });
    }
  }
  return found.sort((a, b) => a.distance - b.distance);
}

export interface Face {
  /** Centre-line outline, clockwise on screen. */
  points: Point[];
  /** `wallIds[i]` runs from `points[i]` to the next point. */
  wallIds: string[];
}

/** Finds every region enclosed by walls (the faces of the planar wall graph). */
export function findFaces(walls: Wall[]): Face[] {
  const nodes: Point[] = [];
  const nodeAt = (p: Point) => {
    const found = nodes.findIndex((n) => same(n, p));
    return found >= 0 ? found : nodes.push(p) - 1;
  };
  const links = new Map<number, Map<number, string>>();
  const link = (a: number, b: number, wallId: string) => {
    if (!links.has(a)) links.set(a, new Map());
    links.get(a)?.set(b, wallId);
  };
  for (const wall of walls) {
    const stops = [wall.start, ...junctions(wall, walls).map((j) => j.point), wall.end]
      .map((p) => ({ node: nodeAt(p), t: projectOnSegment(p, wall.start, wall.end).t }))
      .sort((a, b) => a.t - b.t);
    for (let i = 1; i < stops.length; i += 1) {
      const a = (stops[i - 1] as { node: number }).node;
      const b = (stops[i] as { node: number }).node;
      if (a !== b) {
        link(a, b, wall.id);
        link(b, a, wall.id);
      }
    }
  }

  // Stubs that lead nowhere don't bound a room.
  let trimmed = true;
  while (trimmed) {
    trimmed = false;
    for (const [node, next] of links) {
      if (next.size === 1) {
        for (const other of next.keys()) links.get(other)?.delete(node);
        links.delete(node);
        trimmed = true;
      }
    }
  }

  const angle = (a: number, b: number) => {
    const p = nodes[a] as Point;
    const q = nodes[b] as Point;
    return Math.atan2(q.y - p.y, q.x - p.x);
  };
  const turn = (value: number) => (value + Math.PI * 4) % (Math.PI * 2);
  const used = new Set<string>();
  const faces: Face[] = [];
  for (const [from, next] of links) {
    for (const to of next.keys()) {
      const face: Face = { points: [], wallIds: [] };
      let a = from;
      let b = to;
      while (!used.has(`${a}>${b}`)) {
        used.add(`${a}>${b}`);
        face.points.push(nodes[a] as Point);
        face.wallIds.push(links.get(a)?.get(b) as string);
        const back = angle(b, a);
        let best = a;
        let bestTurn = Infinity;
        for (const c of links.get(b)?.keys() ?? []) {
          // The first edge anticlockwise from the way we came keeps the face tight.
          const delta = turn(back - angle(b, c)) || Math.PI * 2;
          if (delta < bestTurn) {
            best = c;
            bestTurn = delta;
          }
        }
        [a, b] = [b, best];
      }
      // Positive area is an enclosed region; the negative one is the outside.
      if (face.points.length >= 3 && signedArea(face.points) > 1e-4) faces.push(face);
    }
  }
  return faces;
}
