/** Reads a PDF page: its lines and lettering where it has them, and a picture for reference. */
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { AppError } from '@/shared/errors/app-error';
import type { Point } from '@/shared/models/types';
import type { Segment, TextItem } from './types';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfPage {
  canvas: HTMLCanvasElement;
  pages: number;
  /** Present when the page is drawn with lines, not stored as a scanned picture. */
  vector: { segments: Segment[]; texts: TextItem[] } | null;
}

type Matrix = [number, number, number, number, number, number];

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: Matrix, x: number, y: number): Point => ({
  x: m[0] * x + m[2] * y + m[4],
  y: m[1] * x + m[3] * y + m[5],
});

const isWhite = (colour: unknown) =>
  typeof colour === 'string' && /^#f[0-9a-f]f[0-9a-f]f[0-9a-f]$/i.test(colour);

/** Path data as subpaths of points, with curves broken into short straight pieces. */
function subpaths(data: ArrayLike<number>, m: Matrix): Point[][] {
  const paths: Point[][] = [];
  let path: Point[] = [];
  let i = 0;
  const next = () => apply(m, data[i++] as number, data[i++] as number);
  while (i < data.length) {
    const op = data[i++];
    if (op === 0) {
      path = [next()];
      paths.push(path);
    } else if (op === 1) {
      path.push(next());
    } else if (op === 2 || op === 3) {
      const from = path[path.length - 1] as Point;
      const controls = op === 2 ? [from, next(), next(), next()] : [from, next(), next()];
      for (let step = 1; step <= 12; step++) {
        const t = step / 12;
        let points = controls;
        while (points.length > 1) {
          points = points.slice(1).map((p, k) => {
            const q = points[k] as Point;
            return { x: q.x + (p.x - q.x) * t, y: q.y + (p.y - q.y) * t };
          });
        }
        path.push(points[0] as Point);
      }
    } else if (op === 4 && path[0]) {
      path.push(path[0]);
    }
  }
  return paths;
}

/** A filled rectangle is one thick stroke, which is how solid walls are often drawn. */
function asStroke(path: Point[]): Segment | null {
  const corners = path.filter(
    (p, i) =>
      i === 0 || Math.hypot(p.x - (path[i - 1] as Point).x, p.y - (path[i - 1] as Point).y) > 0.01,
  );
  if (corners.length === 5) corners.pop();
  if (corners.length !== 4) return null;
  const [a, b, c, d] = corners as [Point, Point, Point, Point];
  const side = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
  const square = Math.abs((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y));
  if (square > side(a, b) * side(b, c) * 0.05) return null;
  const mid = (p: Point, q: Point) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  return side(a, b) >= side(b, c)
    ? { a: mid(a, d), b: mid(b, c), width: side(b, c) }
    : { a: mid(a, b), b: mid(d, c), width: side(a, b) };
}

async function readVector(page: pdfjs.PDFPageProxy, view: pdfjs.PageViewport) {
  const { OPS } = pdfjs;
  const list = await page.getOperatorList();
  const segments: Segment[] = [];
  let state = { matrix: view.transform as Matrix, width: 1, fill: '#000000' as unknown };
  const stack: (typeof state)[] = [];
  const strokes = new Set<number>([OPS.stroke, OPS.closeStroke]);
  const fills = new Set<number>([OPS.fill, OPS.eoFill]);
  const both = new Set<number>([
    OPS.fillStroke,
    OPS.eoFillStroke,
    OPS.closeFillStroke,
    OPS.closeEOFillStroke,
  ]);

  list.fnArray.forEach((fn, index) => {
    const args = list.argsArray[index];
    if (fn === OPS.save) stack.push({ ...state });
    else if (fn === OPS.restore) state = stack.pop() ?? state;
    else if (fn === OPS.transform) {
      state = { ...state, matrix: multiply(state.matrix, args as Matrix) };
    } else if (fn === OPS.paintFormXObjectBegin) {
      stack.push({ ...state });
      if (args[0]) state = { ...state, matrix: multiply(state.matrix, args[0] as Matrix) };
    } else if (fn === OPS.paintFormXObjectEnd) state = stack.pop() ?? state;
    else if (fn === OPS.setLineWidth) state = { ...state, width: args[0] as number };
    else if (fn === OPS.setGState) {
      const width = (args[0] as [string, unknown][]).find(([key]) => key === 'LW')?.[1];
      if (typeof width === 'number') state = { ...state, width };
    } else if (fn === OPS.setFillRGBColor) state = { ...state, fill: args[0] };
    else if (fn === OPS.constructPath) {
      const paint = args[0] as number;
      const data = args[1]?.[0] as ArrayLike<number> | null;
      if (!data) return;
      const m = state.matrix;
      const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
      const stroked = strokes.has(paint) || both.has(paint);
      for (const path of subpaths(data, m)) {
        if (fills.has(paint) || both.has(paint)) {
          if (isWhite(state.fill)) continue;
          const bar = asStroke(path);
          if (bar) {
            segments.push(bar);
            continue;
          }
        } else if (!stroked) continue;
        const width = stroked ? Math.max(0.5, state.width * scale) : 0.5;
        for (let i = 1; i < path.length; i++) {
          segments.push({ a: path[i - 1] as Point, b: path[i] as Point, width });
        }
      }
    }
  });
  return segments;
}

async function readText(page: pdfjs.PDFPageProxy, view: pdfjs.PageViewport): Promise<TextItem[]> {
  const content = await page.getTextContent();
  return content.items.flatMap((item) => {
    if (!('str' in item) || !item.str.trim()) return [];
    const [a, b, , , e, f] = item.transform as Matrix;
    const size = Math.hypot(a, b) || 1;
    const [ux, uy] = [a / size, b / size];
    const x = e + (ux * item.width) / 2 - (uy * item.height) / 3;
    const y = f + (uy * item.width) / 2 + (ux * item.height) / 3;
    const [vx, vy] = view.convertToViewportPoint(x, y) as [number, number];
    return [{ text: item.str.trim(), at: { x: vx, y: vy }, confidence: 1 }];
  });
}

export async function readPdf(data: ArrayBuffer, pageNumber: number): Promise<PdfPage> {
  const task = pdfjs.getDocument({ data: new Uint8Array(data) });
  try {
    const document = await task.promise;
    const page = await document.getPage(Math.min(Math.max(1, pageNumber), document.numPages));
    const natural = page.getViewport({ scale: 1 });
    const view = page.getViewport({
      scale: Math.min(4, 2200 / Math.max(natural.width, natural.height)),
    });
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = Math.round(view.width);
    canvas.height = Math.round(view.height);
    await page.render({ canvas, viewport: view }).promise;
    const segments = await readVector(page, view);
    // A scan has at most a border or two of real lines.
    const vector = segments.length >= 12 ? { segments, texts: await readText(page, view) } : null;
    return { canvas, pages: document.numPages, vector };
  } catch (error) {
    const locked = error instanceof Error && error.name === 'PasswordException';
    throw new AppError(
      'invalid-data',
      locked
        ? 'This PDF is password-protected. Save an unprotected copy and try again.'
        : 'This PDF couldn’t be read. It may be damaged.',
      { cause: error },
    );
  } finally {
    void task.destroy();
  }
}
