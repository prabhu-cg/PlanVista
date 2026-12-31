import { findAsset } from '@/assets/catalogue';
import { LibraryPanel } from '@/assets/LibraryPanel';
import {
  addFurniture,
  clashes,
  dropFurniture,
  expandGroups,
  roomAt,
  rotateFurniture,
  updateFurniture,
} from '@/geometry/furniture';
import { labelPoint } from '@/geometry/polygon';
import { autoStair } from '@/geometry/auto-stair';
import { floorAbove, removeFloor } from '@/geometry/stairs';
import { freeSpot } from '@/interior/arrange';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Canvas } from '@/floorplan/Canvas';
import { applyTemplate, templates } from '@/floorplan/templates';
import { gridSizeFor, tools, type Tool } from '@/floorplan/tools';
import {
  copyItems,
  moveSelection,
  pasteItems,
  removeItems,
  type Clipboard,
} from '@/geometry/operations';
import { validateFloor } from '@/geometry/validate';
import { fitView, toPlan, zoomAt, type View } from '@/geometry/view';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { createFloor, floorName } from '@/shared/models/factory';
import { projectNameSchema } from '@/shared/models/schema';
import type { Floor, Point, Project } from '@/shared/models/types';
import { useNotify } from '@/shared/notifications/context';
import { formatLength, type Units } from '@/shared/units';
import { Icon, type IconName } from './icons';
import { Inspector } from './Inspector';
import {
  saveEditorPreferences,
  saveView,
  type EditorPreferences,
  type SavedView,
} from '@/storage/preferences';
import { ExportDialog } from '@/export/ExportDialog';
import { AddFloorDialog, type NewFloor } from './AddFloorDialog';
import { useDrawingUrl } from './useDrawingUrl';
import { useEditorStore } from './useEditorStore';

/** What the review of an imported drawing adds to the editor. */
export interface Review {
  /** The traced image, not yet saved. */
  drawingUrl: string;
  doubted: ReadonlySet<string>;
  panel: (context: {
    floor: Floor;
    units: Units;
    selection: ReadonlySet<string>;
    select: (ids: ReadonlySet<string>) => void;
    apply: (change: (floor: Floor) => Floor) => string | null;
  }) => ReactNode;
  actions: (project: Project) => ReactNode;
}

/** three.js is only downloaded when the model is first looked at. */
const Viewport3D = lazy(async () => ({
  default: (await import('@/three-d/view3d/Viewport3D')).Viewport3D,
}));

const MAX_FLOORS = 10;
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName);

function ToolbarButton({
  icon,
  label,
  shortcut,
  pressed,
  disabled,
  onClick,
}: {
  icon: IconName;
  label: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-ink-strong hover:bg-sand disabled:cursor-default disabled:opacity-35 aria-pressed:bg-primary-soft aria-pressed:text-primary-text"
    >
      <Icon name={icon} />
    </button>
  );
}

const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div
    role="group"
    aria-label={label}
    className="flex shrink-0 items-center gap-0.5 border-r border-hairline pr-2"
  >
    {children}
  </div>
);

