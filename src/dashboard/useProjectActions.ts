/** Runs a change to saved projects and says how it went. */
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { useNotify } from '@/shared/notifications/context';

export function useProjectActions() {
  const notify = useNotify();
  return async (work: () => Promise<string>, failure: string) => {
    try {
      const message = await work();
      if (message) notify(message, 'success');
      return true;
    } catch (error) {
      reportError(error, failure);
      notify(toAppError(error, failure).message, 'error');
      return false;
    }
  };
}
