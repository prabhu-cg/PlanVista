import { describe, expect, it } from 'vitest';
import { applyTemplate, templates } from '@/floorplan/templates';
import { createFloor, createProject } from '@/shared/models/factory';
import { migrateProject } from '@/shared/models/migrate';
import { floorSchema, projectSchema } from '@/shared/models/schema';
import { formatArea, formatLength, parseLength } from '@/shared/units';
import { wallLength } from './measure';
import {
  addOpening,
  addRoom,
  addWall,
  copyItems,
  moveJoints,
  moveSelection,
  pasteItems,
  removeItems,
  resizeRoom,
  setWallLength,
  slideOpening,
  updateOpening,
  updateRoom,
  updateWall,
} from './operations';
import { isSimplePolygon } from './polygon';
import { snapPoint } from './snapping';
import { createGeometryStore } from './store';
import { validateFloor } from './validate';
import { segmentIntersection } from './vector';
import { toPlan, toScreen, zoomAt } from './view';

const at = (x: number, y: number) => ({ x, y });
// 4 x 3 m on wall centre lines with 0.15 m walls: 3.85 x 2.85 inside.
const room = () => addRoom(createFloor(0), at(0, 0), at(4, 3));
const wallAt = (floor: ReturnType<typeof room>, x: number, y: number) =>
  floor.walls.find(
    (w) =>
      Math.min(w.start.x, w.end.x) <= x + 1e-6 &&
      Math.max(w.start.x, w.end.x) >= x - 1e-6 &&
      Math.min(w.start.y, w.end.y) <= y + 1e-6 &&
      Math.max(w.start.y, w.end.y) >= y - 1e-6,
  )!;
const areas = (floor: ReturnType<typeof room>) =>
  floor.rooms.map((r) => Number(r.area.toFixed(4))).sort((a, b) => a - b);

describe('walls and rooms', () => {
  it('detects a closed boundary and measures its net area', () => {
    const floor = room();
    expect(floor.walls).toHaveLength(4);
    expect(areas(floor)).toEqual([10.9725]);
    expect(validateFloor(floor)).toEqual([]);
    expect(floorSchema.safeParse(floor).success).toBe(true);
  });

  it('closes a room drawn wall by wall, in either direction', () => {
    for (const corners of [
      [at(0, 0), at(4, 0), at(4, 3), at(0, 3)],
      [at(0, 0), at(0, 3), at(4, 3), at(4, 0)],
    ]) {
      let floor = createFloor(0);
      corners.forEach((c, i) => {
        floor = addWall(floor, c, corners[(i + 1) % 4]!);
      });
      expect(areas(floor)).toEqual([10.9725]);
    }
  });

  it('refuses zero-length and duplicate walls', () => {
    expect(() => addWall(createFloor(0), at(1, 1), at(1, 1))).toThrow(/at least/);
    expect(() => addWall(room(), at(1, 0), at(3, 0))).toThrow(/already a wall/);
  });

  it('splits a room with an internal wall that meets two walls part way', () => {
    let floor = updateRoom(room(), room().rooms[0]?.id ?? '', {});
    floor = updateRoom(floor, floor.rooms[0]!.id, { name: 'Lounge' });
    floor = addWall(floor, at(2.5, 0), at(2.5, 3));
    expect(floor.walls).toHaveLength(5);
    expect(floor.rooms).toHaveLength(2);
    expect(floor.rooms.map((r) => r.name).sort()).toEqual(['Lounge', 'Room 1']);
    expect(floor.rooms.find((r) => r.name === 'Lounge')!.area).toBeCloseTo(2.35 * 2.85, 4);
    expect(validateFloor(floor)).toEqual([]);
  });

  it('connects crossing walls into four rooms', () => {
    let floor = addRoom(createFloor(0), at(0, 0), at(4, 4));
    floor = addWall(floor, at(2, 0), at(2, 4));
    floor = addWall(floor, at(0, 2), at(4, 2));
    expect(floor.rooms).toHaveLength(4);
  });

  it('shares the wall between adjoining rooms', () => {
    const floor = addRoom(room(), at(4, 0), at(7, 3));
    expect(floor.walls).toHaveLength(7);
    expect(floor.rooms).toHaveLength(2);
  });

  it('measures an L-shaped room', () => {
    const points = [at(0, 0), at(4, 0), at(4, 2), at(2, 2), at(2, 4), at(0, 4)];
    let floor = createFloor(0);
    points.forEach((p, i) => {
      floor = addWall(floor, p, points[(i + 1) % points.length]!);
    });
    // Centre-line area 12 m², less half a wall all round (perimeter 16) plus the corners.
    expect(floor.rooms[0]!.area).toBeCloseTo(12 - 16 * 0.075 + 4 * 0.075 ** 2, 4);
    expect(isSimplePolygon(floor.rooms[0]!.polygon)).toBe(true);
  });

  it('ignores a stub wall and reports its open end', () => {
    const floor = addWall(room(), at(2, 0), at(2, 1.5));
    expect(floor.rooms).toHaveLength(1);
    expect(validateFloor(floor).map((i) => i.message)).toEqual(['A wall has an open end.']);
  });

  it('keeps room names while moving and resizing', () => {
    let floor = room();
    const id = floor.rooms[0]!.id;
    floor = updateRoom(floor, id, { name: 'Den', ceilingHeight: 3 });
    floor = moveSelection(floor, new Set([id]), at(5, 2));
    expect(floor.rooms[0]).toMatchObject({ id, name: 'Den', ceilingHeight: 3 });
    floor = resizeRoom(floor, id, 5, 4);
    expect(floor.rooms[0]!.area).toBeCloseTo(20, 4);
    expect(floor.rooms[0]).toMatchObject({ id, name: 'Den' });
  });

  it('keeps partitions attached when the wall they meet is dragged', () => {
    let floor = addWall(room(), at(2, 0), at(2, 3));
    floor = moveSelection(floor, new Set([wallAt(floor, 1, 3).id]), at(0, 1));
    expect(floor.rooms).toHaveLength(2);
    expect(wallAt(floor, 2, 2).end.y).toBe(4);
    expect(validateFloor(floor)).toEqual([]);
  });

  it('drags a shared corner so both walls follow', () => {
    const floor = moveJoints(room(), [{ from: at(4, 3), to: at(5, 4) }]);
    expect(floor.walls.filter((w) => [w.start, w.end].some((p) => p.x === 5))).toHaveLength(2);
    expect(floor.rooms).toHaveLength(1);
  });

  it('sets an exact wall length and keeps the room rectangular', () => {
    const base = room();
    const longer = setWallLength(base, base.walls[0]!.id, 5);
    expect(longer.rooms[0]!.area).toBeCloseTo(4.85 * 2.85, 4);
    expect(validateFloor(longer)).toEqual([]);
  });

  it('recalculates area when thickness changes', () => {
    const base = room();
    const floor = updateWall(base, base.walls[0]!.id, { thickness: 0.35 });
    expect(floor.rooms[0]!.area).toBeCloseTo(3.85 * 2.75, 4);
  });
});

