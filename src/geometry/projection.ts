import type { Point } from '@/shared/models/types';

/**
 * Parallel projection that morphs from a true plan view (lift = 0) to an axonometric
 * model view (lift = 1). `depth` increases towards the viewer, for painter's sorting.
 */
export function createProjection(lift: number, pivot: Point) {
  const turn = (lift * 35 * Math.PI) / 180;
  const tilt = (lift * 55 * Math.PI) / 180;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return (p: Point, z = 0) => {
    const dx = p.x - pivot.x;
    const dy = p.y - pivot.y;
    const x = dx * cos - dy * sin;
    const y = dx * sin + dy * cos;
    return {
      x,
      y: y * Math.cos(tilt) - z * Math.sin(tilt),
      depth: y * Math.sin(tilt) + z * Math.cos(tilt),
    };
  };
}
