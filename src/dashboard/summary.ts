import { overallSize } from '@/export/plan-drawing';
import type { Floor } from '@/shared/models/types';
import { formatArea, formatLength, type Units } from '@/shared/units';

export function describeSize(floor: Floor, units: Units) {
  const size = overallSize(floor);
  return size
    ? `${formatLength(size.width, units)} × ${formatLength(size.depth, units)}`
    : 'Nothing drawn yet';
}

export const describeArea = (floors: Floor[], units: Units) =>
  formatArea(
    floors.flatMap((f) => f.rooms).reduce((sum, r) => sum + r.area, 0),
    units,
  );