describe('doors and windows', () => {
  const withDoor = () => {
    const floor = room();
    return addOpening(floor, 'door', wallAt(floor, 2, 0).id, 2);
  };

  it('is hosted by a wall that lists it', () => {
    const { floor, id } = withDoor();
    const door = floor.openings[0]!;
    expect(door.offset).toBeCloseTo(1.55, 4);
    expect(floor.walls.find((w) => w.id === door.wallId)!.openingIds).toEqual([id]);
  });

  it('refuses overlaps, overruns, junctions and short walls', () => {
    const { floor, id } = withDoor();
    const wallId = floor.openings[0]!.wallId;
    expect(() => updateOpening(floor, id, { offset: 3.5 })).toThrow(/fit/);
    expect(() => updateOpening(floor, id, { width: 5 })).toThrow(/fit/);
    const second = addOpening(floor, 'window', wallId, 2);
    const [a, b] = second.floor.openings;
    expect(b!.offset >= a!.offset + a!.width || b!.offset + b!.width <= a!.offset).toBe(true);
    const short = addRoom(createFloor(0), at(0, 0), at(0.8, 0.8));
    expect(() => addOpening(short, 'door', short.walls[0]!.id, 0.4)).toThrow(/room for a door/);
    expect(() => addWall(floor, at(2, 0), at(2, 3))).toThrow(/impossible/);
  });

  it('stays on its wall as the wall moves, and follows a shortened wall', () => {
    const { floor, id } = withDoor();
    const moved = moveSelection(floor, new Set([floor.openings[0]!.wallId]), at(0, -1));
    expect(moved.openings[0]).toMatchObject({ id, wallId: floor.openings[0]!.wallId });
    const shorter = setWallLength(floor, floor.openings[0]!.wallId, 2);
    expect(shorter.openings[0]!.offset).toBeCloseTo(2 - 0.075 - 0.9, 4);
    expect(() => setWallLength(floor, floor.openings[0]!.wallId, 0.5)).toThrow(/too short/);
  });

  it('slides along and between walls', () => {
    const { floor, id } = withDoor();
    const moved = slideOpening(floor, id, at(4, 1.5));
    expect(moved.openings[0]!.wallId).toBe(wallAt(floor, 4, 1.5).id);
  });

  it('is removed with its wall', () => {
    const { floor } = withDoor();
    const next = removeItems(floor, new Set([floor.openings[0]!.wallId]));
    expect(next.openings).toEqual([]);
    expect(next.rooms).toEqual([]);
  });
});

