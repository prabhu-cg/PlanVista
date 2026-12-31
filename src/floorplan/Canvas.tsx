import { useEffect, useRef, useState, type FormEvent } from 'react';
import { clashes } from '@/geometry/furniture';
import { wallLength } from '@/geometry/measure';
import { addAnnotation } from '@/geometry/operations';
import { validateFloor } from '@/geometry/validate';
import { cross, sub, unit } from '@/geometry/vector';
import { toPlan, toScreen, zoomAt } from '@/geometry/view';
import { ASSET_DRAG } from '@/assets/drag';
import type { Point } from '@/shared/models/types';
import { formatLength } from '@/shared/units';
import { DimensionShape, Label, PlanLayers } from './PlanLayers';
import { useCanvas, type CanvasProps } from './useCanvas';

/** Minor and major spacing in metres, finest first. */
const gridSteps = {
  metric: [
    [0.1, 1],
    [0.5, 1],
    [1, 5],
    [5, 25],
  ],
  imperial: [
    [0.1524, 0.3048],
    [0.3048, 1.524],
    [1.524, 7.62],
    [3.048, 15.24],
  ],
} as const;

function Grid({ view, units }: Pick<CanvasProps, 'view' | 'units'>) {
  const steps = gridSteps[units];
  // The finest spacing that stays at least 12px apart.
  const [minor, major] = steps.find(([step]) => step * view.scale >= 12) ?? steps[3];
  return (
    <>
      <defs>
        {[
          ['grid-minor', minor, 'stroke-hairline'],
          ['grid-major', major, 'stroke-hairline-strong'],
        ].map(([id, step, stroke]) => {
          const size = (step as number) * view.scale;
          return (
            <pattern
              key={id}
              id={id as string}
              width={size}
              height={size}
              patternUnits="userSpaceOnUse"
              x={view.x}
              y={view.y}
            >
              <path d={`M${size} 0H0V${size}`} className={`fill-none ${stroke}`} strokeWidth="1" />
            </pattern>
          );
        })}
      </defs>
      <rect width="100%" height="100%" fill="url(#grid-minor)" />
      <rect width="100%" height="100%" fill="url(#grid-major)" />
    </>
  );
}

