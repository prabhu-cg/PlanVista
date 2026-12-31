---
name: PlanVista
description: White paper on a pale butter desk, one amber fill, a serif voice for headlines. Adapted from the Doxa design language.
colors:
  primary: '#e8b923'
  primary-hover: '#d4a615'
  primary-text: '#826400'
  primary-soft: '#faf4df'
  on-primary: '#353335'
  background: '#ffffff'
  desk: '#fcfaf3'
  sand: '#f8f4e4'
  ink: '#4d4a4d'
  ink-strong: '#353335'
  ink-muted: '#6b6b6b'
  hairline: '#ece5cc'
  hairline-strong: '#dccfa6'
  control: '#8a7f6e'
typography:
  display:
    fontFamily: 'Newsreader, Georgia, serif'
    fontWeight: 500
    letterSpacing: '-0.02em'
  body:
    fontFamily: 'DM Sans, ui-sans-serif, system-ui, sans-serif'
    fontWeight: 400
    lineHeight: 1.6
rounded:
  input: '8px'
  menu: '12px'
  card: '20px'
  pill: '9999px'
---

# Design system

Token values, light and dark, are defined only in `src/design-system/tokens.css`.
The source language is [Doxa's DESIGN.md](https://github.com/prabhu-cg/Doxa/blob/main/DESIGN.md);
its organisation branding, boards and drawers are not used here.

## Rules

- **Amber is a fill.** It marks what you can press or have selected. Accent text and focus
  rings use ochre (`primary-text`). Text on amber is charcoal.
- **Desk and paper alternate** on marketing pages, divided by a hairline. No gradients or
  resting shadows.
- **Headings** `h1` and `h2` are Newsreader 500. Small headings inside sheets use DM Sans 600.
- **No eyebrow labels** above headings.
- **Shape:** buttons are pills, inputs 8px, menus 12px, cards and dialogs 20px.
- **Status is visible.** Anything unbuilt carries a `Planned` label.
- **Motion:** the hero walls rise once; dragging the slider ends it. Reduced motion shows
  the finished state.

## Themes

Light (default) and warm charcoal dark, switched by `ThemeToggle` and stored under
`localStorage.theme`. An inline script in `index.html` applies it before first paint.

## Logo

`<Logo variant="horizontal | symbol | icon" tone="auto | light | dark | mono" />`.
The mark is the approved artwork, kept unaltered in `src/design-system/planvista-logo.svg`
(charcoal `#353535`, gold `#D4A615`). On dark backgrounds the charcoal turns off-white; the
gold stays. The file has no wordmark, so "PlanVista" is set in Newsreader beside it. Icons use
a white tile so the mark stays visible on dark tabs. After changing the file, run
`npm run brand-assets`.

## Product imagery

The editor images in `public/screenshots/` are unretouched captures of the running app, made
by `npm run screenshots`; recapture them when the editor changes. The plan and model in the
hero are drawn live from `shared/models/sample-home.ts` and labelled as a demonstration.

## Editor

The drawing is the interface. Chrome sits on `desk`, the canvas on `card`, divided by
hairlines. Walls are solid ink; rooms a paper tint. Amber fills only the active tool and the
selection; ochre marks focus, guides and the measurement being set. Icons are one authored set
(`editor/icons.tsx`, 1.75 stroke). Numbers are tabular. Problems appear as sentences in the
inspector and as dashed danger outlines on the plan, never by colour alone.

**3D** is the same workspace with the canvas swapped, chosen by the amber segmented switch.
The model sits on `background`; its colours are building finishes (`three-d/catalogue.ts`),
not UI tokens. Selection in 3D repeats the plan's: amber fill with ochre edges, seen through
walls. A selected room keeps its finish with an amber tint, since its finish is what is being
chosen.

**Furnishing** adds a library column left of the canvas (an overlay on small screens). On the
plan, items are card-filled outlines with a heavier front edge; ceiling pieces are dashed, and a
clash is a dashed danger outline listed under Checks. Room names take priority over item names.

Every dropdown shares one chevron (`global.css`). Import is a numbered five-step flow; its
review is the editor with the drawing underneath, a tinted banner holding the two decisions,
and dashed ochre outlines on anything recognition was unsure of.

**Projects** are cards in a grid: a thumbnail drawn from the plan on white in both themes, then
name, dimensions and one **More actions** button that lists every action. Delete asks in place.

**New project** is a drawer from the right, opened over whatever page you are on (`/app/new` links to it from the website), with the
create button pinned at its foot.

**Export** is one native dialog with a section per kind of file. Each button names its format;
progress with Cancel stays pinned at the top, and the result is a sentence.
