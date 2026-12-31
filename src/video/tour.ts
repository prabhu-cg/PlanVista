/**
 * The camera path for a walkthrough video: an opening shot from outside, then room to room
 * through the doorways, turning to look around each one. A pure function of the project, so
 * the path can be checked without rendering anything.
 */
import { footprint } from '@/geometry/furniture';
import { labelPoint, pointInPolygon } from '@/geometry/polygon';
import { openingSpan } from '@/geometry/hit';
import { add, lerp, scale, unit } from '@/geometry/vector';
import type { Floor, Point, Project, Room } from '@/shared/models/types';
import { EYE_HEIGHT } from '@/three-d/walk';
import { planBounds } from '@/export/plan-drawing';

export interface Frame {
  eye: [number, number, number];
  target: [number, number, number];
  floorId: string;
  /** The opening shot, seen from above the building. */
  outside: boolean;
  /** Set when the camera jumps here instead of walking. */
  cut: boolean;
}

export interface TourOptions {
  fps: number;
  /** Metres per second. */
  speed?: number;
  /** Seconds for the outside shot; 0 leaves it out. */
  opening?: number;
  /** Seconds to turn right round in a room. */
  look?: number;
}

interface Link {
  to: Room;
  /** Points to pass through, from this room to the other. */
  path: [Point, Point, Point];
}

const STAND_OFF = 0.45;

/** Somewhere open to stand: the middle of the room, moved aside from tall furniture. */
export function viewpoint(floor: Floor, room: Room): Point {
  const middle = labelPoint(room.polygon);
  const tall = floor.furniture
    .filter((f) => f.position.z < EYE_HEIGHT && f.position.z + f.size.height > 1.2)
    .map((f) =>
      footprint({
        ...f,
        size: { ...f.size, width: f.size.width + 0.4, depth: f.size.depth + 0.4 },
      }),
    );
  const clear = (p: Point) =>
    pointInPolygon(p, room.polygon) && !tall.some((shape) => pointInPolygon(p, shape));
  for (const reach of [0, 0.35, 0.7, 1.05, 1.4]) {
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const p = add(middle, { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach });
      if (clear(p)) return p;
    }
  }
  return middle;
}

/** What a visitor would look at: the middle of the things standing in the room. */
function subject(floor: Floor, room: Room): Point | null {
  const things = floor.furniture.filter(
    (f) => f.position.z < 1.5 && f.size.height > 0.3 && pointInPolygon(f.position, room.polygon),
  );
  if (!things.length) return null;
  // Larger pieces count for more.
  const weights = things.map((f) => f.size.width * f.size.depth);
  const total = weights.reduce((sum, w) => sum + w, 0);
  return things.reduce((at, f, i) => add(at, scale(f.position, (weights[i] as number) / total)), {
    x: 0,
    y: 0,
  });
}

/** Where to film the room from: stood well back from what is in it, with a clear way there. */
export function vantage(floor: Floor, room: Room): { at: Point; aim: Point } {
  const centre = viewpoint(floor, room);
  const aim = subject(floor, room);
  if (!aim) return { at: centre, aim: centre };
  const tall = floor.furniture
    .filter((f) => f.position.z < EYE_HEIGHT && f.position.z + f.size.height > 1.2)
    .map((f) => footprint(f));
  const open = (p: Point) =>
    pointInPolygon(p, room.polygon) && !tall.some((shape) => pointInPolygon(p, shape));
  const clearWay = (p: Point) => {
    for (let t = 0; t <= 1; t += 0.05) if (!open(lerp(centre, p, t))) return false;
    return true;
  };
  const from = (p: Point) => Math.hypot(p.x - aim.x, p.y - aim.y);
  const corners = room.polygon.map((corner) => {
    const reach = Math.hypot(corner.x - centre.x, corner.y - centre.y);
    // Half a metre in from the corner, towards the middle.
    return lerp(corner, centre, Math.min(1, 0.7 / (reach || 1)));
  });
  const at = corners.filter(clearWay).sort((a, b) => from(b) - from(a))[0];
  return { at: at && from(at) > from(centre) ? at : centre, aim };
}

