/** Where the sun is at an hour of the day. Plan up is north, so it rises to plan right. */
export interface Sun {
  /** Unit vector toward the sun, in three.js coordinates. */
  direction: [number, number, number];
  /** 0 at night, 1 at noon. */
  strength: number;
  color: string;
}

export function sunAt(hour: number): Sun {
  const arc = (Math.PI * (hour - 6)) / 12;
  const height = Math.sin(arc);
  const elevation = Math.max(0, height) * ((65 * Math.PI) / 180);
  return {
    direction: [
      Math.cos(arc) * Math.cos(elevation),
      Math.sin(elevation),
      Math.abs(Math.sin(arc)) * Math.cos(elevation),
    ],
    strength: Math.max(0, Math.min(1, height * 1.6)),
    // Low sun is warmer.
    color: height < 0.35 ? '#ffc58a' : '#fff6e8',
  };
}

export const warmthColors = { warm: '#ffd2a1', neutral: '#fff1de', cool: '#dbe8ff' } as const;
