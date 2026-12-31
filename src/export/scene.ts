/**
 * The project as a three.js scene, with no React: exported model files and the walkthrough
 * video are both made from this. Units are metres with y up, as glTF expects.
 */
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  type Material,
  type MeshStandardMaterial,
} from 'three';
import { findAsset } from '@/assets/catalogue';
import { furnitureObject, surfaceMaterial } from '@/rendering/furniture-object';
import { loadMaps } from '@/rendering/textures';
import type { Floor, Project } from '@/shared/models/types';
import { findMaterial } from '@/three-d/catalogue';
import { generateFloor, generateRoof, type Part } from '@/three-d/generate';
import { uvs } from '@/three-d/uvs';
import { breathe } from './download';

export interface SceneOptions {
  furniture?: boolean;
  ceilings?: boolean;
  roof?: boolean;
  /** Which floors to include; all of them by default. */
  show?: (floor: Floor) => boolean;
  /** Slices one floor's walls off at a height, as the cutaway view does. */
  cut?: { floorId: string; height: number } | undefined;
  /** Ceiling-mounted items, left out where the view looks down into rooms. */
  overhead?: boolean;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

export interface BuiltScene {
  group: Group;
  /** Items whose model couldn't be loaded, so they are missing from the scene. */
  missing: string[];
}

export async function buildScene(
  project: Project,
  options: SceneOptions = {},
): Promise<BuiltScene> {
  const { furniture = true, ceilings = true, roof = true, overhead = true } = options;
  const { show = () => true, cut, onProgress, signal } = options;
  const floors = [...project.floors].sort((a, b) => a.level - b.level);
  const total = floors.reduce((sum, f) => sum + 1 + (furniture ? f.furniture.length : 0), 0);
  let done = 0;
  const step = async () => {
    signal?.throwIfAborted();
    onProgress?.(++done, total);
    await breathe();
  };

  const materials = new Map<string, MeshStandardMaterial>();
  const textures: Promise<void>[] = [];
  const materialFor = (id: string, glass: boolean) => {
    const key = `${id}${glass ? ':glass' : ''}`;
    let found = materials.get(key);
    if (!found) {
      const source = findMaterial(project, id);
      found = surfaceMaterial(source);
      found.name = glass ? 'Glazing' : source.name;
      if (source.texture) textures.push(loadMaps(source.texture).ready);
      if (glass || source.category === 'glass') {
        if (glass) found.color.set('#9fc4d8');
        Object.assign(found, { transparent: true, opacity: 0.35, side: DoubleSide });
      }
      materials.set(key, found);
    }
    return found;
  };

  const meshOf = (part: Part, name: string) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(part.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(part.normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs(part, project), 2));
    const used: Material[] = [];
    part.groups.forEach((group, i) => {
      geometry.addGroup(group.start, group.count, i);
      used.push(materialFor(part.materials[group.surface] ?? '', part.kind === 'glass'));
    });
    const mesh = new Mesh(geometry, used);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = part.kind !== 'glass';
    mesh.userData = { kind: part.kind };
    return mesh;
  };

  const nameOf = (floor: Floor, part: Part) => {
    const room = floor.rooms.find((r) => r.id === part.id);
    return `${part.kind === 'room' ? 'floor' : part.kind}${room ? ` - ${room.name}` : ''}`;
  };

  const group = new Group();
  group.name = project.name;
  const missing: string[] = [];
  for (const [index, floor] of floors.entries()) {
    if (!show(floor)) continue;
    const cutHeight = cut?.floorId === floor.id ? cut.height : undefined;
    const level = new Group();
    level.name = floor.name;
    group.add(level);
    for (const part of generateFloor(floor, floors[index - 1], { cutHeight })) {
      if (ceilings || part.kind !== 'ceiling') level.add(meshOf(part, nameOf(floor, part)));
    }
    await step();
    for (const item of furniture ? floor.furniture : []) {
      const asset = findAsset(item.catalogueKey);
      if (!overhead && asset?.mount === 'ceiling') continue;
      try {
        if (!asset) throw new Error('unknown item');
        const chosen = item.materialId ? findMaterial(project, item.materialId) : undefined;
        if (chosen?.texture) textures.push(loadMaps(chosen.texture).ready);
        const holder = new Group();
        holder.name = item.name;
        holder.position.set(item.position.x, floor.elevation + item.position.z, item.position.y);
        holder.rotation.y = (-item.rotation * Math.PI) / 180;
        holder.add(await furnitureObject(asset, item.size, chosen));
        level.add(holder);
      } catch {
        missing.push(item.name);
      }
      await step();
    }
  }
  if (roof) {
    const top = new Group();
    top.name = 'Roof';
    for (const part of generateRoof(project)) top.add(meshOf(part, 'roof'));
    if (top.children.length) group.add(top);
  }
  await Promise.all(textures);
  // surfaceMaterial assigns its maps when they arrive.
  await breathe();
  group.updateMatrixWorld(true);
  return { group, missing };
}
