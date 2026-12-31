/**
 * Pitched roofs over a floor's outline. The outline is split into overlapping rectangles, each
 * with its own simple roof, and what shows is whichever is highest at each point. Where two
 * wings meet, that makes the valleys a real roof would have.
 */
import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping';
import { signedArea } from '@/geometry/polygon';
import type { Point, Point3, Roof } from '@/shared/models/types';
import { toPolygon } from './footprints';
import { shareVertices, type createMesh } from './mesh';

const THICKNESS = 0.1;
const EPS = 1e-6;

/** z = a·x + b·y + c over the plan. */
interface Plane {
  a: number;
  b: number;
  c: number;
}
interface Face {
  poly: Point[];
  plane: Plane;
}

const height = (plane: Plane, p: Point) => plane.a * p.x + plane.b * p.y + plane.c;
const minus = (p: Plane, q: Plane): Plane => ({ a: p.a - q.a, b: p.b - q.b, c: p.c - q.c });

/** The part of a convex polygon where the plane is not below zero. */
function clip(poly: Point[], plane: Plane): Point[] {
  return poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length] as Point;
    const [hp, hq] = [height(plane, p), height(plane, q)];
    const kept = hp >= -EPS ? [p] : [];
    if ((hp > EPS && hq < -EPS) || (hp < -EPS && hq > EPS)) {
      const t = hp / (hp - hq);
      kept.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
    return kept;
  });
}

const usable = (poly: Point[]) => poly.length >= 3 && Math.abs(signedArea(poly)) > 1e-6;

/** Distance in from a polygon edge, as a plane. */
function inward(from: Point, to: Point, sign: number): Plane {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const [a, b] = [(-sign * (to.y - from.y)) / length, (sign * (to.x - from.x)) / length];
  return { a, b, c: -(a * from.x + b * from.y) };
}

/** The slopes over one convex shape: each rises from its own eave until another is lower. */
function slopes(poly: Point[], eaves: Plane[], pitch: number, drop: number): Face[] {
  return eaves
    .map((eave, i) => ({
      poly: eaves.reduce(
        (region, other, j) => (i === j ? region : clip(region, minus(other, eave))),
        poly,
      ),
      plane: { a: eave.a * pitch, b: eave.b * pitch, c: eave.c * pitch - drop },
    }))
    .filter((face) => usable(face.poly));
}

interface Rect {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

const corners = ({ x1, x2, y1, y2 }: Rect): Point[] => [
  { x: x1, y: y1 },
  { x: x2, y: y1 },
  { x: x2, y: y2 },
  { x: x1, y: y2 },
];

/** Every rectangle inside a right-angled outline that no bigger one contains. */
export function maximalRectangles(outline: Point[]): Rect[] {
  const unique = (values: number[]) =>
    values
      .sort((a, b) => a - b)
      .filter((v, i, all) => i === 0 || v - (all[i - 1] as number) > 0.01);
  const xs = unique(outline.map((p) => p.x));
  const ys = unique(outline.map((p) => p.y));
  const inside = (x: number, y: number) =>
    outline.reduce((odd, p, i) => {
      const q = outline[(i + 1) % outline.length] as Point;
      const crosses = p.y > y !== q.y > y && x < p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x);
      return crosses ? !odd : odd;
    }, false);
  const filled = xs
    .slice(1)
    .map((x, i) =>
      ys.slice(1).map((y, j) => inside(((xs[i] as number) + x) / 2, ((ys[j] as number) + y) / 2)),
    );

  const found: [number, number, number, number][] = [];
  for (let i = 0; i < filled.length; i++) {
    const column = [...(filled[i] as boolean[])];
    for (let k = i; k < filled.length; k++) {
      column.forEach((full, j) => (column[j] = full && Boolean(filled[k]?.[j])));
      let from = -1;
      for (let j = 0; j <= column.length; j++) {
        if (column[j] && from < 0) from = j;
        if (!column[j] && from >= 0) {
          found.push([i, k + 1, from, j]);
          from = -1;
        }
      }
    }
  }
  return found
    .filter((r) =>
      found.every((o) => o === r || o[0] > r[0] || o[1] < r[1] || o[2] > r[2] || o[3] < r[3]),
    )
    .map(([a, b, c, d]) => ({
      x1: xs[a] as number,
      x2: xs[b] as number,
      y1: ys[c] as number,
      y2: ys[d] as number,
    }));
}

