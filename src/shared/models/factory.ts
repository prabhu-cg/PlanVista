import type { Floor, Material, Project } from './types';

export const DEFAULT_CEILING_M = 2.7;
/** Structural depth added between storeys when stacking floors. */
export const SLAB_M = 0.25;

/** Starting finishes. Their colours are project data, not interface colours. */
export function defaultMaterials(): Material[] {
  const paint = (id: string, name: string, color: string): Material => ({
    id,
    name,
    category: 'paint',
    color,
    roughness: 0.9,
    metalness: 0,
  });
  return [
    paint('paint-white', 'White paint', '#f4f2ec'),
    paint('paint-warm-grey', 'Warm grey paint', '#cfc8bc'),
    paint('paint-sage', 'Sage paint', '#9aab95'),
  ];
}

export function floorName(level: number): string {
  return level === 0 ? 'Ground floor' : `Floor ${level}`;
}

export function createFloor(level: number, ceilingHeight = DEFAULT_CEILING_M): Floor {
  return {
    id: crypto.randomUUID(),
    name: floorName(level),
    level,
    elevation: level * (ceilingHeight + SLAB_M),
    ceilingHeight,
    walls: [],
    rooms: [],
    openings: [],
    furniture: [],
    dimensions: [],
    annotations: [],
  };
}

export function createProject(input: {
  name: string;
  floorCount?: number;
  ceilingHeight?: number;
}): Project {
  const { name, floorCount = 1, ceilingHeight = DEFAULT_CEILING_M } = input;
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    schemaVersion: 2,
    units: 'metric',
    name: name.trim(),
    createdAt: now,
    updatedAt: now,
    floors: Array.from({ length: floorCount }, (_, level) => createFloor(level, ceilingHeight)),
    materials: defaultMaterials(),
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
