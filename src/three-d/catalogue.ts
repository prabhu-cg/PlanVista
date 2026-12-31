/** Finishes that can be applied to the model. These are colours of real materials, not UI. */
import type { Material, Project } from '@/shared/models/types';

const paint = (id: string, name: string, color: string): Material => ({
  id,
  name,
  category: 'paint',
  color,
  roughness: 0.9,
  metalness: 0,
});
const finish = (
  id: string,
  name: string,
  category: Material['category'],
  color: string,
  roughness = 0.7,
): Material => ({ id, name, category, color, roughness, metalness: 0 });

/** A finish with PBR maps in public/textures; `color` multiplies the colour map. */
const textured = (
  id: string,
  name: string,
  category: Material['category'],
  texture: string,
  textureScale: number,
  roughness: number,
  color = '#ffffff',
  metalness = 0,
): Material => ({ id, name, category, color, roughness, metalness, texture, textureScale });

export const catalogue: Material[] = [
  paint('paint-white', 'White paint', '#f4f1ea'),
  paint('paint-warm-grey', 'Warm grey paint', '#c9c2b8'),
  paint('paint-sage', 'Sage paint', '#a8b5a0'),
  paint('paint-clay', 'Clay paint', '#c98f74'),
  paint('paint-blue', 'Mist blue paint', '#a9bdc9'),
  paint('paint-ochre', 'Turmeric paint', '#d6a24a'),
  paint('paint-navy', 'Deep blue paint', '#3d4c63'),
  paint('paint-charcoal', 'Charcoal paint', '#4a4844'),
  paint('paint-cream', 'Cream paint', '#efe4c8'),
  textured('plaster', 'Lime plaster', 'paint', 'grey_plaster_02', 2.4, 0.95),
  finish('wood-oak', 'Oak', 'wood', '#c39a6b'),
  finish('wood-walnut', 'Walnut', 'wood', '#7a5539'),
  textured(
    'floor-herringbone',
    'Herringbone parquet',
    'flooring',
    'herringbone_parquet',
    1.8,
    0.55,
  ),
  textured('floor-diagonal', 'Diagonal parquet', 'flooring', 'diagonal_parquet', 1.8, 0.55),
  textured('marble-white', 'White marble', 'marble', 'marble_01', 1.6, 0.18),
  textured('granite-tile', 'Granite', 'granite', 'granite_tile', 1.6, 0.3),
  finish('tile-porcelain', 'Porcelain tile', 'tile', '#d8d5cf', 0.35),
  finish('tile-terracotta', 'Terracotta tile', 'tile', '#b96f4d'),
  textured('tile-ceramic', 'Ceramic tiles', 'tile', 'interior_tiles', 1.4, 0.3),
  textured('brick', 'Factory brick', 'tile', 'factory_brick', 2, 0.9),
  finish('stone-concrete', 'Concrete', 'concrete', '#a7a39c', 0.85),
  textured('concrete-polished', 'Polished concrete', 'concrete', 'concrete_floor_02', 2.5, 0.45),
  finish('stone-slate', 'Slate', 'stone', '#5b6067', 0.6),
  { ...finish('glass-clear', 'Glass', 'glass', '#bcd6e2', 0.05) },
  { ...finish('metal-steel', 'Brushed steel', 'metal', '#b9bcc0', 0.35), metalness: 0.9 },
  { ...finish('metal-brass', 'Brass', 'metal', '#c8a256', 0.3), metalness: 0.9 },
  { ...finish('metal-black', 'Black steel', 'metal', '#2b2b2d', 0.45), metalness: 0.8 },
  textured('metal-plate', 'Plate steel', 'metal', 'metal_plate_02', 1.2, 0.5, '#ffffff', 0.6),
  textured('fabric-linen', 'Natural linen', 'fabric', 'hessian_230', 0.5, 1),
  textured('fabric-woven', 'Patterned cotton', 'fabric', 'fabric_pattern_07', 0.6, 0.95),
  finish('fabric-grey', 'Grey fabric', 'fabric', '#8d8a86', 1),
  finish('fabric-teal', 'Teal fabric', 'fabric', '#3f7a78', 1),
  finish('fabric-mustard', 'Mustard fabric', 'fabric', '#c8992f', 1),
  finish('fabric-maroon', 'Maroon fabric', 'fabric', '#8a3a3c', 1),
  finish('fabric-ivory', 'Ivory fabric', 'fabric', '#e8e0cf', 1),
  finish('render-sand', 'Sand render', 'other', '#d9ccb4', 0.95),
];

export const materialsFor = (...categories: Material['category'][]): [string, string][] => [
  ['', 'Default'],
  ...catalogue
    .filter((m) => categories.includes(m.category))
    .map((m): [string, string] => [m.id, m.name]),
];

/** What a surface gets when nothing has been chosen. */
export const defaults = {
  wall: 'paint-white',
  exterior: 'render-sand',
  floor: 'wood-oak',
  ceiling: 'paint-white',
  slab: 'stone-concrete',
  door: 'wood-walnut',
  window: 'paint-white',
  stair: 'wood-oak',
  roof: 'stone-slate',
} as const;

export function findMaterial(project: Pick<Project, 'materials'>, id: string): Material {
  return (
    project.materials.find((m) => m.id === id) ??
    catalogue.find((m) => m.id === id) ??
    (catalogue[0] as Material)
  );
}

/** Copies a catalogue finish into the project the first time it is used. */
export function withMaterial(project: Project, id: string): Project {
  const found = catalogue.find((m) => m.id === id);
  if (!found || project.materials.some((m) => m.id === id)) return project;
  return { ...project, materials: [...project.materials, found] };
}

export function materialOptions(project: Pick<Project, 'materials'>): [string, string][] {
  const all = new Map([...catalogue, ...project.materials].map((m) => [m.id, m.name]));
  return [['', 'Default'], ...all];
}
