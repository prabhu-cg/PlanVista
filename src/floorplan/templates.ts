/**
 * Starter plans, built with the same operations the editor uses, so every wall, room, door
 * and window in them is editable.
 */
import { addOpening, addRoom, updateRoom } from '@/geometry/operations';
import { hitTest } from '@/geometry/hit';
import { projectOnSegment } from '@/geometry/vector';
import { wallLength } from '@/geometry/measure';
import type { Floor, Opening, Point, Project, RoomType, Stair } from '@/shared/models/types';

type RoomSpec = [name: string, type: RoomType, x1: number, y1: number, x2: number, y2: number];
/** A door or window centred on the wall passing through (x, y). */
type OpeningSpec = [kind: Opening['kind'], x: number, y: number, width: number];

export interface Template {
  id: string;
  name: string;
  summary: string;
  rooms: RoomSpec[];
  openings: OpeningSpec[];
  /** The first floor of a two-storey plan. */
  upper?: Pick<Template, 'rooms' | 'openings'>;
  /** The staircase on the ground floor that leads to it. */
  stair?: Omit<Stair, 'id' | 'width' | 'going'>;
  /** The upper floor repeats, so the number of floors is the person's to choose. */
  stacks?: boolean;
}

export const MIN_STACKED_FLOORS = 3;

const duplex: Template = {
  id: 'duplex',
  name: 'Duplex house',
  summary: 'Two floors joined by a staircase: three bedrooms, living room and lounge.',
  rooms: [
    ['Living room', 'living', 0, 0, 5, 6],
    ['Dining', 'dining', 5, 0, 10, 3],
    ['Stair hall', 'hallway', 5, 3, 10, 6],
    ['Kitchen', 'kitchen', 0, 6, 4, 9.5],
    ['Bathroom', 'bathroom', 4, 6, 6, 9.5],
    ['Bedroom', 'bedroom', 6, 6, 10, 9.5],
  ],
  openings: [
    ['door', 0, 2.5, 1.1],
    ['door', 5, 1.5, 1.2],
    ['door', 5, 3.9, 1.2],
    ['door', 2, 6, 1],
    ['door', 4.5, 6, 0.75],
    ['door', 7, 6, 0.9],
    ['window', 2.5, 0, 1.8],
    ['window', 7.5, 0, 1.8],
    ['window', 2, 9.5, 1.5],
    ['window', 5, 9.5, 0.6],
    ['window', 8, 9.5, 1.5],
    ['window', 10, 4.5, 1.2],
  ],
  upper: {
    rooms: [
      ['Family lounge', 'living', 0, 0, 5, 6],
      ['Bedroom 2', 'bedroom', 5, 0, 10, 3],
      ['Landing', 'hallway', 5, 3, 10, 6],
      ['Main bedroom', 'bedroom', 0, 6, 4, 9.5],
      ['Bathroom 2', 'bathroom', 4, 6, 6, 9.5],
      ['Bedroom 3', 'bedroom', 6, 6, 10, 9.5],
    ],
    openings: [
      ['door', 5, 1.5, 0.9],
      ['door', 5, 3.9, 1.2],
      ['door', 2, 6, 0.9],
      ['door', 4.5, 6, 0.75],
      ['door', 7, 6, 0.9],
      ['window', 2.5, 0, 1.8],
      ['window', 7.5, 0, 1.8],
      ['window', 0, 3, 1.8],
      ['window', 2, 9.5, 1.5],
      ['window', 5, 9.5, 0.6],
      ['window', 8, 9.5, 1.5],
      ['window', 10, 4.5, 1.2],
    ],
  },
  stair: { position: { x: 6.65, y: 3.65 }, rotation: 0, shape: 'u', turn: 'right' },
};

