/** Gathers evidence from a framed drawing, from its vectors if it has them, else its pixels. */
import { projectOnSegment } from '@/geometry/vector';
import { AppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import type { Point } from '@/shared/models/types';
import type { Mask } from './bars';
import type { Drawing } from './ingest';
import { readLettering } from './ocr';
import { cropRect, framePoint, rotatedSize, type Framing } from './prepare';
import type { Processed } from './preprocess';
import type { Evidence, Segment } from './types';

/** The drawing as the person framed it. */
export function frameCanvas(source: HTMLCanvasElement, framing: Framing): HTMLCanvasElement {
  const size = rotatedSize(source.width, source.height, framing.rotation);
  const crop = cropRect(source.width, source.height, framing);
  const canvas = document.createElement('canvas');
  canvas.width = crop.width;
  canvas.height = crop.height;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(size.width / 2 - crop.x, size.height / 2 - crop.y);
  context.rotate((framing.rotation * Math.PI) / 180);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

function process(canvas: HTMLCanvasElement, metresPerPixel: number): Promise<Processed> {
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Processed>((resolve, reject) => {
    const fail = (cause: unknown) =>
      reject(
        new AppError('unknown', 'The image couldn’t be processed in this browser.', { cause }),
      );
    worker.onerror = fail;
    worker.onmessage = ({ data: reply }: MessageEvent<{ result?: Processed; error?: string }>) =>
      reply.result ? resolve(reply.result) : fail(reply.error);
    worker.postMessage({ image: { data, width, height }, metresPerPixel });
  }).finally(() => worker.terminate());
}

const inMask = (mask: Mask, metresPerPixel: number) => (p: Point, tolerance: number) => {
  const reach = Math.ceil(tolerance / metresPerPixel);
  const [cx, cy] = [Math.round(p.x / metresPerPixel), Math.round(p.y / metresPerPixel)];
  for (let y = Math.max(0, cy - reach); y <= Math.min(mask.height - 1, cy + reach); y++) {
    for (let x = Math.max(0, cx - reach); x <= Math.min(mask.width - 1, cx + reach); x++) {
      if (mask.data[y * mask.width + x]) return true;
    }
  }
  return false;
};

const toMetres = (p: Point, k: number) => ({ x: p.x * k, y: p.y * k });
const scaled = (list: Segment[], k: number) =>
  list.map((s) => ({ a: toMetres(s.a, k), b: toMetres(s.b, k), width: s.width * k }));

export interface Recognised {
  evidence: Evidence;
  method: 'vector' | 'image';
  warnings: string[];
}

export async function recognise(
  drawing: Drawing,
  framing: Framing,
  metresPerPixel: number,
  onProgress: (message: string) => void,
): Promise<Recognised> {
  const { canvas, vector } = drawing;

  if (vector) {
    onProgress('Reading the lines in the PDF…');
    const framed = (p: Point) =>
      toMetres(framePoint(p, canvas.width, canvas.height, framing), metresPerPixel);
    const crop = cropRect(canvas.width, canvas.height, framing);
    const inside = (p: Point) =>
      p.x >= 0 &&
      p.y >= 0 &&
      p.x <= crop.width * metresPerPixel &&
      p.y <= crop.height * metresPerPixel;
    const segments = vector.segments
      .map((s) => ({ a: framed(s.a), b: framed(s.b), width: s.width * metresPerPixel }))
      .filter((s) => inside(s.a) && inside(s.b));
    return {
      method: 'vector',
      warnings: [],
      evidence: {
        segments,
        texts: vector.texts.map((t) => ({ ...t, at: framed(t.at) })).filter((t) => inside(t.at)),
        isInk: (p, tolerance) =>
          segments.some((s) => projectOnSegment(p, s.a, s.b).distance <= tolerance + s.width / 2),
      },
    };
  }

  onProgress('Cleaning up the image and finding lines…');
  const processed = await process(frameCanvas(canvas, framing), metresPerPixel);
  onProgress('Reading labels…');
  const warnings: string[] = [];
  let texts: Evidence['texts'] = [];
  try {
    texts = (await readLettering(processed.lettering)).map((t) => ({
      ...t,
      at: toMetres(t.at, metresPerPixel),
    }));
  } catch (error) {
    reportError(error, 'Read labels');
    warnings.push('Labels couldn’t be read, so rooms are unnamed.');
  }
  return {
    method: 'image',
    warnings,
    evidence: {
      segments: scaled(processed.segments, metresPerPixel),
      texts,
      isInk: inMask(processed.ink, metresPerPixel),
    },
  };
}
