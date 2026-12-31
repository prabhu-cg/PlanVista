/** The guided import: file, framing, scale, recognition, review. */
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Workspace } from '@/editor/Workspace';
import { Button } from '@/design-system/Button';
import { buttonClass } from '@/design-system/button-class';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { createProject } from '@/shared/models/factory';
import type { Floor, Point, Project } from '@/shared/models/types';
import { useNotify } from '@/shared/notifications/context';
import { addProject } from '@/storage/project-repository';
import { build, noWalls, type Built } from '../build';
import { accepted, ingest, type Drawing } from '../ingest';
import { interpret } from '../interpret';
import { calibrate, cropRect, noFraming, type Framing } from '../prepare';
import { frameCanvas, recognise } from '../recognise';
import { FrameStep } from './FrameStep';
import { inMetres, ScaleStep, type Unit } from './ScaleStep';
import { VerifyPanel } from './VerifyPanel';

const steps = ['Choose file', 'Crop and rotate', 'Set scale', 'Recognise', 'Review'];

interface Reviewing {
  project: Project;
  built: Built;
  blob: Blob;
  url: string;
  assetId: string;
}

export function ImportPage() {
  useDocumentTitle('Import a drawing');
  const navigate = useNavigate();
  const notify = useNotify();
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File>();
  const [drawing, setDrawing] = useState<Drawing>();
  const [framing, setFraming] = useState<Framing>(noFraming);
  const [points, setPoints] = useState<[Point, Point]>([
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ]);
  const [distance, setDistance] = useState('');
  const [unit, setUnit] = useState<Unit>('m');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [reviewing, setReviewing] = useState<Reviewing>();
  const [verified, setVerified] = useState<string | null>(null);
  const [dismissed, setAccepted] = useState<ReadonlySet<string>>(new Set());
  const run = useRef(0);

  const rotated = useMemo(
    () => drawing && frameCanvas(drawing.canvas, { ...noFraming, rotation: framing.rotation }),
    [drawing, framing.rotation],
  );
  const framed = useMemo(
    () => (drawing && step === 2 ? frameCanvas(drawing.canvas, framing) : undefined),
    [drawing, framing, step],
  );

  // Leaving now would lose the work, and reloading can't bring it back.
  useEffect(() => {
    if (!reviewing) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      URL.revokeObjectURL(reviewing.url);
    };
  }, [reviewing]);
  useEffect(() => () => void (run.current += 1), []);

  const open = async (next: File, page = 1) => {
    setError('');
    setBusy('Opening the file…');
    const token = ++run.current;
    try {
      const result = await ingest(next, page);
      if (token !== run.current) return;
      setFile(next);
      setDrawing(result);
      setFraming(noFraming);
      setStep(1);
    } catch (cause) {
      reportError(cause, 'Open drawing');
      setError(toAppError(cause, 'That file couldn’t be opened.').message);
    } finally {
      if (token === run.current) setBusy('');
    }
  };

  const toScale = () => {
    if (!drawing) return;
    const { width, height } = cropRect(drawing.canvas.width, drawing.canvas.height, framing);
    setPoints([
      { x: width * 0.25, y: height / 2 },
      { x: width * 0.75, y: height / 2 },
    ]);
    setStep(2);
  };

  const size = drawing && cropRect(drawing.canvas.width, drawing.canvas.height, framing);
  const length = Number(distance.replace(',', '.'));
  const calibration = size
    ? calibrate(
        points[0],
        points[1],
        distance.trim() && length > 0 ? length * inMetres[unit] : null,
        size,
      )
    : null;
  const scale = calibration && 'metresPerPixel' in calibration ? calibration.metresPerPixel : null;
  const scaleResult = {
    ok: Boolean(scale),
    message:
      scale && size
        ? `The cropped drawing is then ${(size.width * scale).toFixed(1)} × ${(size.height * scale).toFixed(1)} m.`
        : calibration && 'problem' in calibration
          ? calibration.problem
          : '',
  };

  const finish = async (found: ReturnType<typeof interpret>, notes: string[]) => {
    if (!drawing || !scale) return;
    const canvas = frameCanvas(drawing.canvas, framing);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No image'))), 'image/png'),
    );
    const assetId = crypto.randomUUID();
    const project = createProject({
      name: drawing.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Imported plan',
    });
    const ground = {
      ...(project.floors[0] as Floor),
      reference: {
        assetId,
        width: canvas.width,
        height: canvas.height,
        metresPerPixel: scale,
        origin: { x: 0, y: 0 },
      },
    };
    // With nothing detected there is nothing to build; the person traces over the drawing.
    const built = found.walls.length
      ? build(ground, found)
      : { floor: ground, doubts: [], notes: [] };
    built.notes.unshift(...notes);
    setVerified(null);
    setAccepted(new Set());
    setReviewing({
      project: { ...project, units: unit === 'ft' ? 'imperial' : 'metric', floors: [built.floor] },
      built,
      blob,
      url: URL.createObjectURL(blob),
      assetId,
    });
    setStep(4);
  };

  const start = async () => {
    if (!drawing || !scale) return;
    setStep(3);
    setError('');
    const token = ++run.current;
    try {
      const { evidence, warnings } = await recognise(drawing, framing, scale, (message) => {
        if (token === run.current) setBusy(message);
      });
      if (token !== run.current) return;
      setBusy('Working out walls, doors and windows…');
      const found = interpret(evidence);
      if (!found.walls.length) throw noWalls();
      await finish(found, warnings);
    } catch (cause) {
      reportError(cause, 'Recognise drawing');
      if (token === run.current) setError(toAppError(cause, 'Recognition failed.').message);
    } finally {
      if (token === run.current) setBusy('');
    }
  };

  const confirm = async (project: Project) => {
    if (!reviewing) return;
    const floor = project.floors[0] as Floor;
    // Keep the drawing only if the plan still points at it.
    try {
      await addProject(
        project,
        floor.reference
          ? [{ id: reviewing.assetId, projectId: project.id, blob: reviewing.blob }]
          : [],
      );
      notify(`Created “${project.name}”.`, 'success');
      await navigate(`/app/editor/${project.id}`);
    } catch (cause) {
      reportError(cause, 'Save import');
      notify(toAppError(cause, 'The plan couldn’t be saved.').message, 'error');
    }
  };

  if (step === 4 && reviewing) {
    const doubts = reviewing.built.doubts.filter((d) => !dismissed.has(d.id));
    return (
      <Workspace
        key={reviewing.assetId}
        initial={reviewing.project}
        review={{
          drawingUrl: reviewing.url,
          doubted: new Set(doubts.map((d) => d.id)),
          panel: (context) => (
            <VerifyPanel
              {...context}
              verified={verified}
              onVerified={setVerified}
              doubts={doubts}
              onAccept={(id) => setAccepted((set) => new Set([...set, id]))}
              notes={reviewing.built.notes}
            />
          ),
          actions: (project) => {
            const floor = project.floors[0] as Floor;
            const ready = Boolean(verified) && floor.walls.length > 0;
            return (
              <div className="flex flex-wrap items-center gap-3 border-b border-hairline bg-primary-soft px-4 py-2">
                <p className="min-w-0 basis-full text-ink-strong sm:basis-0 sm:grow">
                  <strong>Review the plan.</strong>{' '}
                  {floor.walls.length
                    ? `${floor.walls.length} walls, ${floor.openings.length} doors and windows, ${floor.rooms.length} rooms. Correct anything that’s wrong.`
                    : 'Nothing was detected. Trace the walls over your drawing.'}{' '}
                  {!ready &&
                    floor.walls.length > 0 &&
                    'Check one measurement in Properties to continue.'}
                </p>
                <Button variant="outline" onClick={() => setStep(2)}>
                  Start over
                </Button>
                <Button disabled={!ready} onClick={() => void confirm(project)}>
                  Create plan
                </Button>
              </div>
            );
          },
        }}
      />
    );
  }

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0];
    if (next) void open(next);
    event.target.value = '';
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    const next = event.dataTransfer.files[0];
    if (next) void open(next);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-3xl">Import a drawing</h1>
        <ol aria-label="Steps" className="mt-4 flex flex-wrap gap-x-5 gap-y-1">
          {steps.map((label, i) => (
            <li
              key={label}
              aria-current={i === step ? 'step' : undefined}
              className={i === step ? 'font-semibold text-primary-text' : 'text-ink-muted'}
            >
              {i + 1}. {label}
            </li>
          ))}
        </ol>

        <div className="mt-6 space-y-6">
          {error && (
            <p role="alert" className="rounded-menu border border-danger p-3 text-danger">
              {error}
            </p>
          )}

          {step === 0 && (
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={drop}
              className="flex cursor-pointer flex-col items-center gap-3 rounded-card border border-dashed border-control bg-card px-6 py-14 text-center has-focus-visible:outline-3 has-focus-visible:outline-primary-text"
            >
              <span className="text-lg font-semibold text-ink-strong">
                Drop a floor plan here, or choose a file
              </span>
              <span className="max-w-md text-ink-muted">
                PNG, JPG or PDF, up to 25 MB. A clean drawing with solid or two-line walls works
                best; photos of paper usually don’t. The file stays on this device.
              </span>
              <span className={buttonClass()}>Choose file</span>
              <input
                type="file"
                accept={accepted}
                onChange={choose}
                className="sr-only"
                aria-label="Floor plan file"
              />
            </label>
          )}

          {step === 1 && drawing && rotated && (
            <>
              <p className="text-ink-muted">
                {drawing.name}
                {drawing.format === 'PDF' &&
                  (drawing.vector ? ', read from its lines' : ', a scanned page')}
              </p>
              {drawing.pages > 1 && file && (
                <label className="flex items-center gap-2">
                  Page
                  <select
                    value={drawing.page}
                    onChange={(e) => void open(file, Number(e.target.value))}
                    className="min-h-9 rounded-input border border-control bg-card px-3"
                  >
                    {Array.from({ length: drawing.pages }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {i + 1} of {drawing.pages}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <FrameStep canvas={rotated} framing={framing} onChange={setFraming} />
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setStep(0)}>
                  Back
                </Button>
                <Button onClick={toScale}>Set scale</Button>
              </div>
            </>
          )}

          {step === 2 && framed && (
            <>
              <ScaleStep
                canvas={framed}
                points={points}
                onPoints={setPoints}
                distance={distance}
                onDistance={setDistance}
                unit={unit}
                onUnit={setUnit}
                result={scaleResult}
              />
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button disabled={!scale} onClick={() => void start()}>
                  Recognise plan
                </Button>
              </div>
            </>
          )}

          {step === 3 && error && (
            <div className="flex flex-wrap gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setError('');
                  setStep(1);
                }}
              >
                Adjust the crop
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setError('');
                  setStep(2);
                }}
              >
                Adjust the scale
              </Button>
              <Button
                onClick={() => {
                  setError('');
                  void finish({ walls: [], openings: [], dimensions: [], labels: [] }, []);
                }}
              >
                Trace it myself
              </Button>
            </div>
          )}

          {busy && (
            <p role="status" className="font-semibold text-ink-strong">
              {busy}
            </p>
          )}

          <p>
            <Link to="/app" className="font-semibold text-primary-text underline">
              Back to projects
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