function ProjectName({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const [edit, setEdit] = useState({ from: name, text: name });
  if (edit.from !== name) setEdit({ from: name, text: name });
  const commit = () => {
    const parsed = projectNameSchema.safeParse(edit.text);
    if (!parsed.success) return setEdit({ from: name, text: name });
    setEdit({ from: name, text: parsed.data });
    if (parsed.data !== name) onRename(parsed.data);
  };
  return (
    <input
      aria-label="Project name"
      value={edit.text}
      onChange={(event) => setEdit({ ...edit, text: event.target.value })}
      onBlur={commit}
      onKeyDown={(event) => event.key === 'Enter' && commit()}
      className="min-h-9 w-40 shrink-0 rounded-input border border-transparent bg-transparent px-2 font-semibold text-ink-strong hover:border-control focus:border-control focus:bg-card"
    />
  );
}

export function Workspace({
  initial,
  review,
  view: savedView,
  preferences,
}: {
  initial: Project;
  review?: Review;
  view?: SavedView | undefined;
  preferences?: EditorPreferences | undefined;
}) {
  const notify = useNotify();
  const onSaveError = useCallback((message: string) => notify(message, 'error'), [notify]);
  const { store, project, canUndo, canRedo, saveState, retrySave } = useEditorStore(
    initial,
    onSaveError,
    !review,
  );

  const [floorId, setFloorId] = useState(initial.floors[0]?.id);
  const floor = (project.floors.find((f) => f.id === floorId) ?? project.floors[0]) as Floor;
  const [tool, setTool] = useState<Tool>('select');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [view, setView] = useState<View>({ scale: 80, x: 80, y: 80 });
  const [grid, setGrid] = useState(preferences?.grid ?? true);
  const [snap, setSnap] = useState(preferences?.snap ?? true);
  useEffect(() => void saveEditorPreferences({ grid, snap }), [grid, snap]);
  const [exporting, setExporting] = useState(false);
  const [roofed, setRoofed] = useState(false);
  const [adding, setAdding] = useState(false);
  const lastView = useRef(savedView);
  const readView = useCallback(() => lastView.current, []);
  const viewTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The camera moves many times a second; only where it comes to rest is written.
  const rememberView = (next: SavedView) => {
    lastView.current = next;
    clearTimeout(viewTimer.current);
    viewTimer.current = setTimeout(() => void saveView(initial.id, next), 400);
  };
  const [message, setMessage] = useState('');
  const [cursor, setCursor] = useState<Point | null>(null);
  const [panel, setPanel] = useState(false);
  const [library, setLibrary] = useState(false);
  const [clipboard, setClipboard] = useState<Clipboard | null>(null);
  const size = useRef({ width: 0, height: 0 });
  const fitted = useRef<string>(undefined);
  const units = project.units;
  const [params, setParams] = useSearchParams();
  const modelling = params.get('view') === '3d';
  const showModel = (on: boolean) => {
    setTool('select');
    setParams(on ? { view: '3d' } : {}, { replace: true });
  };
  const storedUrl = useDrawingUrl(review ? undefined : floor.reference?.assetId);
  const drawingUrl = review?.drawingUrl ?? storedUrl;
  const [showDrawing, setShowDrawing] = useState(true);
  const [opacity, setOpacity] = useState(0.5);
  const underlay =
    showDrawing && drawingUrl && floor.reference ? { url: drawingUrl, opacity } : undefined;

  // Undo can remove things that were selected.
  const selection = new Set(
    [...selected].filter((id) =>
      [
        floor.walls,
        floor.rooms,
        floor.openings,
        floor.dimensions,
        floor.annotations,
        floor.stairs ?? [],
        floor.furniture,
      ].some((list) => list.some((item) => item.id === id)),
    ),
  );

  const fit = useCallback(
    (target: Floor) =>
      setView(fitView(target, size.current.width || 800, size.current.height || 600)),
    [],
  );
  const onSize = useCallback(
    (next: { width: number; height: number }) => {
      size.current = next;
      const current = store.getSnapshot().project.floors.find((f) => f.id === floorId);
      if (current && fitted.current !== current.id) {
        fitted.current = current.id;
        fit(current);
      }
    },
    [store, floorId, fit],
  );

  const apply = (change: (floor: Floor) => Floor): string | null => {
    try {
      store.updateFloor(floor.id, change);
      setMessage('');
      return null;
    } catch (error) {
      const appError = toAppError(error, 'That change couldn’t be made.');
      if (appError.code === 'unknown') reportError(error, 'Edit floor');
      setMessage(appError.message);
      return appError.message;
    }
  };

  /** A change that reaches beyond the current floor, as one undo step. */
  const applyProject = (change: (project: Project) => Project) => {
    store.update(change);
    setMessage('');
  };

  const remove = () => {
    if (!selection.size) return;
    if (apply((f) => removeItems(f, selection)) === null) setSelected(new Set());
  };

  const paste = (clip: Clipboard) => {
    // Step sideways until the copy lands on clear ground.
    const xs = clip.walls.flatMap((w) => [w.start.x, w.end.x]);
    const width = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
    const offsets = [0.5, width + 0.5, width + 2, width * 2 + 3];
    let ids: string[] = [];
    let problem: string | null = null;
    for (const offset of offsets) {
      problem = apply((f) => {
        const result = pasteItems(f, clip, { x: offset, y: clip.walls.length ? 0 : 0.5 });
        ids = result.ids;
        return result.floor;
      });
      if (!problem) break;
    }
    if (!problem) setSelected(new Set(ids));
  };

  const copy = () => {
    if (!selection.size) return;
    setClipboard(copyItems(floor, selection));
    setMessage('Copied.');
  };
  const duplicate = () => selection.size && paste(copyItems(floor, selection));

  const select = (ids: ReadonlySet<string>) => setSelected(expandGroups(floor, ids));

  /** Adds a library item where it was dropped, or in a clear spot of the room in hand. */
  const place = (key: string, at?: Point) => {
    const asset = findAsset(key);
    if (!asset) return;
    let id = '';
    const failed = apply((f) => {
      let result;
      if (at) {
        result = dropFurniture(f, asset, at);
      } else {
        const middle = toPlan(view, {
          x: size.current.width / 2,
          y: size.current.height / 2,
        });
        const room =
          f.rooms.find((r) => selection.has(r.id)) ??
          (modelling ? undefined : roomAt(f, middle)) ??
          [...f.rooms].sort((a, b) => b.area - a.area)[0];
        const spot = room && freeSpot(f, room.id, asset);
        result = addFurniture(
          f,
          asset,
          spot?.position ?? (room ? labelPoint(room.polygon) : middle),
          spot?.rotation,
        );
      }
      id = result.id;
      return result.floor;
    });
    if (failed === null) {
      setSelected(new Set([id]));
      setTool('select');
    }
  };

  const zoom = (factor: number) =>
    setView((v) => zoomAt(v, { x: size.current.width / 2, y: size.current.height / 2 }, factor));

  const switchFloor = (id: string) => {
    const next = project.floors.find((f) => f.id === id);
    setFloorId(id);
    setSelected(new Set());
    fitted.current = id;
    if (next) fit(next);
  };

  const topFloor = project.floors.reduce((top, f) => (f.level > top.level ? f : top), floor);

  /** Adds a storey above the top one, as one undo step. */
  const addFloor = ({ copyWalls, stairs }: NewFloor) => {
    const level = topFloor.level + 1;
    const next = copyWalls
      ? floorAbove(topFloor, level)
      : createFloor(level, topFloor.ceilingHeight);
    const under = project.floors.find((f) => f.level === topFloor.level - 1);
    const stair = stairs ? autoStair(topFloor, under) : null;
    store.update((p) => ({
      ...p,
      floors: [
        ...p.floors.map((f) =>
          stair && f.id === topFloor.id ? { ...f, stairs: [...(f.stairs ?? []), stair] } : f,
        ),
        next,
      ],
    }));
    setAdding(false);
    setFloorId(next.id);
    setSelected(new Set());
    fitted.current = next.id;
    fit(next);
    setMessage(
      !stairs
        ? `${next.name} added.`
        : stair
          ? `${next.name} added, with stairs up from ${topFloor.name}.`
          : `${next.name} added. There’s no clear space for stairs; place them yourself with U.`,
    );
  };

  const deleteFloor = () => {
    const below = project.floors
      .filter((f) => f.level < floor.level)
      .sort((a, b) => b.level - a.level)[0];
    if (!below) return;
    store.update((p) => removeFloor(p, floor.id));
    switchFloor(below.id);
    setMessage(`${floor.name} deleted. Undo brings it back.`);
  };

  const onKey = (event: globalThis.KeyboardEvent) => {
    if (event.defaultPrevented || isTyping(event.target)) return;
    // Keys pressed in a panel or dialog belong to it, not to the plan behind.
    if (document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    const command = event.metaKey || event.ctrlKey;
    const done = () => event.preventDefault();
    if (command) {
      if (key === 'z') return (done(), event.shiftKey ? store.redo() : store.undo());
      if (key === 'y') return (done(), store.redo());
      if (key === 'c') return (done(), copy());
      if (key === 'v') return (done(), clipboard ? paste(clipboard) : undefined);
      if (key === 'd') return (done(), void duplicate());
      if (key === 'a') {
        done();
        return setSelected(
          new Set(
            [
              ...floor.walls,
              ...floor.dimensions,
              ...floor.annotations,
              ...(floor.stairs ?? []),
              ...floor.furniture,
            ].map((i) => i.id),
          ),
        );
      }
      return;
    }
    if (event.altKey) return;
    if (key === 'delete' || key === 'backspace') return (done(), remove());
    if (key === 'escape') return selection.size ? setSelected(new Set()) : setTool('select');
    if (key === 'f') return (done(), setLibrary((v) => !v));
    // [ and ] turn furniture: 15°, or 90° with Shift.
    if (event.code === 'BracketLeft' || event.code === 'BracketRight') {
      const degrees = (event.shiftKey ? 90 : 15) * (event.code === 'BracketLeft' ? -1 : 1);
      return (done(), void apply((f) => rotateFurniture(f, selection, degrees)));
    }
    // The rest are drawing keys, which mean nothing to the model.
    if (modelling) return;
    if (key === 'g') return setGrid((v) => !v);
    if (key === 's') return setSnap((v) => !v);
    if (key === '+' || key === '=') return zoom(1.25);
    if (key === '-') return zoom(0.8);
    if (key === '0') return fit(floor);
    const arrows: Record<string, Point> = {
      arrowleft: { x: -1, y: 0 },
      arrowright: { x: 1, y: 0 },
      arrowup: { x: 0, y: -1 },
      arrowdown: { x: 0, y: 1 },
    };
    const arrow = arrows[key];
    // Arrows nudge only from the canvas, so they keep scrolling and moving focus elsewhere.
    if (
      arrow &&
      selection.size &&
      (event.target as HTMLElement).getAttribute?.('role') === 'application'
    ) {
      done();
      const step = gridSizeFor(units) * (event.shiftKey ? 10 : 1);
      return void apply((f) =>
        moveSelection(f, selection, { x: arrow.x * step, y: arrow.y * step }),
      );
    }
    const next = tools.find((t) => t.key === key);
    if (next) setTool(next.id);
  };
  const keys = useRef(onKey);
  useEffect(() => {
    keys.current = onKey;
  });
  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => keys.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const hint = tools.find((t) => t.id === tool)?.hint;
  const issues = [
    ...validateFloor(floor),
    ...clashes(floor).map((c) => ({ ...c, severity: 'warning' as const })),
  ];
  const selectClass =
    'min-h-9 shrink-0 rounded-input border border-control bg-card px-2 text-ink-strong';

  return (
    <div className="flex min-h-0 flex-1 flex-col text-sm">
      <h1 className="sr-only">{project.name}</h1>
      {review?.actions(project)}
      <div className="flex items-center border-b border-hairline bg-desk">
        <div
          role="toolbar"
          aria-label="Actions"
          className="flex items-center gap-2 overflow-x-auto min-w-0 flex-1 px-2 py-1.5"
        >
          <ProjectName
            name={project.name}
            onRename={(name) => store.update((p) => ({ ...p, name }))}
          />
          <div
            role="group"
            aria-label="Workspace"
            className="flex shrink-0 rounded-full border border-control p-0.5"
          >
            {(
              [
                [false, '2D plan'],
                [true, '3D model'],
              ] as const
            ).map(([on, label]) => (
              <button
                key={label}
                type="button"
                aria-pressed={modelling === on}
                onClick={() => showModel(on)}
                className="min-h-8 rounded-full px-3 font-semibold whitespace-nowrap text-ink-muted aria-pressed:bg-primary aria-pressed:text-on-primary"
              >
                {label}
              </button>
            ))}
          </div>
          <Group label="Floors">
            <select
              aria-label="Floor"
              className={selectClass}
              value={floor.id}
              onChange={(e) => switchFloor(e.target.value)}
            >
              {project.floors.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <ToolbarButton
              icon="plus"
              label="Add floor"
              onClick={() => setAdding(true)}
              disabled={project.floors.length >= MAX_FLOORS}
            />
            <ToolbarButton
              icon="remove"
              label="Delete floor"
              onClick={deleteFloor}
              disabled={floor.level <= 0}
            />
          </Group>
          <Group label="Furnish">
            <button
              type="button"
              aria-pressed={library}
              aria-keyshortcuts="F"
              title="Furniture library (F)"
              onClick={() => setLibrary(!library)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 font-semibold text-ink-strong hover:bg-sand aria-pressed:bg-primary-soft aria-pressed:text-primary-text"
            >
              <Icon name="sofa" />
              Furniture
            </button>
          </Group>
          {!review && (
            <Group label="Project">
              <button
                type="button"
                onClick={() => setExporting(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 font-semibold text-ink-strong hover:bg-sand"
              >
                <Icon name="download" />
                Export
              </button>
              <Link
                to={`/app/settings/${project.id}`}
                className="inline-flex min-h-9 items-center rounded-full px-3 font-semibold text-ink-strong hover:bg-sand"
              >
                Settings
              </Link>
            </Group>
          )}
          <Group label="History">
            <ToolbarButton
              icon="undo"
              label="Undo"
              shortcut="⌘/Ctrl Z"
              onClick={store.undo}
              disabled={!canUndo}
            />
            <ToolbarButton
              icon="redo"
              label="Redo"
              shortcut="⌘/Ctrl Shift Z"
              onClick={store.redo}
              disabled={!canRedo}
            />
          </Group>
          <Group label="Edit">
            <ToolbarButton
              icon="copy"
              label="Copy"
              shortcut="⌘/Ctrl C"
              onClick={copy}
              disabled={!selection.size}
            />
            <ToolbarButton
              icon="paste"
              label="Paste"
              shortcut="⌘/Ctrl V"
              onClick={() => clipboard && paste(clipboard)}
              disabled={!clipboard}
            />
            <ToolbarButton
              icon="duplicate"
              label="Duplicate selection"
              shortcut="⌘/Ctrl D"
              onClick={duplicate}
              disabled={!selection.size}
            />
            <ToolbarButton
              icon="remove"
              label="Delete selection"
              shortcut="Delete"
              onClick={remove}
              disabled={!selection.size}
            />
          </Group>
          {!modelling && (
            <>
              <Group label="View">
                <ToolbarButton
                  icon="grid"
                  label="Grid"
                  shortcut="G"
                  pressed={grid}
                  onClick={() => setGrid(!grid)}
                />
                <ToolbarButton
                  icon="snap"
                  label="Snap"
                  shortcut="S"
                  pressed={snap}
                  onClick={() => setSnap(!snap)}
                />
                <ToolbarButton
                  icon="minus"
                  label="Zoom out"
                  shortcut="-"
                  onClick={() => zoom(0.8)}
                />
                <ToolbarButton
                  icon="plus"
                  label="Zoom in"
                  shortcut="+"
                  onClick={() => zoom(1.25)}
                />
                <ToolbarButton
                  icon="fit"
                  label="Fit plan"
                  shortcut="0"
                  onClick={() => fit(floor)}
                />
              </Group>
              {floor.reference && drawingUrl && (
                <Group label="Imported drawing">
                  <ToolbarButton
                    icon="drawing"
                    label="Show drawing"
                    pressed={showDrawing}
                    onClick={() => setShowDrawing(!showDrawing)}
                  />
                  {showDrawing && (
                    <input
                      type="range"
                      aria-label="Drawing opacity"
                      min="0.1"
                      max="1"
                      step="0.1"
                      value={opacity}
                      onChange={(e) => setOpacity(Number(e.target.value))}
                      className="w-20 shrink-0 accent-primary-text"
                    />
                  )}
                </Group>
              )}
            </>
          )}
          <select
            aria-label="Units"
            className={selectClass}
            value={units}
            onChange={(e) => store.update((p) => ({ ...p, units: e.target.value as Units }))}
          >
            <option value="metric">Metric</option>
            <option value="imperial">Imperial</option>
          </select>
        </div>
        <span className="shrink-0 pr-2 lg:hidden">
          <ToolbarButton
            icon="panel"
            label="Properties"
            pressed={panel}
            onClick={() => setPanel(!panel)}
          />
        </span>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {!modelling && (
          <div
            role="toolbar"
            aria-label="Drawing tools"
            aria-orientation="vertical"
            className="flex w-16 shrink-0 flex-col gap-1 overflow-y-auto border-r border-hairline bg-desk p-1"
          >
            {tools.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tool === t.id}
                aria-keyshortcuts={t.key.toUpperCase()}
                title={`${t.label} (${t.key.toUpperCase()})`}
                onClick={() => setTool(t.id)}
                className="flex shrink-0 flex-col items-center gap-0.5 rounded-menu py-1.5 text-[0.6875rem] font-medium text-ink-muted hover:bg-sand hover:text-ink-strong aria-pressed:bg-primary aria-pressed:text-on-primary"
              >
                <Icon name={t.id} />
                {t.label}
              </button>
            ))}
          </div>
        )}

        {library && (
          <LibraryPanel units={units} onPlace={place} onClose={() => setLibrary(false)} />
        )}

        <div className="relative flex min-w-0 flex-1 flex-col">
          {modelling ? (
            <Suspense
              fallback={
                <p role="status" className="p-6">
                  Building the model…
                </p>
              }
            >
              <Viewport3D
                project={project}
                floorId={floor.id}
                selection={selection}
                onSelect={select}
                readView={readView}
                onViewChange={rememberView}
                onRoofShown={setRoofed}
                onDropAsset={place}
                onMoveItem={(floorId, id, position, rotation) =>
                  store.updateFloor(floorId, (f) => {
                    const item = f.furniture.find((i) => i.id === id);
                    if (!item) return f;
                    return updateFurniture(f, id, {
                      position: { ...position, z: item.position.z },
                      rotation,
                    });
                  })
                }
              />
            </Suspense>
          ) : (
            <>
              <Canvas
                floor={floor}
                tool={tool}
                units={units}
                view={view}
                onView={setView}
                onSize={onSize}
                grid={grid}
                underlay={underlay}
                doubted={review?.doubted}
                snap={snap}
                selection={selection}
                onSelect={setSelected}
                onDropAsset={place}
                onCommit={(change) => apply(change) === null}
                onMessage={setMessage}
                onCursor={setCursor}
              />
              {/* Steps aside as soon as a drawing tool is picked. */}
              {floor.walls.length === 0 && tool === 'select' && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                  <div className="pointer-events-auto max-w-sm rounded-card border border-hairline-strong bg-card p-5 text-center">
                    <p className="font-semibold text-ink-strong">This floor is empty</p>
                    <p className="mt-1 text-ink-muted">
                      Pick Wall (W) or Room (R) to draw, or start from a plan you can edit.
                    </p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                      {templates
                        .filter((t) => !t.upper)
                        .map((template) => (
                          <button
                            key={template.id}
                            type="button"
                            onClick={() => {
                              let next = floor;
                              if (apply((f) => (next = applyTemplate(f, template))) === null)
                                fit(next);
                            }}
                            className="min-h-9 rounded-full border border-hairline-strong px-3 font-medium text-ink-strong hover:bg-sand"
                          >
                            {template.name}
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <aside
          aria-label="Properties"
          className={`${panel ? 'block' : 'hidden'} absolute inset-y-0 right-0 z-10 w-72 max-w-[85%] overflow-y-auto border-l border-hairline bg-desk lg:static lg:block lg:max-w-none lg:shrink-0`}
        >
          <Inspector
            project={project}
            floor={floor}
            tool={tool}
            modelling={modelling}
            roofed={roofed}
            selection={selection}
            onSelect={setSelected}
            apply={apply}
            applyProject={applyProject}
            onAddFloorAbove={
              project.floors.length < MAX_FLOORS
                ? () => addFloor({ copyWalls: true, stairs: false })
                : undefined
            }
            onDelete={remove}
            onDuplicate={duplicate}
            issues={issues}
            lead={review?.panel({ floor, units, selection, select: setSelected, apply })}
          />
        </aside>
      </div>

      <div className="flex items-center gap-4 border-t border-hairline bg-desk px-3 py-1.5 text-xs">
        <p
          role="status"
          className={`min-w-0 flex-1 truncate ${message ? 'font-semibold text-ink-strong' : 'text-ink-muted'}`}
        >
          {message || (modelling ? 'Click a wall, floor, door or window to edit it.' : hint)}
        </p>
        <span className="hidden text-ink-muted tabular-nums md:inline">
          {cursor && !modelling
            ? `X ${formatLength(cursor.x, units)}  Y ${formatLength(cursor.y, units)}`
            : ''}
        </span>
        {!modelling && (
          <span className="hidden text-ink-muted tabular-nums sm:inline">
            {Math.round((view.scale / 80) * 100)}%
          </span>
        )}
        {review && <span className="text-ink-muted">Not saved yet</span>}
        {saveState === 'failed' && !review && (
          <button type="button" onClick={retrySave} className="font-semibold underline">
            Retry save
          </button>
        )}
        <span
          hidden={Boolean(review)}
          data-testid="save-state"
          className={saveState === 'failed' ? 'text-danger' : 'text-ink-muted'}
        >
          {saveState === 'saved' ? 'Saved' : saveState === 'saving' ? 'Saving…' : 'Not saved'}
        </span>
      </div>
      {adding && (
        <AddFloorDialog
          name={floorName(topFloor.level + 1)}
          below={topFloor.name}
          hasStairs={Boolean(topFloor.stairs?.length)}
          onAdd={addFloor}
          onClose={() => setAdding(false)}
        />
      )}
      {exporting && <ExportDialog project={project} onClose={() => setExporting(false)} />}
    </div>
  );
}
