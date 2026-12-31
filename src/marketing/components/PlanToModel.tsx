import { useState } from 'react';
import { centroid, polygonArea } from '@/geometry/measure';
import { createProjection } from '@/geometry/projection';
import { wallPrisms, type Prism } from '@/geometry/solids';
import type { Point } from '@/shared/models/types';
import { sampleFloor } from '@/shared/models/sample-home';

const PIVOT = { x: 4500, y: 3250 };
const solidsFor = (maxChunk?: number) =>
  sampleFloor.walls.flatMap((wall) => wallPrisms(wall, sampleFloor.openings, maxChunk));
// Short chunks sort correctly in 3D; the flat plan uses whole walls so it has no seams.
const modelPrisms = solidsFor(450);
const planPrisms = solidsFor();

const roomFill = { bathroom: 'fill-blueprint-wash', bedroom: 'fill-oak-wash' } as Record<
  string,
  string
>;

function faces(prism: Prism, project: ReturnType<typeof createProjection>, flat: boolean) {
  const points = (list: { x: number; y: number }[]) =>
    list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const [a, b, c, d] = prism.footprint;
  // Shade by the direction a face runs, so perpendicular walls read apart.
  const shade = (from: Point, to: Point) =>
    Math.abs(to.x - from.x) > Math.abs(to.y - from.y)
      ? 'fill-blueprint stroke-blueprint'
      : 'fill-blueprint-mid stroke-blueprint-mid';
  const [startCap, endCap] = prism.caps;
  const sides = (
    [
      [a, b, true],
      [b, c, endCap],
      [c, d, true],
      [d, a, startCap],
    ] as const
  )
    .filter(([, , exposed]) => exposed)
    .map(([from, to]) => [from, to, shade(from, to)] as const)
    .map(([from, to, fill]) => {
      const low = project(from, prism.base);
      const high = project(to, prism.top);
      const quad = [low, project(to, prism.base), high, project(from, prism.top)];
      return { fill, points: points(quad), depth: (low.depth + high.depth) / 2 };
    })
    .sort((x, y) => x.depth - y.depth);
  const top = {
    fill: 'fill-ink stroke-ink',
    points: points(prism.footprint.map((p) => project(p, prism.top))),
  };
  // In plan view the side faces have no area, so only the tops are drawn.
  return flat ? [top] : [...sides, top];
}

export function PlanToModel() {
  const [percent, setPercent] = useState(100);
  const lift = percent / 100;
  const project = createProjection(lift, PIVOT);

  const prisms = lift === 0 ? planPrisms : modelPrisms;

  // Keep the drawing centred as walls rise.
  const outline = prisms.flatMap((prism) =>
    prism.footprint.flatMap((p) => [project(p, prism.base), project(p, prism.top)]),
  );
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  const centre = { x: middle(outline.map((p) => p.x)), y: middle(outline.map((p) => p.y)) };

  const solids = prisms
    .map((prism, key) => {
      const mid = centroid(prism.footprint);
      return { key, prism, depth: project(mid, (prism.base + prism.top) / 2).depth };
    })
    .sort((a, b) => a.depth - b.depth);

  return (
    <figure className="rounded-md border border-rule bg-surface">
      <svg
        viewBox={`${centre.x - 5800} ${centre.y - 4600} 11600 9200`}
        className="aspect-[5/4] w-full sm:aspect-[2/1]"
        role="img"
        aria-label="Sample flat with a living and kitchen area, a bedroom and a bathroom, shown from a floor plan raised into a 3D model"
      >
        {sampleFloor.rooms.map((room) => (
          <polygon
            key={room.id}
            className={`stroke-rule ${roomFill[room.type] ?? 'fill-paper'}`}
            strokeWidth="20"
            points={room.polygon
              .map((p) => project(p))
              .map((p) => `${p.x},${p.y}`)
              .join(' ')}
          />
        ))}
        {solids.map(({ key, prism }) => (
          <g key={key}>
            {faces(prism, project, lift === 0).map((face, i) => (
              <polygon key={i} points={face.points} className={face.fill} />
            ))}
          </g>
        ))}
        {percent < 25 &&
          sampleFloor.rooms.map((room) => {
            const at = project(centroid(room.polygon));
            return (
              <text key={room.id} x={at.x} y={at.y} textAnchor="middle" className="fill-ink">
                <tspan fontSize="300" fontWeight="600">
                  {room.name}
                </tspan>
                <tspan x={at.x} dy="360" fontSize="260">
                  {(polygonArea(room.polygon) / 1e6).toFixed(1)} m²
                </tspan>
              </text>
            );
          })}
      </svg>
      <figcaption className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-rule px-5 py-4">
        <label className="flex min-w-64 flex-1 items-center gap-3 text-sm font-semibold">
          Plan
          <input
            type="range"
            min="0"
            max="100"
            value={percent}
            onChange={(event) => setPercent(Number(event.target.value))}
            aria-label="Raise the floor plan into a 3D model"
            aria-valuetext={`${percent}% raised`}
            className="h-10 flex-1 accent-blueprint"
          />
          Model
        </label>
        <p className="text-sm text-graphite">
          A sample flat, 9 × 6.5 m. Drag to Plan to see room sizes.
        </p>
      </figcaption>
    </figure>
  );
}
