/** Sets up the camera and controls for the chosen view. */
import { useEffect, useImperativeHandle, type Ref } from 'react';
import { useThree } from '@react-three/fiber';
import { OrthographicCamera, PerspectiveCamera, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type ViewMode =
  'dollhouse' | 'perspective' | 'orthographic' | 'isometric' | 'top' | 'cutaway' | 'walk';
export type Viewpoint = 'corner' | 'front' | 'back' | 'left' | 'right';

export interface Bounds {
  centre: [number, number, number];
  radius: number;
}

export interface Pose {
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
}

export interface CameraActions {
  turn: (degrees: number) => void;
  zoom: (factor: number) => void;
}

const directions: Record<Viewpoint, [number, number, number]> = {
  corner: [0.8, 0.9, 1],
  front: [0, 0.45, 1],
  back: [0, 0.45, -1],
  left: [-1, 0.45, 0],
  right: [1, 0.45, 0],
};

export function CameraRig({
  mode,
  viewpoint,
  bounds,
  resetKey,
  restore,
  onMoved,
  ref,
}: {
  mode: Exclude<ViewMode, 'walk'>;
  viewpoint: Viewpoint;
  bounds: Bounds;
  /** Changing this re-frames the model. Edits alone leave the camera where it is. */
  resetKey: string;
  /** Where the camera was left, used once in place of the usual framing. */
  restore: () => Pose | undefined;
  onMoved: (pose: Pose) => void;
  ref: Ref<CameraActions>;
}) {
  const gl = useThree((s) => s.gl);
  const set = useThree((s) => s.set);
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const rig = useThree((s) => s.controls) as OrbitControls | null;

  useEffect(() => {
    const { size, camera: previous } = get();
    const centre = new Vector3(...bounds.centre);
    const flat = mode === 'top' || mode === 'orthographic' || mode === 'isometric';
    const direction = new Vector3(
      ...(mode === 'top'
        ? ([0, 1, 0.0001] as const)
        : // Equal angles to all three axes.
          mode === 'isometric'
          ? ([1, 1, 1] as const)
          : mode === 'dollhouse' && viewpoint === 'corner'
            ? ([0.6, 1.3, 1] as const)
            : directions[viewpoint]),
    );
    // An orthographic side is a true elevation, looked at level.
    if (mode === 'orthographic' && viewpoint !== 'corner') direction.y = 0;
    direction.normalize();
    const camera = flat
      ? new OrthographicCamera(
          -size.width / 2,
          size.width / 2,
          size.height / 2,
          -size.height / 2,
          0.1,
          2000,
        )
      : new PerspectiveCamera(40, size.width / size.height, 0.1, 2000);
    const distance = flat
      ? bounds.radius * 4
      : bounds.radius / Math.sin((20 * Math.PI) / 180) / Math.min(1, size.width / size.height);
    camera.position.copy(centre).addScaledVector(direction, distance);
    camera.lookAt(centre);
    if (camera instanceof OrthographicCamera) {
      camera.zoom = Math.min(size.width, size.height) / (bounds.radius * 2);
      camera.updateProjectionMatrix();
    }
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.copy(centre);
    controls.enableRotate = mode !== 'top';
    controls.screenSpacePanning = true;
    const saved = restore();
    if (saved) {
      camera.position.set(...saved.position);
      controls.target.set(...saved.target);
      camera.zoom = saved.zoom;
      camera.updateProjectionMatrix();
    }
    controls.addEventListener('change', () => {
      invalidate();
      onMoved({
        position: camera.position.toArray(),
        target: controls.target.toArray(),
        zoom: camera.zoom,
      });
    });
    controls.update();
    set({ camera, controls });
    invalidate();
    return () => {
      controls.dispose();
      set({ camera: previous, controls: null });
    };
    // Bounds are read when the view is (re)framed, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, viewpoint, resetKey, gl, get, set, invalidate]);

  useImperativeHandle(
    ref,
    () => ({
      turn(degrees) {
        if (!rig || mode === 'top') return;
        const offset = rig.object.position.clone().sub(rig.target);
        const spherical = new Spherical().setFromVector3(offset);
        spherical.theta += (degrees * Math.PI) / 180;
        rig.object.position.copy(rig.target).add(offset.setFromSpherical(spherical));
        rig.update();
      },
      zoom(factor) {
        if (!rig) return;
        const camera = rig.object;
        if (camera instanceof OrthographicCamera) {
          camera.zoom *= factor;
          camera.updateProjectionMatrix();
        } else {
          camera.position.sub(rig.target).divideScalar(factor).add(rig.target);
        }
        rig.update();
        invalidate();
      },
    }),
    [rig, mode, invalidate],
  );

  return null;
}
