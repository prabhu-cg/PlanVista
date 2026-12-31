# export

Everything that takes a project out of the browser. All of it runs on the device.

| File              | Makes                                                           |
| ----------------- | --------------------------------------------------------------- |
| `plan-drawing.ts` | The plan as shapes in metres, shared by images, PDF, thumbnails |
| `plan-image.ts`   | PNG and JPEG of one floor, 3000 px on the long side             |
| `report.ts`       | A4 PDF: summary, scaled plan per floor, schedules               |
| `scene.ts`        | The 3D model as a three.js scene                                |
| `models.ts`       | GLB, glTF (one file, embedded) and OBJ (zip with MTL, textures) |
| `project-file.ts` | The `.planvista` project file, and reading it back              |
| `share.ts`        | The interface a future share-link service would implement       |

The walkthrough video is in `src/video/`.

## The project file, version 1

A zip holding `manifest.json` (format, version, project details, asset and reference lists),
`project.json` (geometry, floors, rooms, openings, furniture, materials, cameras, render
settings) and `assets/` (imported drawings, as binary files).

Reading one validates it against the project schema, migrating older project data first. A newer
format version is refused with a message. Files over 200 MB or 500 entries are refused before
unpacking. An imported project gets new ids, so it never overwrites one already saved.

Catalogue furniture and textures ship with the app and are referenced by key, not copied into
the file.

## Format limitations

- **OBJ** has no hierarchy, physically based materials or lights: colours and colour textures
  only. It repeats every copy of an item, so above 4 million triangles it is refused with a
  message to use GLB.
- **PDF** uses the built-in Helvetica, so characters outside Latin-1 print as `?`. The stated
  scale holds only when printed at 100%.
- **GLB and glTF** carry geometry, materials and textures in metres, y up. Lights, the sky and
  camera are not included, so another viewer lights the model its own way.
- **Video** is the real-time renderer filmed frame by frame: MP4 (H.264) where the browser can
  encode it, otherwise WebM. It is not photorealistic, has no sound, and needs WebCodecs.
- **Share links** don't exist. `shareProvider` is `null`; a future one would upload the project
  file and return a link, without the free product depending on it.
