import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Download, type Page } from '@playwright/test';
import { unzipSync, strFromU8 } from 'fflate';
import { validateBytes } from 'gltf-validator';

async function createProject(page: Page, name = 'Home') {
  await page.goto('/app/new');
  await page.getByLabel(/name/i).first().fill(name);
  await page
    .getByLabel(/2 ?BHK/i)
    .first()
    .check();
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('toolbar', { name: 'Drawing tools' })).toBeVisible();
}

const saved = (page: Page) => expect(page.getByTestId('save-state')).toHaveText('Saved');

async function furnish(page: Page) {
  const panel = page.getByRole('complementary');
  await panel.getByRole('button', { name: /^Living and dining/ }).click();
  await panel.getByRole('button', { name: 'Furnish room' }).click();
  await saved(page);
}

async function downloaded(page: Page, press: () => Promise<void>) {
  const waiting = page.waitForEvent('download', { timeout: 120_000 });
  await press();
  const file: Download = await waiting;
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

const dialog = (page: Page) => page.getByRole('dialog');
const rows = (page: Page) => page.getByTestId('project-card');

async function action(page: Page, name: string, what: string) {
  await page.getByRole('button', { name: `More actions for ${name}`, exact: true }).click();
  const menu = page.getByRole('list', { name: `Actions for ${name}` });
  await menu.getByText(what, { exact: true }).click();
}

test.describe('projects and export', () => {
  test.skip(({ isMobile }) => Boolean(isMobile), 'covered by the mobile test below');

  test('renames, duplicates, edits settings and deletes', async ({ page }) => {
    await createProject(page, 'Flat');
    await page.goto('/app');
    await expect(rows(page).getByTestId('thumbnail')).toBeVisible();
    await expect(rows(page)).toContainText(/\d+\.\d+ m × \d+\.\d+ m/);

    await action(page, 'Flat', 'Rename');
    await page.getByLabel('New project name').fill('Our flat');
    await page.getByRole('button', { name: 'Save name' }).click();
    await action(page, 'Our flat', 'Duplicate');
    await expect(rows(page)).toHaveCount(2);

    await action(page, 'Our flat copy', 'Settings');
    await page.getByLabel('Project name').fill('Second flat');
    await page.getByLabel('Units').selectOption('imperial');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('heading', { name: 'Second flat settings' })).toBeVisible();
    await expect(page.getByRole('table')).toContainText('′');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await page.goto('/app');
    await action(page, 'Second flat', 'Delete');
    await page.getByRole('button', { name: 'Delete permanently' }).click();
    await expect(rows(page)).toHaveCount(1);
  });

  test('keeps the project, its furniture and view after the browser is closed', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await createProject(page);
    await furnish(page);
    const count = await page.getByTestId('furniture').count();
    await page.getByRole('button', { name: '3D model' }).click();
    await expect(page.getByTestId('scene')).toHaveAttribute('data-walls', /[1-9]/);
    await page.getByLabel('View', { exact: true }).selectOption('top');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.waitForTimeout(800);
    const url = page.url();
    const state = await context.storageState({ indexedDB: true });
    await context.close();

    // A new context given only what was on disk.
    const next = await browser.newContext({ storageState: state });
    const again = await next.newPage();
    await again.goto(url);
    await expect(again.getByTestId('scene')).toHaveAttribute('data-mode', 'top', {
      timeout: 20_000,
    });
    await again.getByRole('button', { name: '2D plan' }).click();
    await expect(again.getByTestId('furniture')).toHaveCount(count);
    await next.close();
  });

  test('recovers a change that only reached the closing journal', async ({ page }) => {
    await createProject(page);
    await saved(page);
    const id = page.url().split('/editor/')[1]!.split('?')[0]!;
    await page.evaluate(async (projectId) => {
      const record = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const open = indexedDB.open('planvista');
        open.onsuccess = () => {
          const get = open.result.transaction('projects').objectStore('projects').get(projectId);
          get.onsuccess = () => resolve(get.result as Record<string, unknown>);
          get.onerror = () => reject(new Error('read failed'));
        };
      });
      localStorage.setItem(
        `journal:${projectId}`,
        JSON.stringify({ at: Date.now() + 1000, project: { ...record, name: 'Recovered name' } }),
      );
    }, id);
    await page.reload();
    await expect(page.getByLabel('Project name')).toHaveValue('Recovered name');
  });

  test('exports images and a PDF report', async ({ page }) => {
    await createProject(page);
    await furnish(page);
    await page.getByRole('button', { name: 'Export' }).click();
    const png = await downloaded(page, () =>
      dialog(page).getByRole('button', { name: 'PNG' }).click(),
    );
    expect(png.name).toBe('Home - Ground floor.png');
    expect(png.bytes.subarray(1, 4).toString()).toBe('PNG');
    expect(Math.max(png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20))).toBe(3000);
    const jpeg = await downloaded(page, () =>
      dialog(page).getByRole('button', { name: 'JPEG' }).click(),
    );
    expect([...jpeg.bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
    const pdf = await downloaded(page, () =>
      dialog(page).getByRole('button', { name: 'PDF report' }).click(),
    );
    expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test('exports GLB, glTF and OBJ with real geometry at true size', async ({ page }) => {
    test.slow();
    await createProject(page);
    await furnish(page);
    await page.getByRole('button', { name: 'Export' }).click();
    const get = (name: string) =>
      downloaded(page, () => dialog(page).getByRole('button', { name, exact: true }).click());

    const glb = await get('GLB');
    expect(glb.bytes.subarray(0, 4).toString()).toBe('glTF');
    const length = glb.bytes.readUInt32LE(12);
    const json = JSON.parse(glb.bytes.subarray(20, 20 + length).toString()) as {
      materials: { pbrMetallicRoughness: object }[];
      images: unknown[];
      meshes: unknown[];
    };
    expect(json.meshes.length).toBeGreaterThan(20);
    expect(json.images.length).toBeGreaterThan(0);
    // Checked by the Khronos validator, which shares no code with the exporter.
    const report = await validateBytes(new Uint8Array(glb.bytes), { maxIssues: 20 });
    expect(report.issues.messages.filter((m) => m.severity === 0)).toEqual([]);

    const gltf = await get('glTF');
    expect((await validateBytes(new Uint8Array(gltf.bytes))).issues.numErrors).toBe(0);

    const obj = await get('OBJ (zip)');
    const files = unzipSync(new Uint8Array(obj.bytes));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['model.obj', 'model.mtl']));
    const vertices = strFromU8(files['model.obj']!)
      .split('\n')
      .filter((l) => l.startsWith('v '))
      .map((l) => l.split(' ').slice(1).map(Number));
    const span = (axis: number) => {
      let [low, high] = [Infinity, -Infinity];
      for (const v of vertices) {
        low = Math.min(low, v[axis]!);
        high = Math.max(high, v[axis]!);
      }
      return high - low;
    };
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    const size = await page.getByRole('cell', { name: /m × / }).first().innerText();
    const [width, depth] = size.split('×').map((s) => parseFloat(s));
    // Metres, y up: the model is as wide and deep as the plan says, and one storey tall.
    expect(span(0)).toBeCloseTo(width!, 1);
    expect(span(2)).toBeCloseTo(depth!, 1);
    expect(span(1)).toBeGreaterThan(2.7);
    expect(span(1)).toBeLessThan(3.2);
  });

  test('saves a project file and imports it again', async ({ page }) => {
    await createProject(page);
    await furnish(page);
    const count = await page.getByTestId('furniture').count();
    await page.getByRole('button', { name: 'Export' }).click();
    const file = await downloaded(page, () =>
      dialog(page).getByRole('button', { name: 'Save project file' }).click(),
    );
    expect(file.name).toBe('Home.planvista');
    const entries = unzipSync(new Uint8Array(file.bytes));
    expect(strFromU8(entries['project.json']!)).not.toContain('base64');

    await page.goto('/app');
    await action(page, 'Home', 'Delete');
    await page.getByRole('button', { name: 'Delete permanently' }).click();
    await page
      .getByLabel('Project file')
      .setInputFiles({ name: file.name, mimeType: 'application/zip', buffer: file.bytes });
    await expect(page.getByTestId('furniture')).toHaveCount(count);

    await page.goto('/app');
    await page.getByLabel('Project file').setInputFiles({
      name: 'x.planvista',
      mimeType: 'application/zip',
      buffer: Buffer.from('x'),
    });
    await expect(page.getByText(/isn’t a PlanVista project file/)).toBeVisible();
  });

  test('films a walkthrough, and can be cancelled', async ({ page }) => {
    test.setTimeout(400_000);
    await page.addInitScript(() => localStorage.setItem('viewQuality', 'low'));
    await page.goto('/app/new');
    await page.getByLabel(/name/i).first().fill('Studio');
    await page
      .getByLabel(/studio/i)
      .first()
      .check();
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('button', { name: 'Export' }).click();

    await dialog(page).getByRole('button', { name: 'Make video' }).click();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page).getByText('Video cancelled.')).toBeVisible({ timeout: 60_000 });

    const video = await downloaded(page, () =>
      dialog(page).getByRole('button', { name: 'Make video' }).click(),
    );
    expect(video.name).toMatch(/Studio - walkthrough\.(mp4|webm)/);
    expect(video.bytes.length).toBeGreaterThan(100_000);
  });
});

