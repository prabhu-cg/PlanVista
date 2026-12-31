/** Compact inspector controls. Values commit on Enter or when focus leaves. */
import { useId, useState, type ReactNode } from 'react';
import { formatLength, parseLength, type Units } from '@/shared/units';

const control =
  'min-h-9 w-full min-w-0 rounded-input border border-control bg-card px-2 text-sm text-ink-strong tabular-nums aria-invalid:border-danger';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-b border-hairline p-4">
      <h2 className="!font-sans text-sm !font-semibold !tracking-normal">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-start gap-2">
      <label htmlFor={id} className="pt-2 text-ink-muted">
        {label}
      </label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

interface TextProps {
  label: string;
  value: string;
  /** Returns why the value was refused, or null when it was accepted. */
  onCommit: (value: string) => string | null;
}

export function TextInput({ label, value, onCommit }: TextProps) {
  const id = useId();
  const [edit, setEdit] = useState({ from: value, text: value, error: null as string | null });
  // A change from elsewhere (undo, a drag) replaces whatever was typed.
  if (edit.from !== value) setEdit({ from: value, text: value, error: null });

  const commit = () => {
    if (edit.text === value) return setEdit({ ...edit, error: null });
    const error = onCommit(edit.text);
    setEdit({ ...edit, error });
  };

  return (
    <Row label={label} id={id}>
      <input
        id={id}
        className={control}
        value={edit.text}
        aria-invalid={edit.error ? true : undefined}
        aria-describedby={edit.error ? `${id}-error` : undefined}
        onChange={(event) => setEdit({ ...edit, text: event.target.value })}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          if (event.key === 'Escape') setEdit({ from: value, text: value, error: null });
        }}
      />
      {edit.error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-danger">
          {edit.error}
        </p>
      )}
    </Row>
  );
}

/** A length shown and typed in the project's units; the value is always metres. */
export function LengthInput({
  label,
  value,
  units,
  onCommit,
}: {
  label: string;
  value: number;
  units: Units;
  onCommit: (metres: number) => string | null;
}) {
  const shown = formatLength(value, units);
  return (
    <TextInput
      label={label}
      value={shown}
      onCommit={(text) => {
        const metres = parseLength(text, units);
        if (metres === null) {
          return units === 'metric' ? 'Try 3.5, 350 cm or 3500 mm.' : 'Try 11\'6" or 6".';
        }
        return onCommit(metres);
      }}
    />
  );
}

export function SelectInput<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <Row label={label} id={id}>
      <select
        id={id}
        className={control}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </Row>
  );
}
