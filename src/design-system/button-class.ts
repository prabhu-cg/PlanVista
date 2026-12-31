export type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-hover',
  outline: 'border border-hairline-strong bg-card text-ink-strong hover:bg-sand',
  ghost: 'text-ink-strong hover:bg-sand',
  danger: 'border border-danger bg-card text-danger hover:bg-danger-soft',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3.5 text-sm',
  md: 'min-h-10 px-4 text-sm',
  lg: 'min-h-12 px-6 text-base',
};

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return `inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[background-color,scale] duration-150 active:scale-[0.98] disabled:opacity-50 ${sizes[size]} ${variants[variant]}`;
}
