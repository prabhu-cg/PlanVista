/** A camera at eye height that follows where the person has walked and is looking. */
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import type { Point } from '@/shared/models/types';

export interface Stance {
  at: Point;
  /** Radians. 0 looks toward plan right. */
  heading: number;
  pitch: number;
  /** How high the walker's feet are. */
  z: number;
}

export function WalkRig({ stance, height }: { stance: Stance; height: number }) {
  const set = useThree((s) => s.set);
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const { size, camera: previous } = get();
    const camera = new PerspectiveCamera(70, size.width / size.height, 0.05, 500);
    camera.rotation.order = 'YXZ';
    set({ camera });
    return () => set({ camera: previous });
  }, [get, set]);

  useEffect(() => {
    const camera = get().camera;
    camera.position.set(stance.at.x, height, stance.at.y);
    // A camera looks down its own -z, and plan y runs along world z.
    camera.rotation.set(stance.pitch, -stance.heading - Math.PI / 2, 0);
    invalidate();
  }, [stance, height, get, invalidate]);

  return null;
}
