/**
 * The furniture library. Sizes are real dimensions in metres. An item is drawn either from a
 * CC0 model (see public/asset-licences.json) or from the solids in `parts.ts`.
 */
import type { Builder, Size } from './parts';

export const categories = [
  ['living', 'Living room'],
  ['bedroom', 'Bedroom'],
  ['kitchen', 'Kitchen'],
  ['bathroom', 'Bathroom'],
  ['dining', 'Dining'],
  ['office', 'Office'],
  ['storage', 'Storage'],
  ['lighting', 'Lighting'],
  ['decoration', 'Decoration'],
  ['exterior', 'Exterior'],
] as const;

export type Category = (typeof categories)[number][0];

/** Where an item naturally sits. */
export type Mount = 'floor' | 'wall' | 'ceiling';

export interface Asset {
  key: string;
  name: string;
  category: Category;
  size: Size;
  mount: Mount;
  /** Height of its underside above the floor, for wall items. */
  elevation?: number;
  /** A model in public/models, or solids built in code. */
  model?: string;
  build?: Builder;
  /** Degrees to turn a model so that its front faces forward. */
  turn?: number;
  /** Gives off light from this fraction of its height. */
  light?: number;
  /** Lies flat and can be stood on, so it collides with nothing. */
  flat?: boolean;
}

type Extra = Partial<Omit<Asset, 'key' | 'name' | 'category' | 'size'>>;

const item = (
  category: Category,
  key: string,
  name: string,
  [width, depth, height]: [number, number, number],
  extra: Extra,
): Asset => ({ key, name, category, size: { width, depth, height }, mount: 'floor', ...extra });