const spanOf = (r: Rect) => Math.min(r.x2 - r.x1, r.y2 - r.y1);
const alongX = (r: Rect) => r.x2 - r.x1 >= r.y2 - r.y1;

/**
 * A gable roof over a wing that crosses a wider one would carry on to the far eave and end in
 * a false gable there. Such a wing is stopped at the wider roof's ridge instead.
 */
export function trimWings(rects: Rect[]): Rect[] {
  return rects.map((wing) => {
    let { x1, x2, y1, y2 } = wing;
    for (const main of rects) {
      if (main === wing || spanOf(main) < spanOf(wing) + 0.2 || alongX(main) === alongX(wing)) {
        continue;
      }
      if (alongX(main)) {
        const crosses = x1 >= main.x1 - EPS && x2 <= main.x2 + EPS;
        if (!crosses || y1 > main.y1 + EPS || y2 < main.y2 - EPS) continue;
        const [before, after] = [y1 < main.y1 - EPS, y2 > main.y2 + EPS];
        if (before && !after) y2 = (main.y1 + main.y2) / 2;
        if (after && !before) y1 = (main.y1 + main.y2) / 2;
      } else {
        const crosses = y1 >= main.y1 - EPS && y2 <= main.y2 + EPS;
        if (!crosses || x1 > main.x1 + EPS || x2 < main.x2 - EPS) continue;
        const [before, after] = [x1 < main.x1 - EPS, x2 > main.x2 + EPS];
        if (before && !after) x2 = (main.x1 + main.x2) / 2;
        if (after && !before) x1 = (main.x1 + main.x2) / 2;
      }
    }
    return { x1, x2, y1, y2 };
  });
}

/** Drops points in the middle of a straight run, and the repeated closing point. */
function simplify(ring: Ring): Point[] {
  const points = ring.map(([x, y]) => ({ x, y })).slice(0, -1);
  return points.filter((p, i) => {
    const a = points[(i + points.length - 1) % points.length] as Point;
    const b = points[(i + 1) % points.length] as Point;
    const cross = (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x);
    return Math.abs(cross) > 1e-4;
  });
}

const isConvex = (points: Point[]) =>
  points.every((p, i) => {
    const a = points[(i + points.length - 1) % points.length] as Point;
    const b = points[(i + 1) % points.length] as Point;
    return ((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) * signedArea(points) > 0;
  });

/** Turns the outline so its walls run along the axes, when they are all at right angles. */
function squareUp(points: Point[]) {
  const [a, b] = [points[0] as Point, points[1] as Point];
  const angle = Math.atan2(b.y - a.y, b.x - a.x) % (Math.PI / 2);
  const turn = (p: Point, by: number): Point => ({
    x: p.x * Math.cos(by) - p.y * Math.sin(by),
    y: p.x * Math.sin(by) + p.y * Math.cos(by),
  });
  const local = points.map((p) => turn(p, -angle));
  const square = local.every((p, i) => {
    const q = local[(i + 1) % local.length] as Point;
    return Math.min(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) < 0.02;
  });
  return { local, square, world: (p: Point) => turn(p, angle) };
}

/** One roof over one outline ring. */
function plan(ring: Ring, roof: Roof) {
  const points = simplify(ring);
  const { local, square, world } = squareUp(points);
  const pitch = Math.tan((roof.pitch * Math.PI) / 180);
  // The slope passes through the top of the walls, so the eaves hang a little below.
  const drop = roof.overhang * pitch;
  const o = roof.overhang;
  const hip = roof.type === 'hip';

  if (hip && !square && isConvex(points)) {
    const sign = signedArea(local) > 0 ? 1 : -1;
    const eaves = local.map((p, i) => {
      const plane = inward(p, local[(i + 1) % local.length] as Point, sign);
      return { ...plane, c: plane.c + o };
    });
    // Each corner of the eaves is where two neighbouring offset edges meet.
    const wide = eaves.map((e, i) => {
      const f = eaves[(i + eaves.length - 1) % eaves.length] as Plane;
      const det = e.a * f.b - e.b * f.a;
      return { x: (e.b * f.c - f.b * e.c) / det, y: (f.a * e.c - e.a * f.c) / det };
    });
    return { faces: slopes(wide, eaves, pitch, drop), walls: local, world };
  }

  const xs = local.map((p) => p.x);
  const ys = local.map((p) => p.y);
  const box = [
    { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) },
  ];
  // Angled walls with an inward corner fall back to the rectangle around them.
  const rects = square ? maximalRectangles(local) : box;
  // Which way each ridge runs is settled before a wing is shortened.
  const trimmed = hip ? rects : trimWings(rects);
  const faces = trimmed.flatMap((r, i) => {
    const ridgeAlongX = alongX(rects[i] as Rect);
    const wide = { x1: r.x1 - o, x2: r.x2 + o, y1: r.y1 - o, y2: r.y2 + o };
    const west = { a: 1, b: 0, c: -wide.x1 };
    const east = { a: -1, b: 0, c: wide.x2 };
    const north = { a: 0, b: 1, c: -wide.y1 };
    const south = { a: 0, b: -1, c: wide.y2 };
    const long = ridgeAlongX ? [north, south] : [west, east];
    return slopes(corners(wide), hip ? [west, east, north, south] : long, pitch, drop);
  });
  return { faces, walls: square ? local : corners(box[0] as Rect), world };
}

