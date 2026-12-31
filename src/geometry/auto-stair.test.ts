import { describe, expect, it } from 'vitest';
import { fromTemplate, templates } from '@/floorplan/templates';
import { createProject } from '@/shared/models/factory';
import { walk } from '@/three-d/walk';
import { autoStair } from './auto-stair';
import { pointInPolygon } from './polygon';
import { stairLayout } from './stairs';

const build = (id: string, floorCount = 1) =>
  fromTemplate(
    createProject({ name: 'x', floorCount }),
    templates.find((t) => t.id === id)!,
  );

describe.each(templates)('stairs placed automatically in the $name', (template) => {
  it('sit inside one room, clear at both ends', () => {
    const floor = { ...build(template.id).floors[0]!, stairs: [] };
    const stair = autoStair(floor);
    expect(stair).not.toBeNull();
    const { treads, path } = stairLayout(stair!, floor);
    const room = floor.rooms.find((r) => pointInPolygon(path[0]!, r.polygon));
    expect(room).toBeDefined();
    expect(room!.type).not.toBe('bathroom');
    for (const tread of treads) {
      const middle = {
        x: tread.outline.reduce((sum, p) => sum + p.x, 0) / tread.outline.length,
        y: tread.outline.reduce((sum, p) => sum + p.y, 0) / tread.outline.length,
      };
      expect(pointInPolygon(middle, room!.polygon)).toBe(true);
    }
  });
});

describe('the duplex', () => {
  it('has two furnishable floors and a staircase that can be climbed', () => {
    const project = build('duplex', 2);
    const [ground, first] = project.floors;
    expect(ground!.rooms).toHaveLength(6);
    expect(first!.rooms).toHaveLength(6);
    const stair = ground!.stairs![0]!;
    const { path } = stairLayout(stair, ground!);
    const room = ground!.rooms.find((r) => r.name === 'Stair hall')!;
    for (const p of path) expect(pointInPolygon(p, room.polygon)).toBe(true);

    let at = { at: path[0]!, z: 0 };
    for (const target of path.slice(1)) {
      for (let i = 0; i < 60; i++) {
        const [dx, dy] = [target.x - at.at.x, target.y - at.at.y];
        const left = Math.hypot(dx, dy);
        if (left < 0.01) break;
        const by = Math.min(0.1, left) / left;
        at = walk(project.floors, at, { x: dx * by, y: dy * by });
      }
    }
    expect(at.z).toBeCloseTo(first!.elevation, 1);
  });
});

describe('the multi-storey house', () => {
  it('can be climbed from the ground to the top floor', () => {
    const project = build('multi', 4);
    expect(project.floors.map((f) => f.stairs?.length ?? 0)).toEqual([1, 1, 1, 0]);
    let at = { at: stairLayout(project.floors[0]!.stairs![0]!, project.floors[0]!).path[0]!, z: 0 };
    const walkTo = (target: { x: number; y: number }) => {
      for (let i = 0; i < 80; i++) {
        const [dx, dy] = [target.x - at.at.x, target.y - at.at.y];
        const left = Math.hypot(dx, dy);
        if (left < 0.01) break;
        const by = Math.min(0.1, left) / left;
        at = walk(project.floors, at, { x: dx * by, y: dy * by });
      }
    };
    for (const floor of project.floors.slice(0, -1)) {
      const { path } = stairLayout(floor.stairs![0]!, floor);
      // Step off the flight below and round to the foot of the next.
      walkTo({ x: path[0]!.x - 0.6, y: path[path.length - 1]!.y });
      walkTo({ x: path[0]!.x - 0.6, y: path[0]!.y });
      for (const p of path) walkTo(p);
      expect(at.z).toBeCloseTo(floor.elevation + 2.95, 1);
    }
  });
});
