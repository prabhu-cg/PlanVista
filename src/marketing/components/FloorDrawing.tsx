/** Draws the sample flat from its data: a true plan at lift 0, a 3D model above it. */
import { centroid } from '@/geometry/measure';
import { createProjection } from '@/geometry/projection';
import { wallPrisms, type Prism } from '@/geometry/solids';
import type { Point, RoomType } from '@/shared/models/types';
import { sampleFloor } from '@/shared/models/sample-home';

/** The model is in metres; the drawing uses millimetre units so type and strokes stay legible. */
const UNIT = 1000;
const PIVOT = { x: 4.5, y: 3.25 };
const solidsFor = (maxChunk?: number) =>
  sampleFloor.walls.flatMap((wall) => wallPrisms(wall, sampleFloor.openings, maxChunk));
// Short chunks sort correctly in 3D; the flat plan uses whole walls so it has no seams.
const modelPrisms = solidsFor(0.45);
const planPrisms = solidsFor();

const roomFill: Partial<Record<RoomType, string>> = {
  bedroom: 'fill-plan-floor-alt',
  bathroom: 'fill-plan-floor-wet',
};

function projector(lift: number) {
  const project = createProjection(lift, PIVOT);
  return (p: Point, z = 0) => {
    const at = project(p, z);
    return { x: at.x * UNIT, y: at.y * UNIT, depth: at.depth * UNIT };
  };
}
type Projection = ReturnType<typeof projector>;

const toPoints = (list: { x: number; y: number }[]) =>
  list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

function faces(prism: Prism, project: Projection, flat: boolean) {
  const [a, b, c, d] = prism.footprint;
  const top = {
    fill: 'fill-plan-wall stroke-plan-wall',
    points: toPoints(prism.footprint.map((p) => project(p, prism.top))),
  };
  // In plan view the side faces have no area, so only the tops are drawn.
  if (flat) return [top];

  // Shade by the direction a face runs, so perpendicular walls read apart.
  const shade = (from: Point, to: Point) =>
    Math.abs(to.x - from.x) > Math.abs(to.y - from.y)
      ? 'fill-plan-face stroke-plan-face'
      : 'fill-plan-side stroke-plan-side';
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
    .map(([from, to]) => {
      const low = project(from, prism.base);
      const high = project(to, prism.top);
      const quad = [low, project(to, prism.base), high, project(from, prism.top)];
      return { fill: shade(from, to), points: toPoints(quad), depth: (low.depth + high.depth) / 2 };
    })
    .sort((x, y) => x.depth - y.depth);
  return [...sides, top];
}

interface Props {
  lift: number;
  label: string;
  /** Room names and areas. Only legible in plan view. */
  annotate?: boolean;
  dimensions?: boolean;
  className?: string;
}

export function FloorDrawing({ lift, label, annotate, dimensions, className = '' }: Props) {
  const project = projector(lift);
  const prisms = lift === 0 ? planPrisms : modelPrisms;

  // Keep the drawing centred as walls rise.
  const outline = prisms.flatMap((prism) =>
    prism.footprint.flatMap((p) => [project(p, prism.base), project(p, prism.top)]),
  );
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  const centre = { x: middle(outline.map((p) => p.x)), y: middle(outline.map((p) => p.y)) };
  const [width, height] = [11200, 9000];

  const solids = prisms
    .map((prism, key) => ({
      key,
      prism,
      depth: project(centroid(prism.footprint), (prism.base + prism.top) / 2).depth,
    }))
    .sort((a, b) => a.depth - b.depth);

  return (
    <svg
      viewBox={`${centre.x - width / 2} ${centre.y - height / 2} ${width} ${height}`}
      className={`aspect-[56/45] w-full ${className}`}
      role="img"
      aria-label={label}
    >
      {sampleFloor.rooms.map((room) => (
        <polygon
          key={room.id}
          className={`stroke-hairline-strong ${roomFill[room.type] ?? 'fill-plan-floor'}`}
          strokeWidth="24"
          points={toPoints(room.polygon.map((p) => project(p)))}
        />
      ))}
      {solids.map(({ key, prism }) => (
        <g key={key}>
          {faces(prism, project, lift === 0).map((face, i) => (
            <polygon
              key={i}
              points={face.points}
              className={face.fill}
              // A hairline in the face colour hides seams between neighbouring chunks.
              strokeWidth="10"
              strokeLinejoin="round"
            />
          ))}
        </g>
      ))}
      {annotate &&
        sampleFloor.rooms.map((room) => {
          const at = project(centroid(room.polygon));
          return (
            <text key={room.id} x={at.x} y={at.y} textAnchor="middle" className="fill-ink-strong">
              <tspan fontSize="480" fontWeight="600">
                {room.name}
              </tspan>
              <tspan x={at.x} dy="540" fontSize="430">
                {room.area.toFixed(1)} m²
              </tspan>
            </text>
          );
        })}
      {dimensions && (
        <g className="fill-ink-muted stroke-ink-muted" strokeWidth="24" fontSize="330">
          <path d="M-4500-3850H4500M-4500-4000v300M4500-4000v300M-5100-3250V3250M-5250-3250h300M-5250 3250h300" />
          <text x="0" y="-4050" textAnchor="middle" stroke="none">
            9,000 mm
          </text>
          <text textAnchor="middle" stroke="none" transform="translate(-5300 0) rotate(-90)">
            6,500 mm
          </text>
        </g>
      )}
    </svg>
  );
}
