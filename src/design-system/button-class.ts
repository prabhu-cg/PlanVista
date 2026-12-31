export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-blueprint text-surface hover:bg-blueprint-deep',
  secondary: 'border border-control bg-surface text-ink hover:border-ink',
  quiet: 'text-blueprint underline-offset-4 hover:underline',
  danger: 'bg-danger text-surface hover:bg-ink',
};

export function buttonClass(variant: ButtonVariant = 'primary', size: 'md' | 'lg' = 'md'): string {
  const sizing = size === 'lg' ? 'min-h-12 px-6 text-base' : 'min-h-10 px-4 text-sm';
  return `inline-flex items-center justify-center gap-2 rounded-md font-semibold disabled:opacity-50 ${sizing} ${variants[variant]}`;
}
