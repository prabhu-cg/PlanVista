/** A small drawing of a floor, made from its geometry each time, so it is never out of date. */
import { memo } from 'react';
import { planShapes, shapeBounds } from '@/export/plan-drawing';
import type { Floor } from '@/shared/models/types';

export const PlanThumbnail = memo(function PlanThumbnail({ floor }: { floor: Floor }) {
  const shapes = planShapes(floor, 'metric', { labels: false });
  const { min, max } = shapeBounds(shapes);
  const pad = 0.3;
  return (
    <svg
      aria-hidden="true"
      data-testid="thumbnail"
      viewBox={`${min.x - pad} ${min.y - pad} ${max.x - min.x + pad * 2} ${max.y - min.y + pad * 2}`}
      className="h-44 w-full bg-white p-3"
    >
      {shapes.map((shape, i) => {
        if (shape.kind === 'text') return null;
        const points = shape.points.map((p) => `${p.x},${p.y}`).join(' ');
        const paint = {
          points,
          stroke: shape.stroke ?? 'none',
          strokeWidth: 0.04,
          vectorEffect: 'non-scaling-stroke' as const,
        };
        return shape.kind === 'polygon' ? (
          <polygon key={i} {...paint} strokeWidth={1} fill={shape.fill ?? 'none'} />
        ) : (
          <polyline key={i} {...paint} strokeWidth={1} fill="none" />
        );
      })}
    </svg>
  );
});
