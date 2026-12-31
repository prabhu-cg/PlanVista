import { useEffect, useRef, useState } from 'react';
import { FloorDrawing } from './FloorDrawing';

const RISE_MS = 1400;

/** Walls rise once on arrival. Reduced motion starts fully raised. */
function useRise() {
  const [percent, setPercent] = useState(100);
  const frame = useRef(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== false) return;
    let start: number | undefined;
    const step = (time: number) => {
      start ??= time;
      const t = Math.min((time - start) / RISE_MS, 1);
      setPercent(Math.round(100 * (1 - 2 ** (-10 * t))));
      if (t < 1) frame.current = requestAnimationFrame(step);
      else setPercent(100);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, []);

  // Taking hold of the slider ends the intro.
  const set = (value: number) => {
    cancelAnimationFrame(frame.current);
    setPercent(value);
  };
  return [percent, set] as const;
}

export function ProductPreview() {
  const [percent, setPercent] = useRise();
  return (
    <figure className="overflow-hidden rounded-card border border-hairline bg-card">
      <div className="grid md:grid-cols-2">
        <div className="border-b border-hairline p-4 sm:p-6 md:border-r md:border-b-0">
          <h2 className="!font-sans text-sm !font-semibold !tracking-normal">2D floor plan</h2>
          <FloorDrawing
            lift={0}
            annotate
            label="Floor plan of a sample flat: living and kitchen, bedroom and bathroom"
          />
        </div>
        <div className="p-4 sm:p-6">
          <h2 className="!font-sans text-sm !font-semibold !tracking-normal">3D model</h2>
          <FloorDrawing
            lift={percent / 100}
            label="The same flat as a 3D model with walls, doorways and windows"
          />
        </div>
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-hairline bg-desk px-4 py-3 sm:px-6">
        <p className="max-w-md text-sm text-ink-muted">
          A demonstration drawn from a sample flat’s measurements. The 2D editor is available; the
          3D view isn’t built yet.
        </p>
        <label className="flex min-w-64 flex-1 items-center gap-3 text-sm font-semibold md:max-w-sm">
          Plan
          <input
            type="range"
            min="0"
            max="100"
            value={percent}
            onChange={(event) => setPercent(Number(event.target.value))}
            aria-label="Raise the floor plan into a 3D model"
            aria-valuetext={`${percent}% raised`}
            className="h-10 min-w-0 flex-1 accent-primary"
          />
          Model
        </label>
      </figcaption>
    </figure>
  );
}
