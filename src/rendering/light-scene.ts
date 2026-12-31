/** Sun, sky, surroundings and lamps for any scene, shared by the 3D view and the video. */
import {
  ACESFilmicToneMapping,
  DirectionalLight,
  HemisphereLight,
  PMREMGenerator,
  PointLight,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { sunAt } from './daylight';
import { qualities, type Quality } from './quality';

export interface Lamp {
  key: string;
  at: [number, number, number];
  color: string;
  intensity: number;
}

export interface LightSetup {
  quality: Quality;
  hour: number;
  exposure: number;
  shadows: boolean;
  /** The sphere the sun's shadows must cover. */
  centre: [number, number, number];
  radius: number;
  lamps: Lamp[];
}

/** Adds the lighting and returns a function that takes it away again. */
export function lightScene(scene: Scene, renderer: WebGLRenderer, setup: LightSetup) {
  const { quality, hour, exposure, shadows, centre, radius, lamps } = setup;
  const level = qualities[quality];
  const sun = sunAt(hour);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;

  const sky = new HemisphereLight(
    '#eef4ff',
    '#8a847a',
    (level.environment ? 0.55 : 1.1) * (0.25 + 0.75 * sun.strength),
  );
  const light = new DirectionalLight(sun.color, 2 * sun.strength);
  const [x, y, z] = sun.direction;
  const reach = radius * 2;
  light.position.set(centre[0] + x * reach, centre[1] + y * reach, centre[2] + z * reach);
  light.target.position.set(...centre);
  light.target.updateMatrixWorld();
  light.castShadow = shadows && level.shadowMap > 0;
  light.shadow.mapSize.set(level.shadowMap || 512, level.shadowMap || 512);
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.03;
  const camera = light.shadow.camera;
  camera.left = camera.bottom = -radius * 1.2;
  camera.right = camera.top = radius * 1.2;
  camera.near = 0.1;
  camera.far = radius * 4;
  camera.updateProjectionMatrix();

  const points = lamps.slice(0, level.lamps).map((lamp) => {
    // Lamps matter more as the daylight goes.
    const point = new PointLight(lamp.color, lamp.intensity * (1 - 0.6 * sun.strength), 9, 1.6);
    point.position.set(...lamp.at);
    return point;
  });
  scene.add(sky, light, ...points);

  let release = () => {};
  if (level.environment) {
    const generator = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const target = generator.fromScene(room, 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.12 + 0.3 * sun.strength;
    release = () => {
      scene.environment = null;
      target.dispose();
      generator.dispose();
    };
  }
  return () => {
    scene.remove(sky, light, ...points);
    light.dispose();
    for (const point of points) point.dispose();
    release();
  };
}
