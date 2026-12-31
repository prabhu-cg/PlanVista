# PlanVista

Imagine. Design. Build.

A browser-based 2D-to-3D home design tool. Local-first: projects are stored in the
browser's IndexedDB, with no account or server.

**Current state: Phase 6 (projects, storage and export).** You can draw or import a plan, see it
in 3D, furnish and style it, manage several projects, and export plans, 3D models, a walkthrough
video or a backup file. Share links are not built, and the website says so.

## Projects and export

The project list shows a card for each, with a drawing of the plan, its size and last change.
**More actions** holds open, rename, duplicate, export, delete and settings, and there is
**Import a project**. Settings covers name, units,
ceiling heights, dimensions and browser storage.

**Export** (in the editor or the list):

- Floor plan as PNG or JPEG, or a PDF report with scaled plans and schedules.
- 3D model as GLB, glTF or OBJ.
- A walkthrough video, 720p or 1080p: a look from outside, then room to room through the doors.
- A `.planvista` project file, for backup or another computer.

Format limitations are listed in [src/export/README.md](src/export/README.md); saving and
recovery in [src/storage/README.md](src/storage/README.md).

## Floors and stairs

**Add floor** (`+` in the editor) can copy the walls below and connect the two with a staircase,
placed in a hall or living room with clear floor at both ends. The **Duplex house** starter plan
has both floors and the stairs ready, and **Multi-storey house** stacks 3 to 10.

## 3D model

Switch between **2D plan** and **3D model** at the top of the editor. Both show the same
project, with one selection and one undo history.

- **Views:** dollhouse, perspective, orthographic, isometric, top down, cutaway and walk through.
- **Camera:** drag to orbit, right-drag to pan, scroll to zoom. With the model focused,
  left/right turn, `+`/`-` zoom and `0` resets. Walking uses `W A S D` and the arrows.
- **Editing:** select a wall, floor, door, window or stair to change its size, position,
  finish or visibility. Stairs are placed on the plan with `U`; the roof is set in
  Properties when nothing is selected.

Stairs can be straight (with up to two rest landings), L-shaped, U-shaped or spiral, turning
either way. L and U stairs turn on landings or winders, and a U can have a gap with a short
middle flight. Walk mode climbs them all.
Gable and hip roofs follow the top floor's outline, with valleys where wings meet.

Limits: where angled walls make an inward corner, a pitched roof covers the surrounding
rectangle instead; walls, doors and stairs are edited by value in 3D, not dragged.

## Interior studio

- **Library** (`F`): search about 65 items in ten categories. Click to place one in the
  selected room, or drag it onto the plan or the 3D floor.
- **Editing:** drag to move (single items sit flat against nearby walls), `[` and `]` turn by
  15° (90° with Shift), and set size, height and finish in Properties. Group, duplicate, delete.
- **Rooms:** pick one of seven styles to furnish it or change only its finishes; set walls,
  floor, ceiling and the ceiling light yourself.
- **Light and picture:** time of day, exposure, shadows, field of view, a quality setting
  (auto, low, medium, high) and **Save picture**.

It is a real-time view, and lamps cast no shadows. **Realistic** path-traces the view while
the camera rests and offers it as a download. It keeps the graphics chip busy, can stay grainy
indoors, and furniture remains simple models.

### Asset licences

Downloaded models and textures are from [Poly Haven](https://polyhaven.com), all CC0 (no
attribution required). Each is listed with author and source in `public/asset-licences.json`.
Other items are built in code. `node scripts/fetch-assets.mjs` downloads them again;
`node scripts/thumbnails.mjs` redraws the library thumbnails (dev server up).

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
| F, [ ]                             | Furniture library, turn furniture                                  |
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
