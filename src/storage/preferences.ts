/** Editor preferences and each project's last 3D view. Losing them is harmless. */
import { z } from 'zod';
import { reportError } from '@/shared/errors/report-error';
import { database } from './database';

const point = z.object({ x: z.number(), y: z.number(), z: z.number() });

export const viewSchema = z.object({
  mode: z.enum(['dollhouse', 'perspective', 'orthographic', 'isometric', 'top', 'cutaway', 'walk']),
  viewpoint: z.enum(['corner', 'front', 'back', 'left', 'right']),
  /** Plan coordinates, z up. */
  position: point.optional(),
  target: point.optional(),
  zoom: z.number().positive().optional(),
});
export type SavedView = z.infer<typeof viewSchema>;

const editorSchema = z.object({ grid: z.boolean(), snap: z.boolean() });
export type EditorPreferences = z.infer<typeof editorSchema>;

async function read<T>(key: string, schema: z.ZodType<T>): Promise<T | undefined> {
  try {
    const record = await database.preferences.get(key);
    return schema.safeParse(record?.value).data;
  } catch (error) {
    reportError(error, 'Read preference');
    return undefined;
  }
}

async function write(key: string, value: unknown) {
  try {
    await database.preferences.put({ key, value });
  } catch (error) {
    reportError(error, 'Save preference');
  }
}

export const getEditorPreferences = () => read('editor', editorSchema);
export const saveEditorPreferences = (value: EditorPreferences) => write('editor', value);
export const getView = (projectId: string) => read(`view:${projectId}`, viewSchema);
export const saveView = (projectId: string, value: SavedView) => write(`view:${projectId}`, value);
