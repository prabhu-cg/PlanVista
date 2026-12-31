/** Straighten and crop. */
import { useEffect, useRef, type PointerEvent } from 'react';
import { Button } from '@/design-system/Button';
import { noFraming, type Framing } from '../prepare';

type Side = keyof Framing['trim'];
const sides: [Side, string][] = [
  ['left', 'Trim left'],
  ['right', 'Trim right'],
  ['top', 'Trim top'],
  ['bottom', 'Trim bottom'],
];

export function FrameStep({
  canvas,
  framing,
  onChange,
}: {
  /** The drawing already rotated, but not cropped. */
  canvas: HTMLCanvasElement;
  framing: Framing;
  onChange: (framing: Framing) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const { trim, rotation } = framing;

  useEffect(() => {
    host.current?.replaceChildren(canvas);
  }, [canvas]);

  const fraction = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    return {
      x: clamp((event.clientX - box.left) / box.width),
      y: clamp((event.clientY - box.top) / box.height),
    };
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!from) return;
    const to = fraction(event);
    // Ignore a stray click.
    if (Math.abs(to.x - from.x) < 0.03 || Math.abs(to.y - from.y) < 0.03) return;
    onChange({
      ...framing,
      trim: {
        left: Math.min(from.x, to.x),
        right: 1 - Math.max(from.x, to.x),
        top: Math.min(from.y, to.y),
        bottom: 1 - Math.max(from.y, to.y),
      },
    });
  };
  const turn = (degrees: number) =>
    onChange({ ...noFraming, rotation: ((((rotation + degrees + 180) % 360) + 360) % 360) - 180 });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="flex justify-center rounded-card border border-hairline bg-card p-3">
        <div
          className="relative cursor-crosshair touch-none self-start"
          onPointerDown={(event) => {
            start.current = fraction(event);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={drag}
          onPointerUp={() => (start.current = null)}
        >
          <div
            ref={host}
            className="[&>canvas]:block [&>canvas]:h-auto [&>canvas]:max-h-[60vh] [&>canvas]:w-auto [&>canvas]:max-w-full"
            data-testid="frame-preview"
          />
          <div
            aria-hidden="true"
            data-testid="crop"
            className="pointer-events-none absolute border-2 border-primary-text"
            style={{
              left: `${trim.left * 100}%`,
              right: `${trim.right * 100}%`,
              top: `${trim.top * 100}%`,
              bottom: `${trim.bottom * 100}%`,
            }}
          />
        </div>
      </div>
      <div className="space-y-4">
        <p className="text-ink-muted">
          Drag over the plan to crop away titles, notes and borders. Turn the drawing until the
          walls are level.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => turn(-90)}>
            Turn left
          </Button>
          <Button variant="outline" onClick={() => turn(90)}>
            Turn right
          </Button>
        </div>
        <label className="block">
          <span className="font-semibold">Straighten ({rotation.toFixed(1)}°)</span>
          <input
            type="range"
            min="-180"
            max="180"
            step="0.5"
            value={rotation}
            onChange={(e) => onChange({ ...framing, rotation: Number(e.target.value) })}
            className="mt-1 w-full accent-primary-text"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          {sides.map(([side, label]) => (
            <label key={side} className="text-ink-muted">
              {label} (%)
              <input
                type="number"
                min="0"
                max="45"
                value={Math.round(trim[side] * 100)}
                onChange={(e) =>
                  onChange({
                    ...framing,
                    trim: {
                      ...trim,
                      [side]: Math.min(45, Math.max(0, Number(e.target.value))) / 100,
                    },
                  })
                }
                className="mt-1 min-h-9 w-full rounded-input border border-control bg-card px-2 text-ink-strong"
              />
            </label>
          ))}
        </div>
        <Button variant="ghost" onClick={() => onChange(noFraming)}>
          Reset
        </Button>
      </div>
    </div>
  );
}
