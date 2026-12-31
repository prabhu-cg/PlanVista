import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
} from 'react';
import type { Camera } from 'three';
import { RealisticView } from './RealisticView';
import type { PhotoView } from '@/rendering/photo';
import { Canvas, useThree } from '@react-three/fiber';
import { Button } from '@/design-system/Button';
import { AmbientOcclusion } from '@/rendering/AmbientOcclusion';
import { Lighting } from '@/rendering/Lighting';
import {
  detectQuality,
  qualities,
  saveQuality,
  savedQuality,
  type QualityChoice,
} from '@/rendering/quality';
import type { Point, Project } from '@/shared/models/types';
import type { SavedView } from '@/storage/preferences';
import { formatLength } from '@/shared/units';
import { EYE_HEIGHT, floorAt, startingPoint, walk } from '../walk';
import {
  CameraRig,
  type CameraActions,
  type Pose,
  type ViewMode,
  type Viewpoint,
} from './CameraRig';
import { ASSET_DRAG } from '@/assets/drag';
import { Furniture, usePlanPoint } from './Furniture';
import { lampsIn } from './lamps';
import { PartMesh } from './PartMesh';
import { boundsOf, useModel } from './useModel';
import { useTokens } from './useTokens';
import { WalkRig, type Stance } from './WalkRig';

const modes: [ViewMode, string][] = [
  ['dollhouse', 'Dollhouse'],
  ['perspective', 'Perspective'],
  ['orthographic', 'Orthographic'],
  ['isometric', 'Isometric'],
  ['top', 'Top down'],
  ['cutaway', 'Cutaway'],
  ['walk', 'Walk through'],
];

const viewpoints: [Viewpoint, string][] = [
  ['corner', 'Corner'],
  ['front', 'Front'],
  ['back', 'Back'],
  ['left', 'Left'],
  ['right', 'Right'],
];

type PlanPoint = (clientX: number, clientY: number, height: number) => Point | null;

/** Lets the page around the canvas ask where a drop landed. */
/** Hands the camera in use to the realistic view. */
function CameraProbe({ ref }: { ref: Ref<() => Camera> }) {
  const get = useThree((s) => s.get);
  useImperativeHandle(ref, () => () => get().camera, [get]);
  return null;
}

function Picker({ ref }: { ref: Ref<PlanPoint> }) {
  const planPoint = usePlanPoint();
  useImperativeHandle(ref, () => planPoint, [planPoint]);
  return null;
}

const STEP = 0.15;
const TURN = Math.PI / 36;

const hasWebGL = () => Boolean(document.createElement('canvas').getContext('webgl2'));

const select = 'min-h-9 rounded-input border border-control bg-card pl-2 text-ink-strong';

