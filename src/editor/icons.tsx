/** One drawn set: 24px grid, 1.75 stroke. */
const paths = {
  select: 'M5 3l6 17 2.5-6.5L20 11z',
  wall: 'M3 17 17 3l4 4L7 21H3z',
  room: 'M4 4h16v16H4zM4 14h7',
  door: 'M5 21V3M5 21h16M5 3a18 18 0 0 1 16 18',
  window: 'M3 9h18v6H3zM3 12h18',
  dimension: 'M3 7v10M21 7v10M3 12h18M7 9l-3 3 3 3M17 9l3 3-3 3',
  text: 'M5 6V4h14v2M12 4v16M9 20h6',
  pan: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  zoom: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5M8 11h6M11 8v6',
  undo: 'M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10',
  redo: 'M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  paste: 'M9 4h6v3H9zM9 5H5v16h14V5h-4',
  duplicate: 'M9 9h11v11H9zM5 15H4V4h11v1M14.5 12v5M12 14.5h5',
  remove: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  grid: 'M4 4h16v16H4zM4 10h16M4 16h16M10 4v16M16 4v16',
  snap: 'M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4zM5 8h4M15 8h4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  drawing: 'M4 4h16v16H4zM4 16l5-5 4 4 2-2 5 5M15 8.5h.010',
  join: 'M4 7h8v10h8M9 4v6M15 14v6',
  stairs: 'M3 21h4v-4h4v-4h4V9h4V5h2',
  panel: 'M4 4h16v16H4zM15 4v16',
  download: 'M12 3v12M7 11l5 5 5-5M4 20h16',
  sofa: 'M6 11V7h12v4M3 11h3v4h12v-4h3v7H3zM6 18v2M18 18v2',
};

export type IconName = keyof typeof paths;

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
