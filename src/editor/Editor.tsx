import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import type { Project } from '@/shared/models/types';
import { useNotify } from '@/shared/notifications/context';
import { clearJournal, readJournal } from '@/storage/journal';
import {
  getEditorPreferences,
  getView,
  type EditorPreferences,
  type SavedView,
} from '@/storage/preferences';
import { getProject, saveProject } from '@/storage/project-repository';
import { Workspace } from './Workspace';

interface Opened {
  project: Project;
  view: SavedView | undefined;
  preferences: EditorPreferences | undefined;
}
type Result = { id: string } & (Opened | { message: string });

/** Reads the project, first restoring any change that didn't reach the database last time. */
async function open(id: string): Promise<Opened & { recovered: boolean }> {
  let project = await getProject(id);
  const journal = readJournal(project);
  if (journal) {
    await saveProject(journal);
    project = await getProject(id);
  }
  clearJournal(id);
  const [view, preferences] = await Promise.all([getView(id), getEditorPreferences()]);
  return { project, view, preferences, recovered: Boolean(journal) };
}

export function Editor() {
  const { projectId = '' } = useParams();
  const [result, setResult] = useState<Result>();
  const notify = useNotify();

  // Loaded once: from here the geometry store owns the project and writes it back.
  useEffect(() => {
    let current = true;
    open(projectId).then(
      ({ recovered, ...opened }) => {
        if (!current) return;
        if (recovered) notify('Recovered changes from your last session.', 'success');
        setResult({ id: projectId, ...opened });
      },
      (error: unknown) => {
        reportError(error, 'Open project');
        const { message } = toAppError(error, 'The project couldn’t be opened.');
        if (current) setResult({ id: projectId, message });
      },
    );
    return () => {
      current = false;
    };
  }, [projectId, notify]);

  const loaded = result?.id === projectId ? result : undefined;
  useDocumentTitle(loaded && 'project' in loaded ? loaded.project.name : 'Editor');

  if (!loaded) {
    return (
      <p className="p-8" role="status">
        Opening project…
      </p>
    );
  }
  if (!('project' in loaded)) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-2xl">Can’t open this project</h1>
        <p className="mt-3">{loaded.message}</p>
        <Link to="/app" className={`mt-6 ${buttonClass()}`}>
          Back to projects
        </Link>
      </div>
    );
  }
  return (
    <Workspace
      key={loaded.project.id}
      initial={loaded.project}
      view={loaded.view}
      preferences={loaded.preferences}
    />
  );
}
