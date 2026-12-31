/** Upgrades stored projects. Version 1 measured in millimetres and had fewer fields. */
import type { Project } from './types';
import { defaultMaterials } from './factory';

const LENGTH_KEYS = new Set([
  'x',
  'y',
  'z',
  'thickness',
  'height',
  'elevation',
  'ceilingHeight',
  'offset',
  'sillHeight',
  'depth',
]);

function toMetres(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) return value.map((item) => toMetres(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toMetres(v, k)]));
  }
  return typeof value === 'number' && LENGTH_KEYS.has(key) ? value / 1000 : value;
}

interface V1Floor {
  id: string;
  walls: object[];
  rooms: object[];
  openings: { id: string; wallId: string; kind: string; width: number }[];
  furniture: { size: { width: number } }[];
}

export function migrateProject(record: unknown): unknown {
  const old = record as { schemaVersion?: number; floors?: V1Floor[]; materials?: unknown[] };
  if (old?.schemaVersion !== 1 || !Array.isArray(old.floors)) return record;
  // Pixel and material values are untouched: only floors and cameras hold plan lengths.
  const floors = old.floors.map((floor) => {
    const openings = floor.openings.map((o) => ({
      ...(toMetres(o) as object),
      width: o.width / 1000,
      ...(o.kind === 'door' ? { style: 'single' } : {}),
    }));
    return {
      ...(toMetres(floor) as object),
      openings,
      walls: floor.walls.map((wall) => ({
        ...(toMetres(wall) as { id: string }),
        floorId: floor.id,
        openingIds: floor.openings
          .filter((o) => o.wallId === (wall as { id: string }).id)
          .map((o) => o.id),
      })),
      rooms: floor.rooms.map((room) => ({
        ...(toMetres(room) as object),
        floorId: floor.id,
        area: 0,
      })),
      dimensions: [],
      annotations: [],
    };
  });
  return {
    ...(record as Project),
    schemaVersion: 2,
    units: 'metric',
    materials: old.materials?.length ? old.materials : defaultMaterials(),
    floors,
  };
}
