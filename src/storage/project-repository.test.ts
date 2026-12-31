import { beforeEach, describe, expect, it } from 'vitest';
import { createProject } from '@/shared/models/factory';
import { database } from './database';
import {
  addProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from './project-repository';

beforeEach(() => database.projects.clear());

describe('project repository', () => {
  it('saves, updates and deletes a project', async () => {
    const project = createProject({ name: 'Flat' });
    await addProject(project);
    await updateProject(project.id, (p) => ({ ...p, name: 'House' }));
    expect((await getProject(project.id)).name).toBe('House');
    await deleteProject(project.id);
    await expect(getProject(project.id)).rejects.toMatchObject({ code: 'not-found' });
  });

  it('refuses an invalid change and keeps the saved project', async () => {
    const project = createProject({ name: 'Flat' });
    await addProject(project);
    await expect(updateProject(project.id, (p) => ({ ...p, name: '' }))).rejects.toMatchObject({
      code: 'invalid-data',
    });
    expect((await getProject(project.id)).name).toBe('Flat');
  });

  it('counts damaged records without deleting them', async () => {
    await addProject(createProject({ name: 'Good' }));
    await database.projects.add({ id: 'bad', updatedAt: '2026-01-01' } as never);
    const list = await listProjects();
    expect(list.projects).toHaveLength(1);
    expect(list.unreadable).toBe(1);
    expect(await database.projects.count()).toBe(2);
  });
});
