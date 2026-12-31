/** A floor plan as a PNG or JPEG image. */
import { AppError } from '@/shared/errors/app-error';
import type { Floor } from '@/shared/models/types';
import type { Units } from '@/shared/units';
import { ink, planShapes, shapeBounds, type Shape } from './plan-drawing';

/** Length of the longer side of the image, in pixels. */
const LONG_SIDE = 3000;

export function paintShapes(
  context: CanvasRenderingContext2D,
  shapes: Shape[],
  pixelsPerMetre: number,
) {
  const s = pixelsPerMetre;
  context.lineJoin = 'round';
  for (const shape of shapes) {
    if (shape.kind === 'text') {
      context.fillStyle = shape.color;
      context.font = `${shape.bold ? 600 : 400} ${shape.size * s}px "DM Sans", sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(shape.text, shape.at.x * s, shape.at.y * s);
      continue;
    }
    context.beginPath();
    shape.points.forEach((p, i) =>
      i ? context.lineTo(p.x * s, p.y * s) : context.moveTo(p.x * s, p.y * s),
    );
    context.lineWidth = Math.max(1, 0.015 * s);
    context.setLineDash(shape.dashed ? [0.08 * s, 0.06 * s] : []);
    if (shape.kind === 'polygon') {
      context.closePath();
      if (shape.fill) {
        context.fillStyle = shape.fill;
        context.fill();
      }
    }
    if (shape.stroke) {
      context.strokeStyle = shape.stroke;
      context.stroke();
    }
  }
}

export async function planImage(
  floor: Floor,
  units: Units,
  type: 'image/png' | 'image/jpeg',
): Promise<Blob> {
  const shapes = planShapes(floor, units);
  const { min, max } = shapeBounds(shapes);
  const margin = 0.4;
  const [width, depth] = [max.x - min.x + margin * 2, max.y - min.y + margin * 2];
  const scale = LONG_SIDE / Math.max(width, depth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(depth * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new AppError('unknown', 'This browser can’t draw the image.');
  await document.fonts.ready;
  // JPEG has no transparency, so the paper is painted for both.
  context.fillStyle = ink.paper;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate((margin - min.x) * scale, (margin - min.y) * scale);
  paintShapes(context, shapes, scale);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
  if (!blob) throw new AppError('unknown', 'The image couldn’t be made.');
  return blob;
}
