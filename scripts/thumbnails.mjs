/**
 * Draws public/thumbs/<key>.webp for every library item from its real 3D object.
 * Needs the dev server: npm run dev, then node scripts/thumbnails.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const url = process.env.APP_URL ?? 'http://localhost:5190';
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
page.on('pageerror', (e) => problems.push(e.message));
await page.goto(url);
const made = await page.evaluate(async () => {
  const module = await import('/scripts/thumbnails.page.ts');
  return module.render();
});
mkdirSync('public/thumbs', { recursive: true });
for (const [key, data] of Object.entries(made)) {
  writeFileSync(`public/thumbs/${key}.webp`, Buffer.from(data.split(',')[1], 'base64'));
}
console.log(Object.keys(made).length, 'thumbnails');
if (problems.length) console.log(problems.slice(0, 10).join('\n'));
await browser.close();
