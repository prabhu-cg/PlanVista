import type { Project } from '@/shared/models/types';
import { findMaterial } from './catalogue';
import type { Part } from './generate';

/** Texture coordinates in metres, projected along whichever axis each face looks down. */
export function uvs(part: Part, project: Project) {
  const uv = new Float32Array((part.positions.length / 3) * 2);
  for (const group of part.groups) {
    const scale = findMaterial(project, part.materials[group.surface] ?? '').textureScale ?? 1;
    for (let i = group.start; i < group.start + group.count; i++) {
      const [x = 0, y = 0, z = 0] = part.positions.slice(i * 3, i * 3 + 3);
      const [nx = 0, ny = 0, nz = 0] = part.normals.slice(i * 3, i * 3 + 3);
      const flat = Math.abs(ny) > 0.7;
      const alongZ = !flat && Math.abs(nx) > Math.abs(nz);
      uv[i * 2] = (alongZ ? z : x) / scale;
      uv[i * 2 + 1] = (flat ? z : y) / scale;
    }
  }
  return uv;
}
