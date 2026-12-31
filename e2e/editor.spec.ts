import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.skip(({ isMobile }) => isMobile, 'Precise drawing is exercised at desktop size.');

const canvas = (page: Page) => page.getByRole('application');
const walls = (page: Page) => page.getByTestId('wall');
const tool = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: 'Drawing tools' }).getByRole('button', { name });
const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const inspector = (page: Page) => page.getByRole('complementary', { name: 'Properties' });
const saved = (page: Page) => expect(page.getByTestId('save-state')).toHaveText('Saved');

async function newProject(page: Page, template = 'Blank plan') {
  await page.goto('/app/new');
  await page.getByLabel('Project name').fill('Test home');
  await page.getByRole('radio', { name: template }).check();
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(canvas(page)).toBeVisible();
}

/** Screen position of a plan point on a new, empty floor (80 px to the metre). */
async function at(page: Page, x: number, y: number) {
  const box = (await canvas(page).boundingBox())!;
  return { x: box.x + box.width / 2 - 320 + x * 80, y: box.y + box.height / 2 - 240 + y * 80 };
}

async function click(page: Page, x: number, y: number) {
  const p = await at(page, x, y);
  await page.mouse.click(p.x, p.y);
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const [a, b] = [await at(page, ...from), await at(page, ...to)];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
}

