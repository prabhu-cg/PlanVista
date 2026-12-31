/**
 * The approved PlanVista mark. `planvista-logo.svg` is the supplied file, unaltered; this
 * component only swaps its two colours to suit the background. The icons and social card are
 * rendered from the same file by `npm run brand-assets`.
 */
import artwork from './planvista-logo.svg?raw';

const shapes = artwork
  .replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '')
  .replaceAll('fill="#353535"', 'fill="currentColor"')
  .replaceAll('fill="#D4A615"', 'style="fill: var(--logo-accent)"');

export type LogoTone = 'auto' | 'light' | 'dark' | 'mono';

/** `light` and `dark` name the background the logo sits on. */
const tones: Record<LogoTone, { mark: string; word: string }> = {
  auto: { mark: 'text-logo-ink [--logo-accent:#d4a615]', word: 'text-ink-strong' },
  light: { mark: 'text-[#353535] [--logo-accent:#d4a615]', word: 'text-[#353535]' },
  dark: { mark: 'text-[#faf8f2] [--logo-accent:#d4a615]', word: 'text-[#faf8f2]' },
  mono: { mark: 'text-current [--logo-accent:currentColor]', word: 'text-current' },
};

interface Props {
  variant?: 'horizontal' | 'symbol' | 'icon';
  tone?: LogoTone;
  /** Sets the tagline directly under the wordmark (horizontal logo only). */
  tagline?: boolean;
  className?: string;
}

function Mark({ className, label }: { className: string; label?: string }) {
  return (
    <svg
      viewBox="0 0 199 128"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      // A static file from this repository, not user content.
      dangerouslySetInnerHTML={{ __html: shapes }}
    />
  );
}

export function Logo({
  variant = 'horizontal',
  tone = 'auto',
  tagline = false,
  className = '',
}: Props) {
  const colours = tones[tone];

  if (variant === 'icon') {
    // Compact application icon: the mark in its own colours on a white tile.
    return (
      <span
        role="img"
        aria-label="PlanVista"
        className={`inline-flex size-10 items-center justify-center rounded-input bg-[#ffffff] ${className}`}
      >
        <Mark className={`w-[84%] ${tones.light.mark}`} />
      </span>
    );
  }

  if (variant === 'symbol') {
    return <Mark className={`h-10 w-auto ${colours.mark} ${className}`} label="PlanVista" />;
  }

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Mark className={`h-8 w-auto ${colours.mark}`} />
      <span className="flex flex-col gap-1">
        <span className={`font-display text-2xl leading-none font-medium ${colours.word}`}>
          PlanVista
        </span>
        {tagline && (
          <span className="text-xs leading-none text-ink-muted">Imagine. Design. Build.</span>
        )}
      </span>
    </span>
  );
}
