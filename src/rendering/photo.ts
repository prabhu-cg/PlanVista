/**
 * A path-traced picture of the current view: light is followed as it bounces, so shadows are
 * soft, rooms are lit by what comes through their windows, and surfaces reflect each other.
 */
import {
  ACESFilmicToneMapping,
  Box3,
  CircleGeometry,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer,
  type Camera,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { DenoiseMaterial, GradientEquirectTexture, WebGLPathTracer } from 'three-gpu-pathtracer';
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/worker';
import { buildScene, type SceneOptions } from '@/export/scene';
import type { Floor, Project } from '@/shared/models/types';
import { lampsIn } from '@/three-d/view3d/lamps';
import { sunAt } from './daylight';
import { splitMaterials } from './split-materials';

export interface PhotoView {
  /** The floors on screen. */
  floors: Floor[];
  scene: Pick<SceneOptions, 'ceilings' | 'roof' | 'show' | 'cut' | 'overhead'>;
  /** True when the camera is in a room, which needs a longer exposure. */
  inside: boolean;
}

/** Light paths per pixel after which more makes no visible difference. */
export const FINEST = 128;

/**
 * Builds the view once, then refines a picture of it from wherever the camera is. Moving the
 * camera starts the picture again without rebuilding the home.
 */
export async function createPhoto(project: Project, view: PhotoView, canvas: HTMLCanvasElement) {
  const { group } = await buildScene(project, view.scene);
  const scene = new Scene();
  scene.add(group);
  splitMaterials(group);
  group.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    for (const material of [node.material].flat() as MeshStandardMaterial[]) {
      // Clearer than on screen, so daylight reaches the room.
      if (material.name === 'Glazing') material.opacity = 0.12;
    }
  });

  const box = new Box3().setFromObject(group);
  const centre = box.getCenter(new Vector3());
  const radius = Math.max(4, box.getSize(new Vector3()).length() / 2);
  const ground = new Mesh(
    new CircleGeometry(radius * 6, 64),
    new MeshStandardMaterial({ color: '#a7a596', roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(centre.x, box.min.y - 0.01, centre.z);
  scene.add(ground);

  const settings = project.renderSettings;
  const sun = sunAt(settings.timeOfDay);
  const sky = new GradientEquirectTexture(256);
  sky.topColor.set('#a9c8ee');
  sky.bottomColor.set('#e9e6df');
  sky.update();
  scene.environment = sky;
  scene.background = sky;
  scene.environmentIntensity = scene.backgroundIntensity = 0.25 + 0.9 * sun.strength;
  const light = new DirectionalLight(sun.color, 3.2 * sun.strength);
  light.position.set(...sun.direction).multiplyScalar(radius * 4);
  light.position.add(centre);
  light.target.position.copy(centre);
  scene.add(light, light.target);
  for (const lamp of lampsIn(view.floors, true)) {
    const point = new PointLight(lamp.color, lamp.intensity * (1.4 - sun.strength));
    point.position.set(...lamp.at);
    scene.add(point);
  }

  const renderer = new WebGLRenderer({ canvas, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = (settings.exposure ?? 1) * (view.inside ? 1.5 : 0.95);

  const tracer = new WebGLPathTracer(renderer);
  const worker = new GenerateMeshBVHWorker();
  const denoise = new DenoiseMaterial();
  const quad = new FullScreenQuad(denoise);
  const dispose = () => {
    worker.dispose();
    quad.dispose();
    denoise.dispose();
    tracer.dispose();
    sky.dispose();
    renderer.dispose();
  };
  try {
    tracer.setBVHWorker(worker);
    // A small slice each frame leaves the graphics chip free for the rest of the app.
    tracer.tiles.set(3, 3);
    tracer.bounces = 4;
    // Enough to see through a window and out of the other side.
    tracer.transmissiveBounces = 4;
    // Softens the bright specks that glossy surfaces throw off.
    tracer.filterGlossyFactor = 0.5;
    tracer.renderDelay = 0;
    tracer.fadeDuration = 0;
    tracer.minSamples = 1;
    tracer.dynamicLowRes = false;
    tracer.rasterizeScene = false;
    // Only the smoothed picture is drawn, so bare grain never flashes up.
    tracer.renderToCanvas = false;
    await tracer.setSceneAsync(scene, new PerspectiveCamera());
  } catch (error) {
    dispose();
    throw error;
  }

  let drawn = 0;
  return {
    /** Starts the picture again from this camera, at this size in pixels. */
    frame(camera: Camera, width: number, height: number) {
      renderer.setSize(width, height, false);
      tracer.setCamera(camera);
      drawn = 0;
    },
    /** Adds light to the picture. Returns the whole samples now on the canvas. */
    refine() {
      if (drawn >= FINEST) return drawn;
      tracer.renderSample();
      const samples = Math.floor(tracer.samples);
      if (samples > drawn) {
        drawn = samples;
        // Smooths grain, less and less as there is less of it.
        // Rooms stay grainier than the outside, so they are always smoothed hard.
        const strength = view.inside || samples < 32 ? 2 : samples < 128 ? 1 : 0;
        Object.assign(denoise.uniforms, {
          map: { value: tracer.target.texture },
          sigma: { value: [1.2, 2.5, 4][strength] },
          kSigma: { value: 1 },
          threshold: { value: [0.04, 0.09, 0.18][strength] },
        });
        quad.render(renderer);
      }
      return drawn;
    },
    dispose,
  };
}
