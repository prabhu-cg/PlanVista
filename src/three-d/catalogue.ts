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

export const catalogue: Material[] = [
  paint('paint-white', 'White paint', '#f4f1ea'),
  paint('paint-warm-grey', 'Warm grey paint', '#c9c2b8'),
  paint('paint-sage', 'Sage paint', '#a8b5a0'),
  paint('paint-clay', 'Clay paint', '#c98f74'),
  paint('paint-blue', 'Mist blue paint', '#a9bdc9'),
  finish('wood-oak', 'Oak', 'wood', '#c39a6b'),
  finish('wood-walnut', 'Walnut', 'wood', '#7a5539'),
  finish('tile-porcelain', 'Porcelain tile', 'tile', '#d8d5cf', 0.35),
  finish('tile-terracotta', 'Terracotta tile', 'tile', '#b96f4d'),
  finish('stone-concrete', 'Concrete', 'stone', '#a7a39c', 0.85),
  finish('stone-slate', 'Slate', 'stone', '#5b6067', 0.6),
  finish('render-sand', 'Sand render', 'other', '#d9ccb4', 0.95),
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
