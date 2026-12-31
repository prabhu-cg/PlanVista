import Dexie, { type EntityTable } from 'dexie';
import { migrateProject } from '@/shared/models/migrate';
import type { Project } from '@/shared/models/types';

export const database = new Dexie('planvista') as Dexie & {
  projects: EntityTable<Project, 'id'>;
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
