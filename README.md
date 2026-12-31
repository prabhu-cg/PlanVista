# PlanVista

Imagine. Design. Build.

A browser-based 2D-to-3D home design tool. Local-first: projects are stored in the
browser's IndexedDB, with no account or server.

**Current state: Phase 2 (2D floor-plan editor).** You can draw walls and rooms, place doors
and windows, measure and annotate, work in metric or imperial over several floors, and start
from five editable templates. Plan upload, 3D, furnishing and export are not built, and the
website says so.

## Requirements

- Node.js 22.12 or later (developed on 24)
- npm

## Install and run

```bash
npm install
npm run dev        # http://localhost:5190
```

## Scripts

| Command               | What it does                                          |
| --------------------- | ----------------------------------------------------- |
| `npm run dev`         | Development server on port 5190                       |
| `npm run build`       | Type-check and build to `dist/`                       |
| `npm run preview`     | Serve the build on port 4190                          |
| `npm run typecheck`   | TypeScript in strict mode                             |
| `npm run lint`        | ESLint, including accessibility and module boundaries |
| `npm run format`      | Prettier                                              |
| `npm test`            | Unit and component tests (Vitest)                     |
| `npm run test:e2e`    | Browser tests against a production build (Playwright) |
| `npm run check`       | Everything except the browser tests                   |
| `npm run screenshots` | Recapture the website's editor images (dev server up) |

Before the first `test:e2e` run: `npx playwright install chromium`.

## Editor shortcuts

| Keys                               | Action                                                     |
| ---------------------------------- | ---------------------------------------------------------- |
| V W R D N M T H Z                  | Select, Wall, Room, Door, Window, Measure, Text, Pan, Zoom |
| Ctrl/⌘ Z, Ctrl/⌘ Shift Z or Ctrl Y | Undo, redo                                                 |
| Ctrl/⌘ C, V, D, A                  | Copy, paste, duplicate, select all                         |
| Delete                             | Delete the selection                                       |
| Arrows (Shift for larger steps)    | Nudge the selection, with the plan focused                 |
| G, S                               | Grid, snapping                                             |
| + - 0                              | Zoom in, zoom out, fit                                     |
| Space drag, wheel                  | Pan                                                        |
| Ctrl/⌘ wheel                       | Zoom                                                       |
| Digits then Enter                  | Exact length while drawing a wall                          |

## Configuration

`.env.development` and `.env.production` hold `VITE_APP_NAME` and `VITE_LOG_LEVEL`,
validated in `src/app/config.ts`. Set `VITE_SITE_URL` to the public address when
building for production: it adds canonical links, social card tags and `sitemap.xml`. Put local overrides in `.env.local`. Anything prefixed
`VITE_` is public.

## Deployment

The build is static. The host must serve `index.html` for unknown paths so that nested
routes load directly; `vercel.json` does this for Vercel.

## Documentation

- [Product](PRODUCT.md)
- [Design system](DESIGN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Repository audit](docs/AUDIT.md)
