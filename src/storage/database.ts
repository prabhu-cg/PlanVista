import Dexie, { type EntityTable } from 'dexie';
import type { Project } from '@/shared/models/types';

export const database = new Dexie('planvista') as Dexie & {
  projects: EntityTable<Project, 'id'>;
};

database.version(1).stores({ projects: 'id, updatedAt' });