/** Cuts each slope back to where nothing is higher. */
function visible(faces: Face[]): MultiPolygon[] {
  return faces.map((face, i) => {
    const higher: Polygon[] = [];
    faces.forEach((other, j) => {
      if (i === j) return;
      const rise = minus(other.plane, face.plane);
      const same = Math.abs(rise.a) < EPS && Math.abs(rise.b) < EPS && Math.abs(rise.c) < EPS;
      const over = same ? (j < i ? other.poly : []) : clip(other.poly, rise);
      if (usable(over)) higher.push(toPolygon(over));
    });
    const own = toPolygon(face.poly);
    return higher.length ? polygonClipping.difference(own, ...higher) : [own];
  });
}

const contains = (poly: Point[], p: Point) => {
  const sign = signedArea(poly) > 0 ? 1 : -1;
  return poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length] as Point;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return (
      length < EPS ||
      (sign * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))) / length > -1e-4
    );
  });
};

export function pitchedRoof(
  mesh: ReturnType<typeof createMesh>,
  outline: MultiPolygon,
  roof: Roof,
  eaves: number,
) {
  for (const [ring] of outline) {
    const { faces, walls, world } = plan(ring as Ring, roof);
    if (!faces.length) continue;
    const regions = shareVertices(visible(faces));
    const at = (p: Point, z: number): Point3 => ({ ...world(p), z });
    const top = (p: Point) =>
      Math.max(...faces.filter((f) => contains(f.poly, p)).map((f) => height(f.plane, p)));

    regions.forEach((region, i) => {
      const { plane } = faces[i] as Face;
      const lean = world({ x: -plane.a, y: -plane.b });
      const z = (p: Point) => eaves + height(plane, p);
      mesh.slope(region, world, (p) => z(p) + THICKNESS, { ...lean, z: 1 }, 'body');
      mesh.slope(region, world, z, { x: -lean.x, y: -lean.y, z: -1 }, 'body');
    });

    /** Upright faces along a closed line, between two heights that follow the roof. */
    const upright = (
      points: Point[],
      low: (p: Point) => number,
      high: (p: Point) => number,
      surface: 'body' | 'exterior',
    ) => {
      const sign = signedArea(points) > 0 ? 1 : -1;
      points.forEach((p, i) => {
        const q = points[(i + 1) % points.length] as Point;
        const out = world({ x: sign * (q.y - p.y), y: -sign * (q.x - p.x) });
        const n = { ...out, z: 0 };
        // Gable ends stand a few millimetres proud of the wall, so they don't shimmer with it.
        const proud = surface === 'exterior' ? 0.004 / Math.hypot(out.x, out.y) : 0;
        const stand = (v: Point, z: number) => {
          const placed = at(v, z);
          return { ...placed, x: placed.x + out.x * proud, y: placed.y + out.y * proud };
        };
        mesh.triangle(stand(p, low(p)), stand(q, low(q)), stand(q, high(q)), n, surface);
        mesh.triangle(stand(p, low(p)), stand(q, high(q)), stand(p, high(p)), n, surface);
      });
    };

    // Where one roof stands above another its end is open, so it is walled in.
    regions.forEach((region, i) => {
      const { plane } = faces[i] as Face;
      for (const polygon of region) {
        for (const edge of polygon) {
          const points = edge.slice(0, -1).map(([x, y]) => ({ x, y }));
          points.forEach((p, k) => {
            const q = points[(k + 1) % points.length] as Point;
            const length = Math.hypot(q.x - p.x, q.y - p.y);
            if (length < 0.01) return;
            const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
            const normal = { x: (q.y - p.y) / length, y: -(q.x - p.x) / length };
            const beside = (way: number) => ({
              x: mid.x + normal.x * way * 0.01,
              y: mid.y + normal.y * way * 0.01,
            });
            // Which side of the edge is outside this slope.
            const way = contains((faces[i] as Face).poly, beside(1)) ? -1 : 1;
            const at2 = beside(way);
            const [below] = faces
              .filter((f) => contains(f.poly, at2))
              .sort((a, b) => height(b.plane, at2) - height(a.plane, at2));
            if (!below || height(plane, mid) - height(below.plane, mid) < 0.02) return;
            const out = world({ x: normal.x * way, y: normal.y * way });
            const n = { ...out, z: 0 };
            const low = (v: Point) =>
              at(v, eaves + Math.min(height(below.plane, v), height(plane, v)));
            const high = (v: Point) => at(v, eaves + height(plane, v) + THICKNESS);
            mesh.triangle(low(p), low(q), high(q), n, 'exterior');
            mesh.triangle(low(p), high(q), high(p), n, 'exterior');
          });
        }
      }
    });

    // The thickness of the roof, around its outer edge.
    const [first, ...rest] = regions.flat() as Polygon[];
    for (const [edge] of polygonClipping.union(first as Polygon, ...rest)) {
      const points = (edge as Ring).slice(0, -1).map(([x, y]) => ({ x, y }));
      const split = shareVertices([
        [[points.map((p) => [p.x, p.y] as [number, number])]],
        ...regions,
      ]);
      upright(
        (split[0]?.[0]?.[0] ?? []).map(([x, y]) => ({ x, y })),
        (p) => eaves + top(p),
        (p) => eaves + top(p) + THICKNESS,
        'body',
      );
    }

    // Gable ends: the walls carried up to meet the roof.
    const breaks = walls.flatMap((p, i) => {
      const q = walls[(i + 1) % walls.length] as Point;
      const along = regions
        .flat(3)
        .map((v) => v as [number, number])
        .map(([x, y]) => ({ x, y }));
      const length = Math.hypot(q.x - p.x, q.y - p.y);
      const ts = along
        .map((v) => ({
          t: ((v.x - p.x) * (q.x - p.x) + (v.y - p.y) * (q.y - p.y)) / length ** 2,
          off: Math.abs((v.x - p.x) * (q.y - p.y) - (v.y - p.y) * (q.x - p.x)) / length,
        }))
        // Where a ridge or valley reaches the wall, or passes over it.
        .filter(({ t }) => t > 1e-3 && t < 1 - 1e-3)
        .map(({ t }) => t);
      const all = [0, ...ts, ...Array.from({ length: 64 }, (_, k) => k / 64)].sort((a, b) => a - b);
      return all
        .filter((t, k) => k === 0 || t - (all[k - 1] as number) > 1e-3)
        .map((t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }));
    });
    // Lapped just over the wall, so no seam shows between them.
    upright(
      breaks,
      () => eaves - 0.02,
      (p) => eaves + Math.max(0, top(p)),
      'exterior',
    );
  }
}
