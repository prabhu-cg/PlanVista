import { Link } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { PlanToModel } from '../components/PlanToModel';

export function Home() {
  useDocumentTitle(null);
  return (
    <>
      <section className="mx-auto max-w-6xl px-6 pt-10 pb-20">
        <div className="grid items-end gap-6 lg:grid-cols-[3fr_2fr] lg:gap-12">
          <h1 className="text-4xl sm:text-6xl">Draw the plan. Stand inside the home.</h1>
          <div>
            <p className="text-lg text-graphite">
              PlanVista is a home design tool that runs in your browser, for homeowners, architects
              and interior designers. It is in early development.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/app/new" className={buttonClass('primary', 'lg')}>
                Start a project
              </Link>
              <Link to="/how-it-works" className={buttonClass('secondary', 'lg')}>
                See how it works
              </Link>
            </div>
          </div>
        </div>
        <div className="mt-12">
          <PlanToModel />
        </div>
      </section>
      <section className="border-t border-rule bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-20 md:grid-cols-2">
          <h2 className="text-3xl">Your plans stay on your computer</h2>
          <p className="max-w-xl text-lg text-graphite">
            Projects are saved in this browser’s own storage. There is no account to create, and
            nothing about your home is uploaded to us. Clearing your browser data removes your
            projects.
          </p>
        </div>
      </section>
    </>
  );
}
