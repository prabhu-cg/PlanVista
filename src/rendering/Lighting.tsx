/** Sun, sky, surroundings, exposure and the lamps in each room. */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { ACESFilmicToneMapping, DirectionalLight, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { sunAt } from './daylight';
import { qualities, type Quality } from './quality';

export interface Lamp {
  key: string;
  at: [number, number, number];
  color: string;
  intensity: number;
}

export function Lighting({
  quality,
  hour,
  exposure,
  shadows,
  centre,
  radius,
  lamps,
}: {
  quality: Quality;
  hour: number;
  exposure: number;
  shadows: boolean;
  centre: [number, number, number];
  radius: number;
  lamps: Lamp[];
}) {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const sunLight = useRef<DirectionalLight>(null);
  const level = qualities[quality];
  const sun = sunAt(hour);
  const cast = shadows && level.shadowMap > 0;

  useEffect(() => {
    const renderer = get().gl;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = exposure;
    invalidate();
  }, [get, exposure, invalidate]);

  useEffect(() => {
    if (!level.environment) return;
    const { scene } = get();
    const generator = new PMREMGenerator(gl);
    const target = generator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = target.texture;
    invalidate();
    return () => {
      scene.environment = null;
      target.dispose();
      generator.dispose();
    };
  }, [gl, get, level.environment, invalidate]);

  useEffect(() => {
    get().scene.environmentIntensity = 0.12 + 0.3 * sun.strength;
    invalidate();
  }, [get, sun.strength, invalidate]);

  useLayoutEffect(() => {
    const light = sunLight.current;
    if (!light) return;
    const [x, y, z] = sun.direction;
    const reach = radius * 2;
    light.position.set(centre[0] + x * reach, centre[1] + y * reach, centre[2] + z * reach);
    light.target.position.set(...centre);
    light.target.updateMatrixWorld();
    const camera = light.shadow.camera;
    camera.left = camera.bottom = -radius * 1.2;
    camera.right = camera.top = radius * 1.2;
    camera.near = 0.1;
    camera.far = radius * 4;
    camera.updateProjectionMatrix();
    light.shadow.map?.dispose();
    light.shadow.map = null;
    invalidate();
  }, [sun.direction, centre, radius, level.shadowMap, invalidate]);

  return (
    <>
      <hemisphereLight
        args={[
          '#eef4ff',
          '#8a847a',
          (level.environment ? 0.55 : 1.1) * (0.25 + 0.75 * sun.strength),
        ]}
      />
      <directionalLight
        ref={sunLight}
        color={sun.color}
        intensity={2 * sun.strength}
        castShadow={cast}
        shadow-mapSize={[level.shadowMap || 512, level.shadowMap || 512]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {lamps.slice(0, level.lamps).map((lamp) => (
        <pointLight
          key={lamp.key}
          position={lamp.at}
          color={lamp.color}
          // Lamps matter more as the daylight goes.
          intensity={lamp.intensity * (1 - 0.6 * sun.strength)}
          distance={9}
          decay={1.6}
        />
      ))}
    </>
  );
}
