/**
 * Triangle soup with correct winding and flat normals. Input is in plan coordinates with z up;
 * output is in three.js coordinates, where y is up and plan y runs along z.
 */
import type { MultiPolygon, Pair, Ring } from 'polygon-clipping';
import { ShapeUtils, Vector2 } from 'three';
import type { Point, Point3 } from '@/shared/models/types';

/** `room:<id>` faces take that room's own wall finish. */
export type Surface = 'interior' | 'exterior' | 'body' | `room:${string}`;

export interface Geometry {
  positions: number[];
  normals: number[];
  /** Runs of triangles sharing a surface, as vertex offsets. */
  groups: { surface: Surface; start: number; count: number }[];
}

/**
 * Gives every ring a corner wherever another of the regions has one. Faces that meet then share
 * their vertices, so no pinholes show between them.
 */
export function shareVertices(regions: MultiPolygon[]): MultiPolygon[] {
  const corners = regions.flat(3) as Pair[];
  const split = (ring: Ring): Ring =>
    ring.flatMap((p, i) => {
      const q = ring[(i + 1) % ring.length] as Pair;
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      const length = Math.hypot(dx, dy);
      if (length < 1e-6) return [p];
      const between = corners
        .map((c) => ({
          c,
          t: ((c[0] - p[0]) * dx + (c[1] - p[1]) * dy) / (length * length),
          off: Math.abs((c[0] - p[0]) * dy - (c[1] - p[1]) * dx) / length,
        }))
        .filter(({ t, off }) => off < 1e-4 && t * length > 1e-4 && (1 - t) * length > 1e-4)
        .sort((a, b) => a.t - b.t)
        .filter((v, k, all) => k === 0 || (v.t - (all[k - 1]?.t ?? 0)) * length > 1e-4);
      return [p, ...between.map((v) => v.c)];
    });
  return regions.map((region) => region.map((polygon) => polygon.map(split)));
}

const at = (p: Point, z: number): Point3 => ({ x: p.x, y: p.y, z });

export function createMesh() {
  const faces = new Map<Surface, { positions: number[]; normals: number[] }>();
  const facesFor = (surface: Surface) => {
    let found = faces.get(surface);
    if (!found) faces.set(surface, (found = { positions: [], normals: [] }));
    return found;
  };

  /** Adds a triangle facing along `n` (plan x, plan y, up). */
  const triangle = (a: Point3, b: Point3, c: Point3, n: Point3, surface: Surface) => {
    const world = (p: Point3) => [p.x, p.z, p.y] as const;
    const [p, q, r] = [world(a), world(b), world(c)];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]] as const;
    const facing = world(n);
    const forward =
      (u[1] * v[2] - u[2] * v[1]) * facing[0] +
      (u[2] * v[0] - u[0] * v[2]) * facing[1] +
      (u[0] * v[1] - u[1] * v[0]) * facing[2];
    const size = Math.hypot(...facing) || 1;
    const face = facesFor(surface);
    face.positions.push(...p, ...(forward >= 0 ? [...q, ...r] : [...r, ...q]));
    for (let i = 0; i < 3; i++) face.normals.push(...facing.map((k) => k / size));
  };

  const open = (ring: Ring) => {
    const points = ring.map(([x, y]) => ({ x, y }));
    const [first, last] = [points[0] as Point, points[points.length - 1] as Point];
    return first.x === last.x && first.y === last.y ? points.slice(0, -1) : points;
  };
  const area = (points: Point[]) =>
    points.reduce((sum, p, i) => {
      const q = points[(i + 1) % points.length] as Point;
      return sum + p.x * q.y - q.x * p.y;
    }, 0) / 2;

  const mesh = {
    triangle,
    /** A flat face at height z, looking up or down. */
    flat(region: MultiPolygon, z: number, up: boolean, surface: Surface) {
      for (const [outer, ...holes] of region) {
        const rings = [open(outer as Ring), ...holes.map(open)];
        const vectors = rings.map((ring) => ring.map((p) => new Vector2(p.x, p.y)));
        const all = rings.flat();
        for (const [i, j, k] of ShapeUtils.triangulateShape(
          vectors[0] as Vector2[],
          vectors.slice(1),
        )) {
          triangle(
            at(all[i as number] as Point, z),
            at(all[j as number] as Point, z),
            at(all[k as number] as Point, z),
            { x: 0, y: 0, z: up ? 1 : -1 },
            surface,
          );
        }
      }
    },
    /** A sloping face: the region in plan, lifted to the height given at each point. */
    slope(
      region: MultiPolygon,
      place: (p: Point) => Point,
      z: (p: Point) => number,
      n: Point3,
      surface: Surface,
    ) {
      for (const [outer, ...holes] of region) {
        const rings = [open(outer as Ring), ...holes.map(open)];
        const vectors = rings.map((ring) => ring.map((p) => new Vector2(p.x, p.y)));
        const all = rings.flat();
        for (const face of ShapeUtils.triangulateShape(vectors[0] as Vector2[], vectors.slice(1))) {
          const [a, b, c] = face.map((i) => {
            const p = all[i] as Point;
            return at(place(p), z(p));
          }) as [Point3, Point3, Point3];
          triangle(a, b, c, n, surface);
        }
      }
    },
    /** Upright faces around a region, looking away from its solid part. */
    sides(
      region: MultiPolygon,
      bottom: number,
      top: number,
      surface: Surface | ((middle: Point, outward: Point) => Surface),
    ) {
      for (const polygon of region) {
        polygon.forEach((ring, index) => {
          const points = open(ring);
          // Outer rings are walked so the solid is on one side, holes so it is on the other.
          const sign = area(points) >= 0 === (index === 0) ? 1 : -1;
          points.forEach((p, i) => {
            const q = points[(i + 1) % points.length] as Point;
            const length = Math.hypot(q.x - p.x, q.y - p.y);
            if (length < 1e-6) return;
            const out = { x: (sign * (q.y - p.y)) / length, y: (-sign * (q.x - p.x)) / length };
            const which =
              typeof surface === 'string'
                ? surface
                : surface({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, out);
            const n = { ...out, z: 0 };
            triangle(at(p, bottom), at(q, bottom), at(q, top), n, which);
            triangle(at(p, bottom), at(q, top), at(p, top), n, which);
          });
        });
      }
    },
    /** A closed block over a region. */
    prism(region: MultiPolygon, bottom: number, top: number, surface: Surface = 'body') {
      mesh.sides(region, bottom, top, surface);
      mesh.flat(region, top, true, surface);
      mesh.flat(region, bottom, false, surface);
    },
    build(): Geometry {
      const geometry: Geometry = { positions: [], normals: [], groups: [] };
      for (const [surface, { positions, normals }] of faces) {
        if (!positions.length) continue;
        geometry.groups.push({
          surface,
          start: geometry.positions.length / 3,
          count: positions.length / 3,
        });
        for (let i = 0; i < positions.length; i++) {
          geometry.positions.push(positions[i] as number);
          geometry.normals.push(normals[i] as number);
        }
      }
      return geometry;
    },
  };
  return mesh;
}