export const templates: Template[] = [
  {
    id: 'studio',
    name: 'Studio apartment',
    summary: 'One open room and a bathroom, about 30 m².',
    rooms: [
      ['Living and sleeping', 'living', 0, 0, 4.5, 5.5],
      ['Bathroom', 'bathroom', 4.5, 0, 6.5, 2.5],
      ['Kitchen', 'kitchen', 4.5, 2.5, 6.5, 5.5],
    ],
    openings: [
      ['door', 2.5, 5.5, 1],
      ['door', 4.5, 1.6, 0.8],
      ['door', 4.5, 4, 1],
      ['window', 2, 0, 1.8],
      ['window', 0, 2.8, 1.5],
      ['window', 6.5, 4, 1],
    ],
  },
  {
    id: '1bhk',
    name: '1BHK',
    summary: 'Living room, one bedroom, kitchen and bathroom.',
    rooms: [
      ['Living room', 'living', 0, 0, 4.5, 4.5],
      ['Bedroom', 'bedroom', 4.5, 0, 8, 3.5],
      ['Bathroom', 'bathroom', 4.5, 3.5, 6.5, 6.5],
      ['Kitchen', 'kitchen', 0, 4.5, 4.5, 6.5],
      ['Utility', 'other', 6.5, 3.5, 8, 6.5],
    ],
    openings: [
      ['door', 0, 3.6, 1],
      ['door', 4.5, 2.6, 0.9],
      ['door', 4.5, 4, 0.75],
      ['door', 2.2, 4.5, 1],
      ['door', 7.25, 3.5, 0.75],
      ['window', 2.2, 0, 1.8],
      ['window', 6.2, 0, 1.5],
      ['window', 2.2, 6.5, 1.2],
      ['window', 5.5, 6.5, 0.6],
    ],
  },
  {
    id: '2bhk',
    name: '2BHK',
    summary: 'Two bedrooms, two bathrooms, living room and kitchen.',
    rooms: [
      ['Living and dining', 'living', 0, 0, 5, 5],
      ['Main bedroom', 'bedroom', 5, 0, 9, 4],
      ['Bedroom 2', 'bedroom', 5, 5.2, 9, 8.5],
      ['Passage', 'hallway', 5, 4, 7, 5.2],
      ['Bathroom 1', 'bathroom', 7, 4, 9, 5.2],
      ['Kitchen', 'kitchen', 0, 5, 3, 8.5],
      ['Bathroom 2', 'bathroom', 3, 5, 5, 8.5],
    ],
    openings: [
      ['door', 0, 1.5, 1],
      ['door', 5, 4.55, 0.9],
      ['door', 6, 4, 0.9],
      ['door', 6, 5.2, 0.9],
      ['door', 7, 4.6, 0.75],
      ['door', 1.5, 5, 1],
      ['door', 4, 5, 0.75],
      ['window', 2.5, 0, 1.8],
      ['window', 7, 0, 1.5],
      ['window', 9, 6.8, 1.5],
      ['window', 1.5, 8.5, 1.2],
      ['window', 4, 8.5, 0.6],
    ],
  },
  {
    id: '3bhk',
    name: '3BHK',
    summary: 'Three bedrooms off a central passage.',
    rooms: [
      ['Living room', 'living', 0, 0, 5, 4.5],
      ['Dining', 'dining', 5, 0, 8, 4.5],
      ['Kitchen', 'kitchen', 8, 0, 11, 4.5],
      ['Passage', 'hallway', 0, 4.5, 11, 5.7],
      ['Main bedroom', 'bedroom', 0, 5.7, 4, 9.5],
      ['Bathroom 1', 'bathroom', 4, 5.7, 5.8, 9.5],
      ['Bedroom 2', 'bedroom', 5.8, 5.7, 9.2, 9.5],
      ['Bedroom 3', 'bedroom', 9.2, 5.7, 12.4, 9.5],
      ['Bathroom 2', 'bathroom', 11, 3, 12.4, 5.7],
    ],
    openings: [
      ['door', 0, 5.1, 0.9],
      ['door', 2.5, 4.5, 1.2],
      ['door', 6.5, 4.5, 1.2],
      ['door', 9.5, 4.5, 0.9],
      ['door', 2, 5.7, 0.9],
      ['door', 4.9, 5.7, 0.75],
      ['door', 7.5, 5.7, 0.9],
      ['door', 10, 5.7, 0.9],
      ['door', 11, 5.1, 0.75],
      ['window', 2.5, 0, 1.8],
      ['window', 6.5, 0, 1.5],
      ['window', 9.5, 0, 1.2],
      ['window', 2, 9.5, 1.5],
      ['window', 4.9, 9.5, 0.6],
      ['window', 7.5, 9.5, 1.5],
      ['window', 10.8, 9.5, 1.5],
    ],
  },
  {
    id: 'house',
    name: 'Small independent house',
    summary: 'A detached house with a porch, two bedrooms and a study.',
    rooms: [
      ['Living room', 'living', 0, 0, 5, 5],
      ['Dining', 'dining', 5, 0, 8.5, 3.5],
      ['Kitchen', 'kitchen', 8.5, 0, 12, 3.5],
      ['Hall', 'hallway', 5, 3.5, 12, 5],
      ['Main bedroom', 'bedroom', 0, 5, 4.2, 9],
      ['Bathroom', 'bathroom', 4.2, 5, 6.4, 9],
      ['Bedroom 2', 'bedroom', 6.4, 5, 9.6, 9],
      ['Study', 'study', 9.6, 5, 12, 9],
      ['Porch', 'other', 0, -1.8, 3, 0],
    ],
    openings: [
      ['door', 1.5, 0, 1.1],
      ['door', 5, 4.2, 1],
      ['door', 6.5, 3.5, 1.2],
      ['door', 10, 3.5, 0.9],
      ['door', 12, 4.25, 0.9],
      ['door', 3, 5, 0.9],
      ['door', 5.6, 5, 0.75],
      ['door', 8, 5, 0.9],
      ['door', 10.8, 5, 0.9],
      ['window', 4, 0, 1.2],
      ['window', 0, 2.5, 1.8],
      ['window', 6.7, 0, 1.5],
      ['window', 10.2, 0, 1.5],
      ['window', 0, 7, 1.5],
      ['window', 5.3, 9, 0.6],
      ['window', 8, 9, 1.5],
      ['window', 12, 7, 1.2],
    ],
  },
  duplex,
  {
    ...duplex,
    id: 'multi',
    name: 'Multi-storey house',
    summary: 'A stair hall on every floor, joined by staircases, from 3 to 10 floors.',
    stacks: true,
  },
];

