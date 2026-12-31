/** Turns pointer and key input on the canvas into engine operations. */
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { expandGroups, snapToWall, updateFurniture } from '@/geometry/furniture';
import { hitTest, itemsInBox, kindOf } from '@/geometry/hit';
import { wallLength } from '@/geometry/measure';
import {
  addDimension,
  addOpening,
  addRoom,
  addWall,
  moveJoints,
  moveSelection,
  slideOpening,
} from '@/geometry/operations';
import { snapPoint, type Snap } from '@/geometry/snapping';
import { addStair } from '@/geometry/stairs';
import { add, cross, dot, projectOnSegment, same, scale, sub, unit } from '@/geometry/vector';
import { toPlan, zoomAt, type View } from '@/geometry/view';
import { toAppError } from '@/shared/errors/app-error';
import type { Floor, Point } from '@/shared/models/types';
import { parseLength, type Units } from '@/shared/units';
import { gridSizeFor, type Tool } from './tools';

export interface CanvasProps {
  floor: Floor;
  tool: Tool;
  units: Units;
  view: View;
  onView: (view: View) => void;
  grid: boolean;
  /** The imported drawing, shown under the plan. */
  underlay?: { url: string; opacity: number };
  doubted?: ReadonlySet<string>;
  snap: boolean;
  selection: ReadonlySet<string>;
  onSelect: (ids: ReadonlySet<string>) => void;
  /** Applies a change to the floor. Returns false, after reporting why, if it isn't allowed. */
  onCommit: (change: (floor: Floor) => Floor) => boolean;
  onMessage: (message: string) => void;
  onCursor: (point: Point | null) => void;
}

type Drag =
  | { kind: 'pan'; from: Point; view: View }
  | { kind: 'marquee'; from: Point; to: Point; keep: ReadonlySet<string>; click: string | null }
  | { kind: 'move'; from: Point; ids: ReadonlySet<string>; preview: Floor | null }
  | { kind: 'joint'; joint: Point; preview: Floor | null }
  | { kind: 'opening'; id: string; preview: Floor | null }
  | { kind: 'draw'; downAt: Point; started: boolean };

export interface Draft {
  points: Point[];
  /** Length typed while drawing a wall. */
  typed: string;
}

const PIXELS = { catch: 10, drag: 4 };

