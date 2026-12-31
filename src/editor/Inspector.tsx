import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/design-system/Button';
import { kindOf } from '@/geometry/hit';
import { wallLength } from '@/geometry/measure';
import {
  addRoom,
  addWall,
  joinWalls,
  moveSelection,
  resizeRoom,
  roomSize,
  setWallLength,
  updateAnnotation,
  updateOpening,
  updateRoom,
  updateWall,
} from '@/geometry/operations';
import { DEFAULT_ROOF, setCeiling, stairRise, stairSteps, updateStair } from '@/geometry/stairs';
import type { Issue } from '@/geometry/validate';
import type { Tool } from '@/floorplan/tools';
import type { Floor, Opening, Project, Roof, RoomType, Stair } from '@/shared/models/types';
import { materialOptions, withMaterial } from '@/three-d/catalogue';
import { formatArea, formatLength, parseLength, type Units } from '@/shared/units';
import { FurniturePanel, GroupActions, LightPanel, RoomDesign } from './DesignPanels';
import { LengthInput, Panel, SelectInput, TextInput } from './fields';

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
  /** The 3D model is showing, so its own settings belong here. */
  modelling: boolean;
  /** The 3D view in front shows the roof. */
  roofed: boolean;
  selection: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
  /** Returns why a change was refused, or null when it was applied. */
  apply: (change: (floor: Floor) => Floor) => string | null;
  applyProject: (change: (project: Project) => Project) => void;
  /** Adds a storey with this floor's layout. Absent when no more can be added. */
  onAddFloorAbove: (() => void) | undefined;
  onDelete: () => void;
  onDuplicate: () => void;
  issues: Issue[];
  /** Shown above everything else, for the import review. */
  lead?: ReactNode;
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

function Visible({
  hidden,
  onChange,
}: {
  hidden: boolean | undefined;
  onChange: (hidden: boolean | undefined) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <input
        type="checkbox"
        checked={!hidden}
        onChange={(event) => onChange(event.target.checked ? undefined : true)}
        className="accent-primary-text"
      />
      Show in 3D
    </label>
  );
}

/** Applies a finish, adding it to the project in the same step. */
function Finish({
  label = 'Finish',
  value,
  project,
  floor,
  applyProject,
  change,
}: {
  label?: string;
  value: string | undefined;
  project: Project;
  floor: Floor;
  applyProject: InspectorProps['applyProject'];
  change: (floor: Floor, materialId: string | undefined) => Floor;
}) {
  return (
    <SelectInput
      label={label}
      value={value ?? ''}
      options={materialOptions(project)}
      onChange={(id) =>
        applyProject((p) => ({
          ...(id ? withMaterial(p, id) : p),
          floors: p.floors.map((f) => (f.id === floor.id ? change(f, id || undefined) : f)),
        }))
      }
    />
  );
}

function RoofPanel({ project, units, applyProject }: InspectorProps & { units: Units }) {
  const roof = project.roof ?? DEFAULT_ROOF;
  const set = (patch: Partial<Roof>) =>
    applyProject((p) => ({ ...p, roof: { ...(p.roof ?? DEFAULT_ROOF), ...patch } }));
  const pitched = roof.type === 'gable' || roof.type === 'hip';
  return (
    <Panel title="Roof">
      <SelectInput
        label="Shape"
        value={roof.type}
        options={[
          ['none', 'None'],
          ['flat', 'Flat'],
          ['gable', 'Gable'],
          ['hip', 'Hip'],
        ]}
        onChange={(type) => set({ type })}
      />
      {pitched && (
        <SelectInput
          label="Pitch"
          value={String(roof.pitch)}
          options={[15, 22, 30, 35, 40, 45].map((d) => [String(d), `${d}°`])}
          onChange={(pitch) => set({ pitch: Number(pitch) })}
        />
      )}
      {roof.type !== 'none' && (
        <>
          <LengthInput
            label="Overhang"
            units={units}
            value={roof.overhang}
            onCommit={(overhang) => {
              if (overhang > 2) return 'Use 2 m or less.';
              set({ overhang });
              return null;
            }}
          />
          <p className="text-xs text-ink-muted">
            Shown in the perspective, orthographic, isometric and walk views.
            {pitched &&
              ' It follows the top floor’s outline. Angled walls with an inward corner get a rectangle instead.'}
          </p>
        </>
      )}
    </Panel>
  );
}

