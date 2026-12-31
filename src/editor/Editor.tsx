import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '@/design-system/Button';
import { buttonClass } from '@/design-system/button-class';
import { TextField } from '@/design-system/TextField';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { createFloor } from '@/shared/models/factory';
import { projectNameSchema } from '@/shared/models/schema';
import type { Project } from '@/shared/models/types';
import { useNotify } from '@/shared/notifications/context';
import { getProject, updateProject } from '@/storage/project-repository';

type Result = { project: Project } | { message: string };

async function load(id: string): Promise<Result> {
  try {
    return { project: await getProject(id) };
  } catch (error) {
    reportError(error, 'Open project');
    return { message: toAppError(error, 'The project couldn’t be opened.').message };
  }
}

export function Editor() {
  const { projectId = '' } = useParams();
  const result = useLiveQuery(
    async () => ({ id: projectId, ...(await load(projectId)) }),
    [projectId],
  );
  // Ignore the previous project's result while the next one loads.
  const current = result?.id === projectId ? result : undefined;
  useDocumentTitle(current && 'project' in current ? current.project.name : 'Editor');

  if (!current) {
    return (
      <p className="p-8" role="status">
        Opening project…
      </p>
    );
  }
  if (!('project' in current)) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-2xl">Can’t open this project</h1>
        <p className="mt-3">{current.message}</p>
        <Link to="/app" className={`mt-6 ${buttonClass()}`}>
          Back to projects
        </Link>
      </div>
    );
  }
  return <Workspace key={current.project.id} project={current.project} />;
}

function Workspace({ project }: { project: Project }) {
  const notify = useNotify();
  const [floorId, setFloorId] = useState(project.floors[0]?.id);
  const [name, setName] = useState(project.name);
  const [nameError, setNameError] = useState<string>();
  const floor = project.floors.find((f) => f.id === floorId) ?? project.floors[0];

  const save = async (change: (p: Project) => Project, success: string) => {
    try {
      await updateProject(project.id, change);
      notify(success, 'success');
    } catch (error) {
      reportError(error, 'Update project');
      notify(toAppError(error).message, 'error');
    }
  };

  const rename = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = projectNameSchema.safeParse(name);
    setNameError(parsed.success ? undefined : parsed.error.issues[0]?.message);
    if (!parsed.success) return;
    setName(parsed.data);
    await save((p) => ({ ...p, name: parsed.data }), 'Name saved.');
  };

  const addFloor = () => {
    const level = Math.max(...project.floors.map((f) => f.level)) + 1;
    const next = createFloor(level, floor?.ceilingHeight);
    setFloorId(next.id);
    void save((p) => ({ ...p, floors: [...p.floors, next] }), `Added ${next.name.toLowerCase()}.`);
  };

  return (
    <div className="grid flex-1 md:grid-cols-[16rem_1fr]">
      <aside className="flex flex-col gap-8 border-b border-hairline p-4 md:border-r md:border-b-0">
        <form noValidate onSubmit={rename} className="flex flex-col gap-2">
          <TextField
            label="Project name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={nameError}
          />
          <Button type="submit" variant="outline">
            Save name
          </Button>
        </form>
        <section aria-labelledby="floors-heading">
          <h2 id="floors-heading" className="text-base">
            Floors
          </h2>
          <ul className="mt-2 flex flex-col gap-1">
            {project.floors.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  aria-pressed={f.id === floor?.id}
                  onClick={() => setFloorId(f.id)}
                  className="min-h-10 w-full rounded-full px-3.5 text-left hover:bg-sand aria-pressed:bg-primary-soft aria-pressed:font-semibold aria-pressed:text-primary-text"
                >
                  {f.name}
                </button>
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            className="mt-1"
            onClick={addFloor}
            disabled={project.floors.length >= 10}
          >
            Add floor
          </Button>
        </section>
      </aside>
      <section aria-labelledby="floor-heading" className="bg-desk p-6">
        <h1 className="text-xl break-all">{project.name}</h1>
        {floor && (
          <>
            <h2 id="floor-heading" className="mt-6 text-base">
              {floor.name}
            </h2>
            <dl className="mt-3 grid max-w-md grid-cols-2 gap-x-6 gap-y-2">
              <dt className="text-ink-muted">Ceiling height</dt>
              <dd>{floor.ceilingHeight} mm</dd>
              <dt className="text-ink-muted">Height above ground</dt>
              <dd>{floor.elevation} mm</dd>
              <dt className="text-ink-muted">Walls</dt>
              <dd>{floor.walls.length}</dd>
              <dt className="text-ink-muted">Rooms</dt>
              <dd>{floor.rooms.length}</dd>
              <dt className="text-ink-muted">Doors and windows</dt>
              <dd>{floor.openings.length}</dd>
            </dl>
            <p className="mt-8 max-w-md rounded-input border border-hairline-strong bg-primary-soft p-3">
              Drawing tools aren’t built yet. For now you can name the project and set up its
              floors; both are saved in this browser.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
