import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Canvas } from '@react-three/fiber';
import { Button } from '@/design-system/Button';
import type { Project } from '@/shared/models/types';
import { formatLength } from '@/shared/units';
import { EYE_HEIGHT, floorAt, startingPoint, walk } from '../walk';
import { CameraRig, type CameraActions, type ViewMode, type Viewpoint } from './CameraRig';
import { PartMesh } from './PartMesh';
import { boundsOf, useModel } from './useModel';
import { useTokens } from './useTokens';
import { WalkRig, type Stance } from './WalkRig';

const modes: [ViewMode, string][] = [
  ['dollhouse', 'Dollhouse'],
  ['perspective', 'Perspective'],
  ['orthographic', 'Orthographic'],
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

const STEP = 0.15;
const TURN = Math.PI / 36;

const hasWebGL = () => Boolean(document.createElement('canvas').getContext('webgl2'));

const select = 'min-h-9 rounded-input border border-control bg-card pl-2 text-ink-strong';

export function Viewport3D({
  project,
  floorId,
  selection,
  onSelect,
}: {
  project: Project;
  floorId: string;
  selection: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
}) {
  const [supported] = useState(hasWebGL);
  const [mode, setMode] = useState<ViewMode>('dollhouse');
  const [viewpoint, setViewpoint] = useState<Viewpoint>('corner');
  const [allFloors, setAllFloors] = useState(true);
  const [cut, setCut] = useState(1.2);
  const [resets, setResets] = useState(0);
  const [stance, setStance] = useState<Stance>({ at: { x: 0, y: 0 }, heading: 0, pitch: 0, z: 0 });
  const camera = useRef<CameraActions>(null);
  const look = useRef<{ x: number; y: number } | null>(null);
  const colours = useTokens();

  const walking = mode === 'walk';
  // Walking needs every floor, so that stairs lead somewhere.
  const { parts, current } = useModel(project, floorId, {
    mode,
    allFloors: allFloors || walking,
    cutHeight: cut,
  });
  const bounds = useMemo(() => boundsOf(parts), [parts]);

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
        {!walking && mode !== 'top' && (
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
        <Canvas flat frameloop="demand" dpr={[1, 2]} onPointerMissed={() => onSelect(new Set())}>
          <hemisphereLight args={['#ffffff', '#8a847a', 1.5]} />
          <directionalLight position={[6, 12, 8]} intensity={1.3} />
          <directionalLight position={[-9, 5, -4]} intensity={0.5} />
          {parts.map((part) => (
            <PartMesh
              key={part.key}
              part={part}
              project={project}
              selected={selection.has(part.id)}
              colours={colours}
              onSelect={pick}
            />
          ))}
          {walking ? (
            <WalkRig stance={stance} height={stance.z + EYE_HEIGHT} />
          ) : (
            <CameraRig
              ref={camera}
              mode={mode}
              viewpoint={viewpoint}
              bounds={bounds}
              resetKey={`${resets}:${current.id}:${allFloors}:${parts.length > 0}`}
            />
          )}
        </Canvas>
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
