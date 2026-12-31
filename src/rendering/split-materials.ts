/**
 * The path tracer reads one material per mesh: given several it paints surfaces with the wrong
 * ones. This swaps each such mesh for one mesh per material.
 */
import { BufferAttribute, BufferGeometry, Mesh, type Material, type Object3D } from 'three';

export function splitMaterials(root: Object3D) {
  const mixed: Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof Mesh && Array.isArray(node.material)) mixed.push(node);
  });
  for (const mesh of mixed) {
    const materials = mesh.material as Material[];
    const source = mesh.geometry as BufferGeometry;
    const flat = source.index ? source.toNonIndexed() : source;
    for (const group of flat.groups) {
      const material = materials[group.materialIndex ?? 0];
      const total = flat.getAttribute('position').count;
      const count = Math.min(group.count, total - group.start);
      if (!material || count <= 0) continue;
      const geometry = new BufferGeometry();
      for (const [name, attribute] of Object.entries(flat.attributes)) {
        const { array, itemSize, normalized } = attribute as BufferAttribute;
        const values = array.slice(group.start * itemSize, (group.start + count) * itemSize);
        geometry.setAttribute(name, new BufferAttribute(values, itemSize, normalized));
      }
      const piece = new Mesh(geometry, material);
      piece.position.copy(mesh.position);
      piece.quaternion.copy(mesh.quaternion);
      piece.scale.copy(mesh.scale);
      mesh.parent?.add(piece);
    }
    mesh.removeFromParent();
  }
}
