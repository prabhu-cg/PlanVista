/** GLB, glTF and OBJ files of the whole building. */
import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import {
  Matrix3,
  Mesh,
  Vector3,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { AppError } from '@/shared/errors/app-error';
import { breathe } from './download';

export async function toGlb(scene: Object3D): Promise<Blob> {
  const result = await new GLTFExporter().parseAsync(scene, { binary: true });
  return new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
}

/** A single .gltf file with its geometry and textures embedded. */
export async function toGltf(scene: Object3D): Promise<Blob> {
  const result = await new GLTFExporter().parseAsync(scene, { binary: false });
  return new Blob([JSON.stringify(result)], { type: 'model/gltf+json' });
}

async function textureBytes(texture: Texture): Promise<Uint8Array | null> {
  const image = texture.image as CanvasImageSource & { width: number; height: number };
  if (!image?.width) return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d')?.drawImage(image, 0, 0);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
  return blob && new Uint8Array(await blob.arrayBuffer());
}

/** OBJ repeats every copy of a model, so a very detailed home would run to gigabytes. */
export const OBJ_TRIANGLE_LIMIT = 4_000_000;

const trianglesOf = (mesh: Mesh) =>
  (mesh.geometry.index ?? mesh.geometry.getAttribute('position')).count / 3;

/** The OBJ text of one mesh, in world space. `base` counts what earlier meshes wrote. */
function meshText(
  mesh: Mesh,
  base: { v: number; vt: number; vn: number },
  nameOf: (material: MeshStandardMaterial) => string,
): string {
  const { geometry } = mesh;
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const normal = geometry.getAttribute('normal');
  const lines = [`o ${mesh.name.replace(/\s+/g, '_') || 'part'}`];
  const point = new Vector3();
  const turn = new Matrix3().getNormalMatrix(mesh.matrixWorld);
  const n = (value: number) => Math.round(value * 1e4) / 1e4;

  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    lines.push(`v ${n(point.x)} ${n(point.y)} ${n(point.z)}`);
  }
  if (uv) {
    for (let i = 0; i < uv.count; i++) lines.push(`vt ${n(uv.getX(i))} ${n(uv.getY(i))}`);
  }
  if (normal) {
    for (let i = 0; i < normal.count; i++) {
      point.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      lines.push(`vn ${n(point.x)} ${n(point.y)} ${n(point.z)}`);
    }
  }

  const materials = [mesh.material].flat() as MeshStandardMaterial[];
  const { index } = geometry;
  const count = (index ?? position).count;
  // A mesh with several materials says which corners take which.
  const groups =
    Array.isArray(mesh.material) && geometry.groups.length
      ? geometry.groups
      : [{ start: 0, count, materialIndex: 0 }];
  const corner = (at: number) => {
    const j = (index ? index.getX(at) : at) + 1;
    if (!uv && !normal) return `${base.v + j}`;
    return `${base.v + j}/${uv ? base.vt + j : ''}${normal ? `/${base.vn + j}` : ''}`;
  };
  for (const group of groups) {
    const material = materials[group.materialIndex ?? 0];
    if (material) lines.push(`usemtl ${nameOf(material)}`);
    const end = Math.min(count, group.start + group.count);
    for (let at = group.start; at + 2 < end; at += 3) {
      lines.push(`f ${corner(at)} ${corner(at + 1)} ${corner(at + 2)}`);
    }
  }
  base.v += position.count;
  base.vt += uv?.count ?? 0;
  base.vn += normal?.count ?? 0;
  return `${lines.join('\n')}\n`;
}

/**
 * OBJ with its MTL and colour textures, zipped. The format has no physically based materials,
 * glass opacity aside, and no object hierarchy. The text is compressed mesh by mesh, so it is
 * never held whole and the page stays responsive.
 */
export async function toObjZip(
  scene: Object3D,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  scene.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  scene.traverseVisible((node) => {
    if (node instanceof Mesh) meshes.push(node);
  });
  const triangles = meshes.reduce((sum, m) => sum + trianglesOf(m), 0);
  if (triangles > OBJ_TRIANGLE_LIMIT) {
    throw new AppError(
      'validation',
      'This home is too detailed for OBJ, which repeats every copy of each item. Choose GLB, or turn off Include furniture.',
    );
  }

  const chunks: BlobPart[] = [];
  let failure: unknown;
  const archive = new Zip((error, data) => {
    if (error) failure = error;
    else chunks.push(data as BlobPart);
  });
  const names = new Map<MeshStandardMaterial, string>();
  const nameOf = (material: MeshStandardMaterial) => {
    let name = names.get(material);
    if (!name) {
      name = `m${names.size}_${material.name.replace(/\W+/g, '_') || 'surface'}`;
      names.set(material, name);
    }
    return name;
  };

  const model = new ZipDeflate('model.obj', { level: 4 });
  archive.add(model);
  model.push(strToU8('mtllib model.mtl\n'));
  const base = { v: 0, vt: 0, vn: 0 };
  let done = 0;
  for (const mesh of meshes) {
    signal?.throwIfAborted();
    model.push(strToU8(meshText(mesh, base, nameOf)));
    done += trianglesOf(mesh);
    onProgress?.(done / triangles);
    await breathe();
  }
  model.push(new Uint8Array(), true);

  const add = (path: string, bytes: Uint8Array) => {
    // Textures are already compressed.
    const file = path.endsWith('.jpg')
      ? new ZipPassThrough(path)
      : new ZipDeflate(path, { level: 6 });
    archive.add(file);
    file.push(bytes, true);
  };
  const textures = new Map<Texture, string>();
  let mtl = '';
  for (const [material, name] of names) {
    const { r, g, b } = material.color.clone().convertLinearToSRGB();
    mtl += `newmtl ${name}\nKd ${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)}\n`;
    if (material.transparent) mtl += `d ${material.opacity}\n`;
    if (material.map) {
      let path = textures.get(material.map);
      if (!path) {
        const bytes = await textureBytes(material.map);
        if (bytes) {
          path = `textures/t${textures.size}.jpg`;
          textures.set(material.map, path);
          add(path, bytes);
        }
      }
      if (path) mtl += `map_Kd ${path}\n`;
    }
    mtl += '\n';
  }
  add('model.mtl', strToU8(mtl));
  archive.end();
  if (failure) {
    throw new AppError('unknown', 'The OBJ file couldn’t be made.', { cause: failure });
  }
  return new Blob(chunks, { type: 'application/zip' });
}
