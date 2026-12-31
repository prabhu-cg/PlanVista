/** Mapping between plan metres and screen pixels. */
import { dimensionLine } from './hit';
import { footprint } from './furniture';
import { stairCorners } from './stairs';
import type { Floor, Point } from '@/shared/models/types';

export interface View {
  /** Pixels per metre. */
  scale: number;
  /** Screen position of the plan origin. */
  x: number;
  y: number;
}

export const MIN_SCALE = 8;
export const MAX_SCALE = 600;

export const toScreen = (view: View, p: Point): Point => ({
  x: p.x * view.scale + view.x,
  y: p.y * view.scale + view.y,
});

export const toPlan = (view: View, p: Point): Point => ({
  x: (p.x - view.x) / view.scale,
  y: (p.y - view.y) / view.scale,
});

/** Zooms while keeping the plan point under `anchor` (screen pixels) still. */
export function zoomAt(view: View, anchor: Point, factor: number): View {
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, view.scale * factor));
  const at = toPlan(view, anchor);
  return { scale, x: anchor.x - at.x * scale, y: anchor.y - at.y * scale };
}

export function fitView(floor: Floor, width: number, height: number): View {
  const points = [
    ...floor.walls.flatMap((w) => [w.start, w.end]),
    ...(floor.stairs ?? []).flatMap((s) => stairCorners(s, floor)),
    ...floor.furniture.flatMap(footprint),
    ...floor.annotations.map((a) => a.position),
    ...floor.dimensions.flatMap((d) => Object.values(dimensionLine(d))),
  ];
  if (points.length === 0) return { scale: 80, x: width / 2 - 320, y: height / 2 - 240 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const scale = Math.max(
    MIN_SCALE,
    Math.min(200, (width - 96) / (maxX - minX || 1), (height - 96) / (maxY - minY || 1)),
  );
  return {
    scale,
    x: width / 2 - ((minX + maxX) / 2) * scale,
    y: height / 2 - ((minY + maxY) / 2) * scale,
  };
}
