/** A small flat used to demonstrate the plan-to-model view. It follows the real data contracts. */
import { createFloor } from './factory';
import type { Floor, Opening, Room, Wall } from './types';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, t = 120): Wall => ({
  id,
  start: { x: x1, y: y1 },
  end: { x: x2, y: y2 },
  thickness: t,
  height: 2400,
});

const door = (id: string, wallId: string, offset: number): Opening => ({
  id,
  wallId,
  offset,
  width: 900,
  height: 2100,
  sillHeight: 0,
  kind: 'door',
  hinge: 'start',
  swing: 'inward',
});

const win = (id: string, wallId: string, offset: number, width: number): Opening => ({
  id,
  wallId,
  offset,
  width,
  height: 1200,
  sillHeight: 900,
  kind: 'window',
  style: 'casement',
});

const room = (
  id: string,
  name: string,
  type: Room['type'],
  wallIds: string[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Room => ({
  id,
  name,
  type,
  wallIds,
  polygon: [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
  ],
});

export const sampleFloor: Floor = {
  ...createFloor(0, 2400),
  walls: [
    wall('north', 0, 0, 9000, 0, 220),
    wall('east', 9000, 0, 9000, 6500, 220),
    wall('south', 9000, 6500, 0, 6500, 220),
    wall('west', 0, 6500, 0, 0, 220),
    wall('spine', 5200, 0, 5200, 6500),
    wall('bath', 5200, 3900, 9000, 3900),
  ],
  rooms: [
    room(
      'living',
      'Living and kitchen',
      'living',
      ['north', 'spine', 'south', 'west'],
      0,
      0,
      5200,
      6500,
    ),
    room('bed', 'Bedroom', 'bedroom', ['north', 'east', 'bath', 'spine'], 5200, 0, 9000, 3900),
    room(
      'bathroom',
      'Bathroom',
      'bathroom',
      ['bath', 'east', 'south', 'spine'],
      5200,
      3900,
      9000,
      6500,
    ),
  ],
  openings: [
    door('entry', 'south', 4900),
    door('to-bed', 'spine', 2500),
    door('to-bath', 'spine', 4400),
    win('living-north', 'north', 1200, 2400),
    win('bed-north', 'north', 6300, 1600),
    win('living-west', 'west', 2200, 2000),
    win('bath-east', 'east', 4800, 800),
  ],
};
