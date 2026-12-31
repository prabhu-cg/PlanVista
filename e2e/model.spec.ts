import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function openModel(page: Page, template: RegExp = /2 ?BHK|2 bedroom/i) {
  await page.goto('/app/new');
  await page.getByLabel(/name/i).first().fill('Model');
  await page.getByLabel(template).first().check();
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('button', { name: '3D model' }).click();
  const scene = page.getByTestId('scene');
  await expect(scene).toHaveAttribute('data-walls', /[1-9]/);
  return scene;
}

const count = async (page: Page, name: string) =>
  Number(await page.getByTestId('scene').getAttribute(name));

test.describe('3D model', () => {
  test.skip(({ isMobile }) => Boolean(isMobile), 'covered by the mobile test below');

  test('builds from the plan and shows every view without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const scene = await openModel(page);
    await expect(scene.locator('canvas')).toBeVisible();
    for (const view of [
      'perspective',
      'orthographic',
      'isometric',
      'top',
      'cutaway',
      'walk',
      'dollhouse',
    ]) {
      await page.getByLabel('View', { exact: true }).selectOption(view);
      await expect(scene).toHaveAttribute('data-mode', view);
      await expect(scene.locator('canvas')).toBeVisible();
    }
    for (const viewpoint of ['front', 'back', 'left', 'right', 'corner']) {
      await page.getByLabel('Viewpoint').selectOption(viewpoint);
    }
    for (const name of ['Turn left', 'Turn right', 'Zoom in', 'Zoom out', 'Reset']) {
      await page.getByRole('button', { name, exact: true }).click();
    }
    expect(errors).toEqual([]);
  });

  test('follows edits made in 2D and in 3D, and keeps them after a reload', async ({ page }) => {
    await openModel(page);
    const walls = await count(page, 'data-walls');
    const triangles = await count(page, 'data-triangles');
    const panel = page.getByRole('complementary');

    // Delete a window from the model: the hole closes and the plan loses it too.
    await panel.getByText(/^Doors and windows \(/).click();
    const openings = await panel.getByRole('button', { name: /window/i }).count();
    await panel
      .getByRole('button', { name: /window/i })
      .first()
      .click();
    await panel.getByRole('button', { name: 'Delete' }).click();
    await expect.poll(() => count(page, 'data-triangles')).toBeLessThan(triangles);

    await page.getByRole('button', { name: '2D plan' }).click();
    await expect(panel.getByRole('button', { name: /window/i })).toHaveCount(openings - 1);

    // A wall removed in 2D is gone from the model.
    await panel.getByText(/^Walls \(/).click();
    await panel.getByRole('button', { name: /^Wall 1 / }).click();
    await panel.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('button', { name: '3D model' }).click();
    await expect.poll(() => count(page, 'data-walls')).toBe(walls - 1);

    await expect(page.getByTestId('save-state')).toHaveText('Saved');
    await page.reload();
    await expect.poll(() => count(page, 'data-walls')).toBe(walls - 1);
  });

  test('picks a wall by clicking it, hides it and adds a roof', async ({ page }) => {
    const scene = await openModel(page);
    await page.getByLabel('View', { exact: true }).selectOption('top');
    const box = await scene.boundingBox();
    if (!box) throw new Error('no scene');
    const panel = page.getByRole('complementary');
    // Somewhere across the middle of the plan there is something to click.
    await scene.click({ position: { x: box.width / 2 - 40, y: box.height / 2 - 40 } });
    await expect(panel.getByRole('button', { name: 'Delete' })).toBeVisible();
    await scene.focus();
    await page.keyboard.press('Escape');

    const walls = await count(page, 'data-walls');
    await panel.getByText(/^Walls \(/).click();
    await panel.getByRole('button', { name: /^Wall 1 / }).click();
    await panel.getByLabel('Finish').selectOption({ label: 'Sage paint' });
    await panel.getByLabel('Show in 3D').uncheck();
    await expect.poll(() => count(page, 'data-walls')).toBe(walls - 1);
    await panel.getByLabel('Show in 3D').check();
    await expect.poll(() => count(page, 'data-walls')).toBe(walls);

    await scene.focus();
    await page.keyboard.press('Escape');
    await page.getByLabel('View', { exact: true }).selectOption('perspective');
    const before = await count(page, 'data-parts');
    await panel.getByLabel('Shape').selectOption('hip');
    await expect.poll(() => count(page, 'data-parts')).toBe(before + 1);
  });

  test('draws stairs that reach a second floor', async ({ page }) => {
    await openModel(page);
    await page.getByRole('button', { name: '2D plan' }).click();
    await expect(page.getByRole('toolbar', { name: 'Drawing tools' })).toBeVisible();
    await page.keyboard.press('u');
    const canvas = page.getByRole('application');
    await canvas.click({ position: { x: 300, y: 300 } });
    await expect(page.getByTestId('stair')).toBeVisible();
    await expect(page.getByRole('complementary')).toContainText('no floor above');
    const panel = page.getByRole('complementary');
    const straight = await page.getByTestId('stair').locator('polygon').count();
    await panel.getByLabel('Shape').selectOption('u');
    await panel.getByLabel('Turns').selectOption('left');
    // Still one tread or landing for every riser.
    await expect(page.getByTestId('stair').locator('polygon')).toHaveCount(straight);
    await panel.getByRole('button', { name: 'Add floor above with these walls' }).click();
    // The new storey arrives with rooms of its own.
    await expect(panel.getByRole('button', { name: /Living/ }).first()).toBeVisible();
    await page.getByRole('button', { name: '3D model' }).click();
    await page.getByLabel('All floors').check();
    await expect.poll(() => count(page, 'data-parts')).toBeGreaterThan(0);
  });

  test('walks through the house with the keyboard', async ({ page }) => {
    const scene = await openModel(page);
    await page.getByLabel('View', { exact: true }).selectOption('walk');
    const start = await scene.getAttribute('data-position');
    await scene.focus();
    await page.keyboard.press('w');
    await page.keyboard.press('w');
    await expect(scene).not.toHaveAttribute('data-position', start ?? '');
    // Walls stop you: however long you walk, you stay in the house.
    for (let i = 0; i < 80; i++) await page.keyboard.press('w');
    const [x = 0, y = 0] =
      (await scene.getAttribute('data-position'))?.split(',').map(Number) ?? [];
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(12);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(12);
  });

  test('has no detectable accessibility violations', async ({ page }) => {
    await openModel(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});

test('the model fits a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  const scene = await openModel(page);
  await expect(scene.locator('canvas')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: /properties/i }).click();
  await expect(page.getByRole('complementary')).toBeVisible();
});
