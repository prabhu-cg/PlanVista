/** A small flat used to demonstrate the plan-to-model view. It follows the real data contracts. */
import { deriveFloor } from '@/geometry/derive';
import { createFloor } from './factory';
import type { Floor, Opening, Room, Wall } from './types';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, t = 0.12): Wall => ({
  id,
  floorId: 'sample',
  start: { x: x1, y: y1 },
  end: { x: x2, y: y2 },
  thickness: t,
  height: 2.4,
  openingIds: [],
});

const door = (id: string, wallId: string, offset: number): Opening => ({
  id,
  wallId,
  offset,
  width: 0.9,
  height: 2.1,
  sillHeight: 0,
  kind: 'door',
  hinge: 'start',
  swing: 'inward',
  style: 'single',
});

const win = (id: string, wallId: string, offset: number, width: number): Opening => ({
  id,
  wallId,
  offset,
  width,
  height: 1.2,
  sillHeight: 0.9,
  kind: 'window',
  style: 'casement',
});

/** Only the name and type matter; the outline is detected from the walls. */
const label = (id: string, name: string, type: Room['type'], x: number, y: number): Room => ({
  id,
  floorId: 'sample',
  name,
  type,
  wallIds: [],
  polygon: [
    { x: x - 0.1, y: y - 0.1 },
    { x: x + 0.1, y: y - 0.1 },
    { x: x + 0.1, y: y + 0.1 },
    { x: x - 0.1, y: y + 0.1 },
  ],
  area: 0,
});

export const sampleFloor: Floor = deriveFloor({
  ...createFloor(0, 2.4),
  id: 'sample',
  walls: [
    wall('north', 0, 0, 9, 0, 0.22),
    wall('east', 9, 0, 9, 6.5, 0.22),
    wall('south', 9, 6.5, 0, 6.5, 0.22),
    wall('west', 0, 6.5, 0, 0, 0.22),
    wall('spine', 5.2, 0, 5.2, 6.5),
    wall('bath', 5.2, 3.9, 9, 3.9),
  ],
  rooms: [
    label('living', 'Living and kitchen', 'living', 2.6, 3.25),
    label('bed', 'Bedroom', 'bedroom', 7.1, 1.95),
    label('bathroom', 'Bathroom', 'bathroom', 7.1, 5.2),
  ],
  openings: [
    door('entry', 'south', 4.9),
    door('to-bed', 'spine', 2.5),
    door('to-bath', 'spine', 4.4),
    win('living-north', 'north', 1.2, 2.4),
    win('bed-north', 'north', 6.3, 1.6),
    win('living-west', 'west', 2.2, 2),
    win('bath-east', 'east', 4.8, 0.8),
  ],
});
