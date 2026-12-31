/** Soft contact shading in corners and under furniture. Takes over drawing the frame. */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { HalfFloatType, Vector2, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';

export function AmbientOcclusion() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  const composer = useMemo(() => {
    const pixels = gl.getDrawingBufferSize(new Vector2());
    const target = new WebGLRenderTarget(pixels.x, pixels.y, { samples: 4, type: HalfFloatType });
    const made = new EffectComposer(gl, target);
    made.addPass(new RenderPass(scene, camera));
    const occlusion = new GTAOPass(scene, camera, size.width, size.height);
    occlusion.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.5, thickness: 0.5, scale: 1 });
    occlusion.blendIntensity = 0.85;
    made.addPass(occlusion);
    made.addPass(new OutputPass());
    made.setSize(size.width, size.height);
    return made;
  }, [gl, scene, camera, size.width, size.height]);

  useEffect(() => {
    invalidate();
    return () => composer.dispose();
  }, [composer, invalidate]);

  useFrame(() => composer.render(), 1);
  return null;
}