function Selected(props: InspectorProps & { id: string }) {
  const { floor, project, apply, id, onDelete, onDuplicate } = props;
  const units = project.units;
  const kind = kindOf(floor, id);
  const { applyProject } = props;
  const finishProps = { project, floor, applyProject };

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
        {(['x', 'y'] as const).map((axis) => (
          <LengthInput
            key={axis}
            label={`Start ${axis.toUpperCase()}`}
            units={units}
            value={wall.start[axis]}
            onCommit={(v) =>
              apply((f) =>
                moveSelection(f, new Set([id]), {
                  x: axis === 'x' ? v - wall.start.x : 0,
                  y: axis === 'y' ? v - wall.start.y : 0,
                }),
              )
            }
          />
        ))}
        <Finish
          {...finishProps}
          value={wall.materialId}
          change={(f, materialId) => updateWall(f, id, { materialId })}
        />
        <Visible
          hidden={wall.hidden}
          onChange={(hidden) => apply((f) => updateWall(f, id, { hidden }))}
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
      <>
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
          <Visible
            hidden={room.hidden}
            onChange={(hidden) => apply((f) => updateRoom(f, id, { hidden }))}
          />
          <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
        </Panel>
        <RoomDesign
          project={project}
          floor={floor}
          room={room}
          apply={apply}
          applyProject={applyProject}
        />
      </>
    );
  }

  if (kind === 'furniture') {
    const item = floor.furniture.find((f) => f.id === id);
    if (!item) return null;
    return (
      <FurniturePanel
        project={project}
        floor={floor}
        item={item}
        units={units}
        apply={apply}
        applyProject={applyProject}
        actions={<Actions onDelete={onDelete} onDuplicate={onDuplicate} />}
      />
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
        {opening.kind === 'window' && (
          <Button
            variant="outline"
            onClick={() => {
              const wall = floor.walls.find((w) => w.id === opening.wallId);
              if (wall) set({ sillHeight: 0, height: wall.height });
            }}
          >
            Make floor to ceiling
          </Button>
        )}
        <Finish
          {...finishProps}
          label="Frame"
          value={opening.materialId}
          change={(f, materialId) => updateOpening(f, id, { materialId })}
        />
        <Visible hidden={opening.hidden} onChange={(hidden) => set({ hidden })} />
        <Actions onDelete={onDelete} onDuplicate={onDuplicate} />
      </Panel>
    );
  }

  if (kind === 'stair') {
    const stair = floor.stairs?.find((s) => s.id === id);
    if (!stair) return null;
    const rise = stairRise(floor);
    const set = (patch: Partial<Stair>) => apply((f) => updateStair(f, id, patch));
    const above = project.floors.some((f) => f.level === floor.level + 1);
    return (
      <Panel title="Stairs">
        {(['x', 'y'] as const).map((axis) => (
          <LengthInput
            key={axis}
            label={`Start ${axis.toUpperCase()}`}
            units={units}
            value={stair.position[axis]}
            onCommit={(v) => set({ position: { ...stair.position, [axis]: v } })}
          />
        ))}
        <SelectInput
          label="Shape"
          value={stair.shape ?? 'straight'}
          options={[
            ['straight', 'Straight'],
            ['l', 'L-shaped'],
            ['u', 'U-shaped'],
            ['spiral', 'Spiral'],
          ]}
          onChange={(shape) => set({ shape: shape as NonNullable<Stair['shape']> })}
        />
        {(stair.shape ?? 'straight') === 'straight' && (
          <SelectInput
            label="Landings"
            value={String(stair.landings ?? 0)}
            options={[
              ['0', 'None'],
              ['1', 'One'],
              ['2', 'Two'],
            ]}
            onChange={(v) => set({ landings: Number(v) })}
          />
        )}
        {stair.shape && stair.shape !== 'straight' && (
          <SelectInput
            label="Turns"
            value={stair.turn ?? 'right'}
            options={[
              ['right', 'Right'],
              ['left', 'Left'],
            ]}
            onChange={(turn) => set({ turn: turn as NonNullable<Stair['turn']> })}
          />
        )}
        {(stair.shape === 'l' || stair.shape === 'u') && (
          <SelectInput
            label="Corners"
            value={stair.corner ?? 'landing'}
            options={[
              ['landing', 'Landing'],
              ['winder', 'Winders'],
            ]}
            onChange={(corner) => set({ corner: corner as NonNullable<Stair['corner']> })}
          />
        )}
        {stair.shape === 'u' && (
          <>
            <LengthInput
              label="Gap"
              units={units}
              value={stair.gap ?? 0}
              onCommit={(gap) => set({ gap })}
            />
            <p className="text-xs text-ink-muted">
              A gap adds a short middle flight, with a turn at each end of it.
            </p>
          </>
        )}
        <SelectInput
          label="Climbs to"
          value={String(stair.rotation)}
          options={[
            ['0', 'Right'],
            ['90', 'Down'],
            ['180', 'Left'],
            ['270', 'Up'],
          ]}
          onChange={(v) => set({ rotation: Number(v) })}
        />
        <LengthInput
          label="Width"
          units={units}
          value={stair.width}
          onCommit={(width) => set({ width })}
        />
        <LengthInput
          label="Tread"
          units={units}
          value={stair.going}
          onCommit={(going) => set({ going })}
        />
        <Fact
          label="Steps"
          value={`${stairSteps(rise)}, each ${formatLength(rise / stairSteps(rise), units)} high`}
        />
        {!above && (
          <>
            <p className="text-xs text-ink-muted">
              There’s no floor above for these stairs to lead to yet.
            </p>
            {props.onAddFloorAbove && (
              <Button onClick={props.onAddFloorAbove}>Add floor above with these walls</Button>
            )}
          </>
        )}
        <Finish
          {...finishProps}
          value={stair.materialId}
          change={(f, materialId) => updateStair(f, id, { materialId })}
        />
        <Visible hidden={stair.hidden} onChange={(hidden) => set({ hidden })} />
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
  const { floor, project, selection, onSelect, apply, issues, tool, modelling, roofed } = props;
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
          <GroupActions floor={floor} selection={selection} apply={apply} />
          <Actions onDelete={props.onDelete} onDuplicate={props.onDuplicate} />
        </Panel>
      ) : (
        <Panel title={floor.name}>
          <LengthInput
            label="Ceiling"
            units={units}
            value={floor.ceilingHeight}
            onCommit={(ceilingHeight) => apply((f) => setCeiling(f, ceilingHeight))}
          />
          <Fact label="Rooms" value={String(floor.rooms.length)} />
          <Fact label="Room area" value={formatArea(total, units)} />
        </Panel>
      )}

      {modelling && selection.size === 0 && (
        <>
          <LightPanel
            project={project}
            floor={floor}
            apply={apply}
            applyProject={props.applyProject}
          />
          {roofed && <RoofPanel {...props} units={units} />}
        </>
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
        title="Stairs"
        onSelect={select}
        items={(floor.stairs ?? []).map((st, i) => ({
          id: st.id,
          label: `Stairs ${i + 1}`,
          detail: formatLength(st.width, units),
        }))}
      />
      <ItemList
        title="Furniture"
        onSelect={select}
        items={floor.furniture.map((f) => ({
          id: f.id,
          label: f.name,
          detail: floor.rooms.find((r) => r.id === f.roomId)?.name ?? '',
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
