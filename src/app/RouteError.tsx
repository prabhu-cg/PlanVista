import { useEffect } from 'react';
import { Link, useRouteError } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';

export function RouteError() {
  const error = useRouteError();
  const appError = toAppError(error, 'This page failed to load. Reload to try again.');
  useDocumentTitle('Something went wrong');
  useEffect(() => reportError(error, 'Route error'), [error]);

  return (
    <div className="mx-auto max-w-xl px-6 py-24" role="alert">
      <h1 className="text-3xl">Something went wrong</h1>
      <p className="mt-4 text-graphite">{appError.message}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" className={buttonClass()} onClick={() => window.location.reload()}>
          Reload page
        </button>
        <a href="/" className={buttonClass('secondary')}>
          Go to homepage
        </a>
      </div>
    </div>
  );
}

export function NotFound() {
  useDocumentTitle('Page not found');
  return (
    <div className="mx-auto max-w-xl px-6 py-24">
      <h1 className="text-3xl">Page not found</h1>
      <p className="mt-4 text-graphite">
        There’s nothing at this address. Check the link for typos.
      </p>
      <Link to="/" className={`mt-8 ${buttonClass()}`}>
        Go to homepage
      </Link>
    </div>
  );
}
