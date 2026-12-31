/** Keeps the 3D view's lighting in step with the settings. */
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { lightScene, type LightSetup } from './light-scene';

export function Lighting({ quality, hour, exposure, shadows, centre, radius, lamps }: LightSetup) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const { scene, gl } = get();
    const remove = lightScene(scene, gl, {
      quality,
      hour,
      exposure,
      shadows,
      centre,
      radius,
      lamps,
    });
    invalidate();
    return remove;
  }, [get, invalidate, quality, hour, exposure, shadows, centre, radius, lamps]);

  return null;
}