/** Each door, as the two rooms (or the outside) it joins. */
function doorways(floor: Floor) {
  return floor.openings.flatMap((opening) => {
    if (opening.kind !== 'door') return [];
    const span = openingSpan(floor, opening.id);
    if (!span) return [];
    const u = unit(span.wall.start, span.wall.end);
    const n = { x: -u.y, y: u.x };
    const middle = lerp(span.a, span.b, 0.5);
    const out = span.wall.thickness / 2 + STAND_OFF;
    const sides = [add(middle, scale(n, out)), add(middle, scale(n, -out))] as const;
    const rooms = sides.map((p) => floor.rooms.find((r) => pointInPolygon(p, r.polygon)));
    return [{ middle, sides, rooms }];
  });
}

function linksOf(floor: Floor) {
  const links = new Map<string, Link[]>(floor.rooms.map((r) => [r.id, []]));
  for (const { middle, sides, rooms } of doorways(floor)) {
    const [a, b] = rooms;
    if (!a || !b || a === b) continue;
    links.get(a.id)?.push({ to: b, path: [sides[0], middle, sides[1]] });
    links.get(b.id)?.push({ to: a, path: [sides[1], middle, sides[0]] });
  }
  return links;
}

/** `aim` is what to pan across; without it the camera turns right round. */
type Step = { walk: Point[] } | { look: Point | null } | { jump: Point };

/** Depth first through the doors. The walk back is only made if there is more to see. */
function route(floor: Floor): Step[] {
  if (!floor.rooms.length) return [];
  const links = linksOf(floor);
  const seen = new Set<string>();
  const steps: Step[] = [];
  let way: Point[] = [];
  const flush = () => {
    if (way.length) steps.push({ walk: way });
    way = [];
  };
  const visit = (room: Room) => {
    seen.add(room.id);
    const centre = viewpoint(floor, room);
    way.push(centre);
    // Cupboards and short passages are walked through, not stopped in.
    if (room.area >= 3) {
      const { at, aim } = vantage(floor, room);
      way.push(at);
      flush();
      steps.push({ look: at === aim ? null : aim });
      way.push(centre);
    }
    for (const link of links.get(room.id) ?? []) {
      if (seen.has(link.to.id)) continue;
      way.push(centre, ...link.path);
      visit(link.to);
      way.push(...[...link.path].reverse(), centre);
    }
  };

  const entrance = doorways(floor).find((d) => d.rooms.filter(Boolean).length === 1);
  const inside = entrance?.rooms[0] ? 0 : 1;
  const starts = [...floor.rooms].sort((a, b) => b.area - a.area);
  const first = entrance?.rooms[inside] ?? (starts[0] as Room);
  if (entrance) {
    steps.push({ jump: entrance.sides[1 - inside] as Point });
    way.push(entrance.sides[1 - inside] as Point, entrance.middle, entrance.sides[inside] as Point);
  } else {
    steps.push({ jump: viewpoint(floor, first) });
  }
  visit(first);
  // Rooms with no door to them are still shown.
  for (const room of starts) {
    if (seen.has(room.id)) continue;
    flush();
    steps.push({ jump: viewpoint(floor, room) });
    visit(room);
  }
  // Nothing new is seen on the way back after the last room.
  const lastLook = steps.reduce((last, s, i) => ('look' in s ? i : last), -1);
  return lastLook < 0 ? [...steps, { walk: way }] : steps.slice(0, lastLook + 1);
}

/** Evenly spaced points along a path, with the corners rounded off a little. */
function resample(points: Point[], step: number): Point[] {
  const out: Point[] = [points[0] as Point];
  let carried = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1] as Point, points[i] as Point];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    for (let at = step - carried; at <= length; at += step) out.push(lerp(a, b, at / length));
    carried = length ? (carried + length) % step : carried;
  }
  out.push(points[points.length - 1] as Point);
  // A short moving average: too narrow to carry the path through a door jamb.
  const reach = Math.max(1, Math.round(0.15 / step));
  return out.map((p, i) => {
    const n = Math.min(reach, i, out.length - 1 - i);
    if (!n) return p;
    const near = out.slice(i - n, i + n + 1);
    return {
      x: near.reduce((sum, q) => sum + q.x, 0) / near.length,
      y: near.reduce((sum, q) => sum + q.y, 0) / near.length,
    };
  });
}

