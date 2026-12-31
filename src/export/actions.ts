/** Each export from start to download. The heavy libraries are fetched only when used. */
import type { Project } from '@/shared/models/types';
import { getView, type SavedView } from '@/storage/preferences';
import { getProjectAssets } from '@/storage/project-repository';
import { download, fileName } from './download';

export interface Job {
  onProgress: (fraction: number, stage: string) => void;
  signal: AbortSignal;
}

export async function exportImage(project: Project, floorId: string, type: 'png' | 'jpeg') {
  const { planImage } = await import('./plan-image');
  const floor = project.floors.find((f) => f.id === floorId) ?? project.floors[0];
  if (!floor) return;
  const blob = await planImage(floor, project.units, `image/${type}`);
  download(blob, fileName(`${project.name} - ${floor.name}`, type === 'png' ? 'png' : 'jpg'));
}

export async function exportReport(project: Project) {
  const { floorReport } = await import('./report');
  download(floorReport(project).output('blob'), fileName(`${project.name} - report`, 'pdf'));
}

export async function exportModel(
  project: Project,
  format: 'glb' | 'gltf' | 'obj',
  furniture: boolean,
  { onProgress, signal }: Job,
): Promise<string> {
  const [{ buildScene }, models] = await Promise.all([import('./scene'), import('./models')]);
  const { group, missing } = await buildScene(project, {
    furniture,
    signal,
    onProgress: (done, total) => onProgress((done / total) * 0.8, 'Building the model'),
  });
  onProgress(0.85, 'Writing the file');
  const blob =
    format === 'glb'
      ? await models.toGlb(group)
      : format === 'gltf'
        ? await models.toGltf(group)
        : await models.toObjZip(
            group,
            (done) => onProgress(0.8 + done * 0.2, 'Writing the file'),
            signal,
          );
  signal.throwIfAborted();
  download(blob, fileName(project.name, format === 'obj' ? 'obj.zip' : format));
  return missing.length ? `Left out, because they couldn’t be loaded: ${missing.join(', ')}.` : '';
}

/** The last 3D view travels in the file as the project's camera. */
function withCamera(project: Project, view: SavedView | undefined): Project {
  const floor = project.floors[0];
  if (!view?.position || !view.target || !floor) return project;
  return {
    ...project,
    cameras: [
      ...project.cameras.filter((c) => c.id !== 'last-view'),
      {
        id: 'last-view',
        name: view.mode,
        floorId: floor.id,
        position: view.position,
        target: view.target,
        fieldOfView: 40,
      },
    ],
  };
}

export async function exportProject(project: Project) {
  const { packProject, EXTENSION } = await import('./project-file');
  const assets = await getProjectAssets(project.id);
  const file = await packProject(withCamera(project, await getView(project.id)), assets);
  download(file, fileName(project.name, EXTENSION));
}
