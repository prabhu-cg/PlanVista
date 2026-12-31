/** One project's name, units, ceiling heights, dimensions and storage. */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Button } from '@/design-system/Button';
import { buttonClass } from '@/design-system/button-class';
import { ExportDialog } from '@/export/ExportDialog';
import { restack, setCeiling } from '@/geometry/stairs';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { projectNameSchema } from '@/shared/models/schema';
import type { Project } from '@/shared/models/types';
import { formatLength, parseLength } from '@/shared/units';
import { listProjects, updateProject } from '@/storage/project-repository';
import { describeArea, describeSize } from './summary';
import { useProjectActions } from './useProjectActions';

const control =
  'mt-1 block min-h-10 w-full rounded-input border border-control bg-card px-3 text-ink-strong';
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' });

function Form({ project }: { project: Project }) {
  const run = useProjectActions();
  const [name, setName] = useState(project.name);
  const [units, setUnits] = useState(project.units);
  const floors = [...project.floors].sort((a, b) => a.level - b.level);
  const shown = (metres: number) => formatLength(metres, project.units);
  const [heights, setHeights] = useState(
    Object.fromEntries(floors.map((f) => [f.id, shown(f.ceilingHeight)])),
  );
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = projectNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Enter a name.');
    const changes: [string, number][] = [];
    for (const floor of floors) {
      const text = heights[floor.id] ?? '';
      if (text === shown(floor.ceilingHeight)) continue;
      const metres = parseLength(text, project.units);
      if (metres === null || metres < 1.8 || metres > 6) {
        return setError(`${floor.name}: enter a ceiling between ${shown(1.8)} and ${shown(6)}.`);
      }
      changes.push([floor.id, metres]);
    }
    setError('');
    await run(async () => {
      await updateProject(project.id, (current) =>
        restack({
          ...current,
          name: parsed.data,
          units,
          floors: current.floors.map((f) => {
            const change = changes.find(([id]) => id === f.id);
            return change ? setCeiling(f, change[1]) : f;
          }),
        }),
      );
      return 'Settings saved.';
    }, 'The settings couldn’t be saved.');
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        Project name
        <input className={control} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block">
        Units
        <select
          className={control}
          value={units}
          onChange={(e) => setUnits(e.target.value as Project['units'])}
        >
          <option value="metric">Metric</option>
          <option value="imperial">Imperial</option>
        </select>
      </label>
      <fieldset className="space-y-3">
        <legend className="font-semibold text-ink-strong">Ceiling heights</legend>
        {floors.map((floor) => (
          <label key={floor.id} className="block">
            {floor.name}
            <input
              className={control}
              value={heights[floor.id] ?? ''}
              onChange={(e) => setHeights({ ...heights, [floor.id]: e.target.value })}
            />
          </label>
        ))}
      </fieldset>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <Button type="submit">Save settings</Button>
    </form>
  );
}

function Storage() {
  const [usage, setUsage] = useState('');
  const [kept, setKept] = useState<boolean>();
  useEffect(() => {
    void navigator.storage?.estimate?.().then(({ usage: used = 0, quota = 0 }) => {
      const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
      setUsage(`${mb(used)} used of about ${mb(quota)} this browser allows.`);
    });
    void navigator.storage?.persisted?.().then(setKept);
  }, []);
  if (!usage) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-lg">Storage</h2>
      <p>{usage}</p>
      {kept === false && (
        <>
          <p className="text-ink-muted">
            The browser may clear this data if the device runs short of space. You can ask it to
            keep it.
          </p>
          <Button variant="outline" onClick={() => void navigator.storage.persist().then(setKept)}>
            Ask to keep my projects
          </Button>
        </>
      )}
      {kept && <p className="text-ink-muted">The browser has agreed to keep your projects.</p>}
    </section>
  );
}

export function Settings() {
  const { projectId = '' } = useParams();
  const navigate = useNavigate();
  const list = useLiveQuery(listProjects, []);
  const project = list?.projects.find((p) => p.id === projectId);
  const [exporting, setExporting] = useState(false);
  useDocumentTitle(project ? `${project.name} settings` : 'Project settings');

  if (!list) {
    return (
      <p className="p-8" role="status">
        Opening settings…
      </p>
    );
  }
  if (!project) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-2xl">Project not found</h1>
        <p className="mt-3">This project isn’t saved in this browser.</p>
        <Link to="/app" className={`mt-6 ${buttonClass()}`}>
          Back to projects
        </Link>
      </div>
    );
  }
  const floors = [...project.floors].sort((a, b) => a.level - b.level);
  return (
    <div className="mx-auto w-full max-w-2xl space-y-8 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl break-all">{project.name} settings</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setExporting(true)}>
            Export
          </Button>
          <Button onClick={() => void navigate(`/app/editor/${project.id}`)}>Open project</Button>
        </div>
      </div>

      <section>
        <h2 className="text-lg">Dimensions</h2>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="border-b border-hairline-strong">
              <th className="py-2 pr-3 font-semibold">Floor</th>
              <th className="py-2 pr-3 font-semibold">Outside size</th>
              <th className="py-2 pr-3 font-semibold">Room area</th>
              <th className="py-2 font-semibold">Rooms</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {floors.map((floor) => (
              <tr key={floor.id} className="border-b border-hairline">
                <td className="py-2 pr-3">{floor.name}</td>
                <td className="py-2 pr-3">{describeSize(floor, project.units)}</td>
                <td className="py-2 pr-3">{describeArea([floor], project.units)}</td>
                <td className="py-2">{floor.rooms.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-ink-muted">
          Created {dateFormat.format(new Date(project.createdAt))}, last changed{' '}
          {dateFormat.format(new Date(project.updatedAt))}.
        </p>
      </section>

      {/* Remounted when the stored values change, so the fields show them. */}
      <Form key={project.updatedAt} project={project} />
      <Storage />
      {exporting && <ExportDialog project={project} onClose={() => setExporting(false)} />}
    </div>
  );
}
