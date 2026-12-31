/** Two points a known distance apart give the drawing its scale. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Point } from '@/shared/models/types';

export type Unit = 'm' | 'cm' | 'mm' | 'ft';
export const inMetres: Record<Unit, number> = { m: 1, cm: 0.01, mm: 0.001, ft: 0.3048 };

export function ScaleStep({
  canvas,
  points,
  onPoints,
  distance,
  onDistance,
  unit,
  onUnit,
  result,
}: {
  canvas: HTMLCanvasElement;
  points: [Point, Point];
  onPoints: (points: [Point, Point]) => void;
  distance: string;
  onDistance: (value: string) => void;
  unit: Unit;
  onUnit: (unit: Unit) => void;
  result: { message: string; ok: boolean };
}) {
  const host = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [active, setActive] = useState<0 | 1 | null>(null);
  const [next, setNext] = useState<0 | 1>(0);
  const { width, height } = canvas;

  useEffect(() => {
    host.current?.replaceChildren(canvas);
  }, [canvas]);

  const at = (event: PointerEvent): Point => {
    const box = (svg.current as SVGSVGElement).getBoundingClientRect();
    return {
      x: Math.min(width, Math.max(0, ((event.clientX - box.left) / box.width) * width)),
      y: Math.min(height, Math.max(0, ((event.clientY - box.top) / box.height) * height)),
    };
  };
  const set = (index: 0 | 1, p: Point) => {
    const copy: [Point, Point] = [...points];
    copy[index] = p;
    onPoints(copy);
  };
  const nudge = (index: 0 | 1) => (event: KeyboardEvent) => {
    const step = event.shiftKey ? 10 : 1;
    const move: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const delta = move[event.key];
    if (!delta) return;
    event.preventDefault();
    set(index, { x: points[index].x + delta.x, y: points[index].y + delta.y });
  };
  // Handles keep their size on screen however large the image is.
  const r = Math.max(width, height) / 90;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="flex justify-center rounded-card border border-hairline bg-card p-3">
        <div className="relative self-start">
          <div
            ref={host}
            className="[&>canvas]:block [&>canvas]:h-auto [&>canvas]:max-h-[60vh] [&>canvas]:w-auto [&>canvas]:max-w-full"
          />
          {/* The handles are sliders; clicking the picture is a shortcut for placing them. */}
          <svg
            ref={svg}
            viewBox={`0 0 ${width} ${height}`}
            className="absolute inset-0 size-full cursor-crosshair touch-none"
            data-testid="scale-surface"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              const p = at(event);
              const grabbed = points.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < r * 2);
              const index = (grabbed >= 0 ? grabbed : next) as 0 | 1;
              setNext(index === 0 ? 1 : 0);
              setActive(index);
              set(index, p);
            }}
            onPointerMove={(event) => active !== null && set(active, at(event))}
            onPointerUp={() => setActive(null)}
          >
            <line
              x1={points[0].x}
              y1={points[0].y}
              x2={points[1].x}
              y2={points[1].y}
              className="stroke-primary-text"
              strokeWidth={r / 4}
            />
            {points.map((p, i) => (
              <g
                key={i}
                role="slider"
                tabIndex={0}
                aria-label={i === 0 ? 'First point' : 'Second point'}
                aria-valuenow={Math.round(p.x)}
                aria-valuetext={`${Math.round(p.x)} across, ${Math.round(p.y)} down. Arrow keys move it.`}
                onKeyDown={nudge(i as 0 | 1)}
                className="outline-none focus-visible:[&>circle]:fill-primary"
              >
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  className="fill-primary-soft stroke-primary-text"
                  fillOpacity="0.6"
                  strokeWidth={r / 4}
                />
                <path
                  d={`M${p.x - r} ${p.y}h${r * 2}M${p.x} ${p.y - r}v${r * 2}`}
                  className="stroke-primary-text"
                  strokeWidth={r / 8}
                />
              </g>
            ))}
          </svg>
        </div>
      </div>
      <div className="space-y-4">
        <p className="text-ink-muted">
          Click the two ends of something whose length you know, such as a dimension line or a wall.
          Fine-tune with the arrow keys.
        </p>
        <div className="flex gap-2">
          <label className="min-w-0 flex-1 font-semibold">
            Real distance
            <input
              inputMode="decimal"
              value={distance}
              onChange={(e) => onDistance(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-input border border-control bg-card px-3 font-normal text-ink-strong"
            />
          </label>
          <label className="font-semibold">
            Unit
            <select
              value={unit}
              onChange={(e) => onUnit(e.target.value as Unit)}
              className="mt-1 block min-h-10 rounded-input border border-control bg-card px-3 font-normal text-ink-strong"
            >
              <option value="m">m</option>
              <option value="cm">cm</option>
              <option value="mm">mm</option>
              <option value="ft">ft</option>
            </select>
          </label>
        </div>
        <p role="status" className={result.ok ? 'font-semibold text-ink-strong' : 'text-ink-muted'}>
          {result.message}
        </p>
      </div>
    </div>
  );
}
