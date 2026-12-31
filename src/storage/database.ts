import Dexie, { type EntityTable } from 'dexie';
import { migrateProject } from '@/shared/models/migrate';
import type { Project } from '@/shared/models/types';

/** A file a project refers to, such as the drawing it was traced from. */
export interface Asset {
  id: string;
  projectId: string;
  blob: Blob;
}

export const database = new Dexie('planvista') as Dexie & {
  projects: EntityTable<Project, 'id'>;
  assets: EntityTable<Asset, 'id'>;
};

database.version(1).stores({ projects: 'id, updatedAt' });
database
  .version(2)
  .stores({ projects: 'id, updatedAt' })
  .upgrade((tx) =>
    tx
      .table('projects')
      .toCollection()
      .modify((record, ref) => {
        ref.value = migrateProject(record);
      }),
  );
database.version(3).stores({ projects: 'id, updatedAt', assets: 'id, projectId' });
