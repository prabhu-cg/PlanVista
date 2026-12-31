import { describe, expect, it } from 'vitest';
import { applyTemplate, templates } from '@/floorplan/templates';
import { findAsset } from '@/assets/catalogue';
import { addFurniture } from '@/geometry/furniture';
import { openingSpan } from '@/geometry/hit';
import { cross, lerp, sub } from '@/geometry/vector';
import { createProject } from '@/shared/models/factory';
import type { Floor, Point, Project } from '@/shared/models/types';
import { buildTour } from '@/video/tour';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { toObjZip } from './models';
import { overallSize, planShapes, shapeBounds } from './plan-drawing';
import { packProject, readProjectFile } from './project-file';
import { floorReport, scaleFor } from './report';

function home(template = '2bhk', floorCount = 1): Project {
  const project = createProject({ name: 'Home', floorCount });
  const chosen = templates.find((t) => t.id === template)!;
  return { ...project, floors: project.floors.map((f) => applyTemplate(f, chosen)) };
}

describe('plan drawing', () => {
  it('keeps the plan’s dimensions', () => {
    const floor = home().floors[0]!;
    const xs = floor.walls.flatMap((w) => [w.start.x, w.end.x]);
    const thickness = floor.walls[0]!.thickness;
    expect(overallSize(floor)!.width).toBeCloseTo(Math.max(...xs) - Math.min(...xs) + thickness);
    const { min, max } = shapeBounds(planShapes(floor, 'metric'));
    expect(max.x - min.x).toBeGreaterThan(overallSize(floor)!.width);
  });

  it('picks a standard scale that fits the page', () => {
    expect(scaleFor(10, 8)).toBe(50);
    expect(scaleFor(20, 8)).toBe(75);
    expect(scaleFor(40, 30)).toBe(200);
  });

  it('writes a report with a page for each floor and the schedules', () => {
    let project = home('2bhk', 2);
    const floor = addFurniture(project.floors[0]!, findAsset('sofa')!, { x: 2, y: 2 }).floor;
    project = { ...project, floors: [floor, project.floors[1]!] };
    const doc = floorReport(project);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(4);
    const text = doc.output();
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text).toContain('Two-seat sofa');
    expect(text).toContain('Scale 1:');
  });
});

describe('OBJ', () => {
  it('gives every side of a many-material mesh its material', async () => {
    const materials = Array.from({ length: 6 }, () => new MeshStandardMaterial());
    const box = new Mesh(new BoxGeometry(2, 3, 4), materials);
    box.position.x = 10;
    const files = unzipSync(new Uint8Array(await (await toObjZip(box)).arrayBuffer()));
    const lines = strFromU8(files['model.obj']!).split('\n');
    expect(lines.filter((l) => l.startsWith('usemtl'))).toHaveLength(6);
    expect(lines.filter((l) => l.startsWith('f '))).toHaveLength(12);
    expect(lines.filter((l) => l.startsWith('v ')).every((l) => Number(l.split(' ')[1]) >= 9)).toBe(
      true,
    );
    expect(strFromU8(files['model.mtl']!).match(/newmtl/g)).toHaveLength(6);
  });
});

describe('project file', () => {
  it('round-trips a project with its drawing as a binary entry', async () => {
    let project = home();
    const floor = project.floors[0]!;
    project = {
      ...project,
      floors: [
        {
          ...floor,
          rooms: floor.rooms.map((r) => ({ ...r, floorMaterialId: 'marble-white' })),
          reference: {
            assetId: 'a1',
            width: 10,
            height: 10,
            metresPerPixel: 0.01,
            origin: { x: 0, y: 0 },
          },
        },
      ],
    };
    const drawing = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' });
    const file = await packProject(project, [{ id: 'a1', blob: drawing }]);
    const read = await readProjectFile(file);
    expect(read.project.floors).toEqual(project.floors);
    expect(read.project.materials.some((m) => m.id === 'marble-white')).toBe(true);
    expect(new Uint8Array(await read.assets[0]!.blob.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3, 4]),
    );
    expect(read.assets[0]!.blob.type).toBe('image/png');
  });

  const fileOf = (manifest: object, project: object) =>
    new Blob([
      zipSync({
        'manifest.json': strToU8(JSON.stringify(manifest)),
        'project.json': strToU8(JSON.stringify(project)),
      }) as BlobPart,
    ]);
  const manifest = {
    format: 'planvista',
    formatVersion: 1,
    exportedAt: '2026-01-01T00:00:00Z',
    project: { name: 'x', createdAt: '', updatedAt: '' },
    assets: [],
    references: { furniture: [], textures: [] },
  };

  it('migrates older project data', async () => {
    const old = { ...createProject({ name: 'Old' }), schemaVersion: 1 };
    const read = await readProjectFile(fileOf(manifest, old));
    expect(read.project.schemaVersion).toBe(2);
  });

  it('refuses files that are not projects, damaged or newer', async () => {
    await expect(readProjectFile(new Blob(['hello']))).rejects.toThrow('isn’t a PlanVista');
    await expect(readProjectFile(fileOf(manifest, { name: 'x' }))).rejects.toThrow(
      'isn’t a PlanVista',
    );
    await expect(readProjectFile(fileOf({ ...manifest, formatVersion: 9 }, {}))).rejects.toThrow(
      'newer version',
    );
  });
});

/** Whether a step from a to b goes through a wall anywhere but a doorway. */
function hitsWall(floor: Floor, a: Point, b: Point) {
  return floor.walls.some((wall) => {
    const side = (p: Point) => cross(sub(wall.end, wall.start), sub(p, wall.start));
    const own = (p: Point) => cross(sub(b, a), sub(p, a));
    if (side(a) * side(b) >= 0 || own(wall.start) * own(wall.end) > 0) return false;
    const at = lerp(a, b, side(a) / (side(a) - side(b)));
    return !floor.openings.some((o) => {
      if (o.kind !== 'door' || o.wallId !== wall.id) return false;
      const span = openingSpan(floor, o.id)!;
      return (
        Math.hypot(at.x - span.a.x, at.y - span.a.y) +
          Math.hypot(at.x - span.b.x, at.y - span.b.y) <
        o.width + 0.01
      );
    });
  });
}

describe.each(templates)('the walkthrough of $name', (template) => {
  it('only goes through doorways, and visits every room', () => {
    const project = home(template.id);
    const floor = project.floors[0]!;
    const frames = buildTour(project, { fps: 10 });
    const inside = frames.filter((f) => !f.outside);
    for (let i = 1; i < inside.length; i++) {
      if (inside[i]!.cut) continue;
      const [a, b] = [inside[i - 1]!, inside[i]!].map((f) => ({ x: f.eye[0], y: f.eye[2] }));
      expect(hitsWall(floor, a!, b!), `frame ${i} at ${a!.x},${a!.y}`).toBe(false);
    }
    for (const room of floor.rooms.filter((r) => r.area >= 3)) {
      const xs = room.polygon.map((p) => p.x);
      const ys = room.polygon.map((p) => p.y);
      expect(
        inside.some(
          (f) =>
            f.eye[0] > Math.min(...xs) &&
            f.eye[0] < Math.max(...xs) &&
            f.eye[2] > Math.min(...ys) &&
            f.eye[2] < Math.max(...ys),
        ),
        room.name,
      ).toBe(true);
    }
    expect(frames.length / 10).toBeLessThan(150);
  });
});
