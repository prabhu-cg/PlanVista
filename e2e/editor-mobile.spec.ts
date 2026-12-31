import { expect, test } from '@playwright/test';

test.skip(({ isMobile }) => !isMobile, 'Small-screen layout only.');

test('the editor fits a phone and keeps properties a tap away', async ({ page }) => {
  await page.goto('/app/new');
  await page.getByLabel('Project name').fill('Pocket');
  await page.getByRole('radio', { name: '1BHK' }).check();
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByTestId('room')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const properties = page.getByRole('complementary', { name: 'Properties' });
  await expect(properties).toBeHidden();
  const toggle = page.getByRole('button', { name: 'Properties' });
  // Reachable without scrolling the toolbar.
  await expect(toggle).toBeInViewport();
  await toggle.click();
  await expect(properties).toBeVisible();
});