export function Viewport3D({
  project,
  floorId,
  selection,
  onSelect,
  onDropAsset,
  onMoveItem,
  readView,
  onViewChange,
  onRoofShown,
}: {
  project: Project;
  floorId: string;
  selection: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
  onDropAsset: (key: string, at: Point) => void;
  onMoveItem: (floorId: string, id: string, position: Point, rotation: number) => void;
  /** Where this project's camera was last left. */
  readView: () => SavedView | undefined;
  onViewChange: (view: SavedView) => void;
  /** Says whether this view shows the roof, so its settings can follow. */
  onRoofShown: (shown: boolean) => void;
}) {
  const [supported] = useState(hasWebGL);
  const [initialView] = useState(readView);
  const [mode, setMode] = useState<ViewMode>(
    initialView && initialView.mode !== 'walk' ? initialView.mode : 'dollhouse',
  );
  const [viewpoint, setViewpoint] = useState<Viewpoint>(initialView?.viewpoint ?? 'corner');
  const restored = useRef(initialView);
  const [allFloors, setAllFloors] = useState(true);
  const [cut, setCut] = useState(1.2);
  const [resets, setResets] = useState(0);
  const [stance, setStance] = useState<Stance>({ at: { x: 0, y: 0 }, heading: 0, pitch: 0, z: 0 });
  const camera = useRef<CameraActions>(null);
  const look = useRef<{ x: number; y: number } | null>(null);
  const colours = useTokens();
  const picker = useRef<PlanPoint>(null);
  const probe = useRef<() => Camera>(null);
  const [realistic, setRealistic] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const [choice, setChoice] = useState<QualityChoice>(savedQuality);
  const [detected] = useState(detectQuality);
  const quality = choice === 'auto' ? detected : choice;
  const level = qualities[quality];
  const settings = project.renderSettings;

  const walking = mode === 'walk';

  const takeRestore = () => {
    const saved = restored.current;
    restored.current = undefined;
    if (!saved?.position || !saved.target || saved.mode !== mode) return undefined;
    const { position: p, target: t } = saved;
    return {
      position: [p.x, p.z, p.y] as [number, number, number],
      target: [t.x, t.z, t.y] as [number, number, number],
      zoom: saved.zoom ?? 1,
    };
  };
  const moved = ({ position, target, zoom }: Pose) => {
    const plan = ([x, y, z]: [number, number, number]) => ({ x, y: z, z: y });
    onViewChange({ mode, viewpoint, position: plan(position), target: plan(target), zoom });
  };
  // Walking needs every floor, so that stairs lead somewhere.
  const { parts, current, floors, opened } = useModel(project, floorId, {
    mode,
    allFloors: allFloors || walking,
    cutHeight: cut,
  });
  const bounds = useMemo(() => boundsOf(parts), [parts]);
  // Views that open the home up, or show one floor alone, have no roof.
  useEffect(
    () => onRoofShown(!opened && (allFloors || walking)),
    [onRoofShown, opened, allFloors, walking],
  );
  const lamps = useMemo(() => lampsIn(floors, walking), [floors, walking]);

  const liveCamera = useCallback(() => probe.current?.(), []);
  const roofShown = parts.some((p) => p.kind === 'roof');
  const photoView = useMemo<PhotoView>(() => {
    const shown = new Set(floors.map((f) => f.id));
    return {
      floors,
      inside: walking,
      scene: {
        ceilings: !opened,
        overhead: !opened,
        roof: roofShown,
        show: (f) => shown.has(f.id),
        cut: mode === 'cutaway' ? { floorId: current.id, height: cut } : undefined,
      },
    };
  }, [floors, walking, opened, roofShown, mode, current.id, cut]);

  const savePicture = () => {
    const canvas = host.current?.querySelector('canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${project.name}.png`;
    link.click();
  };

  const enter = (next: ViewMode) => {
    if (next === 'walk') {
      setStance({ at: startingPoint(current), heading: 0, pitch: -0.05, z: current.elevation });
    }
    setMode(next);
  };
  const reset = () => {
    setViewpoint('corner');
    setResets((n) => n + 1);
    if (walking) enter('walk');
  };

  /** Moves relative to where the camera faces. */
  const move = (forward: number, sideways: number) =>
    setStance((s) => ({
      ...s,
      ...walk(project.floors, s, {
        x: (Math.cos(s.heading) * forward - Math.sin(s.heading) * sideways) * STEP,
        y: (Math.sin(s.heading) * forward + Math.cos(s.heading) * sideways) * STEP,
      }),
    }));
  const turn = (by: number) => setStance((s) => ({ ...s, heading: s.heading + by }));

  const keyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey) return;
    const key = event.key.toLowerCase();
    const actions: Record<string, () => void> = walking
      ? {
          w: () => move(1, 0),
          arrowup: () => move(1, 0),
          s: () => move(-1, 0),
          arrowdown: () => move(-1, 0),
          a: () => move(0, -1),
          d: () => move(0, 1),
          arrowleft: () => turn(-TURN),
          arrowright: () => turn(TURN),
        }
      : {
          arrowleft: () => camera.current?.turn(-10),
          arrowright: () => camera.current?.turn(10),
          '+': () => camera.current?.zoom(1.2),
          '=': () => camera.current?.zoom(1.2),
          '-': () => camera.current?.zoom(1 / 1.2),
          '0': reset,
        };
    const action = actions[key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  const drag = (event: PointerEvent) => {
    const from = look.current;
    if (!walking || !from) return;
    look.current = { x: event.clientX, y: event.clientY };
    setStance((s) => ({
      ...s,
      heading: s.heading - (event.clientX - from.x) * 0.005,
      pitch: Math.max(-1.2, Math.min(1.2, s.pitch + (event.clientY - from.y) * 0.004)),
    }));
  };

  const pick = (id: string, add: boolean) => {
    if (!id) return onSelect(new Set());
    const next = new Set(add ? selection : []);
    if (add && next.has(id)) next.delete(id);
    else next.add(id);
    onSelect(next);
  };

  if (!supported) {
    return (
      <p role="alert" className="flex-1 p-8">
        This browser can’t show 3D graphics (WebGL 2 is unavailable). The plan still works.
      </p>
    );
  }

  const triangles = parts.reduce((sum, p) => sum + p.positions.length / 9, 0);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        role="toolbar"
        aria-label="3D view"
        className="flex items-center gap-2 overflow-x-auto border-b border-hairline bg-desk px-2 py-1.5"
      >
        <select
          aria-label="View"
          className={select}
          value={mode}
          onChange={(e) => enter(e.target.value as ViewMode)}
        >
          {modes.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {!walking && mode !== 'top' && mode !== 'isometric' && (
          <select
            aria-label="Viewpoint"
            className={select}
            value={viewpoint}
            onChange={(e) => setViewpoint(e.target.value as Viewpoint)}
          >
            {viewpoints.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
        {!walking && (
          <div role="group" aria-label="Camera" className="flex shrink-0 gap-1">
            {mode !== 'top' && (
              <>
                <Button variant="ghost" onClick={() => camera.current?.turn(-30)}>
                  Turn left
                </Button>
                <Button variant="ghost" onClick={() => camera.current?.turn(30)}>
                  Turn right
                </Button>
              </>
            )}
            <Button variant="ghost" onClick={() => camera.current?.zoom(1.25)}>
              Zoom in
            </Button>
            <Button variant="ghost" onClick={() => camera.current?.zoom(0.8)}>
              Zoom out
            </Button>
          </div>
        )}
        <Button variant="ghost" onClick={reset}>
          Reset
        </Button>
        <select
          aria-label="Quality"
          className={select}
          value={choice}
          onChange={(e) => {
            const next = e.target.value as QualityChoice;
            saveQuality(next);
            setChoice(next);
          }}
        >
          <option value="auto">Quality: auto ({detected})</option>
          <option value="low">Quality: low</option>
          <option value="medium">Quality: medium</option>
          <option value="high">Quality: high</option>
        </select>
        <Button
          variant={realistic ? 'primary' : 'outline'}
          className="shrink-0"
          aria-pressed={realistic}
          onClick={() => setRealistic((on) => !on)}
        >
          Realistic
        </Button>
        <Button variant="ghost" onClick={savePicture}>
          Save picture
        </Button>
        {mode === 'cutaway' && (
          <label className="flex shrink-0 items-center gap-2 text-ink-muted">
            Cut at
            <input
              type="range"
              min="0.3"
              max={current.ceilingHeight}
              step="0.1"
              value={cut}
              onChange={(e) => setCut(Number(e.target.value))}
              className="w-28 accent-primary-text"
            />
            <span className="w-14 tabular-nums">{formatLength(cut, project.units)}</span>
          </label>
        )}
        {project.floors.length > 1 && !walking && (
          <label className="flex shrink-0 items-center gap-2">
            <input
              type="checkbox"
              checked={allFloors}
              onChange={(e) => setAllFloors(e.target.checked)}
              className="accent-primary-text"
            />
            All floors
          </label>
        )}
      </div>

      {/* A 3D view is driven by pointer and keys; the lists in Properties give the same access. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={host}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(ASSET_DRAG)) e.preventDefault();
        }}
        onDrop={(e) => {
          const key = e.dataTransfer.getData(ASSET_DRAG);
          const at = picker.current?.(e.clientX, e.clientY, current.elevation);
          if (!key || !at) return;
          e.preventDefault();
          onDropAsset(key, at);
        }}
        data-quality={quality}
        data-furniture={floors.reduce((sum, f) => sum + f.furniture.length, 0)}
        data-lamps={Math.min(lamps.length, level.lamps)}
        data-testid="scene"
        data-mode={mode}
        data-parts={parts.length}
        data-walls={parts.filter((p) => p.kind === 'wall').length}
        data-triangles={triangles}
        data-floor={walking ? floorAt(project.floors, stance.z).name : undefined}
        data-height={walking ? stance.z.toFixed(2) : undefined}
        data-position={walking ? `${stance.at.x.toFixed(2)},${stance.at.y.toFixed(2)}` : undefined}
        role="application"
        aria-label={`3D model, ${modes.find(([m]) => m === mode)?.[1]} view. ${walking ? 'W A S D to walk, left and right arrows to turn, drag to look.' : 'Drag to orbit, right-drag to pan, scroll to zoom.'} Elements can also be chosen from the lists in Properties.`}
        // Keys drive the camera while the model has focus.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        onKeyDown={keyDown}
        onPointerDown={(e) => {
          e.currentTarget.focus();
          look.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={drag}
        onPointerUp={() => (look.current = null)}
        onPointerLeave={() => (look.current = null)}
        className="relative min-h-0 flex-1 touch-none bg-background select-none focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-text"
      >
        <Canvas
          // Shadows and pixel density are set up with the renderer.
          key={quality}
          frameloop="demand"
          dpr={[1, level.dpr]}
          shadows={level.shadowMap > 0 ? 'percentage' : false}
          gl={{ preserveDrawingBuffer: true }}
          onPointerMissed={() => onSelect(new Set())}
        >
          <Lighting
            quality={quality}
            hour={settings.timeOfDay}
            exposure={settings.exposure ?? 1}
            shadows={settings.shadows}
            centre={bounds.centre}
            radius={bounds.radius}
            lamps={lamps}
          />
          <Picker ref={picker} />
          <CameraProbe ref={probe} />
          {level.ao && <AmbientOcclusion />}
          {parts.map((part) => (
            <PartMesh
              key={part.key}
              part={part}
              project={project}
              textures={level.textures}
              selected={
                selection.has(part.id) &&
                !(walking && (part.kind === 'room' || part.kind === 'ceiling'))
              }
              colours={colours}
              onSelect={pick}
            />
          ))}
          {floors.map((floor) => (
            <Furniture
              key={floor.id}
              floor={floor}
              project={project}
              selection={selection}
              colours={colours}
              hideOverhead={opened}
              onSelect={pick}
              onMove={onMoveItem}
            />
          ))}
          {walking ? (
            <WalkRig
              stance={stance}
              height={stance.z + EYE_HEIGHT}
              fov={settings.fieldOfView ?? 70}
            />
          ) : (
            <CameraRig
              restore={takeRestore}
              onMoved={moved}
              ref={camera}
              mode={mode}
              viewpoint={viewpoint}
              bounds={bounds}
              resetKey={`${resets}:${current.id}:${allFloors}:${parts.length > 0}`}
            />
          )}
        </Canvas>
        {realistic && parts.length > 0 && (
          <RealisticView project={project} view={photoView} camera={liveCamera} />
        )}
        {parts.length === 0 && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center text-ink-muted">
            There are no walls yet. Draw them in the 2D plan and they appear here.
          </p>
        )}
        {walking && project.floors.length > 1 && (
          <p
            role="status"
            className="pointer-events-none absolute top-3 left-3 rounded-full border border-hairline-strong bg-card px-3 py-1 text-sm font-semibold"
          >
            {floorAt(project.floors, stance.z).name}
          </p>
        )}
        {walking && (
          <div
            role="group"
            aria-label="Walk"
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1 rounded-full border border-hairline-strong bg-card p-1"
          >
            <Button variant="ghost" onClick={() => turn(-TURN * 3)}>
              Turn left
            </Button>
            <Button variant="ghost" onClick={() => move(3, 0)}>
              Forward
            </Button>
            <Button variant="ghost" onClick={() => move(-3, 0)}>
              Back
            </Button>
            <Button variant="ghost" onClick={() => turn(TURN * 3)}>
              Turn right
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
