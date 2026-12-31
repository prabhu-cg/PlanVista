export type Tool =
  'select' | 'wall' | 'room' | 'door' | 'window' | 'stairs' | 'dimension' | 'text' | 'pan' | 'zoom';

export const tools: { id: Tool; label: string; key: string; hint: string }[] = [
  {
    id: 'select',
    label: 'Select',
    key: 'v',
    hint: 'Click to select, Shift-click to add, drag empty space to box-select. Drag to move.',
  },
  {
    id: 'wall',
    label: 'Wall',
    key: 'w',
    hint: 'Click or drag to draw. Type a length and press Enter. Shift keeps 45°. Esc ends.',
  },
  { id: 'room', label: 'Room', key: 'r', hint: 'Drag a rectangle, or click two opposite corners.' },
  { id: 'door', label: 'Door', key: 'd', hint: 'Click a wall to place a door.' },
  { id: 'window', label: 'Window', key: 'n', hint: 'Click a wall to place a window.' },
  { id: 'stairs', label: 'Stairs', key: 'u', hint: 'Click where the bottom step starts.' },
  {
    id: 'dimension',
    label: 'Measure',
    key: 'm',
    hint: 'Click two points, then click where the dimension line should sit.',
  },
  { id: 'text', label: 'Text', key: 't', hint: 'Click to add a note.' },
  { id: 'pan', label: 'Pan', key: 'h', hint: 'Drag to move around. Or hold Space with any tool.' },
  { id: 'zoom', label: 'Zoom', key: 'z', hint: 'Click to zoom in, Alt-click to zoom out.' },
];

/** Snapping step in metres: 10 cm, or 6 inches. */
export const gridSizeFor = (units: 'metric' | 'imperial') => (units === 'metric' ? 0.1 : 0.1524);