export function useCanvas(props: CanvasProps) {
  const { floor, tool, units, view, selection } = props;
  const [drag, setDrag] = useState<Drag | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [cursor, setCursor] = useState<(Snap & { raw: Point }) | null>(null);
  const [note, setNote] = useState<Point | null>(null);
  const [space, setSpace] = useState(false);
  const [state, setState] = useState({ tool, floorId: floor.id });

  // Half-drawn shapes don't survive switching tool or floor.
  if (state.tool !== tool || state.floorId !== floor.id) {
    setState({ tool, floorId: floor.id });
    setDraft(null);
    setNote(null);
    setDrag(null);
  }

  const tolerance = PIXELS.catch / view.scale;
  const gridSize = gridSizeFor(units);

  const snapAt = (raw: Point, shift: boolean, against = floor): Snap => {
    const from = tool === 'wall' ? draft?.points[0] : undefined;
    return snapPoint(against, raw, {
      grid: props.snap,
      gridSize,
      endpoints: props.snap,
      tolerance,
      from,
      constrainAngle: shift && Boolean(from),
    });
  };

  const screenOf = (event: PointerEvent<SVGSVGElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  /** Runs an operation for a drag preview, keeping quiet about impossible positions. */
  const attempt = (change: () => Floor): Floor | null => {
    try {
      const next = change();
      props.onMessage('');
      return next;
    } catch (error) {
      props.onMessage(toAppError(error).message);
      return null;
    }
  };

  /** While chaining walls, `points` is [last corner, pointer, where the chain began]. */
  const commitWall = (from: Point, to: Point, origin: Point, endChain = false) => {
    if (!props.onCommit((f) => addWall(f, from, to))) return;
    // Returning to where the chain began closes the room.
    setDraft(endChain || same(to, origin) ? null : { points: [to, to, origin], typed: '' });
  };

  const commitRoom = (from: Point, to: Point) => {
    if (props.onCommit((f) => addRoom(f, from, to))) setDraft(null);
  };

  /** The wall under the pointer, for placing doors and windows. */
  const wallNear = (p: Point) =>
    floor.walls
      .map((wall) => ({ wall, on: projectOnSegment(p, wall.start, wall.end) }))
      .filter((c) => c.on.distance <= c.wall.thickness / 2 + tolerance * 2)
      .sort((a, b) => a.on.distance - b.on.distance)[0];

  const pointerDown = (event: PointerEvent<SVGSVGElement>) => {
    const screen = screenOf(event);
    const raw = toPlan(view, screen);
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (event.button === 1 || space || tool === 'pan') {
      return setDrag({ kind: 'pan', from: screen, view });
    }
    if (event.button === 2) return setDraft(null);
    const at = snapAt(raw, event.shiftKey).point;

    if (tool === 'zoom') {
      return props.onView(zoomAt(view, screen, event.altKey || event.shiftKey ? 1 / 1.5 : 1.5));
    }
    if (tool === 'wall' || tool === 'room') {
      const started = !draft;
      if (started) setDraft({ points: [at, at], typed: '' });
      return setDrag({ kind: 'draw', downAt: screen, started });
    }
    if (tool === 'door' || tool === 'window') {
      const near = wallNear(raw);
      if (!near) return props.onMessage(`Click on a wall to place a ${tool}.`);
      let id = '';
      const placed = props.onCommit((f) => {
        const result = addOpening(f, tool, near.wall.id, near.on.t * wallLength(near.wall));
        id = result.id;
        return result.floor;
      });
      if (placed) props.onSelect(new Set([id]));
      return;
    }
    if (tool === 'stairs') {
      let id = '';
      const placed = props.onCommit((f) => {
        const result = addStair(f, at);
        id = result.id;
        return result.floor;
      });
      if (placed) props.onSelect(new Set([id]));
      return;
    }
    if (tool === 'dimension') {
      const [a, b] = draft?.points ?? [];
      if (!a) return setDraft({ points: [at], typed: '' });
      if (!b) return same(a, at) ? undefined : setDraft({ points: [a, at], typed: '' });
      const u = unit(a, b);
      const offset = cross(sub(raw, a), u);
      if (props.onCommit((f) => addDimension(f, a, b, offset))) setDraft(null);
      return;
    }
    if (tool === 'text') {
      event.preventDefault();
      return setNote(at);
    }

    // Select: a joint of a selected wall wins, then whatever is under the pointer.
    const joint = floor.walls
      .filter((w) => selection.has(w.id))
      .flatMap((w) => [w.start, w.end])
      .find((p) => Math.hypot(p.x - raw.x, p.y - raw.y) <= tolerance);
    if (joint && !event.shiftKey) return setDrag({ kind: 'joint', joint, preview: null });

    const hit = hitTest(floor, raw, tolerance);
    const kind = hit ? kindOf(floor, hit) : null;
    if (hit && event.shiftKey) {
      const next = new Set(selection);
      const adding = !next.has(hit);
      for (const id of expandGroups(floor, new Set([hit]))) {
        if (adding) next.add(id);
        else next.delete(id);
      }
      return props.onSelect(next);
    }
    // Dragging across an unselected room draws a selection box; a click selects the room.
    if (!hit || (kind === 'room' && !selection.has(hit))) {
      const keep = event.shiftKey ? selection : new Set<string>();
      return setDrag({ kind: 'marquee', from: raw, to: raw, keep, click: hit });
    }
    const ids = selection.has(hit) ? selection : expandGroups(floor, new Set([hit]));
    props.onSelect(ids);
    if (kind === 'opening' && ids.size === 1) {
      return setDrag({ kind: 'opening', id: hit, preview: null });
    }
    return setDrag({ kind: 'move', from: raw, ids, preview: null });
  };

  const pointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const screen = screenOf(event);
    const raw = toPlan(view, screen);
    const snapped = snapAt(raw, event.shiftKey);
    setCursor({ ...snapped, raw });
    props.onCursor(snapped.point);

    if (drag?.kind === 'pan') {
      const { view: start, from } = drag;
      return props.onView({
        ...start,
        x: start.x + screen.x - from.x,
        y: start.y + screen.y - from.y,
      });
    }
    if (draft && (tool === 'wall' || tool === 'room')) {
      const [start, , ...origin] = draft.points as [Point, Point, ...Point[]];
      return setDraft({ ...draft, points: [start, snapped.point, ...origin] });
    }
    if (drag?.kind === 'marquee') return setDrag({ ...drag, to: raw });
    if (drag?.kind === 'joint') {
      // Snap against everything except the walls being stretched.
      const others = {
        ...floor,
        walls: floor.walls.filter((w) => !same(w.start, drag.joint) && !same(w.end, drag.joint)),
      };
      const to = snapAt(raw, false, others);
      setCursor({ ...to, raw });
      const preview = attempt(() => moveJoints(floor, [{ from: drag.joint, to: to.point }]));
      return setDrag({ ...drag, preview: preview ?? drag.preview });
    }
    if (drag?.kind === 'opening') {
      const preview = attempt(() => slideOpening(floor, drag.id, raw));
      return setDrag({ ...drag, preview: preview ?? drag.preview });
    }
    if (drag?.kind === 'move') {
      let delta = sub(raw, drag.from);
      if (Math.hypot(delta.x, delta.y) * view.scale < PIXELS.drag) return;
      const pieces = floor.furniture.filter((f) => drag.ids.has(f.id));
      const [piece] = pieces;
      // A lone item sits flat against walls it comes near.
      if (piece && drag.ids.size === 1) {
        const wanted = add(piece.position, delta);
        const to = snapToWall(
          floor,
          { ...piece, position: wanted },
          props.snap ? gridSize / 2 : 0.001,
        );
        const preview = attempt(() =>
          updateFurniture(floor, piece.id, {
            position: { ...to.position, z: piece.position.z },
            rotation: to.rotation,
          }),
        );
        return setDrag({ ...drag, preview: preview ?? drag.preview });
      }
      if (pieces.length === drag.ids.size && props.snap) {
        const round = (n: number) => Math.round(n / gridSize) * gridSize;
        delta = { x: round(delta.x), y: round(delta.y) };
      }
      const moving = floor.walls.filter(
        (w) =>
          drag.ids.has(w.id) ||
          floor.rooms.some((r) => drag.ids.has(r.id) && r.wallIds.includes(w.id)),
      );
      const anchor = moving[0]?.start;
      if (anchor) {
        const others = { ...floor, walls: floor.walls.filter((w) => !moving.includes(w)) };
        const target = snapAt(add(anchor, delta), false, others);
        setCursor({ ...target, raw });
        delta = sub(target.point, anchor);
        // A single wall slides square to itself unless Alt is held.
        if (moving.length === 1 && drag.ids.size === 1 && !event.altKey) {
          const u = unit((moving[0] as { start: Point }).start, (moving[0] as { end: Point }).end);
          const normal = { x: -u.y, y: u.x };
          delta = scale(normal, dot(delta, normal));
        }
      }
      const preview = attempt(() => moveSelection(floor, drag.ids, delta));
      return setDrag({ ...drag, preview: preview ?? drag.preview });
    }
  };

  const pointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const screen = screenOf(event);
    const raw = toPlan(view, screen);
    const current = drag;
    setDrag(null);
    if (!current) return;
    if (current.kind === 'draw' && draft) {
      const [from, , origin] = draft.points as [Point, Point, Point?];
      const to = snapAt(raw, event.shiftKey).point;
      const dragged = Math.hypot(screen.x - current.downAt.x, screen.y - current.downAt.y);
      // The first press only anchors the start unless it was dragged out.
      if (current.started && dragged < PIXELS.drag * 2) return;
      if (same(from, to)) return setDraft(null);
      if (tool === 'room') return commitRoom(from, to);
      // A dragged first wall stands alone; clicked walls carry on from their end.
      return commitWall(from, to, origin ?? from, current.started);
    }
    if (current.kind === 'marquee') {
      const moved = Math.hypot(raw.x - current.from.x, raw.y - current.from.y) * view.scale;
      const found =
        moved < PIXELS.drag
          ? current.click
            ? [current.click]
            : []
          : itemsInBox(floor, current.from, raw);
      return props.onSelect(expandGroups(floor, new Set([...current.keep, ...found])));
    }
    if (
      (current.kind === 'move' || current.kind === 'joint' || current.kind === 'opening') &&
      current.preview
    ) {
      const preview = current.preview;
      props.onCommit(() => preview);
    }
  };

  const keyDown = (event: KeyboardEvent) => {
    if (event.code === 'Space') {
      event.preventDefault();
      return setSpace(true);
    }
    if (!draft) return;
    const handled = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === 'Escape') {
      handled();
      return setDraft(null);
    }
    if (tool !== 'wall' || event.metaKey || event.ctrlKey) return;
    // Digits start a length; once started, unit letters belong to it too.
    if (/^[\d.]$/.test(event.key) || (draft.typed && /^['"cmftin ]$/.test(event.key))) {
      handled();
      return setDraft({ ...draft, typed: draft.typed + event.key });
    }
    if (event.key === 'Backspace' && draft.typed) {
      handled();
      return setDraft({ ...draft, typed: draft.typed.slice(0, -1) });
    }
    if (event.key === 'Enter' && draft.typed) {
      handled();
      const length = parseLength(draft.typed, units);
      if (!length) return props.onMessage(`“${draft.typed}” isn’t a length.`);
      const [from, toward, origin] = draft.points as [Point, Point, Point?];
      const direction = same(from, toward) ? { x: 1, y: 0 } : unit(from, toward);
      const to = add(from, scale(direction, length));
      commitWall(from, to, origin ?? from);
    }
  };

  return {
    drag,
    draft,
    cursor,
    note,
    space,
    closeNote: () => setNote(null),
    handlers: {
      onPointerDown: pointerDown,
      onPointerMove: pointerMove,
      onPointerUp: pointerUp,
      onPointerCancel: () => setDrag(null),
      onPointerLeave: () => props.onCursor(null),
      onDoubleClick: () => tool === 'wall' && setDraft(null),
      onKeyDown: keyDown,
      onKeyUp: (event: KeyboardEvent) => event.code === 'Space' && setSpace(false),
      onBlur: () => setSpace(false),
      onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
    },
  };
}
