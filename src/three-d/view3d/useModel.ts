import { useMemo } from 'react';
import type { Floor, Project } from '@/shared/models/types';
import { generateFloor, generateRoof, type Part } from '../generate';
import type { ViewMode } from './CameraRig';

/** Floors are immutable, so an unchanged floor's model can be reused. */
const cache = new WeakMap<Floor, { below?: Floor; cut?: number; parts: Part[] }>();

function floorParts(floor: Floor, below: Floor | undefined, cut: number | undefined): Part[] {
  const hit = cache.get(floor);
  if (hit && hit.below === below && hit.cut === cut) return hit.parts;
  const parts = generateFloor(floor, below, { cutHeight: cut });
  cache.set(floor, { below, cut, parts });
  return parts;
}

export function useModel(
  project: Project,
  floorId: string,
  { mode, allFloors, cutHeight }: { mode: ViewMode; allFloors: boolean; cutHeight: number },
) {
  return useMemo(() => {
    const ordered = [...project.floors].sort((a, b) => a.level - b.level);
    const current = ordered.find((f) => f.id === floorId) ?? (ordered[0] as Floor);
    const opened = mode === 'dollhouse' || mode === 'top' || mode === 'cutaway';
    // Opened-up views never have a floor sitting on top of the one being looked at.
    const floors = ordered.filter(
      (floor) => (allFloors || floor === current) && !(opened && floor.level > current.level),
    );
    const parts = floors.flatMap((floor) => {
      const i = ordered.indexOf(floor);
      const cut = mode === 'cutaway' && floor === current ? cutHeight : undefined;
      return floorParts(floor, ordered[i - 1], cut).filter((p) => !opened || p.kind !== 'ceiling');
    });
    const roof = !opened && allFloors ? generateRoof(project) : [];
    return { parts: [...parts, ...roof], current, floors, opened };
  }, [project, floorId, mode, allFloors, cutHeight]);
}

/** The sphere around what's shown, for framing the camera. */
export function boundsOf(parts: Part[]) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const part of parts) {
    part.positions.forEach((value, i) => {
      const axis = i % 3;
      min[axis] = Math.min(min[axis] as number, value);
      max[axis] = Math.max(max[axis] as number, value);
    });
  }
  if (!parts.length) return { centre: [0, 1, 0] as [number, number, number], radius: 6 };
  const centre = min.map((low, i) => (low + (max[i] as number)) / 2) as [number, number, number];
  const radius = Math.hypot(...min.map((low, i) => (max[i] as number) - low)) / 2;
  return { centre, radius: Math.max(2, radius) };
}
