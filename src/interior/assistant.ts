/**
 * The seam for design suggestions. PlanVista works without any AI: the assistant here follows
 * rules. A future one only has to implement `DesignAssistant`. A proposal can describe finishes
 * and furniture and nothing else, so no assistant can move or remove walls, doors or windows,
 * and nothing changes until the person applies it.
 */
import type { Floor, FurnitureItem, Room } from '@/shared/models/types';
import { arrangeRoom } from './arrange';
import { finishesFor, findPreset, presets } from './presets';

export type Finishes = Partial<
  Pick<Room, 'wallMaterialId' | 'floorMaterialId' | 'ceilingMaterialId' | 'style' | 'light'>
>;

export interface RoomProposal {
  roomId: string;
  title: string;
  finishes?: Finishes;
  /** Replaces the room's furniture when present. */
  furniture?: FurnitureItem[];
}

export interface DesignAssistant {
  suggestStyle(floor: Floor, roomId: string): Promise<string>;
  suggestArrangement(floor: Floor, roomId: string, styleId: string): Promise<RoomProposal>;
  suggestMaterials(floor: Floor, roomId: string, styleId: string): Promise<RoomProposal>;
  suggestVariations(floor: Floor, roomId: string): Promise<RoomProposal[]>;
}

export function materialsProposal(floor: Floor, roomId: string, styleId: string): RoomProposal {
  const room = floor.rooms.find((r) => r.id === roomId);
  const preset = findPreset(styleId);
  if (!room || !preset) return { roomId, title: 'No change' };
  return { roomId, title: preset.name, finishes: finishesFor(preset, room.type) };
}

export function arrangementProposal(floor: Floor, roomId: string, styleId: string): RoomProposal {
  return {
    ...materialsProposal(floor, roomId, styleId),
    furniture: arrangeRoom(floor, roomId, styleId),
  };
}

/** Applies what the person accepted. Only rooms' finishes and furniture can change. */
export function applyProposal(floor: Floor, proposal: RoomProposal): Floor {
  const { roomId, finishes, furniture } = proposal;
  return {
    ...floor,
    rooms: floor.rooms.map((r) => (r.id === roomId ? { ...r, ...finishes } : r)),
    furniture: furniture
      ? [...floor.furniture.filter((f) => f.roomId !== roomId), ...furniture]
      : floor.furniture,
  };
}

export const ruleAssistant: DesignAssistant = {
  suggestStyle: (floor, roomId) =>
    Promise.resolve(floor.rooms.find((r) => r.id === roomId)?.style ?? 'minimalist'),
  suggestArrangement: (floor, roomId, styleId) =>
    Promise.resolve(arrangementProposal(floor, roomId, styleId)),
  suggestMaterials: (floor, roomId, styleId) =>
    Promise.resolve(materialsProposal(floor, roomId, styleId)),
  suggestVariations: (floor, roomId) =>
    Promise.resolve(presets.map((p) => arrangementProposal(floor, roomId, p.id))),
};
