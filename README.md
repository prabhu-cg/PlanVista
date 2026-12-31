# PlanVista

Imagine. Design. Build.

A browser-based 2D-to-3D home design tool. Local-first: projects are stored in the
browser's IndexedDB, with no account or server.

**Current state: Phase 3 (plan import).** You can draw walls and rooms, place doors and
windows, measure and annotate, work in metric or imperial over several floors, start from five
editable templates, and import a PNG, JPG or PDF drawing and correct what was recognised. The same plan is shown as a 3D model (see below). Furnishing, rendering and export are
not built, and the website says so.

## 3D model

Switch between **2D plan** and **3D model** at the top of the editor. Both show the same
project, with one selection and one undo history.

- **Views:** dollhouse, perspective, orthographic, top down, cutaway and walk through.
- **Camera:** drag to orbit, right-drag to pan, scroll to zoom. With the model focused,
  left/right turn, `+`/`-` zoom and `0` resets. Walking uses `W A S D` and the arrows.
- **Editing:** select a wall, floor, door, window or stair to change its size, position,
  finish or visibility. Stairs are placed on the plan with `U`; the roof is set in
  Properties when nothing is selected.

Stairs can be straight (with up to two rest landings), L-shaped, U-shaped or spiral, turning
either way. L and U stairs turn on landings or winders, and a U can have a gap with a short
middle flight. Walk mode climbs them all.
Gable and hip roofs follow the top floor's outline, with valleys where wings meet.

Limits: where angled walls make an inward
corner, a pitched roof covers the surrounding rectangle instead; objects are not dragged in
3D, only edited by value; there are no textures, shadows or furniture yet.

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

## Importing a drawing

`/app/import`: choose a file, crop and straighten it, mark a known distance, then review what
was found over the original drawing. A plan is created only after one measurement is checked.

It works best on clean drawings with walls drawn solid or as two parallel lines, straight and
axis-aligned. Photos of paper, hand sketches, curved walls and busy drawings with furniture or
hatching will need correction or tracing. The test plans in `e2e/fixtures/` are generated
(`node scripts/sample-plans.mjs`); accuracy on real-world drawings has not been measured.

`npm run dev` and `npm run build` first copy the text-recognition files into `public/vendor/`,
so nothing is fetched from a CDN. Only English labels are read.

## Editor shortcuts

| Keys                               | Action                                                             |
| ---------------------------------- | ------------------------------------------------------------------ |
| V W R D N U M T H Z                | Select, Wall, Room, Door, Window, Stairs, Measure, Text, Pan, Zoom |
| Ctrl/⌘ Z, Ctrl/⌘ Shift Z or Ctrl Y | Undo, redo                                                         |
| Ctrl/⌘ C, V, D, A                  | Copy, paste, duplicate, select all                                 |
| Delete                             | Delete the selection                                               |
| Arrows (Shift for larger steps)    | Nudge the selection, with the plan focused                         |
| G, S                               | Grid, snapping                                                     |
| + - 0                              | Zoom in, zoom out, fit                                             |
| Space drag, wheel                  | Pan                                                                |
| Ctrl/⌘ wheel                       | Zoom                                                               |
| Digits then Enter                  | Exact length while drawing a wall                                  |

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
