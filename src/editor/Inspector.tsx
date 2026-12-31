import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/design-system/Button';
import { kindOf } from '@/geometry/hit';
import { wallLength } from '@/geometry/measure';
import {
  addRoom,
  addWall,
  joinWalls,
  resizeRoom,
  roomSize,
  setWallLength,
  updateAnnotation,
  updateOpening,
  updateRoom,
  updateWall,
} from '@/geometry/operations';
import type { Issue } from '@/geometry/validate';
import type { Tool } from '@/floorplan/tools';
import type { Floor, Opening, Project, RoomType } from '@/shared/models/types';
import { formatArea, formatLength, parseLength, type Units } from '@/shared/units';
import { LengthInput, SelectInput, TextInput } from './fields';

const roomTypes: [RoomType, string][] = [
  ['living', 'Living'],
  ['bedroom', 'Bedroom'],
  ['kitchen', 'Kitchen'],
  ['bathroom', 'Bathroom'],
  ['dining', 'Dining'],
  ['study', 'Study'],
  ['hallway', 'Hallway'],
  ['other', 'Other'],
];

export interface InspectorProps {
  project: Project;
  floor: Floor;
  tool: Tool;
  selection: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
  /** Returns why a change was refused, or null when it was applied. */
  apply: (change: (floor: Floor) => Floor) => string | null;
  onDelete: () => void;
  onDuplicate: () => void;
  issues: Issue[];
  /** Shown above everything else, for the import review. */
  lead?: ReactNode;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-b border-hairline p-4">
      <h2 className="!font-sans text-sm !font-semibold !tracking-normal">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-2">
      <span className="text-ink-muted">{label}</span>
      <span className="text-ink-strong tabular-nums">{value}</span>
    </div>
  );
}

