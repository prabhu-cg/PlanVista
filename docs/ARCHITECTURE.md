# Architecture

One Vite + React + TypeScript application serves both the marketing site and the design
application.

## Modules (`src/`)

| Module                                                              | Responsibility                                       | State       |
| ------------------------------------------------------------------- | ---------------------------------------------------- | ----------- |
| `app`                                                               | Entry, routes, configuration, error screens          | In use      |
| `marketing`                                                         | Public pages                                         | In use      |
| `dashboard`                                                         | Application shell, project list, new project         | In use      |
| `editor`                                                            | Design editor (project and floor setup so far)       | Partial     |
| `geometry`                                                          | Measurement, wall solids, projection. Pure functions | Partial     |
| `storage`                                                           | Dexie database and project repository                | In use      |
| `shared`                                                            | Data contracts, errors, notifications, hooks         | In use      |
| `design-system`                                                     | Tokens, global styles, base components               | In use      |
| `floorplan`, `three-d`, `interior`, `assets`, `rendering`, `export` | See each README                                      | Not started |

ESLint enforces that marketing and application code don't import each other, and that
`shared`, `geometry` and `design-system` don't import feature modules.

## Routing

React Router with a data router. Every layout and page is loaded lazily, so it gets its
own chunk. Marketing and application routes have separate layouts: the marketing site is
spacious with alternating bands, the application is dense and flat. Both use the same tokens.

After each build, `scripts/static-heads.ts` writes an HTML file per public page with its own
title and description, from `marketing/seo.ts`. Page bodies are still rendered in the browser.

## Data

- Contracts: `shared/models/types.ts`. Zod schemas in `schema.ts` are typed against them,
  so the two can't silently drift.
- Lengths are millimetres. Plan x is right, y is down; z is up. Three.js mapping will be
  `(x, y, z)` to `(x, z, y)` in metres.
- A `Project` holds `floors`; each floor holds its walls, rooms, openings and furniture.
  Rooms and openings refer to walls by id, so a shared wall exists once.
- The `Window` interface shadows the DOM `Window` type in files that import it. The name
  follows the specification.
- `schemaVersion` is 1. A change to the stored shape needs a new version and a migration.
- Storage is reached only through `storage/project-repository.ts`. Records are validated on
  every read and write. A damaged record is reported and left untouched.

## Errors and notifications

`AppError` carries a code and a message safe to show. Route error boundaries catch render
and loading failures. `useNotify` shows messages in a live region; errors stay until
dismissed. `reportError` is the single logging point.

## Design system

See [DESIGN.md](../DESIGN.md). `tokens.css` is the only definition of interface colours;
Tailwind's default palette is removed. The exceptions are fixed brand colours in the logo and
material samples, which are content. Fonts are bundled, so the app makes no third-party requests.

## Decisions

| Decision                                            | Reason                                                                        |
| --------------------------------------------------- | ----------------------------------------------------------------------------- |
| TypeScript 6.0, not 7                               | `typescript-eslint` doesn't support 7 yet.                                    |
| ESLint 9, although end-of-life                      | `eslint-plugin-jsx-a11y` doesn't support 10. Revisit when it does.            |
| Tailwind without shadcn/ui                          | Three small components don't need it. Add it when dialogs or menus do.        |
| No Three.js, Konva, OpenCV, PDF.js or Tesseract yet | Nothing uses them in this phase.                                              |
| SVG for the homepage model                          | Keeps WebGL out of the marketing bundle. It uses the real geometry functions. |

## Known limits

- Painter's-order sorting in the homepage drawing is adequate for the sample home only. The
  editor's 3D view will use Three.js.
- Wall corners are closed by extending wall ends, not by true mitring.
- Privacy and terms pages are drafts and need legal review.