export function Canvas(
  props: CanvasProps & {
    onSize: (size: { width: number; height: number }) => void;
    onDropAsset: (key: string, at: Point) => void;
  },
) {
  const { view, units, tool, floor, onSize, onView } = props;
  const canvas = useCanvas(props);
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ view, onView });
  const [text, setText] = useState('');

  useEffect(() => {
    live.current = { view, onView };
  });

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(([entry]) => {
            if (entry) onSize(entry.contentRect);
          });
    observer?.observe(element);
    // React's wheel listener is passive, so the page would scroll or zoom as well.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const { view: now, onView: update } = live.current;
      if (event.ctrlKey || event.metaKey) {
        const box = element.getBoundingClientRect();
        const anchor = { x: event.clientX - box.left, y: event.clientY - box.top };
        update(zoomAt(now, anchor, Math.exp(-event.deltaY * 0.01)));
      } else {
        update({ ...now, x: now.x - event.deltaX, y: now.y - event.deltaY });
      }
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer?.disconnect();
      element.removeEventListener('wheel', wheel);
    };
  }, [onSize]);

  const { drag, draft, cursor, note } = canvas;
  const shown =
    drag && (drag.kind === 'move' || drag.kind === 'joint' || drag.kind === 'opening')
      ? (drag.preview ?? floor)
      : floor;
  const flagged = new Set([
    ...validateFloor(shown)
      .filter((i) => i.severity === 'error')
      .flatMap((i) => i.ids),
    ...clashes(shown).flatMap((c) => c.ids),
  ]);
  const [from, to] = draft?.points ?? [];
  const screen = (p: Point) => toScreen(view, p);
  const cursorStyle =
    canvas.space || tool === 'pan'
      ? drag
        ? 'grabbing'
        : 'grab'
      : tool === 'select'
        ? 'default'
        : tool === 'zoom'
          ? 'zoom-in'
          : 'crosshair';

  const saveNote = (event: FormEvent) => {
    event.preventDefault();
    if (note && text.trim()) props.onCommit((f) => addAnnotation(f, note, text));
    setText('');
    canvas.closeNote();
  };

  return (
    <div
      ref={host}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(ASSET_DRAG)) e.preventDefault();
      }}
      onDrop={(e) => {
        const key = e.dataTransfer.getData(ASSET_DRAG);
        if (!key) return;
        e.preventDefault();
        const box = e.currentTarget.getBoundingClientRect();
        props.onDropAsset(key, toPlan(view, { x: e.clientX - box.left, y: e.clientY - box.top }));
      }}
      className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-card"
    >
      <svg
        role="application"
        aria-label={`Floor plan of ${floor.name}. ${floor.walls.length} walls, ${floor.rooms.length} rooms.`}
        tabIndex={0}
        className="absolute inset-0 size-full touch-none select-none focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-text"
        style={{ cursor: cursorStyle }}
        {...canvas.handlers}
      >
        {props.grid && <Grid view={view} units={units} />}
        {props.underlay && floor.reference && (
          <image
            data-testid="underlay"
            href={props.underlay.url}
            x={screen(floor.reference.origin).x}
            y={screen(floor.reference.origin).y}
            width={floor.reference.width * floor.reference.metresPerPixel * view.scale}
            height={floor.reference.height * floor.reference.metresPerPixel * view.scale}
            preserveAspectRatio="none"
            opacity={props.underlay.opacity}
          />
        )}
        <PlanLayers
          floor={shown}
          view={view}
          units={units}
          selection={props.selection}
          flagged={flagged}
          doubted={props.doubted}
          traced={Boolean(props.underlay)}
        />

        {tool === 'wall' && from && to && (
          <g className="pointer-events-none">
            <line
              x1={screen(from).x}
              y1={screen(from).y}
              x2={screen(to).x}
              y2={screen(to).y}
              className="stroke-primary"
              strokeWidth={Math.max(3, 0.15 * view.scale)}
              strokeOpacity="0.8"
            />
            <Label
              view={view}
              at={{ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }}
              text={
                draft?.typed
                  ? `${draft.typed}▏`
                  : formatLength(wallLength({ start: from, end: to }), units)
              }
            />
          </g>
        )}
        {tool === 'room' && from && to && (
          <g className="pointer-events-none">
            <rect
              x={Math.min(screen(from).x, screen(to).x)}
              y={Math.min(screen(from).y, screen(to).y)}
              width={Math.abs(screen(to).x - screen(from).x)}
              height={Math.abs(screen(to).y - screen(from).y)}
              className="fill-primary-soft stroke-primary-text"
              fillOpacity="0.7"
              strokeWidth="2"
            />
            <Label
              view={view}
              at={{ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }}
              text={`${formatLength(Math.abs(to.x - from.x), units)} × ${formatLength(Math.abs(to.y - from.y), units)}`}
            />
          </g>
        )}
        {tool === 'dimension' && from && cursor && (
          <DimensionShape
            view={view}
            units={units}
            dimension={
              to
                ? { start: from, end: to, offset: cross(sub(cursor.raw, from), unit(from, to)) }
                : { start: from, end: cursor.point, offset: 0 }
            }
          />
        )}
        {drag?.kind === 'marquee' && (
          <rect
            x={Math.min(screen(drag.from).x, screen(drag.to).x)}
            y={Math.min(screen(drag.from).y, screen(drag.to).y)}
            width={Math.abs(screen(drag.to).x - screen(drag.from).x)}
            height={Math.abs(screen(drag.to).y - screen(drag.from).y)}
            className="fill-primary stroke-primary-text"
            fillOpacity="0.12"
            strokeDasharray="4 3"
          />
        )}
        {cursor && tool !== 'pan' && tool !== 'zoom' && (tool !== 'select' || drag) && (
          <g className="pointer-events-none stroke-primary-text">
            {cursor.guides.map((guide, i) => (
              <line
                key={i}
                x1={screen(guide.from).x}
                y1={screen(guide.from).y}
                x2={screen(guide.to).x}
                y2={screen(guide.to).y}
                strokeDasharray="5 4"
              />
            ))}
            {(cursor.kind === 'endpoint' || cursor.kind === 'wall') && (
              <rect
                x={screen(cursor.point).x - 5}
                y={screen(cursor.point).y - 5}
                width="10"
                height="10"
                className="fill-none"
                strokeWidth="2"
              />
            )}
          </g>
        )}
      </svg>

      {note && (
        <form
          onSubmit={saveNote}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: screen(note).x, top: screen(note).y }}
        >
          <input
            // Focus follows the click that asked for the note.
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            aria-label="Note text"
            value={text}
            maxLength={200}
            onChange={(event) => setText(event.target.value)}
            onBlur={saveNote}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              setText('');
              canvas.closeNote();
            }}
            className="w-44 rounded-input border border-control bg-card px-2 py-1 text-sm text-ink-strong"
          />
        </form>
      )}
    </div>
  );
}
