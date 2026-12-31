/** Runs OpenCV off the main thread so the page stays responsive. */
import cvModule from '@techstark/opencv-js';
import { preprocess, type Pixels } from './preprocess';

export interface Request {
  image: Pixels;
  metresPerPixel: number;
}

let ready: Promise<typeof cvModule> | undefined;

/** The module is either a promise, ready already, or announces when it is. */
function load() {
  ready ??= new Promise((resolve) => {
    const module = cvModule as typeof cvModule & {
      then?: (done: (cv: typeof cvModule) => void) => void;
    };
    if (module.Mat) resolve(module);
    else if (typeof module.then === 'function') {
      module.then((cv) => {
        // The module resolves to itself; drop `then` so awaiting it ends.
        delete (cv as { then?: unknown }).then;
        resolve(cv);
      });
    } else module.onRuntimeInitialized = () => resolve(module);
  });
  return ready;
}

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const cv = await load();
    const { data: pixels, width, height } = data.image;
    const image = new ImageData(new Uint8ClampedArray(pixels), width, height);
    self.postMessage({ result: preprocess(cv, image, data.metresPerPixel) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
