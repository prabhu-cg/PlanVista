import { describe, expect, it } from 'vitest';
import { wallLength } from '@/geometry/measure';
import { addWall, joinWalls, scaleFloor } from '@/geometry/operations';
import { createFloor } from '@/shared/models/factory';
import type { Point } from '@/shared/models/types';
import { readBars } from './bars';
import { build, DOUBT_BELOW } from './build';
import { interpret } from './interpret';
import { calibrate, cropRect, framePoint, noFraming } from './prepare';
import type { Evidence, Segment, TextItem } from './types';

const seg = (x1: number, y1: number, x2: number, y2: number, width = 0.02): Segment => ({
  a: { x: x1, y: y1 },
  b: { x: x2, y: y2 },
  width,
});
const solid = (x1: number, y1: number, x2: number, y2: number) => seg(x1, y1, x2, y2, 0.2);
const evidence = (
  segments: Segment[],
  { texts = [] as TextItem[], isInk = (() => false) as Evidence['isInk'] } = {},
): Evidence => ({ segments, texts, isInk });

/** A 5 × 4 m box with the top wall supplied by the caller. */
const box = (...top: Segment[]) => [
  ...top,
  solid(5, -0.1, 5, 4.1),
  solid(5.1, 4, -0.1, 4),
  solid(0, 4.1, 0, -0.1),
];
const whole = solid(-0.1, 0, 5.1, 0);
const broken = [solid(-0.1, 0, 2, 0), solid(2.9, 0, 5.1, 0)];

describe('walls', () => {
  it('reads a solid box as four joined walls that close into one room', () => {
    const found = interpret(evidence(box(whole)));
    expect(found.walls).toHaveLength(4);
    const { floor } = build(createFloor(0), found);
    expect(floor.rooms).toHaveLength(1);
    expect(floor.rooms[0]!.area).toBeCloseTo(4.8 * 3.8, 1);
  });

  it('pairs the two faces of a wall, and ignores lines that have no partner', () => {
    const found = interpret(
      evidence([
        seg(0, 0, 4, 0),
        seg(0, 0.2, 4, 0.2),
        // A dimension line and a table edge: single strokes, too far from anything.
        seg(0, -0.8, 4, -0.8),
        seg(1, 2, 2, 2),
      ]),
    );
    expect(found.walls).toHaveLength(1);
    expect(found.walls[0]!.thickness).toBeCloseTo(0.2);
    expect(found.walls[0]!.start.y).toBeCloseTo(0.1);
  });

  it('is unsure of a wall that touches nothing', () => {
    const [wall] = interpret(evidence([solid(0, 0, 3, 0)])).walls;
    expect(wall!.confidence).toBeLessThan(DOUBT_BELOW);
    expect(wall!.reason).toMatch(/connect/);
  });
});

describe('openings', () => {
  it('calls a gap with lines across it a window', () => {
    const lines = [-0.1, 0, 0.1].map((y) => seg(2, y, 2.9, y));
    const found = interpret(evidence(box(...broken, ...lines)));
    expect(found.walls).toHaveLength(4);
    expect(found.openings).toMatchObject([{ kind: 'window' }]);
  });

  it('calls a gap with a swing arc a door, and finds its hinge', () => {
    // A quarter circle about (2.9, 0), opening downwards.
    const isInk = (p: Point) => p.y > 0 && Math.abs(Math.hypot(p.x - 2.9, p.y) - 0.9) < 0.03;
    const [door] = interpret(evidence(box(...broken), { isInk })).openings;
    expect(door).toMatchObject({ kind: 'door', hinge: 'end', swing: 'inward', style: 'single' });
    expect(door!.confidence).toBeGreaterThan(DOUBT_BELOW);
  });

  it('flags a gap with no symbol rather than passing it off as certain', () => {
    const found = interpret(evidence(box(...broken)));
    const built = build(createFloor(0), found);
    expect(built.floor.openings).toHaveLength(1);
    expect(built.doubts).toMatchObject([{ reason: 'A gap with no door or window symbol' }]);
  });

  it('leaves a wide unmarked gap open', () => {
    const found = interpret(evidence(box(solid(-0.1, 0, 1, 0), solid(3.5, 0, 5.1, 0))));
    expect(found.openings).toHaveLength(0);
    expect(found.walls).toHaveLength(5);
  });
});

