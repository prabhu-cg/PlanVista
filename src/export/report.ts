/** A PDF floor-plan report: a summary, each floor drawn to scale, and schedules. */
import { jsPDF } from 'jspdf';
import { findAsset } from '@/assets/catalogue';
import type { Floor, Project } from '@/shared/models/types';
import { formatArea, formatLength } from '@/shared/units';
import { findMaterial } from '@/three-d/catalogue';
import { ink, overallSize, planShapes, shapeBounds, type Shape } from './plan-drawing';

/** A4 landscape, in millimetres. */
const PAGE = { width: 297, height: 210, margin: 14 };
export const SCALES = [50, 75, 100, 150, 200, 300, 500, 1000];

/** The standard PDF fonts cover Latin text only; other letters are replaced rather than garbled. */
const latin = (text: string) =>
  text
    .replace(/[^\x20-\x7e\u00a0-\u00ff‘’“”–—…]/gu, '?')
    .replace(/″/g, '"')
    .replace(/′/g, "'");

/** The largest standard scale at which a drawing this size (metres) fits the page. */
export function scaleFor(width: number, depth: number): number {
  const room = { width: PAGE.width - PAGE.margin * 2, depth: PAGE.height - PAGE.margin * 2 - 16 };
  return (
    SCALES.find((s) => (width * 1000) / s <= room.width && (depth * 1000) / s <= room.depth) ??
    Math.ceil(Math.max((width * 1000) / room.width, (depth * 1000) / room.depth))
  );
}

function drawShapes(doc: jsPDF, shapes: Shape[], scale: number, offset: { x: number; y: number }) {
  const mm = 1000 / scale;
  const at = (p: { x: number; y: number }) => ({
    x: offset.x + p.x * mm,
    y: offset.y + p.y * mm,
  });
  doc.setLineWidth(0.18);
  for (const shape of shapes) {
    if (shape.kind === 'text') {
      const p = at(shape.at);
      doc.setTextColor(shape.color);
      doc.setFont('helvetica', shape.bold ? 'bold' : 'normal');
      // Letter height in millimetres to points, kept legible at small scales.
      doc.setFontSize(Math.max(5, shape.size * mm * 2.83));
      doc.text(latin(shape.text), p.x, p.y, { align: 'center', baseline: 'middle' });
      continue;
    }
    const [first, ...rest] = shape.points.map(at);
    if (!first) continue;
    let last = first;
    const steps = rest.map((p): [number, number] => {
      const step: [number, number] = [p.x - last.x, p.y - last.y];
      last = p;
      return step;
    });
    doc.setLineDashPattern(shape.dashed ? [0.8, 0.6] : [], 0);
    const fill = shape.kind === 'polygon' ? shape.fill : undefined;
    if (fill) doc.setFillColor(fill);
    if (shape.stroke) doc.setDrawColor(shape.stroke);
    const style = fill && shape.stroke ? 'FD' : fill ? 'F' : 'S';
    doc.lines(steps, first.x, first.y, [1, 1], style, shape.kind === 'polygon');
  }
}

function heading(doc: jsPDF, title: string, detail: string) {
  doc.setTextColor(ink.line);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(latin(title), PAGE.margin, PAGE.margin + 2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(latin(detail), PAGE.width - PAGE.margin, PAGE.margin + 2, { align: 'right' });
}

/** A table that starts new pages as it needs them. Returns where it ended. */
function table(
  doc: jsPDF,
  title: string,
  columns: [string, number][],
  rows: string[][],
  from: number,
): number {
  if (!rows.length) return from;
  let y = from;
  const bottom = PAGE.height - PAGE.margin;
  const line = (cells: string[], bold: boolean) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(9);
    let x = PAGE.margin;
    cells.forEach((cell, i) => {
      const width = columns[i]?.[1] ?? 30;
      const [shown = ''] = doc.splitTextToSize(latin(cell), width - 2) as string[];
      doc.text(shown, x, y);
      x += width;
    });
    y += 5.5;
  };
  const start = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(latin(title), PAGE.margin, y);
    y += 6.5;
    line(
      columns.map(([name]) => name),
      true,
    );
    doc.setDrawColor(ink.muted);
    doc.line(PAGE.margin, y - 4, PAGE.width - PAGE.margin, y - 4);
  };
  if (y + 20 > bottom) {
    doc.addPage();
    y = PAGE.margin + 4;
  }
  start();
  for (const row of rows) {
    if (y > bottom) {
      doc.addPage();
      y = PAGE.margin + 4;
      start();
    }
    line(row, false);
  }
  return y + 5;
}