export const assets: Asset[] = [
  item('living', 'sofa', 'Two-seat sofa', [1.81, 0.82, 0.71], { model: 'sofa_02' }),
  item('living', 'sofa-large', 'Three-seat sofa', [2.73, 0.93, 1.12], { model: 'sofa_03' }),
  item('living', 'armchair', 'Classic armchair', [0.85, 0.77, 1.07], { model: 'ArmChair_01' }),
  item('living', 'armchair-modern', 'Modern armchair', [0.82, 0.99, 1.02], {
    model: 'modern_arm_chair_01',
  }),
  item('living', 'lounge-chair', 'Lounge chair', [1.01, 1.19, 1.17], {
    model: 'mid_century_lounge_chair',
  }),
  item('living', 'coffee-table', 'Coffee table', [1.2, 0.76, 0.45], { model: 'CoffeeTable_01' }),
  item('living', 'coffee-table-round', 'Round coffee table', [0.9, 0.9, 0.45], {
    model: 'coffee_table_round_01',
  }),
  item('living', 'ottoman', 'Ottoman', [0.88, 0.62, 0.45], { model: 'Ottoman_01' }),
  item('living', 'tv-unit', 'TV cabinet', [2.0, 0.45, 0.55], { model: 'modern_wooden_cabinet' }),
  item('living', 'tv', 'Television', [1.25, 0.25, 0.77], { build: 'tv' }),
  item('living', 'diwan', 'Diwan', [1.9, 0.8, 0.75], { build: 'diwan' }),
  item('living', 'swing', 'Indoor swing', [1.5, 0.65, 2.2], { build: 'swing' }),

  item('bedroom', 'bed-double', 'Double bed', [1.6, 2.1, 1.0], { build: 'bed' }),
  item('bedroom', 'bed-single', 'Single bed', [1.0, 2.05, 0.9], { build: 'bed' }),
  item('bedroom', 'bed-classic', 'Carved bed', [1.49, 2.04, 1.53], { model: 'GothicBed_01' }),
  item('bedroom', 'nightstand', 'Nightstand', [0.5, 0.42, 0.62], {
    model: 'ClassicNightstand_01',
  }),
  item('bedroom', 'nightstand-painted', 'Painted nightstand', [0.5, 0.45, 0.62], {
    model: 'painted_wooden_nightstand',
  }),
  item('bedroom', 'wardrobe', 'Wardrobe', [1.5, 0.6, 2.1], { build: 'wardrobe' }),
  item('bedroom', 'dresser', 'Dresser', [1.2, 0.5, 0.8], { build: 'cupboard' }),

  item('kitchen', 'counter', 'Base cabinet', [1.2, 0.6, 0.9], { build: 'counter' }),
  item('kitchen', 'sink', 'Sink cabinet', [0.9, 0.6, 0.9], { build: 'sink' }),
  item('kitchen', 'hob', 'Hob cabinet', [0.75, 0.6, 0.9], { build: 'hob' }),
  item('kitchen', 'stove', 'Cooking range', [0.5, 0.65, 0.86], { model: 'electric_stove' }),
  item('kitchen', 'fridge', 'Fridge', [0.7, 0.7, 1.8], { build: 'fridge' }),
  item('kitchen', 'wall-cabinet', 'Wall cabinet', [0.9, 0.35, 0.7], {
    build: 'cupboard',
    mount: 'wall',
    elevation: 1.45,
  }),
  item('kitchen', 'island', 'Kitchen island', [1.6, 0.9, 0.9], { build: 'counter' }),

  item('bathroom', 'toilet', 'Toilet', [0.4, 0.68, 0.78], { build: 'toilet' }),
  item('bathroom', 'vanity', 'Basin and vanity', [0.8, 0.48, 0.95], { build: 'vanity' }),
  item('bathroom', 'bathtub', 'Bathtub', [1.7, 0.75, 0.56], { build: 'bathtub' }),
  item('bathroom', 'shower', 'Shower enclosure', [0.9, 0.9, 2.0], { build: 'shower' }),
  item('bathroom', 'towel-rail', 'Towel rail', [0.55, 0.08, 0.8], {
    build: 'towelRail',
    mount: 'wall',
    elevation: 0.9,
  }),

  item('dining', 'dining-table', 'Dining table, six', [1.8, 0.95, 0.76], { model: 'dining_table' }),
  item('dining', 'table-small', 'Dining table, four', [1.2, 0.8, 0.75], { build: 'table' }),
  item('dining', 'dining-chair', 'Dining chair', [0.43, 0.55, 0.95], { model: 'dining_chair_02' }),
  item('dining', 'bench', 'Bench', [1.16, 0.42, 0.85], { model: 'painted_wooden_bench' }),
  item('dining', 'stool', 'Stool', [0.43, 0.44, 0.45], { model: 'wooden_stool_01' }),

  item('office', 'desk', 'Desk', [1.4, 0.7, 0.75], { build: 'desk' }),
  item('office', 'desk-metal', 'Steel office desk', [2.0, 0.95, 0.79], {
    model: 'metal_office_desk',
  }),
  item('office', 'office-chair', 'Office chair', [0.62, 0.62, 1.05], { build: 'officeChair' }),
  item('office', 'bookcase', 'Bookcase', [0.9, 0.32, 1.9], { build: 'bookcase' }),

  item('storage', 'drawer-cabinet', 'Tall drawer cabinet', [1.14, 0.49, 1.88], {
    model: 'drawer_cabinet',
  }),
  item('storage', 'cabinet', 'Painted cabinet', [1.19, 0.6, 1.18], {
    model: 'painted_wooden_cabinet',
  }),
  item('storage', 'display-shelves', 'Display shelves', [1.08, 0.37, 1.56], {
    model: 'wooden_display_shelves_01',
    turn: 90,
  }),
  item('storage', 'sideboard', 'Sideboard', [1.6, 0.45, 0.75], { build: 'cupboard' }),
  item('storage', 'shoe-cabinet', 'Shoe cabinet', [0.9, 0.35, 0.9], { build: 'cupboard' }),

  item('lighting', 'floor-lamp', 'Floor lamp', [0.4, 0.4, 1.6], { build: 'floorLamp', light: 0.9 }),
  item('lighting', 'pendant', 'Pendant light', [0.45, 0.45, 0.8], {
    build: 'pendant',
    mount: 'ceiling',
    light: 0.05,
  }),
  item('lighting', 'ceiling-lamp', 'Glass ceiling lamp', [0.43, 0.43, 0.75], {
    model: 'modern_ceiling_lamp_01',
    mount: 'ceiling',
    light: 0.1,
  }),
  item('lighting', 'chandelier', 'Chandelier', [0.75, 0.75, 0.8], {
    model: 'Chandelier_01',
    mount: 'ceiling',
    light: 0.3,
  }),
  item('lighting', 'desk-lamp', 'Desk lamp', [0.2, 0.61, 0.8], {
    model: 'desk_lamp_arm_01',
    mount: 'wall',
    elevation: 0.75,
    light: 0.8,
  }),
  item('lighting', 'wall-light', 'Wall light', [0.18, 0.12, 0.28], {
    build: 'wallLight',
    mount: 'wall',
    elevation: 1.6,
    light: 0.5,
  }),

  item('decoration', 'rug', 'Rug', [2.4, 1.7, 0.012], { build: 'rug', flat: true }),
  item('decoration', 'curtain', 'Curtain', [1.8, 0.1, 2.4], { build: 'curtain' }),
  item('decoration', 'plant', 'Large plant', [0.7, 0.66, 0.84], { model: 'potted_plant_02' }),
  item('decoration', 'plant-small', 'Small plant', [0.17, 0.18, 0.27], {
    model: 'potted_plant_04',
  }),
  item('decoration', 'vase', 'Ceramic vase', [0.2, 0.2, 0.4], { model: 'ceramic_vase_01' }),
  item('decoration', 'brass-vase', 'Brass vase', [0.21, 0.21, 0.53], { model: 'brass_vase_02' }),
  item('decoration', 'picture', 'Framed picture', [0.59, 0.03, 0.84], {
    build: 'artwork',
    mount: 'wall',
    elevation: 1.1,
  }),
  item('decoration', 'mirror', 'Mirror', [0.49, 0.04, 0.74], {
    model: 'ornate_mirror_01',
    mount: 'wall',
    elevation: 1.15,
  }),
  item('decoration', 'clock', 'Wall clock', [0.32, 0.05, 0.32], {
    model: 'wall_clock',
    mount: 'wall',
    elevation: 1.8,
  }),

  item('exterior', 'patio-set', 'Patio table and chair', [0.78, 1.83, 0.86], {
    model: 'outdoor_table_chair_set_01',
  }),
  item('exterior', 'planter', 'Planter box', [1.25, 0.47, 0.45], { model: 'planter_box_02' }),
  item('exterior', 'garden-bench', 'Garden bench', [1.16, 0.5, 0.89], {
    model: 'painted_wooden_bench',
  }),
  item('exterior', 'street-lamp', 'Outdoor lamp', [0.39, 0.81, 1.68], {
    model: 'street_lamp_02',
    light: 0.95,
  }),
  item('exterior', 'tree', 'Tree', [1.8, 1.8, 3.2], { build: 'tree' }),
];

const byKey = new Map(assets.map((a) => [a.key, a]));

export const findAsset = (key: string): Asset | undefined => byKey.get(key);

export function searchAssets(query: string, category: Category | ''): Asset[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return assets.filter((asset) => {
    const label = categories.find(([id]) => id === asset.category)?.[1] ?? '';
    const text = `${asset.name} ${label}`.toLowerCase();
    return (!category || asset.category === category) && words.every((w) => text.includes(w));
  });
}
