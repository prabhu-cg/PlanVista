# import

Turns an uploaded drawing into editable geometry. Each stage is its own module:

| Stage                                  | Module                                |
| -------------------------------------- | ------------------------------------- |
| File ingestion                         | `ingest.ts`, `pdf.ts`                 |
| Preparation (rotate, crop, scale)      | `prepare.ts`                          |
| Image preprocessing                    | `preprocess.ts`, `bars.ts`            |
| Recognition                            | `recognise.ts`, `worker.ts`, `ocr.ts` |
| Geometry interpretation and confidence | `interpret.ts`                        |
| Geometry building and validation       | `build.ts`                            |
| User correction                        | `ui/`, using the editor               |

A future model-based recogniser only has to produce the same `Evidence` as `recognise.ts`.
