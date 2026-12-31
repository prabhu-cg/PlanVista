/** Asks how a new storey should start. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/design-system/Button';

export interface NewFloor {
  copyWalls: boolean;
  stairs: boolean;
}

function Choice({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="group flex cursor-pointer items-start gap-3 rounded-menu border border-hairline-strong p-3 has-checked:bg-primary-soft has-disabled:cursor-default">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={label}
        className="mt-1 accent-primary"
      />
      <span>
        <span className="block font-semibold text-ink-strong">{label}</span>
        <span className="text-ink-muted group-has-checked:text-ink">{hint}</span>
      </span>
    </label>
  );
}

export function AddFloorDialog({
  name,
  below,
  hasStairs,
  onAdd,
  onClose,
}: {
  name: string;
  below: string;
  /** The floor below already leads up. */
  hasStairs: boolean;
  onAdd: (choice: NewFloor) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copyWalls, setCopyWalls] = useState(true);
  const [stairs, setStairs] = useState(true);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="add-floor-title"
      onClose={onClose}
      className="m-auto w-[26rem] max-w-[95vw] rounded-card border border-hairline-strong bg-card p-5 text-sm text-ink backdrop:bg-black/50"
    >
      <h2 id="add-floor-title" className="text-xl">
        Add {name}
      </h2>
      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          onAdd({ copyWalls, stairs: stairs && !hasStairs });
        }}
      >
        <Choice
          label="Copy the walls"
          hint={`Start with the layout of ${below}, without its furniture.`}
          checked={copyWalls}
          onChange={setCopyWalls}
        />
        <Choice
          label="Connect with stairs"
          hint={
            hasStairs
              ? `${below} already has stairs.`
              : `Put a staircase on ${below} where there’s room. You can move it afterwards.`
          }
          checked={stairs || hasStairs}
          disabled={hasStairs}
          onChange={setStairs}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          <Button type="submit">Add floor</Button>
        </div>
      </form>
    </dialog>
  );
}
