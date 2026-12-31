/** Runtime validation for the contracts in types.ts. Anything read from disk passes through here. */
import { z } from 'zod';
import { wallLength } from '@/geometry/measure';
import type { Floor, Project } from './types';

const id = z.string().min(1);
const length = z.number().finite().positive();
const coordinate = z.number().finite();
const point = z.object({ x: coordinate, y: coordinate });
const point3 = point.extend({ z: coordinate });

const wall = z.object({
  id,
  floorId: id,
  start: point,
  end: point,
  thickness: length,
  height: length,
  materialId: id.optional(),
  hidden: z.boolean().optional(),
  openingIds: z.array(id),
});

const room = z.object({
  id,
  floorId: id,
  name: z.string().min(1),
  type: z.enum(['living', 'bedroom', 'kitchen', 'bathroom', 'dining', 'study', 'hallway', 'other']),
  wallIds: z.array(id),
  polygon: z.array(point).min(3),
  area: z.number().finite().min(0),
  ceilingHeight: length.optional(),
  floorMaterialId: id.optional(),
  wallMaterialId: id.optional(),
  ceilingMaterialId: id.optional(),
  style: z.string().max(40).optional(),
  light: z
    .object({
      on: z.boolean(),
      warmth: z.enum(['warm', 'neutral', 'cool']),
      brightness: z.number().min(0).max(2),
    })
    .optional(),
  hidden: z.boolean().optional(),
});

const openingBase = {
  id,
  wallId: id,
  offset: z.number().finite().min(0),
  width: length,
  height: length,
  sillHeight: z.number().finite().min(0),
  materialId: id.optional(),
  hidden: z.boolean().optional(),
};

const opening = z.discriminatedUnion('kind', [
  z.object({
    ...openingBase,
    kind: z.literal('door'),
    hinge: z.enum(['start', 'end']),
    swing: z.enum(['inward', 'outward']),
    style: z.enum(['single', 'double', 'sliding']),
  }),
  z.object({
    ...openingBase,
    kind: z.literal('window'),
    style: z.enum(['fixed', 'casement', 'sliding']),
  }),
]);

const furniture = z.object({
  id,
  roomId: id.optional(),
  catalogueKey: z.string().min(1),
  name: z.string().min(1),
  position: point3,
  rotation: coordinate,
  size: z.object({ width: length, depth: length, height: length }),
  materialId: id.optional(),
  groupId: id.optional(),
});

export const floorSchema: z.ZodType<Floor> = z
  .object({
    id,
    name: z.string().min(1),
    level: z.number().int(),
    elevation: coordinate,
    ceilingHeight: length,
    walls: z.array(wall),
    rooms: z.array(room),
    openings: z.array(opening),
    furniture: z.array(furniture),
    dimensions: z.array(z.object({ id, start: point, end: point, offset: coordinate })),
    annotations: z.array(z.object({ id, position: point, text: z.string().min(1).max(200) })),
    stairs: z
      .array(
        z.object({
          id,
          position: point,
          rotation: coordinate,
          width: length,
          going: length,
          shape: z.enum(['straight', 'l', 'u', 'spiral']).optional(),
          corner: z.enum(['landing', 'winder']).optional(),
          landings: z.number().int().min(0).max(2).optional(),
          gap: z.number().min(0).max(1.5).optional(),
          turn: z.enum(['left', 'right']).optional(),
          materialId: id.optional(),
          hidden: z.boolean().optional(),
        }),
      )
      .optional(),
    reference: z
      .object({
        assetId: id,
        width: length,
        height: length,
        metresPerPixel: length,
        origin: point,
      })
      .optional(),
  })
  .superRefine((floor, ctx) => {
    const walls = new Map(floor.walls.map((w) => [w.id, w]));
    floor.openings.forEach((o, index) => {
      const host = walls.get(o.wallId);
      const path = ['openings', index];
      if (!host) {
        ctx.addIssue({ code: 'custom', path, message: 'Opening refers to a missing wall' });
      } else if (o.offset + o.width > wallLength(host) + 0.001) {
        ctx.addIssue({ code: 'custom', path, message: 'Opening does not fit within its wall' });
      }
    });
    floor.rooms.forEach((r, index) => {
      if (r.wallIds.some((wallId) => !walls.has(wallId))) {
        ctx.addIssue({
          code: 'custom',
          path: ['rooms', index],
          message: 'Room refers to a missing wall',
        });
      }
    });
  });

export const projectNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a project name.')
  .max(80, 'Use 80 characters or fewer.');

export const projectSchema: z.ZodType<Project> = z.object({
  id,
  schemaVersion: z.literal(2),
  name: projectNameSchema,
  units: z.enum(['metric', 'imperial']),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  floors: z.array(floorSchema).min(1),
  materials: z.array(
    z.object({
      id,
      name: z.string().min(1),
      category: z.enum([
        'paint',
        'wood',
        'marble',
        'granite',
        'tile',
        'concrete',
        'glass',
        'metal',
        'fabric',
        'flooring',
        'stone',
        'other',
      ]),
      color: z.string().regex(/^#[0-9a-f]{6}$/i),
      roughness: z.number().min(0).max(1),
      metalness: z.number().min(0).max(1),
      texture: z
        .string()
        .regex(/^[a-z0-9_]+$/)
        .optional(),
      textureScale: z.number().min(0.1).max(20).optional(),
    }),
  ),
  cameras: z.array(
    z.object({
      id,
      name: z.string().min(1),
      floorId: id,
      position: point3,
      target: point3,
      fieldOfView: z.number().min(10).max(120),
    }),
  ),
  roof: z
    .object({
      type: z.enum(['none', 'flat', 'gable', 'hip']),
      pitch: z.number().min(5).max(60),
      overhang: z.number().min(0).max(2),
      materialId: id.optional(),
    })
    .optional(),
  renderSettings: z.object({
    quality: z.enum(['draft', 'standard', 'high']),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    timeOfDay: z.number().min(0).max(24),
    shadows: z.boolean(),
    exposure: z.number().min(0.3).max(2).optional(),
    fieldOfView: z.number().min(30).max(100).optional(),
  }),
});
