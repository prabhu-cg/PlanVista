import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const pages = [
  '/',
  '/features',
  '/how-it-works',
  '/pricing',
  '/about',
  '/support',
  '/sign-in',
  '/privacy',
  '/terms',
  '/app',
  '/app/new',
  '/nowhere',
];

for (const theme of ['light', 'dark']) {
  test(`no accessibility violations in the ${theme} theme`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
    for (const path of pages) {
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`),
      ).toEqual([]);
    }
  });
}

test('every internal link leads to a real page and section', async ({ page, request }) => {
  test.slow();
  const found = new Set<string>();
  const external = new Set<string>();
  for (const path of pages.filter((p) => p !== '/nowhere')) {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    for (const href of await page
      .locator('a')
      .evaluateAll((links) => links.map((a) => a.getAttribute('href')))) {
      expect(href, `empty or placeholder link on ${path}`).not.toMatch(/^(#?|javascript:.*)$/);
      if (href?.startsWith('/')) found.add(href);
      else if (href?.startsWith('http')) external.add(href);
    }
  }
  for (const href of found) {
    await page.goto(href);
    await expect(page.locator('h1'), href).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Page not found' }), href).toHaveCount(0);
    const hash = href.split('#')[1];
    if (hash) await expect(page.locator(`#${hash}`), href).toBeInViewport();
  }
  for (const href of external) {
    expect((await request.get(href)).status(), href).toBe(200);
  }
});

test('the theme follows the toggle and is remembered', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Dark theme' });
  await toggle.click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('the small-screen menu opens, closes with Escape and navigates', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Menu' });
  await button.click();
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.click();
  await page
    .getByRole('navigation', { name: 'Menu' })
    .getByRole('link', { name: 'Pricing' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Free to start' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Menu' })).toHaveCount(0);
});

test('each public page is served with its own metadata', async ({ request }) => {
  const html = await (await request.get('/pricing')).text();
  expect(html).toContain('<title>Pricing · PlanVista</title>');
  expect(html).toContain('A Pro plan is planned and not yet on sale.');
});
