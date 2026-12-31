/** Renders the raster brand assets from the logo geometry. Run after changing the logo. */
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';

const artwork = await readFile('src/design-system/planvista-logo.svg', 'utf8');
const shapes = artwork.replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '');

/** The mark, in its own colours, placed at `width` with its 199:128 proportions kept. */
const mark = (x, y, width) =>
  `<svg x="${x}" y="${y}" width="${width}" height="${(width * 128) / 199}" viewBox="0 0 199 128" fill="none">${shapes}</svg>`;

// A white tile keeps the charcoal mark visible on dark browser tabs and home screens.
const icon = (radius) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="${radius}" fill="#ffffff"/>${mark(3, 10.5, 42)}</svg>`;

await writeFile('public/favicon.svg', `${icon(10)}\n`);

const font = async (path) => (await readFile(path)).toString('base64');
const newsreader = await font(
  'node_modules/@fontsource/newsreader/files/newsreader-latin-500-normal.woff2',
);

const browser = await chromium.launch();
const page = await browser.newPage();
const shoot = async (html, width, height, path) => {
  await page.setViewportSize({ width, height });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path, omitBackground: true });
};
// Sizes only the outer element; the nested mark keeps its own dimensions.
const sized = (svg, size) => svg.replace('<svg ', `<svg width="${size}" height="${size}" `);

// Platforms round the corners of these themselves, so they are square.
for (const [size, name] of [
  [180, 'apple-touch-icon'],
  [192, 'icon-192'],
  [512, 'icon-512'],
]) {
  await shoot(sized(icon(0), size), size, size, `public/${name}.png`);
}
await shoot(
  `<style>@font-face{font-family:N;src:url(data:font/woff2;base64,${newsreader})}
   main{box-sizing:border-box;width:1200px;height:630px;background:#fcfaf3;padding:96px;font-family:N;color:#353335}
   div>svg{flex:none}div{display:flex;align-items:center;gap:24px;font-size:56px}p{font-size:92px;line-height:1.05;margin:80px 0 0}em{color:#826400;font-style:normal;display:block}</style>
   <main><div>${mark(0, 0, 150)}PlanVista</div>
   <p>Your floor plan.<em>Brought to life.</em></p></main>`,
  1200,
  630,
  'public/og.png',
);
await browser.close();
