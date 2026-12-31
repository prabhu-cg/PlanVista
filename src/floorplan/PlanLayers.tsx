/** Draws a floor in screen pixels, so lines and text keep their weight at any zoom. */
import { findAsset } from '@/assets/catalogue';
import { footprint } from '@/geometry/furniture';
import { dimensionLine, openingSpan } from '@/geometry/hit';
import { wallLength } from '@/geometry/measure';
import { roomLabelPoint } from '@/geometry/operations';
import { stairLayout } from '@/geometry/stairs';
import { junctions } from '@/geometry/topology';
import { add, lerp, same, scale, unit } from '@/geometry/vector';
import { toScreen, type View } from '@/geometry/view';
import type { Floor, FurnitureItem, Opening, Point, Stair, Wall } from '@/shared/models/types';
import { formatArea, formatLength, type Units } from '@/shared/units';

export const points = (view: View, list: Point[]) =>
  list
    .map((p) => toScreen(view, p))
    .map((p) => `${p.x},${p.y}`)
    .join(' ');

/** A wall's footprint, extended at joined ends so corners close. */
function wallOutline(wall: Wall, walls: Wall[]): Point[] {
  const u = unit(wall.start, wall.end);
  const half = wall.thickness / 2;
  const joined = junctions(wall, walls);
  const reach = (end: Point) => (joined.some((j) => same(j.point, end)) ? half : 0);
  const a = add(wall.start, scale(u, -reach(wall.start)));
  const b = add(wall.end, scale(u, reach(wall.end)));
  const n = { x: -u.y * half, y: u.x * half };
  return [add(a, n), add(b, n), add(b, scale(n, -1)), add(a, scale(n, -1))];
}

/** A point moved square off a wall. */
function beside(p: Point, wall: Wall, distance: number): Point {
  const u = unit(wall.start, wall.end);
  // Across for upright walls, above for level ones.
  const n = Math.abs(u.y) > Math.abs(u.x) ? { x: 1.8, y: 0 } : { x: 0, y: -1 };
  return add(p, scale(n, distance));
}

/** Treads and any landing, with an arrow along the way up. */
function StairShape({
  floor,
  stair,
  view,
  selected,
}: {
  floor: Floor;
  stair: Stair;
  view: View;
  selected: boolean;
}) {
  const { treads, path, pole } = stairLayout(stair, floor);
  const walked = path.map((p) => toScreen(view, p));
  const end = walked[walked.length - 1] as Point;
  const before = walked[walked.length - 2] as Point;
  const angle = Math.atan2(end.y - before.y, end.x - before.x);
  const barb = (turn: number) => ({
    x: end.x - 10 * Math.cos(angle + turn),
    y: end.y - 10 * Math.sin(angle + turn),
  });
  const [first, next] = [walked[0] as Point, walked[1] as Point];
  const length = Math.hypot(next.x - first.x, next.y - first.y) || 1;
  const along = (d: number) => ({
    x: first.x + ((next.x - first.x) / length) * d,
    y: first.y + ((next.y - first.y) / length) * d,
  });
  // The arrow starts clear of the word "Up".
  const clear = walked.filter((p, i) => i > 0 && Math.hypot(p.x - first.x, p.y - first.y) > 28);
  const label = along(14);
  const line = (list: Point[]) => list.map((p) => `${p.x},${p.y}`).join(' ');
  return (
    <g data-testid="stair">
      {treads.map((tread, i) => (
        <polygon
          key={i}
          points={points(view, tread.outline)}
          className={selected ? 'fill-primary stroke-primary-text' : 'fill-card stroke-ink-muted'}
          fillOpacity={selected ? 0.45 : 1}
          strokeWidth={selected ? 1.5 : 1}
        />
      ))}
      {pole && <polygon points={points(view, pole)} className="fill-ink-strong" />}
      <g fill="none" className={selected ? 'stroke-primary-text' : 'stroke-ink-strong'}>
        <polyline
          points={line(path.length === 2 || length > 28 ? [along(28), ...walked.slice(1)] : clear)}
        />
        <polyline points={line([barb(0.45), end, barb(-0.45)])} />
      </g>
      <text
        x={label.x}
        y={label.y}
        textAnchor="middle"
        dominantBaseline="central"
        className="pointer-events-none fill-ink-strong text-xs font-semibold"
      >
        Up
      </text>
    </g>
  );
}

