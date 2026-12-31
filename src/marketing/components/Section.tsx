import type { ReactNode } from 'react';

export interface SectionProps {
  /** `h1` when the section is a whole page. */
  as?: 'h1' | 'h2';
}

export function Section({
  id,
  as: Heading = 'h2',
  title,
  intro,
  ground = 'background',
  children,
}: SectionProps & {
  id?: string;
  title: string;
  intro?: string;
  ground?: 'background' | 'desk';
  children?: ReactNode;
}) {
  const headingId = `${id ?? 'page'}-heading`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={`border-b border-hairline ${ground === 'desk' ? 'bg-desk' : 'bg-background'}`}
    >
      <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
        <Heading id={headingId} className="max-w-3xl text-4xl md:text-5xl">
          {title}
        </Heading>
        {intro && <p className="mt-4 max-w-2xl text-lg text-ink-muted">{intro}</p>}
        {children && <div className="mt-12">{children}</div>}
      </div>
    </section>
  );
}
