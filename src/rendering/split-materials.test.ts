import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { splitMaterials } from './split-materials';

describe('splitMaterials', () => {
  it('gives every material its own mesh, keeping its triangles and placement', () => {
    const materials = Array.from({ length: 6 }, () => new MeshStandardMaterial());
    const root = new Group();
    const box = new Mesh(new BoxGeometry(1, 2, 3), materials);
    box.position.set(4, 5, 6);
    root.add(box);
    splitMaterials(root);
    const pieces = root.children as Mesh[];
    expect(pieces.map((p) => p.material)).toEqual(materials);
    expect(pieces.every((p) => p.geometry.getAttribute('position').count === 6)).toBe(true);
    expect(pieces.every((p) => p.position.equals(box.position))).toBe(true);
  });
});