/** An item's footprint with a stronger line along its front, and its name where it fits. */
function FurnitureShape({
  item,
  view,
  selected,
  clashing,
  labels,
}: {
  /** Where room names are written, in screen pixels. */
  labels: Point[];
  item: FurnitureItem;
  view: View;
  selected: boolean;
  clashing: boolean;
}) {
  const shape = footprint(item);
  const [, , frontRight, frontLeft] = shape as [Point, Point, Point, Point];
  const [a, b] = [toScreen(view, frontRight), toScreen(view, frontLeft)];
  const centre = toScreen(view, item.position);
  const asset = findAsset(item.catalogueKey);
  // Ceiling pieces are above the cut, so they're drawn as hidden lines.
  const overhead = asset?.mount === 'ceiling';
  const flat = item.size.height < 0.03;
  // A room's name comes first; a selected item is named by the inspector anyway.
  const covered = labels.some(
    (l) => Math.abs(l.x - centre.x) < 40 + item.name.length * 3 && Math.abs(l.y - centre.y) < 24,
  );
  const across =
    Math.max(...shape.map((p) => toScreen(view, p).x)) -
    Math.min(...shape.map((p) => toScreen(view, p).x));
  const ink = clashing ? 'stroke-danger' : selected ? 'stroke-primary-text' : 'stroke-ink-muted';
  return (
    <g data-testid="furniture" data-name={item.name}>
      <polygon
        points={points(view, shape)}
        className={`${selected ? 'fill-primary' : flat || overhead ? 'fill-none' : 'fill-card'} ${ink}`}
        fillOpacity={selected ? 0.45 : 0.85}
        strokeWidth={selected || clashing ? 2 : 1}
        strokeDasharray={clashing ? '5 3' : overhead ? '3 3' : undefined}
        // An unfilled outline still has to be clickable.
        pointerEvents="all"
      />
      {!overhead && !flat && (
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={ink} strokeWidth="3" />
      )}
      {!flat && !overhead && !covered && across > item.name.length * 5.5 + 6 && (
        <text
          x={centre.x}
          y={centre.y}
          textAnchor="middle"
          dominantBaseline="central"
          className="pointer-events-none fill-ink-strong text-[0.625rem]"
        >
          {item.name}
        </text>
      )}
    </g>
  );
}

function OpeningShape({
  floor,
  opening,
  view,
  selected,
}: {
  floor: Floor;
  opening: Opening;
  view: View;
  selected: boolean;
}) {
  const span = openingSpan({ ...floor, openings: [opening] }, opening.id);
  if (!span) return null;
  const u = unit(span.wall.start, span.wall.end);
  const n = { x: -u.y, y: u.x };
  const half = span.wall.thickness / 2;
  const { a, b } = span;
  const gap = [
    add(a, scale(n, half)),
    add(b, scale(n, half)),
    add(b, scale(n, -half)),
    add(a, scale(n, -half)),
  ];
  // Door swings fall on the paper; window lines and sliding leaves fall inside the gap.
  const swingInk = selected ? 'stroke-primary-text' : 'stroke-ink-strong';
  const frameInk = selected ? 'stroke-on-primary' : 'stroke-ink-strong';
  const inGap = opening.kind === 'window' || opening.style === 'sliding';
  const line = (p: Point, q: Point, key?: string) => {
    const [s, t] = [toScreen(view, p), toScreen(view, q)];
    return <line key={key} x1={s.x} y1={s.y} x2={t.x} y2={t.y} />;
  };

  return (
    <g data-testid={opening.kind}>
      <polygon
        points={points(view, gap)}
        // Filled like a selected wall, with a halo so a short opening still stands out.
        className={selected ? 'fill-primary stroke-primary-text' : `fill-card ${frameInk}`}
        strokeWidth={selected ? 3 : 1}
      />
      <g className={`${inGap ? frameInk : swingInk} fill-none`} strokeWidth={selected ? 2.5 : 1.5}>
        {opening.kind === 'window' &&
          [-0.18, 0.18].map((k) =>
            line(add(a, scale(n, half * k)), add(b, scale(n, half * k)), String(k)),
          )}
        {opening.kind === 'door' && opening.style === 'sliding' && (
          <>
            {line(add(a, scale(n, half * 0.4)), add(lerp(a, b, 0.55), scale(n, half * 0.4)))}
            {line(add(lerp(a, b, 0.45), scale(n, -half * 0.4)), add(b, scale(n, -half * 0.4)))}
          </>
        )}
        {opening.kind === 'door' &&
          opening.style !== 'sliding' &&
          (opening.style === 'double'
            ? [
                { hinge: a, latch: lerp(a, b, 0.5) },
                { hinge: b, latch: lerp(a, b, 0.5) },
              ]
            : opening.hinge === 'start'
              ? [{ hinge: a, latch: b }]
              : [{ hinge: b, latch: a }]
          ).map(({ hinge, latch }, i) => {
            const radius = Math.hypot(latch.x - hinge.x, latch.y - hinge.y);
            const side = opening.swing === 'inward' ? 1 : -1;
            const open = add(hinge, scale(n, side * radius));
            const [s, o, h] = [latch, open, hinge].map((p) => toScreen(view, p)) as [
              Point,
              Point,
              Point,
            ];
            const sweep = (s.x - h.x) * (o.y - h.y) - (s.y - h.y) * (o.x - h.x) > 0 ? 1 : 0;
            return (
              <g key={i}>
                {line(hinge, open)}
                <path
                  d={`M${s.x} ${s.y}A${radius * view.scale} ${radius * view.scale} 0 0 ${sweep} ${o.x} ${o.y}`}
                  strokeDasharray="3 3"
                />
              </g>
            );
          })}
      </g>
    </g>
  );
}

