# Architecture

One Vite + React + TypeScript application serves both the marketing site and the design
application.

## Modules (`src/`)

| Module          | Responsibility                                       | State  |
| --------------- | ---------------------------------------------------- | ------ |
| `app`           | Entry, routes, configuration, error screens          | In use |
| `marketing`     | Public pages                                         | In use |
| `dashboard`     | Application shell, project list, new project         | In use |
| `editor`        | Workspace: toolbar, tool rail, inspector, save       | In use |
| `floorplan`     | SVG canvas, pointer handling, starter templates      | In use |
| `geometry`      | The floor-plan engine. No UI, no storage             | In use |
| `import`        | Drawing import and recognition                       | In use |
| `storage`       | Dexie database, projects and drawing assets          | In use |
| `shared`        | Data contracts, units, errors, notifications         | In use |
| `design-system` | Tokens, global styles, base components               | In use |
| `three-d`       | 3D generation from the model, viewport, walkthrough  | Built  |
| `assets`        | Furniture catalogue, parametric parts, library panel | In use |
| `interior`      | Room styles, layout rules, assistant interface       | In use |
| `rendering`     | Furniture objects, textures, lighting, quality       | In use |
| `export`        | Images, PDF, 3D files, project file                  | In use |
| `video`         | Walkthrough camera path and recording                | In use |

ESLint enforces that marketing and application code don't import each other, and that
`shared`, `geometry` and `design-system` don't import feature modules.

## Geometry engine

`geometry` holds the single source of truth that both the 2D editor and the 3D view use.

- **Operations are pure** (`operations.ts`): a floor goes in, a new floor comes out. A change
  that isn't allowed throws `AppError('validation')` and nothing is altered.
- **Walls are centrelines** and are never split. A partition that meets a wall part way creates
  a junction that is computed when needed (`topology.ts`).
- **Rooms are derived** (`derive.ts`) from the closed loops of the wall graph, so they can't
  disagree with the walls. A room keeps its id and name while it keeps its walls.
- **Area is net internal area:** the loop inset to the wall faces.
- **Doors and windows** are stored as a host wall and a distance from its start, so they move
  with the wall. They can't cross a corner, a junction or each other.
- **Checks** (`validate.ts`) report open ends, detached walls, crossing or overlapping walls,
  bad room outlines and openings that don't fit.
- **The store** (`store.ts`) holds the project, a 200-step undo history, and emits an event
  naming the changed floors. The 3D view renders the same snapshot.
- `view.ts` converts between plan metres and screen pixels; `snapping.ts` and `hit.ts` keep
  pointer maths out of the components.

## The editor

The canvas is SVG, not Konva: a home plan is at most a few hundred shapes, SVG is testable
and themeable with the same tokens, and hit testing lives in `geometry` either way.
Everything is drawn in screen pixels so strokes and text stay the same size at any zoom.

The project is loaded once; after that the store owns it and saves 300 ms after the last
change, and when the page is hidden. Objects on the canvas are also listed in the inspector,
and walls and rooms can be entered as numbers, so the pointer isn't required.

## Import and recognition

Each stage is a module in `src/import/` (see its README). Vector PDFs are read from their
own lines and text and are never rasterised for recognition; images and scanned PDFs go
through OpenCV in a web worker, then Tesseract for lettering. Both produce the same `Evidence`
(strokes, text, and an "is anything drawn here" test) in metres, so the rules in
`interpret.ts` are shared and testable without a browser. A model-based recogniser would be
another producer of `Evidence`.

A line becomes a wall only if it is drawn thick or has a partner line a wall's width away.
Gaps between walls in line become windows (lines across the gap), doors (a swing arc), or a
low-confidence door (no symbol, up to 1.5 m). Confidence values are fixed per rule, not
statistical probabilities. The result is built with the same geometry operations as the
editor, so anything those refuse is left out and reported.

The traced image is stored in the `assets` table and referenced by `floor.reference`.

## Routing

React Router with a data router. Every layout and page is loaded lazily, so it gets its
own chunk. Marketing and application routes have separate layouts: the marketing site is
spacious with alternating bands, the application is dense and flat. Both use the same tokens.

After each build, `scripts/static-heads.ts` writes an HTML file per public page with its own
title and description, from `marketing/seo.ts`. Page bodies are still rendered in the browser.

## Data

- Contracts: `shared/models/types.ts`. Zod schemas in `schema.ts` are typed against them,
  so the two can't silently drift.
- Lengths are metres. Plan x is right, y is down; z is up. Three.js mapping is
  `(x, y, z)` to `(x, z, y)`. A project's `units` changes only how lengths are shown and typed.
- A `Project` holds `floors`; each floor holds its walls, rooms, openings and furniture.
  Rooms and openings refer to walls by id, so a shared wall exists once.
- The `Window` interface shadows the DOM `Window` type in files that import it. The name
  follows the specification.
- `schemaVersion` is 2. `shared/models/migrate.ts` upgrades version 1 (millimetres) when the
  database opens. A change to the stored shape needs a new version and a migration.
- Storage is reached only through `storage/project-repository.ts`. Records are validated on
  every read and write. A damaged record is reported and left untouched.

Autosave, recovery and preferences are described in [src/storage](../src/storage/README.md).

## Export and video

