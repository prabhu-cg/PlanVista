import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/design-system/Button';
import { buttonClass } from '@/design-system/button-class';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import type { Project } from '@/shared/models/types';
import { useNotify } from '@/shared/notifications/context';
import { deleteProject, listProjects } from '@/storage/project-repository';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function ProjectRow({ project }: { project: Project }) {
  const notify = useNotify();
  const [confirming, setConfirming] = useState(false);

  const remove = async () => {
    try {
      await deleteProject(project.id);
      notify(`Deleted “${project.name}”.`, 'success');
    } catch (error) {
      reportError(error, 'Delete project');
      notify(toAppError(error).message, 'error');
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-3 py-4">
      <div className="min-w-48 flex-1">
        <Link
          to={`/app/editor/${project.id}`}
          className="text-base font-semibold break-all hover:underline"
        >
          {project.name}
        </Link>
        <p className="text-ink-muted">
          {project.floors.length} {project.floors.length === 1 ? 'floor' : 'floors'}, last changed{' '}
          {dateFormat.format(new Date(project.updatedAt))}
        </p>
      </div>
      {confirming ? (
        <div role="group" aria-label={`Confirm deleting ${project.name}`} className="flex gap-2">
          <Button variant="danger" onClick={remove}>
            Delete permanently
          </Button>
          <Button variant="outline" onClick={() => setConfirming(false)}>
            Keep project
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          aria-label={`Delete ${project.name}`}
          onClick={() => setConfirming(true)}
        >
          Delete
        </Button>
      )}
    </li>
  );
}

export function Dashboard() {
  useDocumentTitle('Projects');
  // Query errors are thrown during render and caught by the route error boundary.
  const list = useLiveQuery(listProjects, []);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Projects</h1>
        <Link to="/app/import" className={buttonClass('outline')}>
          Import a drawing
        </Link>
      </div>
      {!list ? (
        <p className="mt-6" role="status">
          Loading projects…
        </p>
      ) : (
        <>
          {list.unreadable > 0 && (
            <p role="alert" className="mt-4 rounded-input border border-danger bg-danger-soft p-3">
              {list.unreadable} saved {list.unreadable === 1 ? 'project' : 'projects'} couldn’t be
              read. The data is still stored in this browser and hasn’t been changed.
            </p>
          )}
          {list.projects.length === 0 ? (
            <div className="mt-6 rounded-card border border-dashed border-hairline-strong p-10 text-center">
              <p>No projects yet. Create one to start laying out a home.</p>
              <Link to="/app/new" className={`mt-4 ${buttonClass()}`}>
                Create a project
              </Link>
            </div>
          ) : (
            <ul className="mt-6 divide-y divide-hairline border-y border-hairline">
              {list.projects.map((project) => (
                <ProjectRow key={project.id} project={project} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
