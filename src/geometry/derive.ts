/** Recomputes everything that follows from the walls: rooms, areas and opening references. */
import type { Floor, Room, Wall } from '@/shared/models/types';
import { insetPolygon, labelPoint, pointInPolygon, signedArea } from './polygon';
import { findFaces } from './topology';

export function deriveFloor(floor: Floor): Floor {
  const walls: Wall[] = floor.walls.map((wall) => ({
    ...wall,
    floorId: floor.id,
    openingIds: floor.openings.filter((o) => o.wallId === wall.id).map((o) => o.id),
  }));
  const thickness = new Map(walls.map((w) => [w.id, w.thickness]));
  const faces = findFaces(walls).map((face) => {
    const polygon = insetPolygon(
      face.points,
      face.wallIds.map((id) => (thickness.get(id) ?? 0) / 2),
    );
    return { polygon, wallIds: [...new Set(face.wallIds)] };
  });

  // Carry names and settings over to the face that best matches each existing room.
  const scores = faces.flatMap((face, f) =>
    floor.rooms.map((room, r) => {
      const shared = room.wallIds.filter((id) => face.wallIds.includes(id)).length;
      const overlap = shared / new Set([...room.wallIds, ...face.wallIds]).size;
      const inside = pointInPolygon(labelPoint(room.polygon), face.polygon) ? 1 : 0;
      return { f, r, score: overlap + inside };
    }),
  );
  const match = new Map<number, Room>();
  const taken = new Set<number>();
  for (const { f, r, score } of scores.sort((a, b) => b.score - a.score)) {
    if (score < 0.5 || match.has(f) || taken.has(r)) continue;
    match.set(f, floor.rooms[r] as Room);
    taken.add(r);
  }

  const names = new Set([...match.values()].map((room) => room.name));
  let counter = 0;
  const nextName = () => {
    do counter += 1;
    while (names.has(`Room ${counter}`));
    names.add(`Room ${counter}`);
    return `Room ${counter}`;
  };
  const rooms: Room[] = faces.map((face, f) => {
    const previous = match.get(f);
    return {
      ...(previous ?? { id: crypto.randomUUID(), name: nextName(), type: 'other' }),
      floorId: floor.id,
      wallIds: face.wallIds,
      polygon: face.polygon,
      area: Math.max(0, signedArea(face.polygon)),
    };
  });
  return { ...floor, walls, rooms };
}