export function floorReport(project: Project): jsPDF {
  const { units } = project;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const floors = [...project.floors].sort((a, b) => a.level - b.level);
  const size = (floor: Floor) => {
    const s = overallSize(floor);
    return s ? `${formatLength(s.width, units)} × ${formatLength(s.depth, units)}` : 'Empty';
  };
  const area = (floor: Floor) => floor.rooms.reduce((sum, r) => sum + r.area, 0);
  const date = new Date(project.updatedAt).toLocaleDateString('en-GB', { dateStyle: 'long' });

  heading(doc, project.name, `Floor-plan report · last changed ${date}`);
  table(
    doc,
    'Summary',
    [
      ['Floor', 60],
      ['Overall size', 70],
      ['Room area', 45],
      ['Rooms', 25],
      ['Furniture', 25],
    ],
    [
      ...floors.map((f) => [
        f.name,
        size(f),
        formatArea(area(f), units),
        String(f.rooms.length),
        String(f.furniture.length),
      ]),
      [
        'Total',
        '',
        formatArea(
          floors.reduce((sum, f) => sum + area(f), 0),
          units,
        ),
        '',
        '',
      ],
    ],
    PAGE.margin + 16,
  );

  for (const floor of floors) {
    if (!floor.walls.length && !floor.furniture.length) continue;
    const shapes = planShapes(floor, units);
    const { min, max } = shapeBounds(shapes);
    const [width, depth] = [max.x - min.x, max.y - min.y];
    const scale = scaleFor(width, depth);
    doc.addPage();
    heading(doc, floor.name, `Scale 1:${scale} when printed on A4 at 100%`);
    drawShapes(doc, shapes, scale, {
      x: (PAGE.width - (width * 1000) / scale) / 2 - (min.x * 1000) / scale,
      y: (PAGE.height + 10 - (depth * 1000) / scale) / 2 - (min.y * 1000) / scale,
    });
    doc.setLineDashPattern([], 0);
  }

  doc.addPage();
  doc.setTextColor(ink.line);
  const named = (id: string | undefined) => (id ? findMaterial(project, id).name : 'Default');
  const roomOf = (floor: Floor, id: string | undefined) =>
    floor.rooms.find((r) => r.id === id)?.name ?? '';
  let y = table(
    doc,
    'Rooms',
    [
      ['Floor', 35],
      ['Room', 55],
      ['Area', 30],
      ['Ceiling', 22],
      ['Floor finish', 55],
      ['Wall finish', 55],
    ],
    floors.flatMap((f) =>
      f.rooms.map((r) => [
        f.name,
        r.name,
        formatArea(r.area, units),
        formatLength(r.ceilingHeight ?? f.ceilingHeight, units),
        named(r.floorMaterialId),
        named(r.wallMaterialId),
      ]),
    ),
    PAGE.margin + 4,
  );
  y = table(
    doc,
    'Doors and windows',
    [
      ['Floor', 45],
      ['Type', 60],
      ['Width', 30],
      ['Height', 30],
      ['Sill', 30],
    ],
    floors.flatMap((f) =>
      f.openings.map((o) => [
        f.name,
        `${o.style} ${o.kind}`,
        formatLength(o.width, units),
        formatLength(o.height, units),
        o.kind === 'window' ? formatLength(o.sillHeight, units) : '',
      ]),
    ),
    y,
  );
  table(
    doc,
    'Furniture',
    [
      ['Floor', 40],
      ['Item', 60],
      ['Room', 55],
      ['Width × depth × height', 75],
    ],
    floors.flatMap((f) =>
      f.furniture.map((i) => [
        f.name,
        findAsset(i.catalogueKey)?.name ?? i.name,
        roomOf(f, i.roomId),
        [i.size.width, i.size.depth, i.size.height].map((n) => formatLength(n, units)).join(' × '),
      ]),
    ),
    y,
  );
  return doc;
}
