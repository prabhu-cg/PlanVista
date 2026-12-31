/**
 * The realistic picture, drawn over the 3D view. While the camera moves the ordinary view
 * shows through; when it rests, the picture renders in place and can be downloaded.
 */
import { useEffect, useRef, useState } from 'react';
import type { Camera } from 'three';
import { Button } from '@/design-system/Button';
import { download, fileName } from '@/export/download';
import type { PhotoView } from '@/rendering/photo';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import type { Project } from '@/shared/models/types';

/** Samples before the picture is worth showing, and worth keeping. */
const SHOWN = 2;
const KEEPABLE = 16;
const REST_MS = 350;
const MAX_WIDTH = 1100;

export function RealisticView({
  project,
  view,
  camera,
}: {
  project: Project;
  view: PhotoView;
  camera: () => Camera | undefined;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [samples, setSamples] = useState(0);
  const [preparing, setPreparing] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let stopped = false;
    let request = 0;
    let photo: { dispose: () => void } | undefined;

    const start = async () => {
      setError('');
      setPreparing(true);
      setSamples(0);
      const { createPhoto } = await import('@/rendering/photo');
      const session = await createPhoto(project, view, target);
      if (stopped) return session.dispose();
      photo = session;
      setPreparing(false);

      let seen = '';
      let framed = '';
      let movedAt = 0;
      const tick = (now: number) => {
        request = requestAnimationFrame(tick);
        const live = camera();
        const { clientWidth, clientHeight } = target;
        if (!live || !clientWidth || !clientHeight) return;
        live.updateMatrixWorld();
        const pose = `${live.matrixWorld.elements}|${live.projectionMatrix.elements}|${clientWidth}x${clientHeight}`;
        if (pose !== seen) {
          seen = pose;
          movedAt = now;
          target.style.opacity = '0';
          setSamples(0);
          return;
        }
        if (now - movedAt < REST_MS) return;
        if (framed !== pose) {
          framed = pose;
          const scale = Math.min(window.devicePixelRatio, MAX_WIDTH / clientWidth);
          session.frame(
            live.clone(),
            Math.round(clientWidth * scale),
            Math.round(clientHeight * scale),
          );
        }
        const done = session.refine();
        if (done >= SHOWN) target.style.opacity = '1';
        setSamples(done);
      };
      request = requestAnimationFrame(tick);
    };

    start().catch((problem: unknown) => {
      reportError(problem, 'Realistic view');
      setPreparing(false);
      setError(toAppError(problem, 'This browser couldn’t render the realistic view.').message);
    });

    return () => {
      stopped = true;
      cancelAnimationFrame(request);
      photo?.dispose();
      target.style.opacity = '0';
    };
  }, [project, view, camera]);

  const save = () =>
    canvas.current?.toBlob((blob) => {
      if (blob) download(blob, fileName(`${project.name} - photo`, 'png'));
    });

  const state = error
    ? error
    : preparing
      ? 'Preparing the light…'
      : samples >= KEEPABLE
        ? 'Ready to download'
        : 'Rendering. Hold the view still.';

  return (
    <>
      <canvas
        ref={canvas}
        data-testid="realistic"
        data-samples={samples}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full opacity-0"
      />
      <div className="absolute top-3 right-3 flex items-center gap-3 rounded-full border border-hairline-strong bg-card py-1 pr-1 pl-4 text-sm">
        <p role="status" className="py-1.5 font-semibold text-ink-strong">
          {state}
        </p>
        {samples > 0 && (
          <span aria-hidden="true" className="text-ink-muted tabular-nums">
            {samples} passes
          </span>
        )}
        {samples >= KEEPABLE && <Button onClick={save}>Download photo</Button>}
      </div>
    </>
  );
}
