/** The only way the application reads or writes projects. */
import { AppError, toAppError } from '@/shared/errors/app-error';
import { projectSchema } from '@/shared/models/schema';
import type { Project } from '@/shared/models/types';
import { database, type Asset } from './database';

export interface ProjectList {
  projects: Project[];
  /** Records that failed validation. They are kept on disk and never overwritten. */
  unreadable: number;
}

function validate(project: Project): Project {
  const result = projectSchema.safeParse(project);
  if (!result.success) {
    throw new AppError('invalid-data', 'This project has invalid data and was not saved.', {
      cause: result.error,
    });
  }
  return result.data;
}

export async function listProjects(): Promise<ProjectList> {
  const records = await database.projects.orderBy('updatedAt').reverse().toArray();
  const projects: Project[] = [];
  for (const record of records) {
    const result = projectSchema.safeParse(record);
    if (result.success) projects.push(result.data);
  }
  return { projects, unreadable: records.length - projects.length };
}

export async function getProject(id: string): Promise<Project> {
  const record = await database.projects.get(id);
  if (!record) {
    throw new AppError('not-found', 'This project isn’t saved in this browser.');
  }
  const result = projectSchema.safeParse(record);
  if (!result.success) {
    throw new AppError('invalid-data', 'This project is damaged and can’t be opened.', {
      cause: result.error,
    });
  }
  return result.data;
}

export async function addProject(project: Project, assets: Asset[] = []): Promise<void> {
  const valid = validate(project);
  try {
    await database.transaction('rw', database.projects, database.assets, async () => {
      await database.assets.bulkAdd(assets);
      await database.projects.add(valid);
    });
  } catch (error) {
    throw toAppError(error, 'The project couldn’t be saved.');
  }
}

export async function updateProject(
  id: string,
  change: (project: Project) => Project,
): Promise<void> {
  try {
    await database.transaction('rw', database.projects, async () => {
      const next = change(await getProject(id));
      await database.projects.put(validate({ ...next, updatedAt: new Date().toISOString() }));
    });
  } catch (error) {
    throw toAppError(error, 'Your change couldn’t be saved.');
  }
}

export async function deleteProject(id: string): Promise<void> {
  try {
    await database.transaction(
      'rw',
      database.projects,
      database.assets,
      database.preferences,
      async () => {
        await database.assets.where('projectId').equals(id).delete();
        await database.preferences.delete(`view:${id}`);
        await database.projects.delete(id);
      },
    );
  } catch (error) {
    throw toAppError(error, 'The project couldn’t be deleted.');
  }
}

/** Storage being full is the failure a person can do something about. */
function saveFailure(error: unknown, message: string) {
  const full = /quota/i.test(`${(error as Error)?.name} ${(error as Error)?.message}`);
  return full
    ? new AppError(
        'unknown',
        'This browser’s storage is full. Export your projects, then delete some to free space.',
        { cause: error },
      )
    : toAppError(error, message);
}

/** Writes the editor's copy of a project. The last writer wins. */
export async function saveProject(project: Project): Promise<void> {
  const valid = validate({ ...project, updatedAt: new Date().toISOString() });
  try {
    await database.projects.put(valid);
  } catch (error) {
    throw saveFailure(error, 'Your changes couldn’t be saved.');
  }
}

export async function getAsset(id: string): Promise<Blob | null> {
  return (await database.assets.get(id))?.blob ?? null;
}

export async function getProjectAssets(id: string): Promise<Asset[]> {
  return database.assets.where('projectId').equals(id).toArray();
}

/**
 * Stores a copy of a project and its files under new ids, so it can never overwrite the
 * original or anything else already saved.
 */
export async function addCopy(
  project: Project,
  assets: { id: string; blob: Blob }[],
  name = project.name,
): Promise<Project> {
  const id = crypto.randomUUID();
  const ids = new Map(assets.map((a) => [a.id, crypto.randomUUID()]));
  const now = new Date().toISOString();
  const copy: Project = {
    ...project,
    id,
    name: name.slice(0, 80).trim(),
    updatedAt: now,
    floors: project.floors.map((f) => {
      if (!f.reference) return f;
      const assetId = ids.get(f.reference.assetId);
      if (assetId) return { ...f, reference: { ...f.reference, assetId } };
      // The drawing didn't come with it.
      const floor = { ...f };
      delete floor.reference;
      return floor;
    }),
  };
  await addProject(
    copy,
    assets.map((a) => ({ id: ids.get(a.id) as string, projectId: id, blob: a.blob })),
  );
  return copy;
}

export async function duplicateProject(id: string): Promise<Project> {
  const project = await getProject(id);
  return addCopy(project, await getProjectAssets(id), `${project.name.slice(0, 75)} copy`);
}
