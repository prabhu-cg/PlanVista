import { describe, expect, it } from 'vitest';
import { fromTemplate, templates } from '@/floorplan/templates';
import { createProject } from '@/shared/models/factory';
import { floorOutline, generateRoof } from './generate';
import { createMesh } from './mesh';
import { pitchedRoof } from './roof';

/** Whether an upward-facing part of the roof lies over a point of the plan. */
function covers(positions: ArrayLike<number>, x: number, y: number) {
  // Vertices are (x, height, y).
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const [ax, ay, bx, by, cx, cy] = [0, 2, 3, 5, 6, 8].map((k) => positions[i + k] as number) as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area;
    const v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return true;
  }
  return false;
}

describe.each(['gable', 'hip'] as const)('a %s roof', (type) => {
  it.each(templates.map((t) => [t.id, t] as const))('leaves no hole over the %s', (_, template) => {
    const base = createProject({ name: 'Roof', floorCount: template.stacks ? 3 : 1 });
    const project = { ...fromTemplate(base, template), roof: { type, pitch: 35, overhang: 0.3 } };
    const top = [...project.floors].sort((a, b) => b.level - a.level).find((f) => f.walls.length)!;
    const [roof] = generateRoof(project);
    const holes: string[] = [];
    for (const [ring] of floorOutline(top)) {
      const xs = ring!.map((p) => p[0]);
      const ys = ring!.map((p) => p[1]);
      for (let x = Math.min(...xs) + 0.07; x < Math.max(...xs); x += 0.2) {
        for (let y = Math.min(...ys) + 0.07; y < Math.max(...ys); y += 0.2) {
          const inside = ring!.reduce((odd, p, i) => {
            const q = ring![(i + 1) % ring!.length]!;
            const crosses =
              p[1] > y !== q[1] > y && x < p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]);
            return crosses ? !odd : odd;
          }, false);
          if (inside && !covers(roof!.positions, x, y))
            holes.push(`${x.toFixed(2)},${y.toFixed(2)}`);
        }
      }
    }
    expect(holes.slice(0, 5)).toEqual([]);
  });
});

it('closes the end of a gable that stands above the roof beside it', () => {
  // A home with one corner cut out: two parallel ridges, one much higher than the other.
  const outline: [number, number][] = [
    [0, 0],
    [11, 0],
    [11, 3],
    [12.4, 3],
    [12.4, 9.5],
    [0, 9.5],
    [0, 0],
  ];
  const mesh = createMesh();
  pitchedRoof(mesh, [[outline]], { type: 'gable', pitch: 35, overhang: 0.3 }, 2.7);
  const { positions } = mesh.build();
  // Seen from the side at the taller roof's end, between the two roofs.
  const [y, height] = [4.75, 5];
  let closed = false;
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const corner = (k: number) => positions.slice(i + k * 3, i + k * 3 + 3) as number[];
    const [a, b, c] = [corner(0), corner(1), corner(2)];
    if (![a, b, c].every((v) => Math.abs(v[0]! - 11.3) < 0.02)) continue;
    const area = (b[2]! - a[2]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[2]! - a[2]!);
    if (Math.abs(area) < 1e-9) continue;
    const u = ((y - a[2]!) * (c[1]! - a[1]!) - (height - a[1]!) * (c[2]! - a[2]!)) / area;
    const v = ((b[2]! - a[2]!) * (height - a[1]!) - (b[1]! - a[1]!) * (y - a[2]!)) / area;
    closed ||= u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6;
  }
  expect(closed).toBe(true);
});