test('draw a flat: walls, a partition, a door and a window that stay attached', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await newProject(page);

  await tool(page, 'Wall').click();
  for (const [x, y] of [
    [0, 0],
    [6, 0],
    [6, 4],
    [0, 4],
    [0, 0],
  ] as const) {
    await click(page, x, y);
  }
  await expect(walls(page)).toHaveCount(4);
  await expect(page.getByTestId('room')).toHaveCount(1);
  await expect(canvas(page)).toContainText('22.52 m²');

  // A partition meeting two walls part way makes two rooms.
  await drag(page, [3.5, 0], [3.5, 4]);
  await expect(walls(page)).toHaveCount(5);
  await expect(page.getByTestId('room')).toHaveCount(2);

  await tool(page, 'Door').click();
  await click(page, 3.5, 2);
  await expect(page.getByTestId('door')).toHaveCount(1);
  await tool(page, 'Window').click();
  await click(page, 1.5, 0);
  await expect(page.getByTestId('window')).toHaveCount(1);

  // Dragging the partition takes its door with it.
  await tool(page, 'Select').click();
  await page.keyboard.press('Escape');
  const before = (await page.getByTestId('door').boundingBox())!;
  await drag(page, [3.5, 0.8], [4.5, 0.8]);
  const after = (await page.getByTestId('door').boundingBox())!;
  expect(after.x - before.x).toBeCloseTo(80, -1);

  await action(page, 'Undo').click();
  expect((await page.getByTestId('door').boundingBox())!.x).toBeCloseTo(before.x, -1);
  await action(page, 'Redo').click();
  expect((await page.getByTestId('door').boundingBox())!.x).toBeCloseTo(after.x, -1);

  await saved(page);
  await page.reload();
  await expect(walls(page)).toHaveCount(5);
  await expect(page.getByTestId('door')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('precise dimensions, room editing and units', async ({ page }) => {
  await newProject(page);
  await tool(page, 'Wall').click();
  await click(page, 1, 1);
  const east = await at(page, 3, 1);
  await page.mouse.move(east.x, east.y);
  await page.keyboard.type('350cm');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await inspector(page).getByText('Walls (1)').click();
  await expect(inspector(page).getByRole('button', { name: /Wall 1/ })).toContainText('3.50 m');
  await action(page, 'Undo').click();

  await tool(page, 'Room').click();
  await drag(page, [0, 0], [4, 3]);
  await expect(canvas(page)).toContainText('10.97 m²');

  await tool(page, 'Select').click();
  await click(page, 1, 1);
  await expect(page.getByTestId('selected-room')).toHaveCount(1);
  const name = inspector(page).getByLabel('Name');
  await name.fill('Studio');
  await name.press('Enter');
  await expect(canvas(page)).toContainText('Studio');
  const width = inspector(page).getByLabel('Width');
  await width.fill('5');
  await width.press('Enter');
  await expect(canvas(page)).toContainText('14.25 m²');

  await page.getByLabel('Units').selectOption('imperial');
  await expect(canvas(page)).toContainText('ft²');
  await expect(inspector(page).getByLabel('Width')).toHaveValue('16′ 5″');
});

test('keyboard shortcuts copy, duplicate, delete and undo', async ({ page }) => {
  await newProject(page);
  await page.keyboard.press('r');
  await expect(tool(page, 'Room')).toHaveAttribute('aria-pressed', 'true');
  await drag(page, [0, 0], [3, 3]);
  await page.keyboard.press('v');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+d');
  await expect(walls(page)).toHaveCount(8);
  await page.keyboard.press('Delete');
  await expect(walls(page)).toHaveCount(4);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(walls(page)).toHaveCount(8);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(walls(page)).toHaveCount(4);
});

test('a plan can be built from the keyboard alone', async ({ page }) => {
  await newProject(page);
  await page.keyboard.press('r');
  for (const [label, value] of [
    ['Left', '0'],
    ['Top', '0'],
    ['Width', '4'],
    ['Depth', '3'],
  ] as const) {
    await inspector(page).getByLabel(label, { exact: true }).fill(value);
  }
  await inspector(page).getByLabel('Depth', { exact: true }).press('Enter');
  await expect(walls(page)).toHaveCount(4);
});

test('dimensions and notes are placed and saved', async ({ page }) => {
  await newProject(page);
  await tool(page, 'Measure').click();
  await click(page, 0, 0);
  await click(page, 3, 0);
  await click(page, 1.5, -0.5);
  await expect(page.getByTestId('dimension')).toContainText('3.00 m');
  await tool(page, 'Text').click();
  await click(page, 1, 2);
  await page.getByLabel('Note text').fill('Bay window here');
  await page.getByLabel('Note text').press('Enter');
  await saved(page);
  await page.reload();
  await expect(canvas(page).getByText('Bay window here')).toHaveCount(1);
  await expect(page.getByTestId('dimension')).toHaveCount(1);

  // Escape abandons a half-typed note.
  await tool(page, 'Text').click();
  await click(page, 2, 3);
  await page.getByLabel('Note text').fill('never mind');
  await page.getByLabel('Note text').press('Escape');
  await expect(canvas(page)).not.toContainText('never mind');
});

test('drag doors and corners, box-select, and paste onto another floor', async ({ page }) => {
  await newProject(page);
  await tool(page, 'Room').click();
  await drag(page, [0, 0], [5, 4]);
  await tool(page, 'Door').click();
  await click(page, 2, 0);
  await tool(page, 'Select').click();

  // A selected door is filled like a selected wall and shows its width.
  const door = page.getByTestId('door');
  await click(page, 2, 0);
  await expect(door.locator('polygon')).toHaveClass(/fill-primary/);
  await expect(canvas(page)).toContainText('0.90 m');

  // A door slides along its wall and no further.
  const before = (await door.boundingBox())!;
  await drag(page, [2, 0], [3, 1]);
  const after = (await door.boundingBox())!;
  expect(after.x - before.x).toBeCloseTo(80, -1);
  expect(after.y).toBeCloseTo(before.y, 0);

  // Dragging a shared corner moves both walls that meet there.
  await page.keyboard.press('Escape');
  await click(page, 5, 2);
  await expect(page.getByTestId('joint')).toHaveCount(2);
  await drag(page, [5, 4], [6, 4]);
  await expect(walls(page)).toHaveCount(4);
  await expect(page.getByTestId('room')).toHaveCount(1);
  await expect(canvas(page)).not.toContainText('18.72 m²');

  await page.keyboard.press('Escape');
  await drag(page, [-0.5, -0.5], [7, 4.5]);
  await expect(inspector(page)).toContainText('items selected');
  await page.keyboard.press('ControlOrMeta+c');
  await action(page, 'Add floor').click();
  const asking = page.getByRole('dialog');
  await asking.getByLabel('Copy the walls').uncheck();
  await asking.getByLabel('Connect with stairs').uncheck();
  await asking.getByRole('button', { name: 'Add floor' }).click();
  await expect(walls(page)).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+v');
  await expect(walls(page)).toHaveCount(4);
  await expect(page.getByTestId('door')).toHaveCount(1);
});

test('pan and zoom move the view without touching the plan', async ({ page }) => {
  await newProject(page);
  await tool(page, 'Room').click();
  await drag(page, [1, 1], [4, 3]);
  const room = page.getByTestId('room');
  const start = (await room.boundingBox())!;
  await tool(page, 'Pan').click();
  await drag(page, [0, 0], [1, 0]);
  expect((await room.boundingBox())!.x - start.x).toBeCloseTo(80, -1);
  await tool(page, 'Zoom').click();
  await click(page, 3, 2);
  expect((await room.boundingBox())!.width / start.width).toBeCloseTo(1.5, 1);
  await action(page, 'Fit plan').click();
  await expect(walls(page)).toHaveCount(4);
});

for (const [template, rooms] of [
  ['Studio apartment', 3],
  ['1BHK', 5],
  ['2BHK', 7],
  ['3BHK', 9],
  ['Small independent house', 9],
] as const) {
  test(`the ${template} template opens as editable rooms`, async ({ page }) => {
    await newProject(page, template);
    await expect(page.getByTestId('room')).toHaveCount(rooms);
    await expect(inspector(page)).toContainText('No problems found.');
  });
}

for (const theme of ['light', 'dark']) {
  test(`the editor has no accessibility violations in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
    await newProject(page, '1BHK');
    await page.getByTestId('room').first().click();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual(
      [],
    );
  });
}
