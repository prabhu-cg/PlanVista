import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.skip(({ isMobile }) => isMobile, 'Import is exercised at desktop size.');

const fixture = (name: string) => `e2e/fixtures/${name}`;
const inspector = (page: Page) => page.getByRole('complementary', { name: 'Properties' });
const heading = (page: Page) => page.getByText('Review the plan.');

async function choose(page: Page, file: string) {
  await page.goto('/app/import');
  await page.getByLabel('Floor plan file').setInputFiles(fixture(file));
}

/** The sample's outer wall centres are 8 m apart in a picture 10.4 m wide. */
async function setScale(page: Page, metres = '8') {
  await page.getByRole('button', { name: 'Set scale' }).click();
  const box = (await page.getByTestId('scale-surface').boundingBox())!;
  for (const m of [0, 8]) {
    await page.mouse.click(
      box.x + ((m + 1.2) / 10.4) * box.width,
      box.y + (0.5 / 8.4) * box.height,
    );
  }
  await page.getByLabel('Real distance').fill(metres);
}

async function recognise(page: Page, file: string, metres = '8') {
  await choose(page, file);
  await setScale(page, metres);
  await page.getByRole('button', { name: 'Recognise plan' }).click();
}

/** Picks the first wall in the list (the 8 m top wall) and checks it. */
async function checkTopWall(page: Page, typed: string) {
  await inspector(page).getByText('Walls (6)').click();
  await inspector(page)
    .getByRole('button', { name: /^Wall \d+ 8\.0\d m$/ })
    .first()
    .click();
  await inspector(page).getByLabel('Length on your drawing').fill(typed);
  await inspector(page).getByRole('button', { name: 'Check' }).click();
}

