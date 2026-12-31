/** Reads lettering with Tesseract, using files this app serves itself. */
import { createWorker, PSM } from 'tesseract.js';
import type { Mask } from './bars';
import type { TextItem } from './types';

const base = `${import.meta.env.BASE_URL}vendor/tesseract`;

/** `lettering` is the drawing with walls and long lines already removed. */
export async function readLettering(lettering: Mask): Promise<TextItem[]> {
  const canvas = document.createElement('canvas');
  canvas.width = lettering.width;
  canvas.height = lettering.height;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  const image = context.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < lettering.data.length; i++) {
    const shade = lettering.data[i] ? 0 : 255;
    image.data.set([shade, shade, shade, 255], i * 4);
  }
  context.putImageData(image, 0, 0);
  // Small lettering loses its decimal points; reading it enlarged keeps them.
  const zoom = Math.max(canvas.width, canvas.height) <= 2000 ? 2 : 1;
  const enlarged = document.createElement('canvas');
  enlarged.width = canvas.width * zoom;
  enlarged.height = canvas.height * zoom;
  enlarged.getContext('2d')?.drawImage(canvas, 0, 0, enlarged.width, enlarged.height);

  const worker = await createWorker('eng', 1, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: base,
    workerBlobURL: false,
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const { data } = await worker.recognize(enlarged, {}, { blocks: true });
    return (data.blocks ?? []).flatMap((block) =>
      block.paragraphs.flatMap((paragraph) =>
        paragraph.lines.map((line) => ({
          text: line.text.trim(),
          at: {
            x: (line.bbox.x0 + line.bbox.x1) / 2 / zoom,
            y: (line.bbox.y0 + line.bbox.y1) / 2 / zoom,
          },
          confidence: line.confidence / 100,
        })),
      ),
    );
  } finally {
    await worker.terminate();
  }
}
