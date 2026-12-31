import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useOutletContext } from 'react-router';
import { Button } from '@/design-system/Button';
import { buttonClass } from '@/design-system/button-class';
import { ExportDialog } from '@/export/ExportDialog';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { projectNameSchema } from '@/shared/models/schema';
import type { Project } from '@/shared/models/types';
import {
  addCopy,
  deleteProject,
  duplicateProject,
  listProjects,
  updateProject,
} from '@/storage/project-repository';
import type { AppActions } from './app-actions';
import { PlanThumbnail } from './PlanThumbnail';
import { describeArea, describeSize } from './summary';
import { useProjectActions } from './useProjectActions';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
/** Drawing hundreds of thumbnails at once would stall the page. */
const PAGE = 30;

function Rename({ project, onDone }: { project: Project; onDone: () => void }) {
  const run = useProjectActions();
  const [name, setName] = useState(project.name);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = projectNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Enter a name.');
    const saved = await run(async () => {
      await updateProject(project.id, (p) => ({ ...p, name: parsed.data }));
      return `Renamed to “${parsed.data}”.`;
    }, 'The project couldn’t be renamed.');
    if (saved) onDone();
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <input
        aria-label="New project name"
        // The field appears because Rename was just chosen.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onDone()}
        className="min-h-9 min-w-0 flex-1 rounded-input border border-control bg-card px-2 text-base text-ink-strong"
      />
      <Button type="submit">Save name</Button>
      <Button variant="ghost" onClick={onDone}>
        Cancel
      </Button>
      {error && (
        <p role="alert" className="w-full text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

/** Every action for a project, behind one button. */
function MoreActions({
  name,
  actions,
  settings,
}: {
  name: string;
  actions: [label: string, run: () => void, danger?: boolean][];
  settings: string;
}) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!host.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const item = 'block w-full rounded-input px-3 py-2 text-left font-medium hover:bg-sand';
  return (
    <div ref={host} className="relative shrink-0">
      <button
        ref={button}
        type="button"
        aria-label={`More actions for ${name}`}
        aria-expanded={open}
        title="More actions"
        onClick={() => setOpen(!open)}
        className="flex size-9 items-center justify-center rounded-full text-ink-strong hover:bg-sand aria-expanded:bg-sand"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-current">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open && (
        <ul
          aria-label={`Actions for ${name}`}
          className="absolute top-full right-0 z-10 mt-1 w-44 rounded-menu border border-hairline-strong bg-card p-1"
        >
          {actions
            .filter(([, , danger]) => !danger)
            .map(([label, run]) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    run();
                  }}
                  className={`${item} text-ink-strong`}
                >
                  {label}
                </button>
              </li>
            ))}
          <li>
            <Link to={settings} className={`${item} text-ink-strong`}>
              Settings
            </Link>
          </li>
          {actions
            .filter(([, , isDanger]) => isDanger)
            .map(([label, run]) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    run();
                  }}
                  className={`${item} text-danger`}
                >
                  {label}
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

function ProjectCard({ project, onExport }: { project: Project; onExport: () => void }) {
  const run = useProjectActions();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'idle' | 'rename' | 'delete'>('idle');
  const ground = [...project.floors].sort((a, b) => a.level - b.level)[0];
  const open = `/app/editor/${project.id}`;
  const count = project.floors.length;

  return (
    <li
      data-testid="project-card"
      className="flex flex-col rounded-card border border-hairline-strong bg-card"
    >
      {ground && (
        <Link
          to={open}
          tabIndex={-1}
          aria-hidden="true"
          className="block overflow-hidden rounded-t-card border-b border-hairline"
        >
          <PlanThumbnail floor={ground} />
        </Link>
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        {mode === 'rename' ? (
          <Rename project={project} onDone={() => setMode('idle')} />
        ) : (
          <div className="flex items-start gap-2">
            <Link
              to={open}
              className="min-w-0 flex-1 pt-1.5 text-base font-semibold break-words hover:underline"
            >
              {project.name}
            </Link>
            <MoreActions
              name={project.name}
              settings={`/app/settings/${project.id}`}
              actions={[
                ['Open', () => void navigate(open)],
                ['Rename', () => setMode('rename')],
                [
                  'Duplicate',
                  () =>
                    void run(async () => {
                      const copy = await duplicateProject(project.id);
                      return `Made “${copy.name}”.`;
                    }, 'The project couldn’t be duplicated.'),
                ],
                ['Export', onExport],
                ['Delete', () => setMode('delete'), true],
              ]}
            />
          </div>
        )}
        <div className="text-ink-muted">
          {ground && (
            <p className="tabular-nums">
              {describeSize(ground, project.units)}, {describeArea(project.floors, project.units)}{' '}
              of rooms
            </p>
          )}
          <p>
            {count} {count === 1 ? 'floor' : 'floors'},{' '}
            {dateFormat.format(new Date(project.updatedAt))}
          </p>
        </div>
        {mode === 'delete' && (
          <div
            role="group"
            aria-label={`Confirm deleting ${project.name}`}
            className="flex flex-wrap gap-2 pt-1"
          >
            <Button
              variant="danger"
              onClick={() =>
                run(async () => {
                  await deleteProject(project.id);
                  return `Deleted “${project.name}”.`;
                }, 'The project couldn’t be deleted.')
              }
            >
              Delete permanently
            </Button>
            <Button variant="outline" onClick={() => setMode('idle')}>
              Keep project
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

function ImportProject() {
  const run = useProjectActions();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const read = async (file: File) => {
    setBusy(true);
    await run(async () => {
      const { readProjectFile } = await import('@/export/project-file');
      const { project, assets } = await readProjectFile(file);
      const copy = await addCopy(project, assets);
      const camera = project.cameras.find((c) => c.id === 'last-view');
      if (camera) {
        const { saveView, viewSchema } = await import('@/storage/preferences');
        const view = viewSchema.safeParse({
          mode: camera.name,
          viewpoint: 'corner',
          position: camera.position,
          target: camera.target,
        });
        if (view.success) await saveView(copy.id, view.data);
      }
      void navigate(`/app/editor/${copy.id}`);
      return `Imported “${copy.name}”.`;
    }, 'The file couldn’t be imported.');
    setBusy(false);
  };
  return (
    <>
      <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Importing…' : 'Import a project'}
      </Button>
      <input
        ref={input}
        type="file"
        accept=".planvista"
        aria-label="Project file"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared so the same file can be chosen again.
          e.target.value = '';
          if (file) void read(file);
        }}
      />
    </>
  );
}

export function Dashboard() {
  const { newProject } = useOutletContext<AppActions>();
  useDocumentTitle(useLocation().pathname === '/app/new' ? 'New project' : 'Projects');
  // Query errors are thrown during render and caught by the route error boundary.
  const list = useLiveQuery(listProjects, []);
  const [shown, setShown] = useState(PAGE);
  const [exporting, setExporting] = useState<Project | null>(null);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Projects</h1>
        <div className="flex flex-wrap gap-2">
          <ImportProject />
          <Link to="/app/import" className={buttonClass('outline')}>
            Import a drawing
          </Link>
        </div>
      </div>
      <p className="mt-2 text-ink-muted">
        Projects are kept in this browser only. Export a project file to back one up or move it.
      </p>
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
              <Button className="mt-4" onClick={newProject}>
                Create a project
              </Button>
            </div>
          ) : (
            <>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {list.projects.slice(0, shown).map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    onExport={() => setExporting(project)}
                  />
                ))}
              </ul>
              {list.projects.length > shown && (
                <Button variant="outline" className="mt-4" onClick={() => setShown(shown + PAGE)}>
                  Show more projects
                </Button>
              )}
            </>
          )}
        </>
      )}
      {exporting && <ExportDialog project={exporting} onClose={() => setExporting(null)} />}
    </div>
  );
}