describe('text', () => {
  const text = (value: string, x: number, y: number) => ({
    text: value,
    at: { x, y },
    confidence: 0.9,
  });

  it('names rooms and reads dimensions, noting when they disagree with the scale', () => {
    const found = interpret(
      evidence([...box(whole), seg(0, -0.6, 5, -0.6)], {
        texts: [text('BEDROOM', 2.5, 2), text('6.00 m', 2.5, -0.75)],
      }),
    );
    const built = build(createFloor(0), found);
    expect(built.floor.rooms[0]).toMatchObject({ name: 'Bedroom', type: 'bedroom' });
    expect(built.floor.dimensions).toHaveLength(1);
    expect(built.notes.join()).toMatch(/reads 6\.00 m but measures 5\.00 m/);
  });

  it('doesn’t blame the scale when a decimal point was misread', () => {
    const found = interpret(
      evidence([...box(whole), seg(0, -0.6, 5, -0.6)], { texts: [text('500 m', 2.5, -0.75)] }),
    );
    expect(build(createFloor(0), found).notes.join()).not.toMatch(/Check the scale/);
  });
});

it('refuses to build a house out of nothing', () => {
  expect(() => build(createFloor(0), interpret(evidence([])))).toThrow(/No walls were found/);
});

describe('framing and scale', () => {
  it('rotates and crops points with the picture', () => {
    const framing = { ...noFraming, rotation: 90 };
    expect(cropRect(400, 200, framing)).toMatchObject({ width: 200, height: 400 });
    const p = framePoint({ x: 0, y: 0 }, 400, 200, framing);
    expect(p.x).toBeCloseTo(200);
    expect(p.y).toBeCloseTo(0);
  });

  it('accepts a sensible calibration and explains a bad one', () => {
    const image = { width: 1000, height: 800 };
    const run = (px: number, metres: number | null) =>
      calibrate({ x: 0, y: 0 }, { x: px, y: 0 }, metres, image);
    expect(run(500, 5)).toEqual({ metresPerPixel: 0.01 });
    expect(run(10, 5)).toHaveProperty('problem');
    expect(run(500, null)).toHaveProperty('problem');
    expect(run(500, 0.5)).toHaveProperty('problem');
    expect(run(500, 500)).toHaveProperty('problem');
  });

  it('reads a bar out of a mask', () => {
    const data = new Uint8Array(20 * 10);
    for (let y = 2; y < 5; y++) data.fill(1, y * 20 + 3, y * 20 + 17);
    expect(readBars({ data, width: 20, height: 10 }, 'x', 8)).toEqual([
      { a: { x: 3, y: 3.5 }, b: { x: 17, y: 3.5 }, width: 3 },
    ]);
  });
});

describe('corrections', () => {
  const two = (b: [Point, Point]) => {
    let floor = addWall(createFloor(0), { x: 0, y: 0 }, { x: 3, y: 0 });
    floor = addWall(floor, ...b);
    return { floor, ids: floor.walls.map((w) => w.id) as [string, string] };
  };

  it('joins walls at an angle into a corner', () => {
    const { floor, ids } = two([
      { x: 3.4, y: 0.3 },
      { x: 3.4, y: 3 },
    ]);
    const joined = joinWalls(floor, ...ids);
    expect(joined.walls[0]!.end).toEqual({ x: 3.4, y: 0 });
    expect(joined.walls[1]!.start).toEqual({ x: 3.4, y: 0 });
  });

  it('joins walls in line into one', () => {
    const { floor, ids } = two([
      { x: 4, y: 0 },
      { x: 6, y: 0 },
    ]);
    const joined = joinWalls(floor, ...ids);
    expect(joined.walls).toHaveLength(1);
    expect(wallLength(joined.walls[0]!)).toBeCloseTo(6);
  });

  it('won’t join walls that run side by side', () => {
    const { floor, ids } = two([
      { x: 0, y: 2 },
      { x: 3, y: 2 },
    ]);
    expect(() => joinWalls(floor, ...ids)).toThrow(/side by side/);
  });

  it('rescales a whole floor, the drawing underneath included', () => {
    const { floor } = two([
      { x: 3, y: 0 },
      { x: 3, y: 2 },
    ]);
    const traced = {
      ...floor,
      reference: {
        assetId: 'a',
        width: 100,
        height: 100,
        metresPerPixel: 0.01,
        origin: { x: 0, y: 0 },
      },
    };
    const scaled = scaleFloor(traced, 2);
    expect(wallLength(scaled.walls[0]!)).toBeCloseTo(6);
    expect(scaled.reference!.metresPerPixel).toBeCloseTo(0.02);
  });
});