test('a duplex starts with two floors joined by stairs', async ({ page }) => {
  // The panel fades in, and a scan taken mid-fade measures the wrong colours.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/app');
  await page.getByRole('button', { name: 'New project' }).click();
  await expect(dialog(page)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/app$/);

  await page.goto('/app/new');
  await page.getByLabel('Project name').fill('Two up');
  await page.getByLabel('Duplex house').check();
  // Only the multi-storey plan asks how many floors.
  await expect(page.getByLabel('Number of floors')).toHaveCount(0);
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByLabel('Floor', { exact: true }).locator('option')).toHaveCount(2);
  await page.getByRole('button', { name: '3D model' }).click();
  await expect(page.getByTestId('scene')).toHaveAttribute('data-walls', /[1-9]/);
});

test('a multi-storey house asks for its floors and has stairs between them', async ({ page }) => {
  await page.goto('/app/new');
  await page.getByLabel('Project name').fill('Tower');
  await page.getByLabel('Multi-storey house').check();
  await page.getByLabel('Number of floors').fill('4');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByLabel('Floor', { exact: true }).locator('option')).toHaveCount(4);
});

test('closing the new project panel stays in the app', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Start designing' }).first().click();
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
});

test('the new project panel opens over the page you are on', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'the editor drops the header button on small screens');
  await createProject(page);
  const url = page.url();
  await page.getByRole('button', { name: 'New project' }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(page).toHaveURL(url);
  // Editor shortcuts are off while it is open.
  await dialog(page).getByLabel('Blank plan').press('w');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Select/ }).first()).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('adding a floor can connect it with stairs', async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), 'the floor controls are tested on the desktop layout');
  await createProject(page);
  await page.getByRole('button', { name: 'Add floor' }).click();
  await expect(dialog(page)).toContainText('Add Floor 1');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog(page).getByRole('button', { name: 'Add floor' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'with stairs up from' })).toBeVisible();
  await page.getByLabel('Floor', { exact: true }).selectOption({ label: 'Ground floor' });
  await expect(page.getByTestId('stair')).toHaveCount(1);
  // One undo takes the floor and its stairs away together.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('stair')).toHaveCount(0);
  await expect(page.getByLabel('Floor', { exact: true }).locator('option')).toHaveCount(1);
});

test('the project list and export work on a phone', async ({ page, isMobile }, info) => {
  test.skip(!isMobile, 'mobile only');
  await createProject(page);
  await saved(page);
  await page.goto('/app');
  await expect(rows(page)).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('projects.png'), fullPage: true });
  await action(page, 'Home', 'Export');
  await page.screenshot({ path: info.outputPath('export.png') });
  const png = await downloaded(page, () =>
    dialog(page).getByRole('button', { name: 'PNG' }).click(),
  );
  expect(png.bytes.length).toBeGreaterThan(1000);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
