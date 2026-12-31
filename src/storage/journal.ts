/**
 * A copy of unsaved changes, written synchronously as a page closes, in case the database
 * write doesn't finish. It is removed once the change is safely stored.
 */
import { projectSchema } from '@/shared/models/schema';
import type { Project } from '@/shared/models/types';

const key = (id: string) => `journal:${id}`;

export function writeJournal(project: Project, at = Date.now()) {
  try {
    localStorage.setItem(key(project.id), JSON.stringify({ at, project }));
  } catch {
    // Too big or blocked: the database write already under way is all there is.
  }
}

export function clearJournal(id: string) {
  try {
    localStorage.removeItem(key(id));
  } catch {
    // Nothing to clear if storage is blocked.
  }
}

/** The journalled project, if it is newer than what the database holds. */
export function readJournal(stored: Project): Project | null {
  try {
    const entry = JSON.parse(localStorage.getItem(key(stored.id)) ?? 'null') as {
      at: number;
      project: unknown;
    } | null;
    if (!entry || entry.at <= Date.parse(stored.updatedAt)) return null;
    return projectSchema.safeParse(entry.project).data ?? null;
  } catch {
    return null;
  }
}
