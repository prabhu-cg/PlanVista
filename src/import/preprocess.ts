/** Deterministic image processing with OpenCV: clean up, separate strokes, find lines. */
import type CV from '@techstark/opencv-js';
import { readBars, type Mask } from './bars';
import type { Segment } from './types';

export interface Processed {
  /** Everything drawn. */
  ink: Mask;
  /** What's left once walls and long lines are removed: mostly lettering, for OCR. */
  lettering: Mask;
  /** Strokes found, in pixels. */
  segments: Segment[];
}

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export function preprocess(cv: typeof CV, image: Pixels, metresPerPixel: number): Processed {
  const mats: { delete: () => void }[] = [];
  const track = <T extends { delete: () => void }>(mat: T) => (mats.push(mat), mat);
  const empty = () => track(new cv.Mat());
  const kernel = (width: number, height: number) =>
    track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(width, height)));
  const px = (metres: number) => Math.max(1, Math.round(metres / metresPerPixel));
  const toMask = (mat: CV.Mat): Mask => ({
    data: new Uint8Array(mat.data),
    width: mat.cols,
    height: mat.rows,
  });
  const open = (source: CV.Mat, element: CV.Mat) => {
    const out = empty();
    cv.morphologyEx(source, out, cv.MORPH_OPEN, element);
    return out;
  };
  const without = (source: CV.Mat, remove: CV.Mat) => {
    const out = empty();
    cv.subtract(source, remove, out);
    return out;
  };

  /** Erases the separate marks in a mask whose bounding box matches. */
  const erase = (mask: CV.Mat, unwanted: (width: number, height: number) => boolean) => {
    const contours = track(new cv.MatVector());
    cv.findContours(mask, contours, empty(), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const black = new cv.Scalar(0);
    for (let i = 0; i < contours.size(); i++) {
      const contour = track(contours.get(i));
      const box = cv.boundingRect(contour);
      if (unwanted(box.width, box.height)) {
        cv.drawContours(mask, contours, i, black, cv.FILLED);
      }
    }
  };

  try {
    const rgba = track(cv.matFromImageData(image as ImageData));
    const grey = empty();
    cv.cvtColor(rgba, grey, cv.COLOR_RGBA2GRAY);
    const smooth = empty();
    cv.GaussianBlur(grey, smooth, new cv.Size(3, 3), 0);
    const ink = empty();
    cv.threshold(smooth, ink, 0, 255, cv.THRESH_BINARY_INV | cv.THRESH_OTSU);
    // Also keep what is clearly darker than its surroundings: faint lines and uneven scans.
    const local = empty();
    cv.adaptiveThreshold(
      smooth,
      local,
      255,
      cv.ADAPTIVE_THRESH_MEAN_C,
      cv.THRESH_BINARY_INV,
      px(0.6) | 1,
      25,
    );
    cv.bitwise_or(ink, local, ink);

    // Walls drawn solid survive an opening that wipes out fine lines and lettering.
    const stroke = Math.max(4, px(0.05));
    const thick = open(ink, kernel(stroke, stroke));
    // Heavy lettering survives the opening too, but walls are long and letters aren't.
    erase(thick, (width, height) => Math.max(width, height) < px(0.4));
    const grown = empty();
    cv.dilate(thick, grown, kernel(3, 3));
    const thin = without(ink, grown);

    const segments: Segment[] = [];
    let lettering = thin;
    const extract = (source: CV.Mat, minLength: number) => {
      let rest = source;
      for (const axis of ['x', 'y'] as const) {
        const size = axis === 'x' ? kernel(minLength, 1) : kernel(1, minLength);
        const lines = open(source, size);
        segments.push(...readBars(toMask(lines), axis, minLength));
        const wide = empty();
        cv.dilate(lines, wide, kernel(3, 3));
        rest = without(rest, wide);
      }
      return rest;
    };
    const slanted = (source: CV.Mat, minLength: number) => {
      const edges = empty();
      cv.Canny(source, edges, 50, 150);
      const found = empty();
      cv.HoughLinesP(edges, found, 1, Math.PI / 360, 40, minLength, 4);
      for (let i = 0; i < found.rows; i++) {
        const [x1, y1, x2, y2] = [0, 1, 2, 3].map((k) => found.data32S[i * 4 + k] ?? 0) as [
          number,
          number,
          number,
          number,
        ];
        const angle = Math.abs((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI) % 90;
        // Axis-aligned strokes were already measured exactly.
        if (angle > 4 && angle < 86) {
          segments.push({ a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, width: 1 });
        }
      }
    };

    slanted(extract(thick, px(0.3)), px(0.6));
    lettering = extract(thin, px(0.3));
    slanted(lettering, px(0.8));
    // Door arcs and the like are taller than any label and confuse the text reader.
    erase(lettering, (_, height) => height > px(0.55));

    return { ink: toMask(ink), lettering: toMask(lettering), segments };
  } finally {
    mats.forEach((mat) => mat.delete());
  }
}
