import { useEffect } from 'react';

/** For application and error screens. Public pages use `usePageMeta`. */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · PlanVista`;
  }, [title]);
}
