import type { Floor, Project } from './types';

export const DEFAULT_CEILING_MM = 2700;
/** Structural depth added between storeys when stacking floors. */
const SLAB_MM = 250;

export function floorName(level: number): string {
  return level === 0 ? 'Ground floor' : `Floor ${level}`;
}

export function createFloor(level: number, ceilingHeight = DEFAULT_CEILING_MM): Floor {
  return {
    id: crypto.randomUUID(),
    name: floorName(level),
    level,
    elevation: level * (ceilingHeight + SLAB_MM),
    ceilingHeight,
    walls: [],
    rooms: [],
    openings: [],
    furniture: [],
  };
}

export function createProject(input: {
  name: string;
  floorCount?: number;
  ceilingHeight?: number;
}): Project {
  const { name, floorCount = 1, ceilingHeight = DEFAULT_CEILING_MM } = input;
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    schemaVersion: 1,
    name: name.trim(),
    createdAt: now,
    updatedAt: now,
    floors: Array.from({ length: floorCount }, (_, level) => createFloor(level, ceilingHeight)),
    materials: [],
    cameras: [],
    renderSettings: {
      quality: 'standard',
      width: 1920,
      height: 1080,
      timeOfDay: 12,
      shadows: true,
    },
  };
}
