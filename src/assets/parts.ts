/**
 * Furniture built from simple solids, for pieces with no suitable downloaded model. Sizes come
 * from the item, so resizing keeps legs and panels the right thickness.
 * Coordinates: x to the right, y up from the floor, z toward the front.
 */

export type Finish =
  'primary' | 'secondary' | 'white' | 'dark' | 'metal' | 'glass' | 'light' | 'leaf';

export interface Solid {
  shape: 'box' | 'cylinder';
  /** Centre. */
  at: [number, number, number];
  /** Width, height, depth; a cylinder takes its radii from width and depth. */
  size: [number, number, number];
  finish: Finish;
}

export interface Size {
  width: number;
  depth: number;
  height: number;
}

/** A box given by its extents. */
const box = (
  [x1, x2]: [number, number],
  [y1, y2]: [number, number],
  [z1, z2]: [number, number],
  finish: Finish,
): Solid => ({
  shape: 'box',
  at: [(x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2],
  size: [x2 - x1, y2 - y1, z2 - z1],
  finish,
});

const rod = (
  x: number,
  [y1, y2]: [number, number],
  z: number,
  diameter: number,
  finish: Finish,
): Solid => ({
  shape: 'cylinder',
  at: [x, (y1 + y2) / 2, z],
  size: [diameter, y2 - y1, diameter],
  finish,
});

const legs = (w: number, d: number, top: number, t: number, finish: Finish): Solid[] =>
  [-1, 1].flatMap((x) =>
    [-1, 1].map((z) => rod(x * (w / 2 - t), [0, top], z * (d / 2 - t), t, finish)),
  );

/** A cupboard with door fronts and handles. */
function carcass({ width: w, depth: d, height: h }: Size, doors: number, plinth = 0.08): Solid[] {
  const each = w / doors;
  return [
    box([-w / 2, w / 2], [plinth, h], [-d / 2, d / 2 - 0.02], 'primary'),
    box([-w / 2 + 0.02, w / 2 - 0.02], [0, plinth], [-d / 2, d / 2 - 0.06], 'dark'),
    ...Array.from({ length: doors }, (_, i) => {
      const x = -w / 2 + i * each;
      return box(
        [x + 0.004, x + each - 0.004],
        [plinth, h - 0.004],
        [d / 2 - 0.02, d / 2],
        'primary',
      );
    }),
    ...Array.from({ length: doors }, (_, i) => {
      const x = -w / 2 + i * each + (i % 2 ? 0.05 : each - 0.05);
      const mid = plinth + (h - plinth) * (h > 1.4 ? 0.5 : 0.75);
      return box([x - 0.008, x + 0.008], [mid - 0.07, mid + 0.07], [d / 2, d / 2 + 0.02], 'metal');
    }),
  ];
}

const doorsFor = (width: number) => Math.max(1, Math.round(width / 0.5));

function bed({ width: w, depth: d, height: h }: Size): Solid[] {
  const top = Math.min(0.45, h * 0.6);
  const pillows = w > 1.2 ? 2 : 1;
  const each = (w - 0.1) / pillows;
  return [
    box([-w / 2, w / 2], [0.1, top - 0.18], [-d / 2, d / 2], 'secondary'),
    ...legs(w, d, 0.1, 0.06, 'dark'),
    box([-w / 2 + 0.03, w / 2 - 0.03], [top - 0.18, top], [-d / 2 + 0.08, d / 2 - 0.02], 'white'),
    box([-w / 2, w / 2], [top - 0.1, top + 0.03], [-d / 2 + 0.55, d / 2], 'primary'),
    ...Array.from({ length: pillows }, (_, i) => {
      const x = -w / 2 + 0.05 + i * each;
      return box(
        [x + 0.03, x + each - 0.03],
        [top, top + 0.1],
        [-d / 2 + 0.12, -d / 2 + 0.48],
        'white',
      );
    }),
    box([-w / 2, w / 2], [0.1, h], [-d / 2, -d / 2 + 0.08], 'primary'),
  ];
}

const base = (size: Size, top: Finish = 'secondary'): Solid[] => [
  ...carcass({ ...size, height: size.height - 0.04 }, doorsFor(size.width), 0.1),
  box(
    [-size.width / 2, size.width / 2],
    [size.height - 0.04, size.height],
    [-size.depth / 2, size.depth / 2 + 0.02],
    top,
  ),
];

export const builders = {
  artwork: ({ width, depth, height }: Size): Solid[] => [
    {
      shape: 'box',
      at: [0, height / 2, -depth / 4],
      size: [width, height, depth / 2],
      finish: 'dark',
    },
    {
      shape: 'box',
      at: [0, height / 2, depth / 4],
      size: [width - 0.06, height - 0.06, depth / 4],
      finish: 'white',
    },
    {
      shape: 'box',
      at: [-width * 0.1, height * 0.56, depth * 0.42],
      size: [width * 0.42, height * 0.4, depth / 8],
      finish: 'primary',
    },
    {
      shape: 'box',
      at: [width * 0.12, height * 0.38, depth * 0.46],
      size: [width * 0.34, height * 0.28, depth / 12],
      finish: 'secondary',
    },
  ],
  bed,
  wardrobe: (s: Size) => carcass(s, doorsFor(s.width)),
  cupboard: (s: Size) => carcass(s, doorsFor(s.width), 0.02),
  counter: (s: Size) => base(s),
  hob: (s: Size) => [
    ...base(s),
    ...[-1, 1].flatMap((x) =>
      [-1, 1].map((z) =>
        rod(x * s.width * 0.22, [s.height, s.height + 0.012], z * s.depth * 0.2, 0.16, 'dark'),
      ),
    ),
  ],
  sink: (s: Size) => [
    ...base(s),
    box(
      [-s.width * 0.3, s.width * 0.3],
      [s.height, s.height + 0.008],
      [-s.depth * 0.25, s.depth * 0.3],
      'metal',
    ),
    rod(0, [s.height, s.height + 0.25], -s.depth * 0.36, 0.035, 'metal'),
    box(
      [-0.015, 0.015],
      [s.height + 0.23, s.height + 0.26],
      [-s.depth * 0.36, -s.depth * 0.1],
      'metal',
    ),
  ],
  fridge: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, w / 2], [0, h], [-d / 2, d / 2 - 0.04], 'metal'),
    box([-w / 2, w / 2], [0.01, h * 0.62], [d / 2 - 0.04, d / 2], 'white'),
    box([-w / 2, w / 2], [h * 0.63, h - 0.01], [d / 2 - 0.04, d / 2], 'white'),
    box([w / 2 - 0.09, w / 2 - 0.06], [h * 0.35, h * 0.58], [d / 2, d / 2 + 0.03], 'metal'),
    box([w / 2 - 0.09, w / 2 - 0.06], [h * 0.68, h * 0.85], [d / 2, d / 2 + 0.03], 'metal'),
  ],
  toilet: ({ width: w, depth: d, height: h }: Size) =>
    [
      box([-w / 2, w / 2], [0.4, h], [-d / 2, -d / 2 + 0.18], 'white'),
      box([-w * 0.3, w * 0.3], [0, 0.36], [-d / 2 + 0.05, d * 0.1], 'white'),
      { ...rod(0, [0.24, 0.4], d * 0.14, w * 0.95, 'white'), size: [w * 0.95, 0.16, d * 0.68] },
      { ...rod(0, [0.4, 0.43], d * 0.14, w, 'white'), size: [w, 0.03, d * 0.7] },
    ] satisfies Solid[],
  vanity: (s: Size) => [
    ...base({ ...s, height: s.height - 0.1 }, 'secondary'),
    box(
      [-s.width * 0.32, s.width * 0.32],
      [s.height - 0.1, s.height],
      [-s.depth * 0.3, s.depth * 0.38],
      'white',
    ),
    rod(0, [s.height - 0.1, s.height + 0.14], -s.depth * 0.4, 0.035, 'metal'),
  ],
  bathtub: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, w / 2], [0, 0.12], [-d / 2, d / 2], 'white'),
    box([-w / 2, -w / 2 + 0.07], [0.12, h], [-d / 2, d / 2], 'white'),
    box([w / 2 - 0.07, w / 2], [0.12, h], [-d / 2, d / 2], 'white'),
    box([-w / 2 + 0.07, w / 2 - 0.07], [0.12, h], [-d / 2, -d / 2 + 0.07], 'white'),
    box([-w / 2 + 0.07, w / 2 - 0.07], [0.12, h], [d / 2 - 0.07, d / 2], 'white'),
    rod(-w / 2 + 0.12, [h, h + 0.18], 0, 0.04, 'metal'),
  ],
  shower: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, w / 2], [0, 0.07], [-d / 2, d / 2], 'white'),
    box([w / 2 - 0.02, w / 2], [0.07, h], [-d / 2, d / 2], 'glass'),
    box([-w / 2, w / 2], [0.07, h], [d / 2 - 0.02, d / 2], 'glass'),
    rod(-w / 2 + 0.1, [1, h], -d / 2 + 0.06, 0.03, 'metal'),
    rod(-w / 2 + 0.16, [h - 0.02, h], -d / 2 + 0.16, 0.2, 'metal'),
  ],
  towelRail: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, -w / 2 + 0.02], [0, h], [-d / 2, d / 2], 'metal'),
    box([w / 2 - 0.02, w / 2], [0, h], [-d / 2, d / 2], 'metal'),
    ...[0.1, 0.5, 0.9].map((f) =>
      box([-w / 2, w / 2], [h * f, h * f + 0.02], [-0.01, 0.01], 'metal'),
    ),
    box([-w * 0.4, w * 0.4], [h * 0.45, h * 0.92], [0, d / 2], 'primary'),
  ],
  desk: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, w / 2], [h - 0.03, h], [-d / 2, d / 2], 'primary'),
    ...legs(w, d, h - 0.03, 0.05, 'dark'),
  ],
  table: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, w / 2], [h - 0.04, h], [-d / 2, d / 2], 'primary'),
    ...legs(w, d, h - 0.04, 0.07, 'primary'),
  ],
  officeChair: ({ width: w, depth: d, height: h }: Size) => [
    rod(0, [0, 0.05], 0, w * 0.9, 'dark'),
    rod(0, [0.05, 0.42], 0, 0.06, 'metal'),
    box([-w * 0.4, w * 0.4], [0.42, 0.5], [-d * 0.38, d * 0.4], 'primary'),
    box([-w * 0.36, w * 0.36], [0.6, h], [-d * 0.45, -d * 0.35], 'primary'),
  ],
  bookcase: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, -w / 2 + 0.025], [0, h], [-d / 2, d / 2], 'primary'),
    box([w / 2 - 0.025, w / 2], [0, h], [-d / 2, d / 2], 'primary'),
    box([-w / 2, w / 2], [0, h], [-d / 2, -d / 2 + 0.01], 'primary'),
    ...Array.from({ length: 6 }, (_, i) => {
      const y = (i * (h - 0.025)) / 5;
      return box([-w / 2, w / 2], [y, y + 0.025], [-d / 2, d / 2], 'primary');
    }),
    ...Array.from({ length: 14 }, (_, i) => {
      const x = -w / 2 + 0.05 + (i % 7) * 0.055 + (i > 6 ? w * 0.4 : 0);
      const y = (((i % 3) + 1) * (h - 0.025)) / 5 + 0.025;
      return box(
        [x, x + 0.04],
        [y, y + 0.2 + (i % 4) * 0.02],
        [-d / 2 + 0.03, d / 2 - 0.08],
        i % 2 ? 'secondary' : 'dark',
      );
    }),
  ],
  tv: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, w / 2], [0.07, h], [-0.02, 0.02], 'dark'),
    box([-0.04, 0.04], [0, 0.1], [-0.02, 0.02], 'dark'),
    box([-w * 0.2, w * 0.2], [0, 0.015], [-d / 2, d / 2], 'dark'),
  ],
  floorLamp: ({ width: w, height: h }: Size) => [
    rod(0, [0, 0.02], 0, w * 0.7, 'dark'),
    rod(0, [0.02, h - 0.3], 0, 0.025, 'metal'),
    rod(0, [h - 0.3, h], 0, w, 'light'),
  ],
  pendant: ({ width: w, height: h }: Size) => [
    rod(0, [h - 0.02, h], 0, 0.12, 'metal'),
    rod(0, [0.18, h], 0, 0.012, 'dark'),
    rod(0, [0, 0.18], 0, w, 'primary'),
    rod(0, [0, 0.01], 0, w * 0.85, 'light'),
  ],
  wallLight: ({ width: w, depth: d, height: h }: Size) => [
    box([-w * 0.25, w * 0.25], [h * 0.2, h * 0.8], [-d / 2, -d / 2 + 0.02], 'metal'),
    box([-w / 2, w / 2], [0, h], [-d / 2 + 0.02, d / 2], 'light'),
  ],
  rug: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, w / 2], [0, h * 0.8], [-d / 2, d / 2], 'secondary'),
    box([-w / 2 + 0.12, w / 2 - 0.12], [h * 0.8, h], [-d / 2 + 0.12, d / 2 - 0.12], 'primary'),
  ],
  curtain: ({ width: w, depth: d, height: h }: Size) => {
    const folds = Math.max(3, Math.round(w / 0.12));
    return [
      box([-w / 2, w / 2], [h - 0.03, h], [-0.015, 0.015], 'metal'),
      ...Array.from({ length: folds }, (_, i) => ({
        ...rod(-w / 2 + ((i + 0.5) * w) / folds, [0.02, h - 0.03], 0, w / folds, 'primary'),
        size: [w / folds, h - 0.05, d] as [number, number, number],
      })),
    ];
  },
  diwan: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, w / 2], [0.12, 0.32], [-d / 2, d / 2], 'secondary'),
    ...legs(w, d, 0.12, 0.07, 'secondary'),
    box([-w / 2 + 0.03, w / 2 - 0.03], [0.32, 0.45], [-d / 2 + 0.03, d / 2 - 0.03], 'primary'),
    box([-w / 2, -w / 2 + 0.18], [0.45, h], [-d / 2, d / 2], 'primary'),
    box([w / 2 - 0.18, w / 2], [0.45, h], [-d / 2, d / 2], 'primary'),
    box([-w / 2 + 0.2, w / 2 - 0.2], [0.45, h], [-d / 2, -d / 2 + 0.15], 'white'),
  ],
  swing: ({ width: w, depth: d, height: h }: Size) => [
    box([-w / 2, w / 2], [0.45, 0.52], [-d / 2, d / 2], 'secondary'),
    box([-w / 2 + 0.04, w / 2 - 0.04], [0.52, 0.6], [-d / 2 + 0.1, d / 2 - 0.02], 'primary'),
    box([-w / 2, w / 2], [0.52, 1], [-d / 2, -d / 2 + 0.06], 'secondary'),
    ...[-1, 1].flatMap((x) =>
      [-1, 1].map((z) => rod(x * (w / 2 - 0.03), [0.5, h], z * (d / 2 - 0.05), 0.02, 'metal')),
    ),
  ],
  tree: ({ width: w, height: h }: Size) => [
    rod(0, [0, h * 0.45], 0, w * 0.12, 'secondary'),
    rod(0, [h * 0.35, h * 0.6], 0, w * 0.75, 'leaf'),
    rod(0, [h * 0.6, h * 0.85], 0, w, 'leaf'),
    rod(0, [h * 0.85, h], 0, w * 0.55, 'leaf'),
  ],
};

export type Builder = keyof typeof builders;
