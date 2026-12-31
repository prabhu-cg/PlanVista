/** Real captures of the editor, made by `npm run screenshots`. */
export function EditorShot() {
  const alt =
    'The PlanVista editor showing a two-bedroom plan with room areas, doors and windows, drawing tools on the left and a properties panel on the right';
  return (
    <section aria-labelledby="editor-heading" className="border-b border-hairline bg-background">
      <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
        <h2 id="editor-heading" className="max-w-3xl text-4xl md:text-5xl">
          The floor-plan editor, as it is today
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-ink-muted">
          Walls join up, rooms measure themselves, and doors stay in their walls when you move them.
        </p>
        <figure className="mt-12 overflow-hidden rounded-card border border-hairline-strong">
          {(['light', 'dark'] as const).map((theme) => (
            <img
              key={theme}
              src={`/screenshots/editor-${theme}.png`}
              alt={alt}
              width="1280"
              height="800"
              loading="lazy"
              className={`h-auto w-full ${theme === 'light' ? 'dark:hidden' : 'hidden dark:block'}`}
            />
          ))}
        </figure>
        <p className="mt-3 text-sm text-ink-muted">
          A screenshot of the editor with the 2BHK starter plan.
        </p>
      </div>
    </section>
  );
}
