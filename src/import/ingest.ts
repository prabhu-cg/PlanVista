/** Accepts a file and turns it into a `Drawing`. New formats are new entries in `importers`. */
import { AppError } from '@/shared/errors/app-error';
import type { Segment, TextItem } from './types';

export interface Drawing {
  name: string;
  format: 'PNG' | 'JPEG' | 'PDF';
  canvas: HTMLCanvasElement;
  page: number;
  pages: number;
  /** Lines and lettering read straight from the file; null when only the picture exists. */
  vector: { segments: Segment[]; texts: TextItem[] } | null;
}

export const MAX_BYTES = 25 * 1024 * 1024;
const MAX_SIDE = 3000;

interface Importer {
  format: Drawing['format'];
  accept: string;
  matches: (head: Uint8Array) => boolean;
  load: (
    file: File,
    page: number,
  ) => Promise<Pick<Drawing, 'canvas' | 'page' | 'pages' | 'vector'>>;
}

const startsWith = (bytes: number[]) => (head: Uint8Array) => bytes.every((b, i) => head[i] === b);

async function loadImage(file: File) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (error) {
    throw new AppError('invalid-data', 'This image couldn’t be read. It may be damaged.', {
      cause: error,
    });
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  // Transparent areas are paper, not ink.
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { canvas, page: 1, pages: 1, vector: null };
}

export const importers: Importer[] = [
  {
    format: 'PNG',
    accept: '.png,image/png',
    matches: startsWith([0x89, 0x50, 0x4e, 0x47]),
    load: loadImage,
  },
  {
    format: 'JPEG',
    accept: '.jpg,.jpeg,image/jpeg',
    matches: startsWith([0xff, 0xd8, 0xff]),
    load: loadImage,
  },
  {
    format: 'PDF',
    accept: '.pdf,application/pdf',
    matches: startsWith([0x25, 0x50, 0x44, 0x46]),
    load: async (file, page) => {
      // PDF.js is large, so it is only fetched when a PDF is chosen.
      const { readPdf } = await import('./pdf');
      const result = await readPdf(await file.arrayBuffer(), page);
      return { canvas: result.canvas, page, pages: result.pages, vector: result.vector };
    },
  },
];

export const accepted = importers.map((i) => i.accept).join(',');

export async function ingest(file: File, page = 1): Promise<Drawing> {
  if (file.size > MAX_BYTES) {
    throw new AppError('validation', 'That file is over 25 MB. Export a smaller copy.');
  }
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const importer = importers.find((i) => i.matches(head));
  if (!importer) {
    const later = /\.(svg|dxf|dwg)$/i.test(file.name);
    throw new AppError(
      'validation',
      later
        ? 'SVG, DXF and DWG files aren’t supported yet. Export the drawing as a PDF.'
        : 'Choose a PNG, JPG or PDF file.',
    );
  }
  return { name: file.name, format: importer.format, ...(await importer.load(file, page)) };
}
