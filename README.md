# PlanVista

Imagine. Design. Build.

A browser-based 2D-to-3D home design tool. Local-first: projects are stored in the
browser's IndexedDB, with no account or server.

**Current state: Phase 1 (design system and marketing website).** You can create projects
with several floors, rename, extend and delete them. Drawing, 3D editing, furnishing and
export are not built, and the website says so.

## Requirements

- Node.js 22.12 or later (developed on 24)
- npm

## Install and run

```bash
npm install
npm run dev        # http://localhost:5190
```

## Scripts

| Command             | What it does                                          |
| ------------------- | ----------------------------------------------------- |
| `npm run dev`       | Development server on port 5190                       |
| `npm run build`     | Type-check and build to `dist/`                       |
| `npm run preview`   | Serve the build on port 4190                          |
| `npm run typecheck` | TypeScript in strict mode                             |
| `npm run lint`      | ESLint, including accessibility and module boundaries |
| `npm run format`    | Prettier                                              |
| `npm test`          | Unit and component tests (Vitest)                     |
| `npm run test:e2e`  | Browser tests against a production build (Playwright) |
| `npm run check`     | Everything except the browser tests                   |

Before the first `test:e2e` run: `npx playwright install chromium`.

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
