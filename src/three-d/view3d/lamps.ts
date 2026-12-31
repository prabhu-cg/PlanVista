/** The artificial lights in view: placed lamps first, then each room's ceiling light. */
import { findAsset } from '@/assets/catalogue';
import { labelPoint } from '@/geometry/polygon';
import { warmthColors } from '@/rendering/daylight';
import type { Lamp } from '@/rendering/light-scene';
import type { Floor, RoomLight } from '@/shared/models/types';

/** Rooms nobody has set up are still lit when walking through them. */
const unset: RoomLight = { on: true, warmth: 'neutral', brightness: 0.8 };

export function lampsIn(floors: Floor[], walking: boolean): Lamp[] {
  const placed = floors.flatMap((floor) =>
    floor.furniture.flatMap((item): Lamp[] => {
      const source = findAsset(item.catalogueKey)?.light;
      if (source === undefined) return [];
      const room = floor.rooms.find((r) => r.id === item.roomId);
      return [
        {
          key: item.id,
          at: [
            item.position.x,
            floor.elevation + item.position.z + item.size.height * source,
            item.position.y,
          ],
          color: warmthColors[room?.light?.warmth ?? 'warm'],
          intensity: 3,
        },
      ];
    }),
  );
  const rooms = floors.flatMap((floor) =>
    floor.rooms.flatMap((room): Lamp[] => {
      const light = room.light ?? (walking ? unset : undefined);
      if (!light?.on) return [];
      const middle = labelPoint(room.polygon);
      const height = (room.ceilingHeight ?? floor.ceilingHeight) - 0.3;
      return [
        {
          key: room.id,
          at: [middle.x, floor.elevation + height, middle.y],
          color: warmthColors[light.warmth],
          intensity: light.brightness * Math.min(12, 3 + room.area * 0.4),
        },
      ];
    }),
  );
  return [...placed, ...rooms];
}
