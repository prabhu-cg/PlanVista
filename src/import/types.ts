import type { Point } from '@/shared/models/types';

/** A straight stroke. `width` is its thickness, in the same units as its ends. */
export interface Segment {
  a: Point;
  b: Point;
  width: number;
}

export interface TextItem {
  text: string;
  /** Centre of the text. */
  at: Point;
  /** 0 to 1: how sure the reader is. Text taken from a PDF is certain. */
  confidence: number;
}

/** What a recogniser saw. Interpretation turns it into walls and openings. */
export interface Evidence {
  segments: Segment[];
  texts: TextItem[];
  /** Whether anything is drawn within `tolerance` of a point. */
  isInk: (p: Point, tolerance: number) => boolean;
}

export interface DetectedWall {
  start: Point;
  end: Point;
  thickness: number;
  confidence: number;
  reason: string;
}

export interface DetectedOpening {
  /** Index into the detected walls. */
  wall: number;
  kind: 'door' | 'window';
  /** The two jambs. */
  from: Point;
  to: Point;
  style: 'single' | 'double';
  /** For doors: which jamb the leaf hangs from, and which side of the wall it opens to. */
  hinge: 'start' | 'end';
  swing: 'inward' | 'outward';
  confidence: number;
  reason: string;
}

export interface Interpretation {
  walls: DetectedWall[];
  openings: DetectedOpening[];
  dimensions: { start: Point; end: Point; read: number; confidence: number }[];
  labels: TextItem[];
}
