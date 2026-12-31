/**
 * Renders the tour one frame at a time and encodes it in the browser. Because frames aren't
 * captured live, the video is smooth however long each one takes to draw.
 */
import {
  BufferTarget,
  CanvasSource,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
} from 'mediabunny';
import {
  Box3,
  Color,
  HalfFloatType,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { breathe } from '@/export/download';
import { buildScene } from '@/export/scene';
import { lightScene } from '@/rendering/light-scene';
import { detectQuality, qualities, savedQuality } from '@/rendering/quality';
import { AppError } from '@/shared/errors/app-error';
import type { Project } from '@/shared/models/types';
import { lampsIn } from '@/three-d/view3d/lamps';
import { buildTour, type TourOptions } from './tour';

export const resolutions = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
} as const;

export type Resolution = keyof typeof resolutions;

export interface RecordOptions {
  resolution: Resolution;
  fps?: number;
  tour?: Omit<TourOptions, 'fps'>;
  onProgress?: (fraction: number, stage: string) => void;
  signal?: AbortSignal;
}

export async function recordWalkthrough(project: Project, options: RecordOptions) {
  const { resolution, fps = 30, onProgress, signal } = options;
  const { width, height } = resolutions[resolution];
  if (typeof VideoEncoder === 'undefined') {
    throw new AppError('unknown', 'This browser can’t encode video. Try a current Chrome or Edge.');
  }
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'vp8'], { width, height });
  if (!codec) throw new AppError('unknown', 'This browser can’t encode video at this size.');
  const frames = buildTour(project, { fps, ...options.tour });
  if (!frames.length) {
    throw new AppError('validation', 'Draw at least one room before making a walkthrough.');
  }

  onProgress?.(0, 'Building the home');
  const { group } = await buildScene(project, { signal });
  const roof = group.getObjectByName('Roof');
  const scene = new Scene();
  scene.background = new Color('#cfdcea');
  scene.add(group);

  // The video uses the best this machine is likely to manage, unless low quality was chosen.
  const chosen = savedQuality();
  const quality = chosen === 'auto' ? detectQuality() : chosen;
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = qualities[quality].shadowMap > 0;
  // Nothing in the scene moves, so shadows are worked out once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const box = new Box3().setFromObject(group);
  const centre = box.getCenter(new Vector3());
  const settings = project.renderSettings;
  const unlight = lightScene(scene, renderer, {
    quality,
    hour: settings.timeOfDay,
    exposure: settings.exposure ?? 1,
    shadows: settings.shadows,
    centre: [centre.x, centre.y, centre.z],
    radius: Math.max(2, box.getSize(new Vector3()).length() / 2),
    lamps: lampsIn(project.floors, true),
  });
  const camera = new PerspectiveCamera(settings.fieldOfView ?? 70, width / height, 0.05, 500);

  let composer: EffectComposer | undefined;
  if (qualities[quality].ao) {
    const target = new WebGLRenderTarget(width, height, { samples: 4, type: HalfFloatType });
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    const occlusion = new GTAOPass(scene, camera, width, height);
    occlusion.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.5, thickness: 0.5, scale: 1 });
    occlusion.blendIntensity = 0.85;
    composer.addPass(occlusion);
    composer.addPass(new OutputPass());
  }

  const output = new Output({
    format: codec === 'avc' ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(canvas, { codec, bitrate: QUALITY_HIGH });
  try {
    output.addVideoTrack(source, { frameRate: fps });
    await output.start();
    for (const [i, frame] of frames.entries()) {
      signal?.throwIfAborted();
      // Door leaves would stand in the camera's way, and the roof hides nothing from inside.
      if (roof) roof.visible = true;
      for (const level of group.children) {
        for (const node of level.children) {
          if (node.userData.kind === 'door') node.visible = frame.outside;
        }
      }
      camera.fov = frame.outside ? 45 : (settings.fieldOfView ?? 70);
      camera.updateProjectionMatrix();
      camera.position.set(...frame.eye);
      camera.lookAt(...frame.target);
      if (composer) composer.render();
      else renderer.render(scene, camera);
      await source.add(i / fps, 1 / fps);
      if (i % 5 === 0) {
        onProgress?.(i / frames.length, 'Filming');
        await breathe();
      }
    }
    onProgress?.(1, 'Finishing');
    await output.finalize();
    const buffer = output.target.buffer;
    if (!buffer) throw new AppError('unknown', 'The video couldn’t be made.');
    return {
      blob: new Blob([buffer], { type: codec === 'avc' ? 'video/mp4' : 'video/webm' }),
      extension: codec === 'avc' ? 'mp4' : 'webm',
      seconds: frames.length / fps,
    };
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  } finally {
    unlight();
    composer?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