One description of the plan (`export/plan-drawing.ts`) drives images, the PDF and thumbnails, so
they can't disagree; thumbnails are drawn when shown and never stored. The 3D exports and the
video build a plain three.js scene from the same `generate.ts` geometry as the view, and share
its lighting (`rendering/light-scene.ts`). `video/tour.ts` is a pure function from the project to
camera positions, tested to cross walls only at doorways. Formats and their limits are in
[src/export](../src/export/README.md).

| Library    | Licence | Used for                               |
| ---------- | ------- | -------------------------------------- |
| fflate     | MIT     | Project files and zipped OBJ           |
| jsPDF      | MIT     | The PDF report                         |
| mediabunny | MPL-2.0 | Writing MP4 and WebM through WebCodecs |

All three load only when used.

## Errors and notifications

`AppError` carries a code and a message safe to show. Route error boundaries catch render
and loading failures. `useNotify` shows messages in a live region; errors stay until
dismissed. `reportError` is the single logging point.

## Design system

See [DESIGN.md](../DESIGN.md). `tokens.css` is the only definition of interface colours;
Tailwind's default palette is removed. The exceptions are fixed brand colours in the logo and
material samples, which are content. Fonts are bundled, so the app makes no third-party requests.

## Decisions

| Decision                                        | Reason                                                                        |
| ----------------------------------------------- | ----------------------------------------------------------------------------- |
| TypeScript 6.0, not 7                           | `typescript-eslint` doesn't support 7 yet.                                    |
| ESLint 9, although end-of-life                  | `eslint-plugin-jsx-a11y` doesn't support 10. Revisit when it does.            |
| Tailwind without shadcn/ui                      | Three small components don't need it. Add it when dialogs or menus do.        |
| Three.js with React Three Fiber, no drei        | Only orbit controls are needed, and three ships them.                         |
| polygon-clipping                                | Wall outlines, openings and slabs are polygon differences and unions.         |
| Lazy loading for OpenCV (15 MB), PDF.js and OCR | Only downloaded when a drawing of that kind is imported.                      |
| SVG for the plan editor, not Konva              | See "The editor".                                                             |
| SVG for the homepage model                      | Keeps WebGL out of the marketing bundle. It uses the real geometry functions. |

## The 3D model

`three-d/generate.ts` is a pure function from the project to triangle lists; it has no React
or WebGL, so its geometry is unit-tested. Nothing 3D is saved. An unchanged floor keeps its
object identity in the store, so its meshes are reused and only edited floors are rebuilt.

- Walls are mitred outlines, trimmed against each other at T-junctions and crossings, then
  extruded in horizontal bands. In each band the openings that cross it are subtracted, which
  leaves real holes with reveals, sills and heads. No runtime solid-geometry library.
- Pitched roofs split the outline into its maximal rectangles, give each a simple roof and
  keep the highest surface at every point, which forms the valleys between wings.
- Walking takes the floor or stair tread nearest in height, within one step of 40 cm, so
  stairs can't be entered from the side and floors aren't there over a stairwell.
- Cutaway stops the extrusion at the chosen height, so cut walls stay closed.
- 3D editing calls the same geometry operations as the plan. A new ceiling height restacks
  the floors above in the store.
- `Floor.stairs`, `Project.roof`, `hidden` and opening finishes are optional fields, so
  existing projects need no migration.

## Interior and rendering

- Furniture is data (`Floor.furniture`): a catalogue key, position, turn, size and optional
  finish. Placement, snapping and clash checks are pure functions in `geometry/furniture.ts`.
- Catalogue items are either downloaded CC0 models or boxes and cylinders built in code
  (`assets/parts.ts`), where no suitable model was found. Models are scaled to the item's size.
- Styles choose real finishes and catalogue items; `interior/arrange.ts` places them by rules.
- `interior/assistant.ts` is the seam for a future AI. A proposal holds only finishes and
  furniture, so it cannot express a change to walls, doors or windows, and nothing is applied
  until the person asks. No AI is used today.
- Lighting is a sun from the time of day, a generated studio environment, and point lights for
  rooms and lamps. Ambient occlusion (GTAO) runs at high quality only.
- `three` is held at 0.187: 0.188 removed the WebGL ambient occlusion pass.

## Known limits

- Room lamps cast no shadows, so light can pass through walls into the next room.
- Layout rules cover common rectangular rooms. In a tight or odd-shaped room some pieces are
  left out rather than placed badly.
- Clash checks compare footprints and heights, not the exact shape of a model.

- Painter's-order sorting in the homepage drawing is adequate for the sample home only. The
  editor's 3D view will use Three.js.
- Walls are straight. There are no curves.
- A room that isn't a rectangle is reshaped by dragging its walls, not by width and depth.
- The editor has no pinch-to-zoom; on touch screens use the zoom buttons and the Pan tool.
  Precise drawing is designed for a pointer and keyboard.
- Exports run on the main thread, yielding between steps so progress and Cancel keep working;
  writing a very large model still pauses the page briefly.
- A video is filmed in the open tab. Browsers slow hidden tabs, so keep it in front.
- Two tabs editing the same project overwrite each other: the last save wins.
- Undo history and the clipboard last until the editor is closed.
- Wall corners are closed by extending wall ends, not by true mitring.
- Privacy and terms pages are drafts and need legal review.
- Recognition is tuned on generated plans. Expect corrections on real drawings. Hatched walls,
  curves, furniture and very skewed scans are not handled.
- Slanted walls in images are found with a Hough transform and are less accurate than square
  ones.
- SVG and DXF are not supported; `ingest.ts` is where they would be added.
- An import under review is not saved; leaving the page discards it.
