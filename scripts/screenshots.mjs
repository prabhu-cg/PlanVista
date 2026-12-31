/** Recaptures the website's editor screenshots. Needs `npm run dev` running. */
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const base = process.env.BASE_URL ?? 'http://localhost:5190';
await mkdir('public/screenshots', { recursive: true });
const browser = await chromium.launch();
for (const theme of ['light', 'dark']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
  await page.goto(`${base}/app/new`);
  await page.getByLabel('Project name').fill('Maple flat');
  await page.getByRole('radio', { name: '2BHK' }).check();
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByTestId('room').first().waitFor();
  // Let the "Created" notice clear.
  await page.getByText('Created “Maple flat”.').waitFor({ state: 'detached' });
  await page.screenshot({ path: `public/screenshots/editor-${theme}.png` });
  await page.close();
}
await browser.close();
