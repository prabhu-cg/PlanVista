/** Inspector panels for furnishing: items, room styling and the 3D view's light. */
import { useState } from 'react';
import { findAsset } from '@/assets/catalogue';
import { Button } from '@/design-system/Button';
import {
  groupFurniture,
  restingHeight,
  rotateFurniture,
  updateFurniture,
} from '@/geometry/furniture';
import { updateRoom } from '@/geometry/operations';
import { applyProposal, arrangementProposal, materialsProposal } from '@/interior/assistant';
import { findPreset, presets } from '@/interior/presets';
import type {
  Floor,
  FurnitureItem,
  Material,
  Project,
  RenderSettings,
  Room,
  RoomLight,
} from '@/shared/models/types';
import { catalogue, materialsFor, withMaterial } from '@/three-d/catalogue';
import type { Units } from '@/shared/units';
import { LengthInput, Panel, SelectInput } from './fields';

interface Common {
  project: Project;
  floor: Floor;
  apply: (change: (floor: Floor) => Floor) => string | null;
  applyProject: (change: (project: Project) => Project) => void;
}

/** One undo step: the change to this floor, with any new finishes added to the project. */
function withFinishes(
  { floor, applyProject }: Common,
  ids: (string | undefined)[],
  change: (floor: Floor) => Floor,
) {
  applyProject((p) => {
    const added = ids.reduce((next, id) => (id ? withMaterial(next, id) : next), p);
    return { ...added, floors: added.floors.map((f) => (f.id === floor.id ? change(f) : f)) };
  });
}

const options = (project: Project, ...categories: Material['category'][]) => {
  const base = materialsFor(...categories);
  const own = project.materials.filter((m) => !catalogue.some((c) => c.id === m.id));
  return [...base, ...own.map((m): [string, string] => [m.id, m.name])];
};

function Slider({
  label,
  value,
  min,
  max,
  step,
  shown,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  shown: (value: number) => string;
  onCommit: (value: number) => void;
}) {
  // Tracks the thumb while dragging; one change is recorded when it is let go.
  const [draft, setDraft] = useState<number | null>(null);
  const current = draft ?? value;
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <label className="block">
      <span className="flex justify-between gap-2 text-ink-muted">
        {label}
        <span className="text-ink-strong tabular-nums">{shown(current)}</span>
      </span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={shown(current)}
        min={min}
        max={max}
        step={step}
        value={current}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="w-full accent-primary-text"
      />
    </label>
  );
}

export function RoomDesign(props: Common & { room: Room }) {
  const { project, floor, room, apply } = props;
  const id = room.id;
  const style = room.style ?? presets[0]?.id ?? '';
  const [chosen, setChosen] = useState(style);
  const light: RoomLight = room.light ?? { on: false, warmth: 'neutral', brightness: 1 };
  const setLight = (patch: Partial<RoomLight>) =>
    apply((f) => updateRoom(f, id, { light: { ...light, ...patch } }));
  const finish = (
    label: string,
    key: 'wallMaterialId' | 'floorMaterialId' | 'ceilingMaterialId',
    ...categories: Material['category'][]
  ) => (
    <SelectInput
      label={label}
      value={room[key] ?? ''}
      options={options(project, ...categories)}
      onChange={(value) =>
        withFinishes(props, [value], (f) => updateRoom(f, id, { [key]: value || undefined }))
      }
    />
  );
  const run = (kind: 'finishes' | 'furnish') => {
    const make = kind === 'finishes' ? materialsProposal : arrangementProposal;
    const proposal = make(floor, id, chosen);
    const { wallMaterialId, floorMaterialId, ceilingMaterialId } = proposal.finishes ?? {};
    withFinishes(
      props,
      [
        wallMaterialId,
        floorMaterialId,
        ceilingMaterialId,
        ...(proposal.furniture ?? []).map((i) => i.materialId),
      ],
      (f) => applyProposal(f, proposal),
    );
  };
  const furnished = floor.furniture.some((f) => f.roomId === id);

  return (
    <>
      <Panel title="Style">
        <SelectInput
          label="Room style"
          value={chosen}
          options={presets.map((p): [string, string] => [p.id, p.name])}
          onChange={setChosen}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => run('furnish')}>
            Furnish room
          </Button>
          <Button variant="outline" onClick={() => run('finishes')}>
            Finishes only
          </Button>
        </div>
        <p className="text-xs text-ink-muted">
          {furnished
            ? 'Furnishing replaces the furniture in this room. Undo brings it back.'
            : `Uses ${findPreset(chosen)?.name ?? 'the'} furniture and finishes. Walls, doors and windows stay as they are.`}
        </p>
      </Panel>
      <Panel title="Finishes">
        {finish('Walls', 'wallMaterialId', 'paint', 'tile', 'marble', 'wood', 'concrete', 'stone')}
        {finish(
          'Floor',
          'floorMaterialId',
          'flooring',
          'wood',
          'marble',
          'granite',
          'tile',
          'concrete',
          'stone',
        )}
        {finish('Ceiling', 'ceilingMaterialId', 'paint', 'wood', 'concrete')}
      </Panel>
      <Panel title="Lighting">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={light.on}
            onChange={(e) => setLight({ on: e.target.checked })}
            className="accent-primary-text"
          />
          Ceiling light
        </label>
        {light.on && (
          <>
            <SelectInput
              label="Warmth"
              value={light.warmth}
              options={[
                ['warm', 'Warm'],
                ['neutral', 'Neutral'],
                ['cool', 'Cool'],
              ]}
              onChange={(warmth) => setLight({ warmth })}
            />
            <Slider
              label="Brightness"
              value={light.brightness}
              min={0.2}
              max={2}
              step={0.1}
              shown={(v) => `${Math.round(v * 100)}%`}
              onCommit={(brightness) => setLight({ brightness })}
            />
          </>
        )}
      </Panel>
    </>
  );
}

