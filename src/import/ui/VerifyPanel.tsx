/** The review's side panel: prove one measurement, then work through the doubtful items. */
import { useState, type FormEvent } from 'react';
import type { Review } from '@/editor/Workspace';
import { Button } from '@/design-system/Button';
import { wallLength } from '@/geometry/measure';
import { scaleFloor } from '@/geometry/operations';
import { formatLength, parseLength } from '@/shared/units';
import type { Doubt } from '../build';

type Context = Parameters<Review['panel']>[0];

export function VerifyPanel({
  floor,
  units,
  selection,
  select,
  apply,
  verified,
  onVerified,
  doubts,
  onAccept,
  notes,
}: Context & {
  verified: string | null;
  onVerified: (message: string) => void;
  doubts: Doubt[];
  onAccept: (id: string) => void;
  notes: string[];
}) {
  const [typed, setTyped] = useState('');
  const [mismatch, setMismatch] = useState<{ real: number; measured: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [id] = selection;
  const item =
    selection.size === 1
      ? (floor.walls.find((w) => w.id === id) ?? floor.dimensions.find((d) => d.id === id))
      : undefined;
  const measured = item ? wallLength(item) : null;

  const check = (event: FormEvent) => {
    event.preventDefault();
    const real = parseLength(typed, units);
    if (!real || measured === null) return setError('Enter the length shown on your drawing.');
    setError(null);
    if (Math.abs(real - measured) / real <= 0.03) {
      setMismatch(null);
      onVerified(`Checked: ${formatLength(measured, units)} against ${formatLength(real, units)}.`);
    } else setMismatch({ real, measured });
  };

  const present = doubts.filter((d) =>
    [...floor.walls, ...floor.openings].some((x) => x.id === d.id),
  );

  return (
    <>
      <section className="space-y-2 border-b border-hairline p-4">
        <h2 className="!font-sans text-sm !font-semibold !tracking-normal">
          Check one measurement
        </h2>
        {verified ? (
          <p role="status" className="text-ink-strong">
            {verified}
          </p>
        ) : measured === null ? (
          <p className="text-ink-muted">
            Select a wall or dimension whose real length you know, preferably not the one you used
            for the scale.
          </p>
        ) : (
          <form onSubmit={check} className="space-y-2">
            <p className="text-ink-muted">
              This measures {formatLength(measured, units)}. Walls are measured between their
              centres.
            </p>
            <label className="block">
              Length on your drawing
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="mt-1 min-h-9 w-full rounded-input border border-control bg-card px-2 text-ink-strong"
              />
            </label>
            <Button type="submit" variant="outline">
              Check
            </Button>
          </form>
        )}
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
        {mismatch && !verified && (
          <div role="alert" className="space-y-2 rounded-menu border border-danger p-3">
            <p>
              That differs from the plan by{' '}
              {Math.round((Math.abs(mismatch.real - mismatch.measured) / mismatch.real) * 100)}%.
            </p>
            <Button
              variant="outline"
              onClick={() => {
                const problem = apply((f) => scaleFloor(f, mismatch.real / mismatch.measured));
                if (problem) return setError(problem);
                setMismatch(null);
                onVerified(`Rescaled so that it reads ${formatLength(mismatch.real, units)}.`);
              }}
            >
              Rescale the whole plan
            </Button>
          </div>
        )}
      </section>

      {(present.length > 0 || notes.length > 0) && (
        <section className="space-y-2 border-b border-hairline p-4">
          <h2 className="!font-sans text-sm !font-semibold !tracking-normal">
            Please check{present.length > 0 && ` (${present.length})`}
          </h2>
          {notes.map((note) => (
            <p key={note} className="text-ink-muted">
              {note}
            </p>
          ))}
          <ul className="space-y-1">
            {present.map((doubt) => {
              const kind =
                floor.openings.find((o) => o.id === doubt.id)?.kind === 'window'
                  ? 'Window'
                  : floor.openings.some((o) => o.id === doubt.id)
                    ? 'Door'
                    : 'Wall';
              return (
                <li key={doubt.id} className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => select(new Set([doubt.id]))}
                    className="min-w-0 flex-1 rounded-input border border-hairline-strong px-2 py-1 text-left hover:bg-sand"
                  >
                    {kind}, {Math.round(doubt.confidence * 100)}% sure. {doubt.reason}.
                  </button>
                  <button
                    type="button"
                    onClick={() => onAccept(doubt.id)}
                    className="min-h-8 shrink-0 rounded-full px-2 font-semibold text-primary-text hover:bg-sand"
                  >
                    It’s right
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
