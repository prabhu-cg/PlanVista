import { describe, expect, it } from 'vitest';
import { sunAt } from './daylight';
import { qualities, suggestQuality } from './quality';

describe('quality', () => {
  const desktop = { renderer: 'Apple M2', cores: 8, memory: 16, touch: false };

  it('drops to the reduced mode on software or weak touch devices', () => {
    expect(suggestQuality(desktop)).toBe('high');
    expect(suggestQuality({ ...desktop, renderer: 'Google SwiftShader' })).toBe('low');
    expect(suggestQuality({ ...desktop, cores: 4, touch: true })).toBe('low');
    expect(suggestQuality({ ...desktop, cores: 4 })).toBe('medium');
    expect(suggestQuality({ ...desktop, touch: true })).toBe('medium');
    expect(qualities.low).toMatchObject({ shadowMap: 0, textures: false, ao: false });
  });
});

describe('daylight', () => {
  it('rises in the east, peaks at noon and goes out at night', () => {
    expect(sunAt(9).direction[0]).toBeGreaterThan(0);
    expect(sunAt(15).direction[0]).toBeLessThan(0);
    expect(sunAt(12).strength).toBe(1);
    expect(sunAt(0).strength).toBe(0);
  });
});