export function FurniturePanel(
  props: Common & { item: FurnitureItem; units: Units; actions: React.ReactNode },
) {
  const { project, floor, item, units, apply, actions } = props;
  const id = item.id;
  const asset = findAsset(item.catalogueKey);
  const set = (patch: Parameters<typeof updateFurniture>[2]) =>
    apply((f) => updateFurniture(f, id, patch));
  const room = floor.rooms.find((r) => r.id === item.roomId);
  const resized =
    asset && (['width', 'depth', 'height'] as const).some((k) => asset.size[k] !== item.size[k]);

  return (
    <Panel title={item.name}>
      {(['x', 'y'] as const).map((axis) => (
        <LengthInput
          key={axis}
          label={axis.toUpperCase()}
          units={units}
          value={item.position[axis]}
          onCommit={(v) => set({ position: { ...item.position, [axis]: v } })}
        />
      ))}
      <LengthInput
        label="Above floor"
        units={units}
        value={item.position.z}
        onCommit={(z) => set({ position: { ...item.position, z } })}
      />
      {(['width', 'depth', 'height'] as const).map((side) => (
        <LengthInput
          key={side}
          label={side[0]?.toUpperCase() + side.slice(1)}
          units={units}
          value={item.size[side]}
          onCommit={(v) => set({ size: { ...item.size, [side]: v } })}
        />
      ))}
      {resized && (
        <Button
          variant="outline"
          onClick={() => {
            const ceiling = room?.ceilingHeight ?? floor.ceilingHeight;
            set({
              size: { ...asset.size },
              ...(asset.mount === 'ceiling'
                ? { position: { ...item.position, z: restingHeight(asset, ceiling) } }
                : {}),
            });
          }}
        >
          Reset size
        </Button>
      )}
      <SelectInput
        label="Turned"
        value={String(Math.round(item.rotation))}
        options={[
          ...new Set([...Array.from({ length: 24 }, (_, i) => i * 15), Math.round(item.rotation)]),
        ]
          .sort((a, b) => a - b)
          .map((d): [string, string] => [String(d), `${d}°`])}
        onChange={(rotation) => set({ rotation: Number(rotation) })}
      />
      <Button variant="outline" onClick={() => apply((f) => rotateFurniture(f, new Set([id]), 90))}>
        Turn 90°
      </Button>
      <SelectInput
        label="Finish"
        value={item.materialId ?? ''}
        options={options(project, 'fabric', 'wood', 'paint', 'metal', 'marble', 'glass')}
        onChange={(value) =>
          withFinishes(props, [value], (f) =>
            updateFurniture(f, id, { materialId: value || undefined }),
          )
        }
      />
      {actions}
    </Panel>
  );
}

/** Extra actions when several furniture items are selected. */
export function GroupActions({
  floor,
  selection,
  apply,
}: {
  floor: Floor;
  selection: ReadonlySet<string>;
  apply: Common['apply'];
}) {
  const items = floor.furniture.filter((f) => selection.has(f.id));
  if (items.length < 2 || items.length !== selection.size) return null;
  const grouped = items.every((f) => f.groupId && f.groupId === items[0]?.groupId);
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        onClick={() => apply((f) => groupFurniture(f, selection, !grouped))}
      >
        {grouped ? 'Ungroup' : 'Group'}
      </Button>
      <Button variant="outline" onClick={() => apply((f) => rotateFurniture(f, selection, 90))}>
        Turn 90°
      </Button>
    </div>
  );
}

const clock = (hour: number) =>
  `${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'}`;

export function LightPanel({ project, applyProject }: Common) {
  const settings = project.renderSettings;
  const set = (patch: Partial<RenderSettings>) =>
    applyProject((p) => ({ ...p, renderSettings: { ...p.renderSettings, ...patch } }));
  // What a new project starts with.
  const changed =
    settings.timeOfDay !== 12 ||
    (settings.exposure ?? 1) !== 1 ||
    (settings.fieldOfView ?? 70) !== 70 ||
    !settings.shadows;
  return (
    <Panel title="Daylight and camera">
      <Slider
        label="Time of day"
        value={settings.timeOfDay}
        min={0}
        max={23.5}
        step={0.5}
        shown={clock}
        onCommit={(timeOfDay) => set({ timeOfDay })}
      />
      <Slider
        label="Exposure"
        value={settings.exposure ?? 1}
        min={0.3}
        max={2}
        step={0.1}
        shown={(v) => v.toFixed(1)}
        onCommit={(exposure) => set({ exposure })}
      />
      <Slider
        label="Walk field of view"
        value={settings.fieldOfView ?? 70}
        min={40}
        max={100}
        step={5}
        shown={(v) => `${v}°`}
        onCommit={(fieldOfView) => set({ fieldOfView })}
      />
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={settings.shadows}
          onChange={(e) => set({ shadows: e.target.checked })}
          className="accent-primary-text"
        />
        Sun shadows
      </label>
      <Button
        variant="outline"
        disabled={!changed}
        onClick={() => set({ timeOfDay: 12, exposure: 1, fieldOfView: 70, shadows: true })}
      >
        Reset to defaults
      </Button>
    </Panel>
  );
}
