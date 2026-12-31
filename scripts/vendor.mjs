/**
 * Copies the text-recognition worker, engine and English data into public/, so the app serves
 * them itself and never calls a CDN. Runs before `dev` and `build`.
 */
import { cp, mkdir, readdir } from 'node:fs/promises';

const out = 'public/vendor/tesseract';
await mkdir(out, { recursive: true });
await cp('node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`);
for (const file of await readdir('node_modules/tesseract.js-core')) {
  // The engine picks the variant the processor supports; only the LSTM ones are used.
  if (/lstm\.wasm(\.js)?$/.test(file))
    await cp(`node_modules/tesseract.js-core/${file}`, `${out}/${file}`);
}
await cp(
  'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  `${out}/eng.traineddata.gz`,
);