const turnToward = (from: number, to: number, limit: number) => {
  const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-limit, Math.min(limit, difference));
};

export function buildTour(project: Project, options: TourOptions): Frame[] {
  const { fps, speed = 1, opening = 5, look = 6 } = options;
  const floors = [...project.floors]
    .sort((a, b) => a.level - b.level)
    .filter((f) => f.rooms.length);
  const frames: Frame[] = [];
  const ground = floors[0];
  if (!ground) return frames;

  const { min, max } = planBounds(ground);
  const centre = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2 };
  const top = Math.max(...project.floors.map((f) => f.elevation + f.ceilingHeight));
  const radius = Math.max(6, Math.hypot(max.x - min.x, max.y - min.y));
  for (let i = 0; i < opening * fps; i++) {
    const angle = Math.PI / 4 + (i / (opening * fps)) * (Math.PI / 2);
    frames.push({
      eye: [
        centre.x + Math.sin(angle) * radius * 1.2,
        top + radius * 0.7,
        centre.y + Math.cos(angle) * radius * 1.2,
      ],
      target: [centre.x, top / 2, centre.y],
      floorId: ground.id,
      outside: true,
      cut: i === 0,
    });
  }

  for (const floor of floors) {
    const height = floor.elevation + EYE_HEIGHT;
    let at: Point = { x: 0, y: 0 };
    let yaw = 0;
    let cut = true;
    const push = (p: Point) => {
      at = p;
      frames.push({
        eye: [p.x, height, p.y],
        // Looking a touch down shows more floor and furniture.
        target: [p.x + Math.cos(yaw), height - 0.12, p.y + Math.sin(yaw)],
        floorId: floor.id,
        outside: false,
        cut,
      });
      cut = false;
    };
    const steps = route(floor);
    for (const [index, step] of steps.entries()) {
      if ('jump' in step) {
        at = step.jump;
        cut = true;
        const next = steps[index + 1];
        const toward = next && 'walk' in next ? (next.walk[1] ?? next.walk[0]) : undefined;
        if (toward) yaw = Math.atan2(toward.y - at.y, toward.x - at.x);
      } else if ('look' in step) {
        const turnTo = (angle: number, seconds: number) => {
          const start = yaw;
          const change = Math.atan2(Math.sin(angle - start), Math.cos(angle - start));
          const count = Math.max(1, Math.round(seconds * fps));
          for (let i = 1; i <= count; i++) {
            const t = i / count;
            // Eases in and out of the turn.
            yaw = start + change * t * t * (3 - 2 * t);
            push(at);
          }
        };
        if (step.look) {
          // Turn to one side of the room's contents, then pan slowly across them.
          const to = Math.atan2(step.look.y - at.y, step.look.x - at.x);
          const half = (40 * Math.PI) / 180;
          turnTo(to - half, 1.5);
          turnTo(to + half, look * 0.8);
        } else {
          const start = yaw;
          const count = Math.round(look * fps);
          for (let i = 1; i <= count; i++) {
            const t = i / count;
            yaw = start + (t - Math.sin(2 * Math.PI * t) / (2 * Math.PI)) * 2 * Math.PI;
            push(at);
          }
        }
      } else {
        const path = resample([at, ...step.walk], speed / fps);
        const ahead = Math.max(1, Math.round((0.9 / speed) * fps));
        for (const [i, p] of path.entries()) {
          const next = path[Math.min(path.length - 1, i + ahead)] as Point;
          if (Math.hypot(next.x - p.x, next.y - p.y) > 0.05) {
            yaw = turnToward(yaw, Math.atan2(next.y - p.y, next.x - p.x), (2.4 / fps) * speed);
          }
          push(p);
        }
      }
    }
  }
  return frames;
}
