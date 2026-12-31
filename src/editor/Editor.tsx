import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import type { Project } from '@/shared/models/types';
import { getProject } from '@/storage/project-repository';
import { Workspace } from './Workspace';

type Result = { id: string } & ({ project: Project } | { message: string });

export function Editor() {
  const { projectId = '' } = useParams();
  const [result, setResult] = useState<Result>();

  // Loaded once: from here the geometry store owns the project and writes it back.
  useEffect(() => {
    let current = true;
    getProject(projectId).then(
      (project) => current && setResult({ id: projectId, project }),
      (error: unknown) => {
        reportError(error, 'Open project');
        const { message } = toAppError(error, 'The project couldn’t be opened.');
        if (current) setResult({ id: projectId, message });
      },
    );
    return () => {
      current = false;
    };
  }, [projectId]);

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
  return <Workspace key={loaded.project.id} initial={loaded.project} />;
}
