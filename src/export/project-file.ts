/**
 * The .planvista file: a zip holding manifest.json, project.json and the files the project
 * refers to (such as traced drawings) as ordinary binary entries, never as text inside JSON.
 *
 * `formatVersion` covers this container; `project.schemaVersion` covers the data inside it.
 */
import { strFromU8, strToU8, unzip, type Unzipped, type Zippable, zip } from 'fflate';
import { z } from 'zod';
import { findAsset } from '@/assets/catalogue';
import { AppError } from '@/shared/errors/app-error';
import { migrateProject } from '@/shared/models/migrate';
import { projectSchema } from '@/shared/models/schema';
import type { Project } from '@/shared/models/types';
import { findMaterial } from '@/three-d/catalogue';

const zipFiles = (files: Zippable) =>
  new Promise<Blob>((resolve, reject) =>
    zip(files, (error, data) =>
      error ? reject(error) : resolve(new Blob([data as BlobPart], { type: 'application/zip' })),
    ),
  );

export const FORMAT_VERSION = 1;
export const EXTENSION = 'planvista';
const MAX_BYTES = 200 * 1024 * 1024;
const MAX_FILES = 500;

export interface FileAsset {
  id: string;
  blob: Blob;
}

const manifestSchema = z.object({
  format: z.literal('planvista'),
  formatVersion: z.number().int().positive(),
  exportedAt: z.string(),
  project: z.object({ name: z.string(), createdAt: z.string(), updatedAt: z.string() }),
  assets: z.array(
    z.object({
      id: z.string().min(1),
      path: z.string().regex(/^assets\/[\w.-]+$/),
      type: z.enum(['image/png', 'image/jpeg', 'application/pdf']),
    }),
  ),
  /** The built-in library items and textures the project uses, so another app can tell. */
  references: z.object({ furniture: z.array(z.string()), textures: z.array(z.string()) }),
});

/** Every finish the project names, resolved, so the file says what each one looks like. */
function withReferencedMaterials(project: Project): Project {
  const ids = new Set<string>();
  for (const floor of project.floors) {
    for (const r of floor.rooms) {
      for (const id of [r.wallMaterialId, r.floorMaterialId, r.ceilingMaterialId]) {
        if (id) ids.add(id);
      }
    }
    for (const item of [...floor.walls, ...floor.openings, ...floor.furniture]) {
      if (item.materialId) ids.add(item.materialId);
    }
  }
  if (project.roof?.materialId) ids.add(project.roof.materialId);
  const have = new Set(project.materials.map((m) => m.id));
  const added = [...ids].filter((id) => !have.has(id)).map((id) => findMaterial(project, id));
  const unique = [...new Map(added.map((m) => [m.id, m])).values()];
  return unique.length ? { ...project, materials: [...project.materials, ...unique] } : project;
}

export async function packProject(project: Project, assets: FileAsset[]): Promise<Blob> {
  const complete = withReferencedMaterials(project);
  const files: Zippable = {};
  const listed = [];
  for (const [i, asset] of assets.entries()) {
    const path = `assets/${i}`;
    files[path] = new Uint8Array(await asset.blob.arrayBuffer());
    listed.push({ id: asset.id, path, type: asset.blob.type });
  }
  const unique = (list: string[]) => [...new Set(list)].sort();
  const manifest = {
    format: 'planvista',
    formatVersion: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    project: {
      name: project.name,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    },
    assets: listed,
    references: {
      furniture: unique(
        project.floors.flatMap((f) =>
          f.furniture.map((i) => findAsset(i.catalogueKey)?.key ?? i.catalogueKey),
        ),
      ),
      textures: unique(complete.materials.flatMap((m) => (m.texture ? [m.texture] : []))),
    },
  };
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  files['project.json'] = strToU8(JSON.stringify(complete));
  return zipFiles(files);
}

/** Refuses oversized contents before inflating them. */
function open(bytes: Uint8Array): Promise<Unzipped> {
  let total = 0;
  let count = 0;
  return new Promise((resolve, reject) => {
    unzip(
      bytes,
      {
        filter: (file) => {
          total += file.originalSize;
          count += 1;
          if (total > MAX_BYTES || count > MAX_FILES) {
            reject(new AppError('invalid-data', 'This file is too large to open.'));
            return false;
          }
          return true;
        },
      },
      (error, data) => (error ? reject(error) : resolve(data)),
    );
  });
}

function json(files: Unzipped, name: string): unknown {
  const entry = files[name];
  if (!entry) throw new Error(`missing ${name}`);
  return JSON.parse(strFromU8(entry));
}

/** Reads and checks a .planvista file. Nothing is stored; the caller decides what to do. */
export async function readProjectFile(
  file: Blob,
): Promise<{ project: Project; assets: FileAsset[] }> {
  const damaged = 'This isn’t a PlanVista project file, or it is damaged.';
  if (file.size > MAX_BYTES) throw new AppError('invalid-data', 'This file is too large to open.');
  try {
    const files = await open(new Uint8Array(await file.arrayBuffer()));
    const raw = json(files, 'manifest.json') as { format?: unknown; formatVersion?: unknown };
    if (raw.format === 'planvista' && Number(raw.formatVersion) > FORMAT_VERSION) {
      throw new AppError(
        'invalid-data',
        'This file was made by a newer version of PlanVista. Reload the app and try again.',
      );
    }
    const manifest = manifestSchema.parse(raw);
    const project = projectSchema.parse(migrateProject(json(files, 'project.json')));
    const assets = manifest.assets.map((a) => {
      const data = files[a.path];
      if (!data) throw new Error(`missing ${a.path}`);
      return { id: a.id, blob: new Blob([data as BlobPart], { type: a.type }) };
    });
    return { project, assets };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('invalid-data', damaged, { cause: error });
  }
}
