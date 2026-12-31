/** Every way to take a project out of the browser, in one place. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/design-system/Button';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import type { Project } from '@/shared/models/types';
import { buildTour } from '@/video/tour';
import type { Resolution } from '@/video/record';
import { exportImage, exportModel, exportProject, exportReport, type Job } from './actions';

const select =
  'min-h-9 min-w-0 rounded-input border border-control bg-card px-2 text-sm text-ink-strong';

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2 border-t border-hairline py-4">
      <h3 className="!font-sans text-sm !font-semibold !tracking-normal">{title}</h3>
      <p className="text-ink-muted">{note}</p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </section>
  );
}

export function ExportDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const abort = useRef<AbortController>(null);
  const [floorId, setFloorId] = useState(project.floors[0]?.id ?? '');
  const [furniture, setFurniture] = useState(true);
  const [resolution, setResolution] = useState<Resolution>('720p');
  const [busy, setBusy] = useState<{ stage: string; fraction: number } | null>(null);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const seconds = useMemo(() => Math.round(buildTour(project, { fps: 2 }).length / 2), [project]);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal?.();
    return () => abort.current?.abort();
  }, []);

  const run = async (label: string, work: (job: Job) => Promise<unknown>) => {
    const controller = new AbortController();
    abort.current = controller;
    setError('');
    setDone('');
    setBusy({ stage: 'Preparing', fraction: 0 });
    try {
      const note = await work({
        signal: controller.signal,
        onProgress: (fraction, stage) => setBusy({ fraction, stage }),
      });
      setDone(`${label} saved to your downloads. ${typeof note === 'string' ? note : ''}`);
    } catch (problem) {
      if (controller.signal.aborted) setDone(`${label} cancelled.`);
      else {
        reportError(problem, `Export ${label}`);
        setError(toAppError(problem, `The ${label} couldn’t be made.`).message);
      }
    } finally {
      setBusy(null);
    }
  };

  const film = () =>
    run('Video', async ({ signal, onProgress }) => {
      const [{ recordWalkthrough }, { download, fileName }] = await Promise.all([
        import('@/video/record'),
        import('./download'),
      ]);
      const video = await recordWalkthrough(project, { resolution, signal, onProgress });
      download(video.blob, fileName(`${project.name} - walkthrough`, video.extension));
    });

  const off = Boolean(busy);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="export-title"
      onClose={onClose}
      className="m-auto max-h-[90dvh] w-[34rem] max-w-[95vw] overflow-y-auto rounded-card border border-hairline-strong bg-card p-5 text-sm text-ink backdrop:bg-black/50"
    >
      <div className="flex items-center justify-between gap-3 pb-3">
        <h2 id="export-title" className="text-xl">
          Export {project.name}
        </h2>
        <Button variant="ghost" onClick={() => dialog.current?.close()}>
          Close
        </Button>
      </div>

      {/* Kept above the choices so it's in view wherever the dialog is scrolled. */}
      <div role="status" className="sticky top-0 z-10 bg-card">
        {busy && (
          <div className="mb-3 space-y-1 rounded-input border border-hairline-strong p-3">
            <div className="flex items-center justify-between gap-3">
              <span>
                {busy.stage}… {Math.round(busy.fraction * 100)}%
              </span>
              <Button variant="outline" onClick={() => abort.current?.abort()}>
                Cancel
              </Button>
            </div>
            <progress
              aria-label={busy.stage}
              value={busy.fraction}
              className="h-2 w-full accent-primary-text"
            />
          </div>
        )}
        {done && !busy && <p className="mb-3 font-semibold text-ink-strong">{done}</p>}
      </div>
      {error && (
        <p role="alert" className="mb-3 rounded-input border border-danger bg-danger-soft p-3">
          {error}
        </p>
      )}

      <Section
        title="Floor plan"
        note="Images show one floor. The PDF has every floor to scale, with room, opening and furniture lists."
      >
        <select
          aria-label="Floor to export"
          className={select}
          value={floorId}
          onChange={(e) => setFloorId(e.target.value)}
        >
          {project.floors.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          disabled={off}
          onClick={() => run('PNG', () => exportImage(project, floorId, 'png'))}
        >
          PNG
        </Button>
        <Button
          variant="outline"
          disabled={off}
          onClick={() => run('JPEG', () => exportImage(project, floorId, 'jpeg'))}
        >
          JPEG
        </Button>
        <Button
          variant="outline"
          disabled={off}
          onClick={() => run('PDF report', () => exportReport(project))}
        >
          PDF report
        </Button>
      </Section>

      <Section
        title="3D model"
        note="Real geometry in metres. GLB and glTF keep materials and textures; OBJ keeps only colours and colour textures."
      >
        {(
          [
            ['glb', 'GLB'],
            ['gltf', 'glTF'],
            ['obj', 'OBJ (zip)'],
          ] as const
        ).map(([format, label]) => (
          <Button
            key={format}
            variant="outline"
            disabled={off}
            onClick={() => run(label, (job) => exportModel(project, format, furniture, job))}
          >
            {label}
          </Button>
        ))}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={furniture}
            onChange={(e) => setFurniture(e.target.checked)}
            className="accent-primary-text"
          />
          Include furniture
        </label>
      </Section>

      <Section
        title="Walkthrough video"
        note={
          seconds
            ? `A tour of about ${seconds} seconds: a look from outside, then room to room through the doors. It can take a few minutes to make; keep this tab open.`
            : 'Draw at least one room to film a tour.'
        }
      >
        <select
          aria-label="Video size"
          className={select}
          value={resolution}
          onChange={(e) => setResolution(e.target.value as Resolution)}
        >
          <option value="720p">720p (faster)</option>
          <option value="1080p">1080p</option>
        </select>
        <Button variant="outline" disabled={off || !seconds} onClick={film}>
          Make video
        </Button>
      </Section>

      <Section
        title="Project file"
        note="Everything needed to open this project on another computer or browser, or to keep a backup."
      >
        <Button disabled={off} onClick={() => run('Project file', () => exportProject(project))}>
          Save project file
        </Button>
      </Section>
    </dialog>
  );
}
