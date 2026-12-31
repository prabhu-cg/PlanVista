import type { ReactNode } from 'react';

/** Text pages: a single paper sheet on the desk. */
export function Document({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="border-b border-hairline bg-desk">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="text-4xl md:text-5xl">{title}</h1>
        <p className="mt-4 text-lg text-ink-muted">{intro}</p>
        <div className="mt-10 space-y-8 rounded-card border border-hairline bg-card p-6 sm:p-10">
          {children}
        </div>
      </div>
    </div>
  );
}

export function Block({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="!font-sans text-base !font-semibold !tracking-normal">{heading}</h2>
      <div className="mt-2 max-w-prose text-ink-muted">{children}</div>
    </section>
  );
}