const centre = ([, , x1, y1, x2, y2]: RoomSpec): Point => ({ x: (x1 + x2) / 2, y: (y1 + y2) / 2 });

/** One floor's rooms, doors and windows from a template. */
export function applyTemplate(
  floor: Floor,
  template: Pick<Template, 'id' | 'rooms' | 'openings'>,
): Floor {
  let next = floor;
  for (const [, , x1, y1, x2, y2] of template.rooms) {
    next = addRoom(next, { x: x1, y: y1 }, { x: x2, y: y2 });
  }
  for (const spec of template.rooms) {
    const [name, type] = spec;
    const at = centre(spec);
    const id = hitTest(next, at, 0);
    if (id) next = updateRoom(next, id, { name, type });
  }
  for (const [kind, x, y, width] of template.openings) {
    const hit = next.walls
      .map((wall) => ({ wall, on: projectOnSegment({ x, y }, wall.start, wall.end) }))
      .filter((c) => c.on.distance < 0.01)
      .sort((a, b) => wallLength(b.wall) - wallLength(a.wall))[0];
    if (!hit) throw new Error(`${template.id}: no wall at ${x}, ${y}`);
    next = addOpening(next, kind, hit.wall.id, hit.on.t * wallLength(hit.wall), { width }).floor;
  }
  return next;
}

/** A new project started from a template. Floors the template doesn't cover stay empty. */
export function fromTemplate(project: Project, template: Template): Project {
  const { upper, stair, stacks } = template;
  const top = Math.max(...project.floors.map((f) => f.level));
  return {
    ...project,
    floors: project.floors.map((floor) => {
      const above = floor.level > 0;
      if (above && !(upper && (floor.level === 1 || stacks))) return floor;
      const built = applyTemplate(floor, above && upper ? { id: template.id, ...upper } : template);
      // Flights stack over one another, on every floor that has one above it.
      const leadsUp = floor.level === 0 || (stacks && floor.level < top);
      return stair && leadsUp
        ? { ...built, stairs: [{ ...stair, id: crypto.randomUUID(), width: 1, going: 0.26 }] }
        : built;
    }),
  };
}
