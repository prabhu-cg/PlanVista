/** Placeholder mark (a floor-plan outline). No official logo asset has been supplied. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
        <rect width="32" height="32" rx="6" className="fill-blueprint" />
        <path d="M7 25V7h18v11H13v7z" fill="none" strokeWidth="3" className="stroke-surface" />
      </svg>
      <span className="font-display text-lg font-bold [font-stretch:118%]">PlanVista</span>
    </span>
  );
}
