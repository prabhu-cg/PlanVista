/**
 * The single source of truth while a project is open. The 2D editor renders from it, and a
 * 3D view can subscribe to the same geometry events.
 */
import type { Floor, Project } from '@/shared/models/types';
import { restack } from './stairs';

export interface GeometryEvent {
  type: 'change' | 'undo' | 'redo';
  /** Floors whose geometry differs from before. */
  floorIds: string[];
  project: Project;
}

const HISTORY_LIMIT = 200;

export function createGeometryStore(initial: Project) {
  let project = initial;
  let past: Project[] = [];
  let future: Project[] = [];
  const listeners = new Set<(event: GeometryEvent) => void>();
  let snapshot = { project, canUndo: false, canRedo: false };

  const publish = (type: GeometryEvent['type'], before: Project) => {
    snapshot = { project, canUndo: past.length > 0, canRedo: future.length > 0 };
    const floorIds = [...new Set([...before.floors, ...project.floors].map((f) => f.id))].filter(
      (id) => before.floors.find((f) => f.id === id) !== project.floors.find((f) => f.id === id),
    );
    listeners.forEach((listener) => listener({ type, floorIds, project }));
  };

  /** Records one undoable change. A change that returns the same object is ignored. */
  const update = (change: (current: Project) => Project) => {
    const changed = change(project);
    if (changed === project) return;
    // A new ceiling height moves every floor above.
    const next = restack(changed);
    const before = project;
    past = [...past.slice(1 - HISTORY_LIMIT), before];
    future = [];
    project = next;
    publish('change', before);
  };

  return {
    subscribe(listener: (event: GeometryEvent) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    update,
    updateFloor(floorId: string, change: (floor: Floor) => Floor) {
      update((current) => {
        const floor = current.floors.find((f) => f.id === floorId);
        if (!floor) return current;
        const next = change(floor);
        if (next === floor) return current;
        return { ...current, floors: current.floors.map((f) => (f.id === floorId ? next : f)) };
      });
    },
    undo() {
      const previous = past.pop();
      if (!previous) return;
      const before = project;
      future.push(before);
      project = previous;
      publish('undo', before);
    },
    redo() {
      const next = future.pop();
      if (!next) return;
      const before = project;
      past.push(before);
      project = next;
      publish('redo', before);
    },
  };
}

export type GeometryStore = ReturnType<typeof createGeometryStore>;