export function PlanLayers({
  floor,
  view,
  units,
  selection,
  flagged,
  doubted,
  traced,
}: {
  floor: Floor;
  view: View;
  units: Units;
  selection: ReadonlySet<string>;
  /** Items with a validation error. */
  flagged: ReadonlySet<string>;
  /** Items recognition was unsure of. */
  doubted?: ReadonlySet<string>;
  /** A drawing is showing underneath, so fills let it through. */
  traced?: boolean;
}) {
  return (
    <g>
      {floor.rooms.map((room) => (
        <polygon
          key={room.id}
          data-testid="room"
          points={points(view, room.polygon)}
          className={selection.has(room.id) ? 'fill-primary' : 'fill-plan-floor-alt'}
          // Selected: amber, thinned enough that the name and area stay readable.
          fillOpacity={selection.has(room.id) ? 0.45 : traced ? 0.4 : 1}
        />
      ))}
      {/* Lowest first, so rugs lie under tables and lamps hang over them. */}
      {[...floor.furniture]
        .sort((a, b) => a.position.z + a.size.height - (b.position.z + b.size.height))
        .map((item) => (
          <FurnitureShape
            key={item.id}
            item={item}
            view={view}
            selected={selection.has(item.id)}
            clashing={flagged.has(item.id)}
            labels={floor.rooms.map((r) => toScreen(view, roomLabelPoint(r)))}
          />
        ))}
      {floor.walls.map((wall) => (
        <polygon
          key={wall.id}
          data-testid="wall"
          points={points(view, wallOutline(wall, floor.walls))}
          className={selection.has(wall.id) ? 'fill-primary' : 'fill-plan-wall'}
          fillOpacity={traced ? 0.55 : 1}
        />
      ))}
      {/* Outlines are drawn after every fill so a neighbouring wall can't hide them. */}
      {floor.walls
        .filter((w) => selection.has(w.id) || flagged.has(w.id))
        .map((wall) => (
          <polygon
            key={wall.id}
            points={points(view, wallOutline(wall, floor.walls))}
            className={`fill-none ${flagged.has(wall.id) ? 'stroke-danger' : 'stroke-primary-text'}`}
            strokeWidth="2"
            strokeDasharray={flagged.has(wall.id) ? '6 4' : undefined}
          />
        ))}
      {floor.rooms
        .filter((room) => selection.has(room.id))
        .map((room) => (
          <polygon
            key={room.id}
            data-testid="selected-room"
            points={points(view, room.polygon)}
            className="fill-none stroke-primary-text"
            strokeWidth="3"
          />
        ))}
      {(floor.stairs ?? []).map((stair) => (
        <StairShape
          key={stair.id}
          floor={floor}
          stair={stair}
          view={view}
          selected={selection.has(stair.id)}
        />
      ))}
      {floor.openings.map((opening) => (
        <OpeningShape
          key={opening.id}
          floor={floor}
          opening={opening}
          view={view}
          selected={selection.has(opening.id)}
        />
      ))}
      {doubted && (
        <g className="pointer-events-none fill-none stroke-primary-text" strokeDasharray="5 3">
          {floor.walls
            .filter((w) => doubted.has(w.id))
            .map((w) => (
              <polygon
                key={w.id}
                data-testid="doubt"
                points={points(view, wallOutline(w, floor.walls))}
                strokeWidth="2.5"
              />
            ))}
          {floor.openings
            .filter((o) => doubted.has(o.id))
            .map((o) => {
              const span = openingSpan(floor, o.id);
              if (!span) return null;
              const mid = toScreen(view, lerp(span.a, span.b, 0.5));
              return (
                <circle
                  key={o.id}
                  data-testid="doubt"
                  cx={mid.x}
                  cy={mid.y}
                  r={(o.width * view.scale) / 2 + 6}
                  strokeWidth="2"
                />
              );
            })}
        </g>
      )}
      {floor.rooms.map((room) => {
        const at = toScreen(view, roomLabelPoint(room));
        const xs = room.polygon.map((p) => p.x);
        const space = (Math.max(...xs) - Math.min(...xs)) * view.scale;
        // Small rooms keep what fits; the inspector always lists both.
        const area = formatArea(room.area, units);
        const showName = space >= room.name.length * 6.5 + 8;
        const showArea = space >= area.length * 6 + 8;
        return (
          <text
            key={room.id}
            x={at.x}
            y={at.y - 2}
            textAnchor="middle"
            className="pointer-events-none fill-ink-strong text-xs tabular-nums"
          >
            {showName && <tspan className="font-semibold">{room.name}</tspan>}
            {showArea && (
              <tspan x={at.x} dy={showName ? 15 : 8}>
                {area}
              </tspan>
            )}
          </text>
        );
      })}
      {floor.walls
        .filter((w) => selection.has(w.id))
        .map((wall) => (
          <g key={wall.id}>
            {[wall.start, wall.end].map((end, i) => {
              const p = toScreen(view, end);
              return (
                <circle
                  key={i}
                  data-testid="joint"
                  cx={p.x}
                  cy={p.y}
                  r="6"
                  className="fill-card stroke-primary-text"
                  strokeWidth="2"
                />
              );
            })}
            <Label
              view={view}
              at={lerp(wall.start, wall.end, 0.5)}
              text={formatLength(wallLength(wall), units)}
            />
          </g>
        ))}
      {floor.openings
        .filter((o) => selection.has(o.id))
        .map((o) => {
          const span = openingSpan(floor, o.id);
          if (!span) return null;
          return (
            <Label
              key={o.id}
              view={view}
              // Beside the opening, so the tag never hides what it describes.
              at={beside(lerp(span.a, span.b, 0.5), span.wall, 22 / view.scale)}
              text={formatLength(o.width, units)}
            />
          );
        })}
      {floor.dimensions.map((d) => (
        <DimensionShape
          key={d.id}
          view={view}
          dimension={d}
          units={units}
          selected={selection.has(d.id)}
        />
      ))}
      {floor.annotations.map((note) => {
        const at = toScreen(view, note.position);
        return (
          <text
            key={note.id}
            x={at.x}
            y={at.y}
            textAnchor="middle"
            dominantBaseline="middle"
            className={`text-sm ${selection.has(note.id) ? 'fill-primary-text font-semibold underline' : 'fill-ink-strong'}`}
          >
            {note.text}
          </text>
        );
      })}
    </g>
  );
}

