/** How much the 3D view asks of the machine. Chosen per device, not saved in the project. */
export type Quality = 'low' | 'medium' | 'high';
export type QualityChoice = Quality | 'auto';

const KEY = 'viewQuality';

export const qualities: Record<
  Quality,
  {
    dpr: number;
    shadowMap: number;
    textures: boolean;
    environment: boolean;
    ao: boolean;
    lamps: number;
  }
> = {
  low: { dpr: 1, shadowMap: 0, textures: false, environment: false, ao: false, lamps: 3 },
  medium: { dpr: 1.5, shadowMap: 1024, textures: true, environment: true, ao: false, lamps: 8 },
  high: { dpr: 2, shadowMap: 2048, textures: true, environment: true, ao: true, lamps: 16 },
};

export interface Hardware {
  renderer: string;
  cores: number;
  memory: number;
  touch: boolean;
}

export function suggestQuality({ renderer, cores, memory, touch }: Hardware): Quality {
  if (/swiftshader|llvmpipe|software/i.test(renderer)) return 'low';
  const weak = cores <= 4 || memory <= 4;
  if (weak) return touch ? 'low' : 'medium';
  return touch ? 'medium' : 'high';
}

export function detectQuality(): Quality {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  return suggestQuality({
    renderer: info ? String(gl?.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '',
    cores: navigator.hardwareConcurrency || 4,
    memory: (navigator as { deviceMemory?: number }).deviceMemory ?? 8,
    touch: window.matchMedia?.('(pointer: coarse)').matches ?? false,
  });
}

export function savedQuality(): QualityChoice {
  const value = localStorage.getItem(KEY);
  return value === 'low' || value === 'medium' || value === 'high' ? value : 'auto';
}

export const saveQuality = (choice: QualityChoice) => localStorage.setItem(KEY, choice);
