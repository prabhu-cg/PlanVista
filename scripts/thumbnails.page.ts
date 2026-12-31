/** Loaded by scripts/thumbnails.mjs inside the dev server: draws each library item. */
import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { assets } from '@/assets/catalogue';
import { furnitureObject } from '@/rendering/furniture-object';

export async function render(size = 128) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  renderer.toneMapping = ACESFilmicToneMapping;
  const camera = new PerspectiveCamera(30, 1, 0.01, 100);
  const made: Record<string, string> = {};
  for (const asset of assets) {
    const object = await furnitureObject(asset, asset.size);
    // Textures arrive after the geometry.
    await new Promise((done) => setTimeout(done, asset.model ? 300 : 0));
    const scene = new Scene();
    scene.add(object, new HemisphereLight('#ffffff', '#8d867c', 2));
    const sun = new DirectionalLight('#ffffff', 1.6);
    sun.position.set(2, 3, 2.5);
    scene.add(sun);
    const box = new Box3().setFromObject(object);
    const centre = box.getCenter(new Vector3());
    const radius = box.getSize(new Vector3()).length() / 2;
    const distance = radius / Math.sin((15 * Math.PI) / 180);
    const view = new Vector3(0.6, 0.45, 1).normalize().multiplyScalar(distance);
    camera.position.copy(centre).add(view);
    camera.lookAt(centre);
    renderer.render(scene, camera);
    made[asset.key] = renderer.domElement.toDataURL('image/webp', 0.85);
  }
  renderer.dispose();
  return made;
}
