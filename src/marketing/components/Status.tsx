export type Availability = 'available' | 'partial' | 'planned';

const styles: Record<Availability, [string, string]> = {
  available: ['Available now', 'border-transparent bg-primary-soft text-primary-text'],
  partial: ['Partly available', 'border-transparent bg-primary-soft text-primary-text'],
  planned: ['Planned', 'border-hairline-strong text-ink-muted'],
};

export function Status({ value }: { value: Availability }) {
  const [label, style] = styles[value];
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${style}`}
    >
      {label}
    </span>
  );
}