/** A measurement on a small paper tab so it reads over walls and grid. */
export function Label({ view, at, text }: { view: View; at: Point; text: string }) {
  const p = toScreen(view, at);
  const width = text.length * 7 + 10;
  return (
    <g className="pointer-events-none">
      <rect
        x={p.x - width / 2}
        y={p.y - 10}
        width={width}
        height="20"
        rx="4"
        className="fill-card stroke-hairline-strong"
      />
      <text
        x={p.x}
        y={p.y}
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-primary-text text-xs font-semibold tabular-nums"
      >
        {text}
      </text>
    </g>
  );
}

export function DimensionShape({
  view,
  dimension,
  units,
  selected,
}: {
  view: View;
  dimension: { start: Point; end: Point; offset: number };
  units: Units;
  selected?: boolean;
}) {
  const { a, b } = dimensionLine(dimension);
  const [s, e, p, q] = [dimension.start, dimension.end, a, b].map((v) => toScreen(view, v)) as [
    Point,
    Point,
    Point,
    Point,
  ];
  return (
    <g data-testid="dimension">
      <path
        d={`M${s.x} ${s.y}L${p.x} ${p.y}M${e.x} ${e.y}L${q.x} ${q.y}M${p.x} ${p.y}L${q.x} ${q.y}`}
        className={`fill-none ${selected ? 'stroke-primary-text' : 'stroke-ink-muted'}`}
        strokeWidth={selected ? 2 : 1}
      />
      {[p, q].map((end, i) => (
        <circle
          key={i}
          cx={end.x}
          cy={end.y}
          r="2.5"
          className={selected ? 'fill-primary-text' : 'fill-ink-muted'}
        />
      ))}
      <Label
        view={view}
        at={lerp(a, b, 0.5)}
        text={formatLength(Math.hypot(b.x - a.x, b.y - a.y), units)}
      />
    </g>
  );
}
