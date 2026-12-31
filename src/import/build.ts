/** Puts an interpretation into the same geometry model the editor uses, through its operations. */
import {
  addAnnotation,
  addDimension,
  addOpening,
  addWall,
  updateRoom,
} from '@/geometry/operations';
import { pointInPolygon } from '@/geometry/polygon';
import { dot, sub, unit } from '@/geometry/vector';
import { AppError } from '@/shared/errors/app-error';
import type { Floor, RoomType } from '@/shared/models/types';
import type { Interpretation } from './types';

export interface Doubt {
  id: string;
  confidence: number;
  reason: string;
}

export interface Built {
  floor: Floor;
  /** Items the person should look at, least certain first. */
  doubts: Doubt[];
  /** What couldn't be used, in plain sentences. */
  notes: string[];
}

export const DOUBT_BELOW = 0.6;

const roomTypes: [RegExp, RoomType][] = [
  [/bed/i, 'bedroom'],
  [/kitchen/i, 'kitchen'],
  [/bath|toilet|wc/i, 'bathroom'],
  [/living|lounge/i, 'living'],
  [/dining/i, 'dining'],
  [/study|office/i, 'study'],
  [/hall|passage|corridor|entry/i, 'hallway'],
];

const title = (text: string) =>
  text === text.toUpperCase() ? text.charAt(0) + text.slice(1).toLowerCase() : text;

export const noWalls = () =>
  new AppError(
    'validation',
    'No walls were found. Walls need to be drawn solid, or as two parallel lines. Check the scale, crop away notes and borders, or trace the walls yourself.',
  );

export function build(empty: Floor, found: Interpretation): Built {
  if (found.walls.length === 0) throw noWalls();
  if (found.walls.length > 400) {
    throw new AppError(
      'validation',
      'This picture is too busy to read as a floor plan. Use a clean drawing rather than a photo, and crop to the plan.',
    );
  }

  let floor = empty;
  const doubts: Doubt[] = [];
  const notes: string[] = [];
  let skipped = 0;
  const wallIds: (string | null)[] = [];

  for (const wall of found.walls) {
    const known = new Set(floor.walls.map((w) => w.id));
    try {
      floor = addWall(floor, wall.start, wall.end, {
        thickness: Math.min(1, Math.max(0.05, wall.thickness)),
      });
    } catch {
      skipped += 1;
      wallIds.push(null);
      continue;
    }
    const added = floor.walls.filter((w) => !known.has(w.id));
    wallIds.push(added[0]?.id ?? null);
    if (wall.confidence < DOUBT_BELOW) {
      added.forEach((w) =>
        doubts.push({ id: w.id, confidence: wall.confidence, reason: wall.reason }),
      );
    }
  }

  for (const opening of found.openings) {
    const wall = floor.walls.find((w) => w.id === wallIds[opening.wall]);
    if (!wall) continue;
    const u = unit(wall.start, wall.end);
    const ends = [opening.from, opening.to].map((p) => dot(u, sub(p, wall.start)));
    const offset = Math.min(...ends);
    const width = Math.abs((ends[1] as number) - (ends[0] as number));
    try {
      const patch =
        opening.kind === 'door'
          ? { width, style: opening.style, hinge: opening.hinge, swing: opening.swing }
          : { width };
      const result = addOpening(floor, opening.kind, wall.id, offset + width / 2, patch);
      floor = result.floor;
      if (opening.confidence < DOUBT_BELOW) {
        doubts.push({ id: result.id, confidence: opening.confidence, reason: opening.reason });
      }
    } catch {
      skipped += 1;
    }
  }

  for (const d of found.dimensions) {
    floor = addDimension(floor, d.start, d.end, 0);
    const measured = Math.hypot(d.end.x - d.start.x, d.end.y - d.start.y);
    // Out by a whole power of ten means the reader missed a decimal point, not a wrong scale.
    const lostPoint = [10, 100, 1000].some(
      (k) => Math.abs(d.read / k - measured) / measured < 0.03,
    );
    if (!lostPoint && Math.abs(measured - d.read) / d.read > 0.03) {
      notes.push(
        `A dimension on the drawing reads ${d.read.toFixed(2)} m but measures ${measured.toFixed(2)} m here. Check the scale.`,
      );
    }
  }

  const unplaced = [];
  for (const label of found.labels) {
    const room = floor.rooms.find((r) => pointInPolygon(label.at, r.polygon));
    if (!room) {
      unplaced.push(label);
      continue;
    }
    const name = title(label.text);
    const type = roomTypes.find(([pattern]) => pattern.test(name))?.[1] ?? 'other';
    floor = updateRoom(floor, room.id, { name, type });
  }
  unplaced.slice(0, 10).forEach((label) => {
    floor = addAnnotation(floor, label.at, title(label.text));
  });

  if (skipped) notes.push(`${skipped} detected item(s) overlapped others and were left out.`);
  if (floor.rooms.length === 0) {
    notes.push(
      'The walls don’t close into any room yet. Join the open ends before using this plan.',
    );
  }
  doubts.sort((a, b) => a.confidence - b.confidence);
  return { floor, doubts, notes };
}