for (const [file, method] of [
  ['plan.png', 'image'],
  ['plan.jpg', 'image'],
  ['plan-double.png', 'two-line image'],
  ['plan-scanned.pdf', 'scanned PDF'],
  ['plan-vector.pdf', 'vector PDF'],
] as const) {
  test(`recognises the sample flat from a ${method} (${file})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await recognise(page, file);
    await expect(heading(page).locator('..')).toContainText(
      '6 walls, 6 doors and windows, 3 rooms',
      { timeout: 60_000 },
    );
    await expect(page.getByTestId('door')).toHaveCount(3);
    await expect(page.getByTestId('window')).toHaveCount(3);
    for (const room of ['Living', 'Bedroom', 'Kitchen']) {
      await expect(inspector(page).getByRole('button', { name: room })).toBeVisible();
    }
    // The true internal areas are 28.07, 9.49 and 6.65 m².
    const total = await inspector(page)
      .getByText(/^44\.\d+ m²$/)
      .innerText();
    expect(Number.parseFloat(total)).toBeCloseTo(44.2, 0);
    await expect(page.getByTestId('underlay')).toBeVisible();
    // The scale is right, so nothing on the drawing should disagree with it.
    await expect(inspector(page)).not.toContainText('Check the scale');
    expect(errors).toEqual([]);
  });
}

test('a plan is only created after a measurement is checked, and keeps its drawing', async ({
  page,
}) => {
  await recognise(page, 'plan.png');
  await expect(heading(page)).toBeVisible({ timeout: 60_000 });
  const create = page.getByRole('button', { name: 'Create plan' });
  await expect(create).toBeDisabled();

  await checkTopWall(page, '8');
  await expect(inspector(page)).toContainText('Checked:');
  await create.click();
  await expect(page).toHaveURL(/\/app\/editor\//);
  await expect(page.getByTestId('wall')).toHaveCount(6);
  await expect(page.getByTestId('underlay')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('underlay')).toBeVisible();
  await page.getByRole('button', { name: 'Show drawing' }).click();
  await expect(page.getByTestId('underlay')).toHaveCount(0);
});

test('a wrong scale is caught by the check and can be corrected', async ({ page }) => {
  await recognise(page, 'plan-vector.pdf', '10');
  await expect(heading(page)).toBeVisible({ timeout: 60_000 });
  await inspector(page).getByText('Walls (6)').click();
  await inspector(page)
    .getByRole('button', { name: /^Wall \d+ 10\.0\d m$/ })
    .first()
    .click();
  await inspector(page).getByLabel('Length on your drawing').fill('8');
  await inspector(page).getByRole('button', { name: 'Check' }).click();
  await expect(inspector(page)).toContainText('differs from the plan by 25%');
  await inspector(page).getByRole('button', { name: 'Rescale the whole plan' }).click();
  await expect(inspector(page)).toContainText('Rescaled so that it reads 8.00 m.');
  await expect(page.getByRole('button', { name: 'Create plan' })).toBeEnabled();
});

test('detections can be corrected during review', async ({ page }) => {
  await recognise(page, 'plan.png');
  await expect(heading(page)).toBeVisible({ timeout: 60_000 });
  await inspector(page).getByText('Doors and windows (6)').click();
  await inspector(page).getByRole('button', { name: /^Door/ }).first().click();
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('door')).toHaveCount(2);
  await inspector(page)
    .getByRole('button', { name: /Living/ })
    .click();
  const name = inspector(page).getByLabel('Name');
  await name.fill('Family room');
  await name.press('Enter');
  await expect(page.getByRole('application')).toContainText('Family room');
});

test('a picture with no plan says so, and can be traced by hand', async ({ page }) => {
  await recognise(page, 'not-a-plan.png');
  await expect(page.getByRole('alert')).toContainText('No walls were found', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Trace it myself' }).click();
  await expect(page.getByText('Nothing was detected.')).toBeVisible();
  await expect(page.getByTestId('underlay')).toBeVisible();
});

test('turning the drawing keeps recognition working', async ({ page }) => {
  await choose(page, 'plan.png');
  await page.getByRole('button', { name: 'Turn right' }).click();
  await page.getByRole('button', { name: 'Set scale' }).click();
  const box = (await page.getByTestId('scale-surface').boundingBox())!;
  // The measured wall now runs down the right-hand side of a picture 8.4 m wide.
  for (const m of [0, 8]) {
    await page.mouse.click(
      box.x + (7.9 / 8.4) * box.width,
      box.y + ((m + 1.2) / 10.4) * box.height,
    );
  }
  await page.getByLabel('Real distance').fill('8');
  await page.getByRole('button', { name: 'Recognise plan' }).click();
  await expect(heading(page).locator('..')).toContainText('6 walls, 6 doors and windows, 3 rooms', {
    timeout: 60_000,
  });
});

test('unsupported and damaged files are explained', async ({ page }) => {
  await page.goto('/app/import');
  const input = page.getByLabel('Floor plan file');
  await input.setInputFiles({
    name: 'house.dxf',
    mimeType: 'text/plain',
    buffer: Buffer.from('0'),
  });
  await expect(page.getByRole('alert')).toContainText('aren’t supported yet');
  await input.setInputFiles({
    name: 'broken.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7 nonsense'),
  });
  await expect(page.getByRole('alert')).toContainText('couldn’t be read');
});

test('nothing is fetched from another site while importing', async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    const url = r.url();
    if (url.startsWith('http') && !url.startsWith(baseURL!)) outside.push(url);
  });
  await recognise(page, 'plan.png');
  await expect(heading(page)).toBeVisible({ timeout: 60_000 });
  expect(outside).toEqual([]);
});

test('the import steps have no accessibility violations', async ({ page }) => {
  const scan = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual(
      [],
    );
  };
  await page.goto('/app/import');
  await scan();
  await page.getByLabel('Floor plan file').setInputFiles(fixture('plan.png'));
  await expect(page.getByTestId('crop')).toBeAttached();
  await scan();
  await setScale(page);
  await scan();
  await page.getByRole('button', { name: 'Recognise plan' }).click();
  await expect(heading(page)).toBeVisible({ timeout: 60_000 });
  await scan();
});