describe('editing', () => {
  it('pastes a room with its openings under new ids, but not on top of itself', () => {
    const base = room();
    const { floor } = addOpening(base, 'door', base.walls[0]!.id, 2);
    const clip = copyItems(floor, new Set([floor.rooms[0]!.id]));
    const pasted = pasteItems(floor, clip, at(6, 0)).floor;
    expect(pasted.walls).toHaveLength(8);
    expect(pasted.openings).toHaveLength(2);
    expect(new Set(pasted.walls.map((w) => w.id)).size).toBe(8);
    expect(() => pasteItems(floor, clip, at(0, 0))).toThrow(/on top/);
  });

  it('deletes a room without breaking its neighbour', () => {
    const floor = addRoom(room(), at(4, 0), at(7, 3));
    const next = removeItems(floor, new Set([floor.rooms[1]!.id]));
    expect(next.rooms).toHaveLength(1);
    expect(next.walls).toHaveLength(4);
  });

  it('records history and announces which floors changed', () => {
    const project = createProject({ name: 'P', floorCount: 2 });
    const store = createGeometryStore(project);
    const events: string[] = [];
    store.subscribe((e) => events.push(`${e.type}:${e.floorIds.length}`));
    const floorId = project.floors[0]!.id;
    store.updateFloor(floorId, (f) => addRoom(f, at(0, 0), at(4, 3)));
    store.undo();
    expect(store.getSnapshot()).toMatchObject({ canUndo: false, canRedo: true });
    expect(store.getSnapshot().project.floors[0]!.walls).toEqual([]);
    store.redo();
    expect(store.getSnapshot().project.floors[0]!.walls).toHaveLength(4);
    expect(events).toEqual(['change:1', 'undo:1', 'redo:1']);
  });
});

describe('helpers', () => {
  it('finds intersections', () => {
    expect(segmentIntersection(at(0, 0), at(2, 2), at(0, 2), at(2, 0))).toEqual(at(1, 1));
    expect(segmentIntersection(at(0, 0), at(1, 0), at(2, -1), at(2, 1))).toBeNull();
  });

  it('snaps to corners, wall runs and the grid', () => {
    const options = { grid: true, gridSize: 0.1, endpoints: true, tolerance: 0.15 };
    expect(snapPoint(room(), at(3.9, 0.08), options)).toMatchObject({ kind: 'endpoint' });
    expect(snapPoint(room(), at(2.04, 0.08), options)).toMatchObject({
      kind: 'wall',
      point: at(2, 0),
    });
    expect(snapPoint(room(), at(1.53, 1.48), options).point).toEqual(at(1.5, 1.5));
  });

  it('converts between screen and plan and zooms about a point', () => {
    const view = { scale: 100, x: 10, y: 20 };
    expect(toPlan(view, toScreen(view, at(1, 2)))).toEqual(at(1, 2));
    const zoomed = zoomAt(view, at(110, 120), 2);
    expect(toPlan(zoomed, at(110, 120))).toEqual(toPlan(view, at(110, 120)));
  });

  it('formats and reads metric and imperial lengths', () => {
    expect(formatLength(3.5052, 'imperial')).toBe('11′ 6″');
    expect(formatLength(3.5, 'metric')).toBe('3.50 m');
    expect(formatArea(1, 'imperial')).toBe('10.8 ft²');
    expect(parseLength('350 cm', 'metric')).toBeCloseTo(3.5);
    expect(parseLength('11\'6"', 'imperial')).toBeCloseTo(3.5052);
    expect(parseLength('6"', 'imperial')).toBeCloseTo(0.1524);
    expect(parseLength('10', 'imperial')).toBeCloseTo(3.048);
    expect(parseLength('wide', 'metric')).toBeNull();
  });

  it('migrates a millimetre project', () => {
    const v2 = createProject({ name: 'Old' });
    const floor = v2.floors[0]!;
    const v1 = {
      ...v2,
      schemaVersion: 1,
      units: undefined,
      materials: [],
      floors: [
        {
          ...floor,
          ceilingHeight: 2700,
          elevation: 0,
          dimensions: undefined,
          annotations: undefined,
        },
      ],
    };
    const result = projectSchema.parse(migrateProject(v1));
    expect(result.floors[0]!.ceilingHeight).toBe(2.7);
  });
});

describe('starter templates', () => {
  it.each(templates)('$name is valid, fully labelled and editable', (template) => {
    const floor = applyTemplate(createFloor(0), template);
    expect(floorSchema.safeParse(floor).success).toBe(true);
    expect(validateFloor(floor)).toEqual([]);
    expect(floor.rooms.map((r) => r.name).sort()).toEqual(template.rooms.map((r) => r[0]).sort());
    expect(floor.openings).toHaveLength(template.openings.length);
    expect(floor.walls.every((w) => wallLength(w) > 0.1)).toBe(true);
  });
});
