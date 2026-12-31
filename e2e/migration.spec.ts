import { expect, test } from '@playwright/test';

/** A project exactly as Phase 1 stored it: millimetres, schema version 1. */
const v1 = {
  id: 'phase-one-project',
  schemaVersion: 1,
  name: 'Saved before the editor',
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
  floors: [
    {
      id: 'ground',
      name: 'Ground floor',
      level: 0,
      elevation: 0,
      ceilingHeight: 3000,
      walls: [],
      rooms: [],
      openings: [],
      furniture: [],
    },
  ],
  materials: [],
  cameras: [],
  renderSettings: {
    quality: 'standard',
    width: 1920,
    height: 1080,
    timeOfDay: 12,
    shadows: true,
  },
};

test('a project saved by the previous release is upgraded and opens', async ({
  page,
  isMobile,
}) => {
  // A static file on the same origin, so the app hasn't opened the database yet.
  await page.goto('/site.webmanifest');
  await page.evaluate(
    (record) =>
      new Promise<void>((resolve, reject) => {
        // Dexie's version 1 is IndexedDB version 10.
        const open = indexedDB.open('planvista', 10);
        open.onupgradeneeded = () => {
          open.result
            .createObjectStore('projects', { keyPath: 'id' })
            .createIndex('updatedAt', 'updatedAt');
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('projects', 'readwrite');
          tx.objectStore('projects').put(record);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    v1,
  );
  await page.goto(`/app/editor/${v1.id}`);
  await expect(page.getByLabel('Project name')).toHaveValue(v1.name);
  if (isMobile) await page.getByRole('button', { name: 'Properties' }).click();
  await expect(page.getByRole('textbox', { name: 'Ceiling' })).toHaveValue('3.00 m');
});
