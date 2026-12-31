/** Holds the open project in a geometry store and saves every change to this browser. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createGeometryStore, type GeometryStore } from '@/geometry/store';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import type { Project } from '@/shared/models/types';
import { clearJournal, writeJournal } from '@/storage/journal';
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
  const retry = useRef<() => void>(undefined);

  useEffect(() => {
    if (!persist) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: Project | null = null;
    /** The newest change not yet known to be stored. */
    let unsaved: Project | null = null;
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
          if (unsaved !== project) return;
          unsaved = null;
          clearJournal(project.id);
          setSaveState('saved');
        } catch (error) {
          reportError(error, 'Save project');
          setSaveState('failed');
          onError(toAppError(error).message);
        }
      });
    };
    const change = (project: Project) => {
      pending = unsaved = project;
      setSaveState('saving');
      clearTimeout(timer);
      timer = setTimeout(flush, DELAY_MS);
    };
    retry.current = () => {
      if (!unsaved) return;
      change(unsaved);
      flush();
    };
    const unsubscribe = store.subscribe(({ project }) => change(project));
    const leaving = () => {
      if (unsaved) writeJournal(unsaved);
      flush();
    };
    const hidden = () => document.visibilityState === 'hidden' && leaving();
    // Browsers ask before closing only while there is something to lose.
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved) event.preventDefault();
    };
    window.addEventListener('pagehide', leaving);
    window.addEventListener('beforeunload', warn);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      flush();
      unsubscribe();
      window.removeEventListener('pagehide', leaving);
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [store, onError, persist]);

  const retrySave = useCallback(() => retry.current?.(), []);
  return { store, saveState, retrySave, ...snapshot };
}
