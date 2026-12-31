import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function openPlan(page: Page) {
  await page.goto('/app/new');
  await page.getByLabel(/name/i).first().fill('Interior');
  await page
    .getByLabel(/2 ?BHK/i)
    .first()
    .check();
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('toolbar', { name: 'Drawing tools' })).toBeVisible();
}

/** Edits are saved a moment after they're made. */
async function reload(page: Page) {
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
  await page.reload();
}

const items = (page: Page) => page.getByTestId('furniture');
const library = (page: Page) => page.getByRole('region', { name: 'Furniture library' });
const panel = (page: Page) => page.getByRole('complementary');

async function selectRoom(page: Page, name: string) {
  await panel(page)
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .click();
}

test.describe('interior design', () => {
  test.skip(({ isMobile }) => Boolean(isMobile), 'covered by the mobile test below');

  test('deletes an added floor, and Undo brings it back', async ({ page }) => {
    await openPlan(page);
    const floors = page.getByLabel('Floor', { exact: true }).locator('option');
    const remove = page.getByRole('button', { name: 'Delete floor' });
    await expect(remove).toBeDisabled();
    for (let i = 0; i < 2; i++) {
      await page.getByRole('button', { name: 'Add floor', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Add floor' }).click();
    }
    await page.getByLabel('Floor', { exact: true }).selectOption({ label: 'Floor 1' });
    await remove.click();
    await expect(floors).toHaveText(['Ground floor', 'Floor 1']);
    await expect(page.getByRole('status')).toContainText('Floor 1 deleted');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(floors).toHaveCount(3);
  });

  test('keeps the light and roof settings with the 3D view', async ({ page }) => {
    await openPlan(page);
    const headings = panel(page).getByRole('heading', { name: /Daylight and camera|^Roof$/ });
    await expect(headings).toHaveCount(0);
    await page.getByRole('button', { name: '3D model' }).click();
    // The dollhouse view has no roof, so only the light settings show.
    await expect(headings).toHaveCount(1);
    await page.getByLabel('View', { exact: true }).selectOption('perspective');
    await expect(headings).toHaveCount(2);

    const reset = panel(page).getByRole('button', { name: 'Reset to defaults' });
    const time = panel(page).getByLabel('Time of day');
    const shadows = panel(page).getByLabel('Sun shadows');
    await expect(reset).toBeDisabled();
    await time.focus();
    await time.press('End');
    await shadows.uncheck();
    await reset.click();
    await expect(time).toHaveValue('12');
    await expect(shadows).toBeChecked();
    await expect(reset).toBeDisabled();
  });

  test('renders a realistic picture in the 3D view and downloads it', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1100, height: 700 });
    await openPlan(page);
    await page.getByRole('button', { name: '3D model' }).click();
    const realistic = page.getByRole('button', { name: 'Realistic' });
    await realistic.click();
    await expect(realistic).toHaveAttribute('aria-pressed', 'true');
    const get = page.getByRole('button', { name: 'Download photo' });
    await expect(get).toBeVisible({ timeout: 150_000 });
    const [file] = await Promise.all([page.waitForEvent('download'), get.click()]);
    expect(file.suggestedFilename()).toContain('photo.png');
    await realistic.click();
    await expect(page.getByTestId('realistic')).toHaveCount(0);
  });

  test('places, edits, duplicates and deletes furniture at real sizes', async ({ page }) => {
    await openPlan(page);
    await selectRoom(page, 'Main bedroom');
    await page.getByRole('button', { name: 'Furniture', exact: true }).click();
    await library(page).getByLabel('Search furniture').fill('double bed');
    await library(page)
      .getByRole('button', { name: /Double bed/ })
      .click();
    await expect(items(page)).toHaveCount(1);
    await expect(panel(page).getByLabel('Width')).toHaveValue('1.60 m');
    await expect(panel(page).getByLabel('Depth')).toHaveValue('2.10 m');

    await panel(page).getByLabel('Width').fill('1.8 m');
    await panel(page).getByLabel('Width').press('Enter');
    await expect(panel(page).getByLabel('Width')).toHaveValue('1.80 m');
    await panel(page).getByRole('button', { name: 'Reset size' }).click();
    await expect(panel(page).getByLabel('Width')).toHaveValue('1.60 m');

    await panel(page).getByRole('button', { name: 'Turn 90°' }).click();
    await expect(panel(page).getByLabel('Turned')).toHaveValue('90');
    await page.keyboard.press(']');
    await expect(panel(page).getByLabel('Turned')).toHaveValue('105');

    // Drag it: the position in the inspector follows.
    const before = await panel(page).getByLabel('X', { exact: true }).inputValue();
    const box = (await items(page).boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 60, y + 30, { steps: 8 });
    await page.mouse.up();
    await expect(panel(page).getByLabel('X', { exact: true })).not.toHaveValue(before);

    await panel(page).getByRole('button', { name: 'Duplicate' }).click();
    await expect(items(page)).toHaveCount(2);
    await panel(page).getByRole('button', { name: 'Delete' }).click();
    await expect(items(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(items(page)).toHaveCount(2);
    await reload(page);
    await expect(items(page)).toHaveCount(2);
  });

  test('accepts a drag from the library, warns about clashes and groups items', async ({
    page,
  }) => {
    await openPlan(page);
    await page.getByRole('button', { name: 'Furniture', exact: true }).click();
    await library(page).getByLabel('Search furniture').fill('coffee table');
    const source = library(page).getByRole('button', { name: /^Coffee table/ });
    const living = page.getByTestId('room').first();
    await source.dragTo(living);
    await expect(items(page)).toHaveCount(1);
    // Onto the first one, on purpose.
    await source.dragTo(living, { force: true });
    await expect(items(page)).toHaveCount(2);
    await expect(panel(page).getByRole('button', { name: /overlaps/ })).toBeVisible();

    await panel(page)
      .getByRole('button', { name: /overlaps/ })
      .click();
    await panel(page).getByRole('button', { name: 'Group', exact: true }).click();
    await page.keyboard.press('Escape');
    const box = (await items(page).first().boundingBox())!;
    await page.mouse.click(box.x + 8, box.y + 8);
    await expect(panel(page).getByRole('heading', { name: '2 items selected' })).toBeVisible();
  });

  test('styles one room without changing the architecture', async ({ page }) => {
    await openPlan(page);
    const walls = await page.getByTestId('wall').count();
    const outline = await page.getByTestId('room').first().getAttribute('points');
    await selectRoom(page, 'Living and dining');
    await panel(page).getByLabel('Room style').selectOption('indian');
    await panel(page).getByRole('button', { name: 'Furnish room' }).click();
    await expect(panel(page).getByLabel('Walls', { exact: true })).toHaveValue('paint-ochre');
    await expect(panel(page).getByLabel('Floor', { exact: true })).toHaveValue('granite-tile');
    await expect(page.locator('[data-testid=furniture][data-name="Diwan"]')).toHaveCount(1);
    expect(await page.getByTestId('wall').count()).toBe(walls);
    expect(await page.getByTestId('room').first().getAttribute('points')).toBe(outline);

    await panel(page).getByLabel('Walls', { exact: true }).selectOption('brick');
    await panel(page).getByLabel('Warmth').selectOption('cool');
    await reload(page);
    await selectRoom(page, 'Living and dining');
    await expect(panel(page).getByLabel('Walls', { exact: true })).toHaveValue('brick');
    await expect(panel(page).getByLabel('Warmth')).toHaveValue('cool');
  });

  test('shows it in 3D with models, lights and a choice of quality', async ({ page }) => {
    // Several renderer rebuilds and a reload, all drawn in software.
    test.slow();
    const errors: string[] = [];
    const missing: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (r) => {
      if (/\/(models|textures|thumbs)\//.test(r.url()) && r.status() >= 400) missing.push(r.url());
    });
    await openPlan(page);
    await selectRoom(page, 'Living and dining');
    await panel(page).getByLabel('Room style').selectOption('scandinavian');
    await panel(page).getByRole('button', { name: 'Furnish room' }).click();
    const placed = await items(page).count();
    expect(placed).toBeGreaterThan(5);

    await page.getByRole('button', { name: '3D model' }).click();
    const scene = page.getByTestId('scene');
    await expect(scene).toHaveAttribute('data-furniture', String(placed));
    await expect(scene).toHaveAttribute('data-lamps', /[1-9]/);
    for (const quality of ['low', 'high', 'medium']) {
      await page.getByLabel('Quality').selectOption(quality);
      await expect(scene).toHaveAttribute('data-quality', quality);
      await expect(scene.locator('canvas')).toBeVisible();
    }
    await reload(page);
    // Software rendering on a busy machine can take a while to bring the view back.
    await expect(page.getByLabel('Quality')).toHaveValue('medium', { timeout: 20_000 });

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save picture' }).click();
    expect((await download).suggestedFilename()).toBe('Interior.png');

    await page.keyboard.press('Escape');
    const daylight = panel(page).getByLabel('Time of day');
    await daylight.focus();
    await daylight.press('End');
    await expect(daylight).toHaveValue('23.5');
    await page.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
    expect(missing).toEqual([]);
  });

  test('has no accessibility violations with the library and a styled room open', async ({
    page,
  }) => {
    await openPlan(page);
    await selectRoom(page, 'Kitchen');
    await panel(page).getByRole('button', { name: 'Furnish room' }).click();
    await page.getByRole('button', { name: 'Furniture', exact: true }).click();
    for (const theme of ['light', 'dark']) {
      if (theme === 'dark') {
        await page.getByRole('button', { name: /dark/i }).click();
        // Buttons ease between the two sets of colours.
        await page.waitForTimeout(400);
      }
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations, theme).toEqual([]);
    }
  });
});

test('the library works on a phone', async ({ page, isMobile }, info) => {
  test.skip(!isMobile, 'mobile only');
  await openPlan(page);
  await page.getByRole('button', { name: 'Furniture', exact: true }).click();
  await library(page).getByLabel('Search furniture').fill('sofa');
  await page.screenshot({ path: info.outputPath('library.png') });
  await library(page)
    .getByRole('button', { name: /Two-seat sofa/ })
    .click();
  await library(page).getByRole('button', { name: 'Close' }).click();
  await expect(items(page)).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('placed.png') });
  await page.getByRole('button', { name: '3D model' }).click();
  await expect(page.getByTestId('scene')).toHaveAttribute('data-furniture', '1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
