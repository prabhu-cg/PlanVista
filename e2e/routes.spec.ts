import { expect, test, type Page } from '@playwright/test';

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const fitsViewport = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

const routes: [string, string][] = [
  ['/', 'Your floor plan. Brought to life.'],
  ['/features', 'What PlanVista is being built to do'],
  ['/how-it-works', 'Four steps from drawing to home'],
  ['/pricing', 'Free to start'],
  ['/about', 'About PlanVista'],
  ['/support', 'Support'],
  ['/privacy', 'Privacy policy'],
  ['/terms', 'Terms and conditions'],
  ['/app', 'Projects'],
  ['/app/editor/unknown', 'Can’t open this project'],
  ['/nowhere', 'Page not found'],
];

for (const [path, heading] of routes) {
  test(`direct navigation to ${path}`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    expect(await fitsViewport(page)).toBe(true);
    // An unknown project is reported to the console on purpose.
    expect(errors.filter((e) => !e.includes('Open project'))).toEqual([]);
  });
}

test('a project survives reload, can be changed and deleted', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/app/new');
  await page.getByLabel('Project name').fill('Lake house');
  await page.getByLabel('Multi-storey house').check();
  await page.getByLabel('Number of floors').fill('3');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page).toHaveURL(/\/app\/editor\/[\w-]+$/);

  await page.getByRole('button', { name: 'Add floor' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add floor' }).click();
  await expect(page.getByLabel('Floor', { exact: true })).toContainText('Floor 3');
  await page.getByLabel('Project name').fill('Lake cabin');
  await page.getByLabel('Project name').press('Enter');
  await expect(page.getByTestId('save-state')).toHaveText('Saved');
  await page.reload();
  await expect(page.getByLabel('Project name')).toHaveValue('Lake cabin');
  await expect(page.getByLabel('Floor', { exact: true })).toContainText('Floor 3');
  expect(await fitsViewport(page)).toBe(true);

  await page.getByRole('navigation', { name: 'Application' }).getByRole('link').click();
  await page.getByRole('button', { name: 'More actions for Lake cabin' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.getByText('No projects yet.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the sample plan is measured and the model lowers to meet it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('31.6 m²').first()).toBeVisible();
  await page.getByRole('slider').fill('0');
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', '0% raised');
});
