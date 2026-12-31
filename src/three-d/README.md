# three-d

The 3D model of a project. `generate.ts` turns the architectural model into triangles and has
no React or WebGL in it; `view3d/` draws them. The model is never stored: it is rebuilt from
the project whenever that changes.

| Module          | Contents                                                  |
| --------------- | --------------------------------------------------------- |
| `footprints.ts` | Mitred, non-overlapping wall outlines                     |
| `mesh.ts`       | Triangles with correct winding and normals                |
| `generate.ts`   | Walls with openings, slabs, rooms, joinery, stairs, roofs |
| `roof.ts`       | Gable and hip roofs over any right-angled outline         |
| `walk.ts`       | Walkthrough collision and stair climbing                  |
| `catalogue.ts`  | Finishes                                                  |
| `view3d/`       | Scene, cameras and view controls                          |
