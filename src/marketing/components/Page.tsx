import type { ReactNode } from 'react';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';

/** Shared frame for the text-led marketing pages. */
export function Page({
  title,
  heading,
  intro,
  children,
}: {
  title: string;
  heading: string;
  intro: string;
  children: ReactNode;
}) {
  useDocumentTitle(title);
  return (
    <div className="mx-auto max-w-6xl px-6 pt-12 pb-24">
      <h1 className="max-w-3xl text-4xl sm:text-5xl">{heading}</h1>
      <p className="mt-5 max-w-2xl text-lg text-graphite">{intro}</p>
      <div className="mt-14">{children}</div>
    </div>
  );
}

export function Prose({ sections }: { sections: { heading: string; body: string }[] }) {
  return (
    <div className="max-w-2xl space-y-10">
      {sections.map((section) => (
        <section key={section.heading}>
          <h2 className="text-xl">{section.heading}</h2>
          <p className="mt-3">{section.body}</p>
        </section>
      ))}
    </div>
  );
}