/** Lists let keyboard and screen-reader users reach anything on the canvas. */
function ItemList({
  title,
  items,
  onSelect,
}: {
  title: string;
  items: { id: string; label: string; detail: string }[];
  onSelect: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <details className="border-b border-hairline px-4 py-2" open={title === 'Rooms'}>
      <summary className="cursor-pointer py-1 font-semibold text-ink-strong">
        {title} ({items.length})
      </summary>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onSelect(item.id)}
              className="flex min-h-8 w-full items-center justify-between gap-2 rounded-input px-2 text-left hover:bg-sand"
            >
              <span className="truncate">{item.label}</span>
              <span className="shrink-0 text-ink-muted tabular-nums">{item.detail}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

const openingName = (o: Opening) =>
  o.kind === 'door' ? `${o.style === 'single' ? 'Door' : `${o.style} door`}` : `${o.style} window`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Keyboard alternative to drawing: place a wall or room by its numbers. */
function AddByNumbers({
  kind,
  units,
  apply,
}: {
  kind: 'wall' | 'room';
  units: Units;
  apply: InspectorProps['apply'];
}) {
  const fields =
    kind === 'wall' ? ['Start X', 'Start Y', 'End X', 'End Y'] : ['Left', 'Top', 'Width', 'Depth'];
  const [error, setError] = useState<string | null>(null);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values = fields.map((field) => {
      const text = String(data.get(field)).trim();
      const negative = text.startsWith('-');
      const metres = parseLength(negative ? text.slice(1) : text, units);
      return metres === null ? null : negative ? -metres : metres;
    });
    if (values.some((v) => v === null)) return setError('Fill in all four as lengths.');
    const [a, b, c, d] = values as [number, number, number, number];
    setError(
      apply((floor) =>
        kind === 'wall'
          ? addWall(floor, { x: a, y: b }, { x: c, y: d })
          : addRoom(floor, { x: a, y: b }, { x: a + c, y: b + d }),
      ),
    );
  };
  return (
    <Panel title={kind === 'wall' ? 'Add a wall by numbers' : 'Add a room by numbers'}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {fields.map((field) => (
            <label key={field} className="text-xs text-ink-muted">
              {field}
              <input
                name={field}
                className="mt-1 min-h-9 w-full rounded-input border border-control bg-card px-2 text-sm text-ink-strong"
              />
            </label>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
        <Button type="submit" variant="outline">
          Add {kind}
        </Button>
      </form>
    </Panel>
  );
}

function Actions({ onDelete, onDuplicate }: Pick<InspectorProps, 'onDelete' | 'onDuplicate'>) {
  return (
    <div className="flex gap-2 pt-1">
      <Button variant="outline" onClick={onDuplicate}>
        Duplicate
      </Button>
      <Button variant="danger" onClick={onDelete}>
        Delete
      </Button>
    </div>
  );
}

function Selected(props: InspectorProps & { id: string }) {
  const { floor, project, apply, id, onDelete, onDuplicate } = props;
  const units = project.units;
  const kind = kindOf(floor, id);

  if (kind === 'wall') {
    const wall = floor.walls.find((w) => w.id === id);
    if (!wall) return null;
    return (
      <Panel title="Wall">
        <LengthInput
          label="Length"
          units={units}
          value={wallLength(wall)}
          onCommit={(v) => apply((f) => setWallLength(f, id, v))}
        />
        <LengthInput
          label="Thickness"
          units={units}
          value={wall.thickness}
          onCommit={(thickness) => apply((f) => updateWall(f, id, { thickness }))}
        />
        <LengthInput
          label="Height"
          units={units}
          value={wall.height}
          onCommit={(height) => apply((f) => updateWall(f, id, { height }))}
        />
        <SelectInput
          label="Finish"
          value={wall.materialId ?? ''}
          options={[
            ['', 'None'],
            ...project.materials.map((m): [string, string] => [m.id, m.name]),
          ]}
          onChange={(materialId) => apply((f) => updateWall(f, id, { materialId }))}
        />
        <Fact label="Openings" value={String(wall.openingIds.length)} />
        <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
      </Panel>
    );
  }

  if (kind === 'room') {
    const room = floor.rooms.find((r) => r.id === id);
    if (!room) return null;
    const size = roomSize(room);
    return (
      <Panel title="Room">
        <TextInput
          label="Name"
          value={room.name}
          onCommit={(name) => apply((f) => updateRoom(f, id, { name }))}
        />
        <SelectInput
          label="Use"
          value={room.type}
          options={roomTypes}
          onChange={(type) => apply((f) => updateRoom(f, id, { type }))}
        />
        <Fact label="Area" value={formatArea(room.area, units)} />
        {size ? (
          <>
            <LengthInput
              label="Width"
              units={units}
              value={size.width}
              onCommit={(v) => apply((f) => resizeRoom(f, id, v, size.depth))}
            />
            <LengthInput
              label="Depth"
              units={units}
              value={size.depth}
              onCommit={(v) => apply((f) => resizeRoom(f, id, size.width, v))}
            />
          </>
        ) : (
          <p className="text-xs text-ink-muted">Drag its walls to change this room’s shape.</p>
        )}
        <LengthInput
          label="Ceiling"
          units={units}
          value={room.ceilingHeight ?? floor.ceilingHeight}
          onCommit={(v) =>
            apply((f) =>
              updateRoom(f, id, { ceilingHeight: v === f.ceilingHeight ? undefined : v }),
            )
          }
        />
        <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
      </Panel>
    );
  }

  if (kind === 'opening') {
    const opening = floor.openings.find((o) => o.id === id);
    if (!opening) return null;
    const set = (patch: Parameters<typeof updateOpening>[2]) =>
      apply((f) => updateOpening(f, id, patch));
    return (
      <Panel title={opening.kind === 'door' ? 'Door' : 'Window'}>
        <SelectInput
          label="Type"
          value={opening.style}
          options={
            opening.kind === 'door'
              ? [
                  ['single', 'Single'],
                  ['double', 'Double'],
                  ['sliding', 'Sliding'],
                ]
              : [
                  ['casement', 'Casement'],
                  ['sliding', 'Sliding'],
                  ['fixed', 'Fixed'],
                ]
          }
          onChange={(style) => set({ style })}
        />
        <LengthInput
          label="Width"
          units={units}
          value={opening.width}
          onCommit={(width) => set({ width })}
        />
        <LengthInput
          label="Height"
          units={units}
          value={opening.height}
          onCommit={(height) => set({ height })}
        />
        {opening.kind === 'window' && (
          <LengthInput
            label="Sill height"
            units={units}
            value={opening.sillHeight}
            onCommit={(sillHeight) => set({ sillHeight })}
          />
        )}
        <LengthInput
          label="From wall end"
          units={units}
          value={opening.offset}
          onCommit={(offset) => set({ offset })}
        />
        {opening.kind === 'door' && opening.style === 'single' && (
          <SelectInput
            label="Hinge"
            value={opening.hinge}
            options={[
              ['start', 'First side'],
              ['end', 'Other side'],
            ]}
            onChange={(hinge) => set({ hinge })}
          />
        )}
        {opening.kind === 'door' && opening.style !== 'sliding' && (
          <SelectInput
            label="Opens"
            value={opening.swing}
            options={[
              ['inward', 'One way'],
              ['outward', 'The other way'],
            ]}
            onChange={(swing) => set({ swing })}
          />
        )}
        <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
      </Panel>
    );
  }

  if (kind === 'annotation') {
    const note = floor.annotations.find((a) => a.id === id);
    if (!note) return null;
    return (
      <Panel title="Note">
        <TextInput
          label="Text"
          value={note.text}
          onCommit={(text) => apply((f) => updateAnnotation(f, id, text))}
        />
        <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
      </Panel>
    );
  }

  const dimension = floor.dimensions.find((d) => d.id === id);
  if (!dimension) return null;
  return (
    <Panel title="Dimension">
      <Fact label="Measures" value={formatLength(wallLength(dimension), units)} />
      <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
    </Panel>
  );
}

export function Inspector(props: InspectorProps) {
  const { floor, project, selection, onSelect, apply, issues, tool } = props;
  const units = project.units;
  const [first] = selection;
  const select = (id: string) => onSelect(new Set([id]));
  const total = floor.rooms.reduce((sum, room) => sum + room.area, 0);

  const walls = [...selection].filter((id) => floor.walls.some((w) => w.id === id));
  const [joinError, setJoinError] = useState<string | null>(null);

  return (
    <div className="text-sm">
      {props.lead}
      {(tool === 'wall' || tool === 'room') && (
        <AddByNumbers key={tool} kind={tool} units={units} apply={apply} />
      )}
      {selection.size === 1 && first ? (
        <Selected key={first} {...props} id={first} />
      ) : selection.size > 1 ? (
        <Panel title={`${selection.size} items selected`}>
          {walls.length === 2 && selection.size === 2 && (
            <>
              <Button
                variant="outline"
                onClick={() =>
                  setJoinError(apply((f) => joinWalls(f, walls[0] as string, walls[1] as string)))
                }
              >
                Join walls
              </Button>
              {joinError && (
                <p role="alert" className="text-xs text-danger">
                  {joinError}
                </p>
              )}
            </>
          )}
          <Actions onDelete={props.onDelete} onDuplicate={props.onDuplicate} />
        </Panel>
      ) : (
        <Panel title={floor.name}>
          <LengthInput
            label="Ceiling"
            units={units}
            value={floor.ceilingHeight}
            onCommit={(ceilingHeight) =>
              ceilingHeight >= 2 && ceilingHeight <= 6
                ? apply((f) => ({ ...f, ceilingHeight }))
                : 'Use a height between 2 m and 6 m.'
            }
          />
          <Fact label="Rooms" value={String(floor.rooms.length)} />
          <Fact label="Room area" value={formatArea(total, units)} />
        </Panel>
      )}

      <Panel title={issues.length ? `Checks (${issues.length})` : 'Checks'}>
        {issues.length === 0 ? (
          <p className="text-ink-muted">
            {floor.walls.length ? 'No problems found.' : 'Nothing to check yet.'}
          </p>
        ) : (
          <ul className="space-y-1">
            {issues.map((issue, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => onSelect(new Set(issue.ids))}
                  className={`w-full rounded-input border px-2 py-1.5 text-left hover:bg-sand ${issue.severity === 'error' ? 'border-danger text-danger' : 'border-hairline-strong'}`}
                >
                  {issue.severity === 'error' ? 'Error: ' : 'Check: '}
                  {issue.message}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <ItemList
        title="Rooms"
        onSelect={select}
        items={floor.rooms.map((r) => ({
          id: r.id,
          label: r.name,
          detail: formatArea(r.area, units),
        }))}
      />
      <ItemList
        title="Walls"
        onSelect={select}
        items={floor.walls.map((w, i) => ({
          id: w.id,
          label: `Wall ${i + 1}`,
          detail: formatLength(wallLength(w), units),
        }))}
      />
      <ItemList
        title="Doors and windows"
        onSelect={select}
        items={floor.openings.map((o) => ({
          id: o.id,
          label: capital(openingName(o)),
          detail: formatLength(o.width, units),
        }))}
      />
      <ItemList
        title="Notes and dimensions"
        onSelect={select}
        items={[
          ...floor.annotations.map((a) => ({ id: a.id, label: a.text, detail: 'Note' })),
          ...floor.dimensions.map((d) => ({
            id: d.id,
            label: 'Dimension',
            detail: formatLength(wallLength(d), units),
          })),
        ]}
      />
    </div>
  );
}
