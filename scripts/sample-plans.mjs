/**
 * Draws the plans the import tests use, from known measurements:
 * a flat 8 m × 6 m between wall centres with 3 rooms, 3 doors, 3 windows and one dimension.
 */
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const SCALE = 100; // pixels per metre
const MARGIN = 1.2;
const px = (m) => (m + MARGIN) * SCALE;
const [W, H] = [8, 6];

// [x1, y1, x2, y2, thickness, openings: [from, to, kind, hingeAtStart, side]]
const walls = [
  [
    0,
    0,
    W,
    0,
    0.2,
    [
      [1.5, 3.3, 'window'],
      [5.8, 7.2, 'window'],
    ],
  ],
  [W, 0, W, H, 0.2, []],
  [0, H, W, H, 0.2, [[1.0, 2.8, 'window']]],
  [0, 0, 0, H, 0.2, [[4.2, 5.1, 'door', true, -1]]],
  [
    5,
    0,
    5,
    H,
    0.12,
    [
      [1.0, 1.9, 'door', true, -1],
      [4.3, 5.1, 'door', false, -1],
    ],
  ],
  [5, 3.5, W, 3.5, 0.12, []],
];

function draw(style) {
  const out = [];
  const line = (x1, y1, x2, y2, width = 1.5) =>
    out.push(
      `<line x1="${px(x1)}" y1="${px(y1)}" x2="${px(x2)}" y2="${px(y2)}" stroke="#111" stroke-width="${width}"/>`,
    );
  for (const [x1, y1, x2, y2, t, openings] of walls) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
    const at = (d, side = 0) => [x1 + ux * d - uy * side, y1 + uy * d + ux * side];
    const solidRuns = [];
    let cursor = -t / 2;
    for (const [from, to] of openings) {
      solidRuns.push([cursor, from]);
      cursor = to;
    }
    solidRuns.push([cursor, length + t / 2]);
    for (const [from, to] of solidRuns) {
      if (style === 'solid') {
        const [ax, ay] = at(from);
        const [bx, by] = at(to);
        out.push(
          `<line x1="${px(ax)}" y1="${px(ay)}" x2="${px(bx)}" y2="${px(by)}" stroke="#111" stroke-width="${t * SCALE}" stroke-linecap="butt"/>`,
        );
      } else {
        for (const side of [-t / 2, t / 2]) line(...at(from, side), ...at(to, side), 2);
        line(...at(from, -t / 2), ...at(from, t / 2), 2);
        line(...at(to, -t / 2), ...at(to, t / 2), 2);
      }
    }
    for (const [from, to, kind, hingeAtStart, side] of openings) {
      if (kind === 'window') {
        for (const s of [-t / 2, 0, t / 2]) line(...at(from, s), ...at(to, s));
      } else {
        const width = to - from;
        const hinge = hingeAtStart ? from : to;
        const latch = hingeAtStart ? to : from;
        const [hx, hy] = at(hinge);
        const [lx, ly] = at(latch);
        const [ox, oy] = at(hinge, side * width);
        line(hx, hy, ox, oy, 2);
        const cross = (lx - hx) * (oy - hy) - (ly - hy) * (ox - hx);
        out.push(
          `<path d="M${px(lx)} ${px(ly)}A${width * SCALE} ${width * SCALE} 0 0 ${cross > 0 ? 1 : 0} ${px(ox)} ${px(oy)}" fill="none" stroke="#111" stroke-width="1.5"/>`,
        );
      }
    }
  }
  line(0, -0.7, W, -0.7, 1);
  for (const x of [0, W]) line(x, -0.85, x, -0.55, 1);
  const text = (x, y, value, size = 26) =>
    out.push(
      `<text x="${px(x)}" y="${px(y)}" font-family="Arial, sans-serif" font-size="${size}" text-anchor="middle" fill="#111">${value}</text>`,
    );
  text(4, -0.82, '8.00 m', 24);
  text(2.5, 3, 'LIVING');
  text(6.5, 1.8, 'BEDROOM');
  text(6.5, 4.8, 'KITCHEN');
  const [width, height] = [(W + MARGIN * 2) * SCALE, (H + MARGIN * 2) * SCALE];
  return {
    width,
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>${out.join('')}</svg>`,
  };
}

const dir = 'e2e/fixtures';
await mkdir(dir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
const show = async ({ width, height }, body) => {
  await page.setViewportSize({ width, height });
  await page.setContent(
    `<style>@page{size:${width}px ${height}px;margin:0}body{margin:0}svg,img{display:block}</style>${body}`,
  );
};
const pdf = async (name, { width, height }) =>
  page.pdf({
    path: `${dir}/${name}`,
    width: `${width}px`,
    height: `${height}px`,
    printBackground: true,
    pageRanges: '1',
  });

const solid = draw('solid');
await show(solid, solid.svg);
const png = await page.screenshot({ path: `${dir}/plan.png` });
await page.screenshot({ path: `${dir}/plan.jpg`, type: 'jpeg', quality: 80 });
await pdf('plan-vector.pdf', solid);
await show(
  solid,
  `<img src="data:image/png;base64,${png.toString('base64')}" width="${solid.width}" height="${solid.height}">`,
);
await pdf('plan-scanned.pdf', solid);

const double = draw('double');
await show(double, double.svg);
await page.screenshot({ path: `${dir}/plan-double.png` });

// A picture with no plan in it.
await show(
  solid,
  `<svg xmlns="http://www.w3.org/2000/svg" width="${solid.width}" height="${solid.height}"><rect width="100%" height="100%" fill="#fff"/><circle cx="520" cy="420" r="200" fill="none" stroke="#111" stroke-width="3"/></svg>`,
);
await page.screenshot({ path: `${dir}/not-a-plan.png` });
await writeFile(`${dir}/README.md`, 'Made by `node scripts/sample-plans.mjs`. 100 px = 1 m.\n');
await browser.close();
