/** Interior styles: real, editable finishes and furniture choices, not pictures. */
import type { Room, RoomLight, RoomType } from '@/shared/models/types';

/** A role in a room's layout, filled by a catalogue item. */
export type Slot =
  | 'sofa'
  | 'armchair'
  | 'coffee'
  | 'tvUnit'
  | 'bed'
  | 'nightstand'
  | 'wardrobe'
  | 'dining'
  | 'chair'
  | 'desk'
  | 'storage'
  | 'ceiling'
  | 'accent';

export interface Preset {
  id: string;
  name: string;
  wall: string;
  /** Walls of kitchens and bathrooms. */
  wetWall: string;
  floor: string;
  wetFloor: string;
  ceiling: string;
  /** Applied to the upholstery and fronts of items built in code. */
  upholstery: string;
  joinery: string;
  warmth: RoomLight['warmth'];
  picks: Record<Slot, string>;
}

const common: Record<Slot, string> = {
  sofa: 'sofa',
  armchair: 'armchair-modern',
  coffee: 'coffee-table',
  tvUnit: 'tv-unit',
  bed: 'bed-double',
  nightstand: 'nightstand-painted',
  wardrobe: 'wardrobe',
  dining: 'table-small',
  chair: 'dining-chair',
  desk: 'desk',
  storage: 'sideboard',
  ceiling: 'pendant',
  accent: 'plant',
};

export const presets: Preset[] = [
  {
    id: 'minimalist',
    name: 'Modern minimalist',
    wall: 'paint-white',
    wetWall: 'paint-white',
    floor: 'concrete-polished',
    wetFloor: 'tile-porcelain',
    ceiling: 'paint-white',
    upholstery: 'fabric-grey',
    joinery: 'paint-white',
    warmth: 'neutral',
    picks: common,
  },
  {
    id: 'contemporary',
    name: 'Contemporary',
    wall: 'paint-warm-grey',
    wetWall: 'tile-ceramic',
    floor: 'floor-diagonal',
    wetFloor: 'granite-tile',
    ceiling: 'paint-white',
    upholstery: 'fabric-teal',
    joinery: 'paint-charcoal',
    warmth: 'neutral',
    picks: { ...common, armchair: 'lounge-chair', coffee: 'coffee-table-round' },
  },
  {
    id: 'scandinavian',
    name: 'Scandinavian',
    wall: 'paint-white',
    wetWall: 'tile-porcelain',
    floor: 'floor-herringbone',
    wetFloor: 'tile-ceramic',
    ceiling: 'paint-white',
    upholstery: 'fabric-linen',
    joinery: 'wood-oak',
    warmth: 'warm',
    picks: { ...common, coffee: 'coffee-table-round' },
  },
  {
    id: 'industrial',
    name: 'Industrial',
    wall: 'brick',
    wetWall: 'concrete-polished',
    floor: 'concrete-polished',
    wetFloor: 'stone-slate',
    ceiling: 'stone-concrete',
    upholstery: 'fabric-grey',
    joinery: 'metal-black',
    warmth: 'warm',
    picks: { ...common, armchair: 'lounge-chair', desk: 'desk-metal', storage: 'display-shelves' },
  },
  {
    id: 'traditional',
    name: 'Traditional',
    wall: 'paint-cream',
    wetWall: 'tile-ceramic',
    floor: 'floor-herringbone',
    wetFloor: 'tile-terracotta',
    ceiling: 'paint-white',
    upholstery: 'fabric-maroon',
    joinery: 'wood-walnut',
    warmth: 'warm',
    picks: {
      ...common,
      sofa: 'sofa-large',
      armchair: 'armchair',
      bed: 'bed-classic',
      nightstand: 'nightstand',
      dining: 'dining-table',
      storage: 'cabinet',
      ceiling: 'ceiling-lamp',
      accent: 'vase',
    },
  },
  {
    id: 'luxury',
    name: 'Luxury',
    wall: 'paint-navy',
    wetWall: 'marble-white',
    floor: 'marble-white',
    wetFloor: 'marble-white',
    ceiling: 'paint-cream',
    upholstery: 'fabric-ivory',
    joinery: 'wood-walnut',
    warmth: 'warm',
    picks: {
      ...common,
      sofa: 'sofa-large',
      nightstand: 'nightstand',
      dining: 'dining-table',
      storage: 'drawer-cabinet',
      ceiling: 'chandelier',
      accent: 'brass-vase',
    },
  },
  {
    id: 'indian',
    name: 'Indian contemporary',
    wall: 'paint-ochre',
    wetWall: 'tile-ceramic',
    floor: 'granite-tile',
    wetFloor: 'tile-terracotta',
    ceiling: 'paint-white',
    upholstery: 'fabric-woven',
    joinery: 'wood-walnut',
    warmth: 'warm',
    picks: { ...common, sofa: 'diwan', armchair: 'swing', accent: 'brass-vase' },
  },
];

export const findPreset = (id: string | undefined) => presets.find((p) => p.id === id);

const wet = (type: RoomType) => type === 'bathroom' || type === 'kitchen';

/** The finishes a preset gives a room of this type. */
export function finishesFor(
  preset: Preset,
  type: RoomType,
): Required<
  Pick<Room, 'wallMaterialId' | 'floorMaterialId' | 'ceilingMaterialId' | 'style' | 'light'>
> {
  return {
    wallMaterialId: wet(type) ? preset.wetWall : preset.wall,
    floorMaterialId: wet(type) ? preset.wetFloor : preset.floor,
    ceilingMaterialId: preset.ceiling,
    style: preset.id,
    light: { on: true, warmth: preset.warmth, brightness: 1 },
  };
}
