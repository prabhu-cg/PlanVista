/** Reads straight bars out of a binary mask that holds only horizontal (or vertical) strokes. */
import type { Segment } from './types';

export interface Mask {
  data: Uint8Array;
  width: number;
  height: number;
}

interface Bar {
  from: number;
  to: number;
  first: number;
  last: number;
}

/** How far a bar's ends may wander from row to row before it counts as a different bar. */
const WANDER = 3;

export function readBars(mask: Mask, axis: 'x' | 'y', minLength: number): Segment[] {
  const [along, across] = axis === 'x' ? [mask.width, mask.height] : [mask.height, mask.width];
  const at = (i: number, j: number) =>
    axis === 'x' ? mask.data[j * mask.width + i] : mask.data[i * mask.width + j];
  const done: Bar[] = [];
  let open: Bar[] = [];
  for (let j = 0; j < across; j++) {
    const next: Bar[] = [];
    let start = -1;
    for (let i = 0; i <= along; i++) {
      if (i < along && at(i, j)) {
        if (start < 0) start = i;
        continue;
      }
      if (start >= 0 && i - start >= minLength) {
        const index = open.findIndex(
          (b) => Math.abs(b.from - start) <= WANDER && Math.abs(b.to - i) <= WANDER,
        );
        const bar = index >= 0 ? (open.splice(index, 1)[0] as Bar) : null;
        next.push(bar ? { ...bar, last: j } : { from: start, to: i, first: j, last: j });
      }
      start = -1;
    }
    done.push(...open);
    open = next;
  }
  return [...done, ...open].map((bar) => {
    const width = bar.last - bar.first + 1;
    const centre = bar.first + width / 2;
    const end = (i: number) => (axis === 'x' ? { x: i, y: centre } : { x: centre, y: i });
    return { a: end(bar.from), b: end(bar.to), width };
  });
}
