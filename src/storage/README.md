# storage

The only way to the browser's database (Dexie over IndexedDB).

| Table         | Holds                                                     |
| ------------- | --------------------------------------------------------- |
| `projects`    | Project data, validated on every read and write           |
| `assets`      | Imported drawings as blobs, never base64 inside a project |
| `preferences` | Grid and snapping, and each project's last 3D view        |

The theme and 3D quality stay in `localStorage`: both are needed before the database opens.

**Interrupted sessions.** Changes save 300 ms after the last edit. If the page closes with a
change not yet stored, a copy goes to `localStorage` (`journal.ts`) and is restored on the next
open when it is newer than the record. A copy too large for `localStorage` is skipped. The
browser also asks before closing while a change is unsaved.

**Failures.** The save status shows "Saving", "Saved" or a failure with **Retry save**. A full
store says so and suggests exporting and deleting projects.
