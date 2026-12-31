import { describe, expect, it } from 'vitest';
import { assets, categories, findAsset, searchAssets } from '@/assets/catalogue';
import { builders } from '@/assets/parts';
import { applyTemplate, templates } from '@/floorplan/templates';
import {
  addFurniture,
  clashes,
  expandGroups,
  groupFurniture,
  rotateFurniture,
  snapToWall,
} from '@/geometry/furniture';
import { addRoom, copyItems, pasteItems, removeItems } from '@/geometry/operations';
import { createFloor, createProject } from '@/shared/models/factory';
import { floorSchema } from '@/shared/models/schema';
import { catalogue } from '@/three-d/catalogue';
import manifest from '../../public/asset-licences.json';
import { arrangeRoom } from './arrange';
import { applyProposal, arrangementProposal } from './assistant';
import { presets } from './presets';

const shipped = Object.keys(
  import.meta.glob('../../public/{models/*/*.gltf,textures/*/color.jpg}', { query: '?url' }),
);
const sofa = findAsset('sofa')!;
const room = () => addRoom(createFloor(0), { x: 0, y: 0 }, { x: 5, y: 4 });

describe('the library', () => {
  it('covers every category, with real sizes and unique keys', () => {
    for (const [category] of categories) {
      expect(
        assets.some((a) => a.category === category),
        category,
      ).toBe(true);
    }
    expect(new Set(assets.map((a) => a.key)).size).toBe(assets.length);
    for (const asset of assets) {
      for (const side of Object.values(asset.size)) expect(side).toBeGreaterThan(0);
      expect(Boolean(asset.model) !== Boolean(asset.build), asset.key).toBe(true);
      if (asset.build) expect(builders[asset.build](asset.size).length).toBeGreaterThan(0);
    }
  });

  it('records a licence and source for every downloaded model and texture', () => {
    const used = [
      ...assets.flatMap((a) => (a.model ? [`models/${a.model}/${a.model}.gltf`] : [])),
      ...catalogue.flatMap((m) => (m.texture ? [`textures/${m.texture}/color.jpg`] : [])),
    ];
    for (const file of used) {
      expect(shipped, file).toContain(`../../public/${file}`);
      const entry = manifest.find((e) => e.id === file.split('/')[1]);
      expect(entry?.licence, file).toBe('CC0-1.0');
      expect(entry?.source).toContain('polyhaven.com');
    }
  });

  it('is searchable by name and category', () => {
    expect(searchAssets('sofa', '').length).toBeGreaterThan(1);
    expect(searchAssets('', 'bathroom').every((a) => a.category === 'bathroom')).toBe(true);
    expect(searchAssets('bedroom wardrobe', '')).toHaveLength(1);
  });
});

describe('placing furniture', () => {
  it('backs onto a nearby wall and turns to face into the room', () => {
    const floor = room();
    const snapped = snapToWall(floor, {
      position: { x: 0.6, y: 2 },
      rotation: 0,
      size: sofa.size,
    });
    expect(snapped.rotation).toBe(270);
    // The wall's face, plus half the sofa's depth.
    expect(snapped.position.x).toBeCloseTo(floor.walls[0]!.thickness / 2 + sofa.size.depth / 2);
  });

  it('warns about overlaps, walls and doorways, but not rugs', () => {
    let floor = addFurniture(room(), sofa, { x: 2.5, y: 2 }).floor;
    expect(clashes(floor)).toEqual([]);
    floor = addFurniture(floor, findAsset('rug')!, { x: 2.5, y: 2 }).floor;
    expect(clashes(floor)).toEqual([]);
    floor = addFurniture(floor, sofa, { x: 3, y: 2.2 }).floor;
    expect(clashes(floor)[0]!.message).toContain('overlaps');
    floor = addFurniture(room(), sofa, { x: 0, y: 2 }).floor;
    expect(clashes(floor)[0]!.message).toContain('wall');
  });

  it('groups, rotates, copies and deletes items, and survives saving', () => {
    let floor = addFurniture(room(), sofa, { x: 1, y: 1 }).floor;
    floor = addFurniture(floor, findAsset('coffee-table')!, { x: 3, y: 1 }).floor;
    const [a, b] = floor.furniture;
    floor = groupFurniture(floor, new Set([a!.id, b!.id]), true);
    expect(expandGroups(floor, new Set([a!.id])).size).toBe(2);
    floor = rotateFurniture(floor, new Set([a!.id, b!.id]), 90);
    expect(floor.furniture[0]!.position).toMatchObject({ x: 2, y: 0 });
    expect(floor.furniture[0]!.rotation).toBe(90);
    const pasted = pasteItems(floor, copyItems(floor, new Set([a!.id, b!.id])), { x: 0, y: 2 });
    expect(pasted.floor.furniture).toHaveLength(4);
    expect(new Set(pasted.floor.furniture.map((f) => f.groupId)).size).toBe(2);
    expect(floorSchema.parse(pasted.floor).furniture).toHaveLength(4);
    expect(removeItems(floor, new Set([a!.id])).furniture).toHaveLength(1);
  });
});

describe.each(presets)('the $name style', (preset) => {
  it('furnishes every room of every template without clashes', () => {
    for (const template of templates) {
      let floor = applyTemplate(createProject({ name: 'T', floorCount: 1 }).floors[0]!, template);
      for (const r of floor.rooms) {
        floor = applyProposal(floor, arrangementProposal(floor, r.id, preset.id));
      }
      expect(clashes(floor), template.name).toEqual([]);
      expect(floor.furniture.length).toBeGreaterThan(3);
      expect(floorSchema.parse(floor)).toBeTruthy();
    }
  });
});

describe('proposals', () => {
  const home = applyTemplate(
    createFloor(0),
    templates.find((t) => t.id === '2bhk')!,
  );

  it('change finishes and furniture, never the architecture', () => {
    const target = home.rooms.find((r) => r.type === 'bedroom')!;
    const next = applyProposal(home, arrangementProposal(home, target.id, 'luxury'));
    expect(next.walls).toBe(home.walls);
    expect(next.openings).toBe(home.openings);
    expect(next.rooms.map((r) => r.polygon)).toEqual(home.rooms.map((r) => r.polygon));
    expect(next.rooms.find((r) => r.id === target.id)!.style).toBe('luxury');
    expect(next.furniture.some((f) => f.catalogueKey.startsWith('bed'))).toBe(true);
    expect(next.furniture.every((f) => f.roomId === target.id)).toBe(true);
  });

  it('give the same layout each time', () => {
    const id = home.rooms[0]!.id;
    const layout = () => arrangeRoom(home, id, 'indian').map((f) => [f.catalogueKey, f.position]);
    expect(layout()).toEqual(layout());
  });
});
