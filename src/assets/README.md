# assets

The furniture catalogue (`catalogue.ts`), items built from simple solids (`parts.ts`) and the
library panel. Downloaded models are in `public/models`; their licences are in
`public/asset-licences.json`. Materials are in `three-d/catalogue.ts`.

To add an item: add it to `catalogue.ts` with a real size in metres and either a `model` or a
`build`, run the tests, then `node scripts/thumbnails.mjs`.
