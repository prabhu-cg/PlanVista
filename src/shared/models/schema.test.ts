import { describe, expect, it } from 'vitest';
import { sampleFloor } from './sample-home';
import { createProject } from './factory';
import { floorSchema, projectSchema } from './schema';

describe('project schema', () => {
  it('accepts a new multi-floor project', () => {
    const project = createProject({ name: ' Home ', floorCount: 3, ceilingHeight: 2500 });
    expect(projectSchema.parse(project).floors.map((f) => f.elevation)).toEqual([0, 2750, 5500]);
    expect(project.name).toBe('Home');
  });

  it('rejects a blank name and a project without floors', () => {
    expect(projectSchema.safeParse(createProject({ name: '  ' })).success).toBe(false);
    expect(projectSchema.safeParse({ ...createProject({ name: 'A' }), floors: [] }).success).toBe(
      false,
    );
  });

  it('accepts the sample floor with rooms, walls and openings', () => {
    expect(floorSchema.safeParse(sampleFloor).success).toBe(true);
  });

  it('rejects openings that are orphaned or overrun their wall', () => {
    const door = sampleFloor.openings.find((o) => o.kind === 'door');
    expect(door).toBeDefined();
    for (const change of [{ wallId: 'missing' }, { offset: 8500 }]) {
      const floor = { ...sampleFloor, openings: [{ ...door, ...change }] };
      expect(floorSchema.safeParse(floor).success).toBe(false);
    }
  });
});
