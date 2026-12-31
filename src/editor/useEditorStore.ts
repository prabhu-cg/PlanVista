/** Holds the open project in a geometry store and saves every change to this browser. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createGeometryStore, type GeometryStore } from '@/geometry/store';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import type { Project } from '@/shared/models/types';
import { saveProject } from '@/storage/project-repository';

export type SaveState = 'saved' | 'saving' | 'failed';

const DELAY_MS = 300;

export function useEditorStore(
  initial: Project,
  onError: (message: string) => void,
  /** False while reviewing an import: nothing is written until the person confirms. */
  persist = true,
) {
  const [store] = useState<GeometryStore>(() => createGeometryStore(initial));
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);

  useEffect(() => {
    if (!persist) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: Project | null = null;
    // Writes run one after another so an older one can't land last.
    let queue = Promise.resolve();
    const flush = () => {
      clearTimeout(timer);
      const project = pending;
      if (!project) return;
      pending = null;
      queue = queue.then(async () => {
        try {
          await saveProject(project);
          if (!pending) setSaveState('saved');
        } catch (error) {
          reportError(error, 'Save project');
          setSaveState('failed');
          onError(toAppError(error).message);
        }
      });
    };
    const unsubscribe = store.subscribe(({ project }) => {
      pending = project;
      setSaveState('saving');
      clearTimeout(timer);
      timer = setTimeout(flush, DELAY_MS);
    });
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      flush();
      unsubscribe();
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, [store, onError, persist]);

  return { store, saveState, ...snapshot };
}
