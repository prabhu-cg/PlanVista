/** Rotation, cropping and scale. All positions before calibration are in image pixels. */
import type { Point } from '@/shared/models/types';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Framing {
  /** Degrees clockwise. */
  rotation: number;
  /** Fraction of the rotated image trimmed from each side. */
  trim: { left: number; top: number; right: number; bottom: number };
}

export const noFraming: Framing = { rotation: 0, trim: { left: 0, top: 0, right: 0, bottom: 0 } };

/** The box that holds the whole image once rotated. */
export function rotatedSize(width: number, height: number, degrees: number) {
  const r = (degrees * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(r)), Math.abs(Math.sin(r))];
  return {
    width: Math.round(width * c + height * s),
    height: Math.round(width * s + height * c),
  };
}

export function cropRect(width: number, height: number, { rotation, trim }: Framing): Rect {
  const size = rotatedSize(width, height, rotation);
  const x = Math.round(size.width * trim.left);
  const y = Math.round(size.height * trim.top);
  return {
    x,
    y,
    width: Math.max(1, Math.round(size.width * (1 - trim.right)) - x),
    height: Math.max(1, Math.round(size.height * (1 - trim.bottom)) - y),
  };
}

/** Where a pixel of the source image lands after framing. */
export function framePoint(p: Point, width: number, height: number, framing: Framing): Point {
  const r = (framing.rotation * Math.PI) / 180;
  const size = rotatedSize(width, height, framing.rotation);
  const crop = cropRect(width, height, framing);
  const [dx, dy] = [p.x - width / 2, p.y - height / 2];
  return {
    x: dx * Math.cos(r) - dy * Math.sin(r) + size.width / 2 - crop.x,
    y: dx * Math.sin(r) + dy * Math.cos(r) + size.height / 2 - crop.y,
  };
}

export type Calibration = { metresPerPixel: number } | { problem: string };

/** Works out the scale from a known distance, refusing values that can't be right. */
export function calibrate(
  a: Point,
  b: Point,
  metres: number | null,
  image: { width: number; height: number },
): Calibration {
  const pixels = Math.hypot(b.x - a.x, b.y - a.y);
  if (pixels < 40)
    return { problem: 'Put the two points further apart, across a longer distance.' };
  if (metres === null || metres <= 0)
    return { problem: 'Enter the real distance between the points.' };
  const metresPerPixel = metres / pixels;
  const longest = Math.max(image.width, image.height) * metresPerPixel;
  if (longest < 2) return { problem: 'That would make the whole drawing under 2 m across.' };
  if (longest > 200) return { problem: 'That would make the whole drawing over 200 m across.' };
  if (metresPerPixel > 0.05) {
    return { problem: 'The image is too small to read at this scale. Use a larger one.' };
  }
  return { metresPerPixel };
}
