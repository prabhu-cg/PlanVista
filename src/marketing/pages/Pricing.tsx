import { Link } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { Page } from '../components/Page';

export function Pricing() {
  return (
    <Page
      title="Pricing"
      heading="Free to start, with a Pro plan to come"
      intro="PlanVista will be freemium. You can use everything that exists today at no cost."
    >
      <div className="grid max-w-4xl gap-6 md:grid-cols-[3fr_2fr]">
        <section className="rounded-md border-2 border-ink bg-surface p-8">
          <h2 className="text-2xl">Free</h2>
          <p className="mt-2 font-display text-4xl font-bold">No charge</p>
          <ul className="mt-6 list-disc space-y-2 pl-5">
            <li>Projects stored in your browser</li>
            <li>Multiple floors per project</li>
            <li>No account or card needed</li>
          </ul>
          <Link to="/app/new" className={`mt-8 ${buttonClass()}`}>
            Start a project
          </Link>
        </section>
        <section className="rounded-md border border-dashed border-control p-8">
          <h2 className="text-2xl">Pro</h2>
          <p className="mt-2 font-semibold">Not yet available</p>
          <p className="mt-6 text-graphite">
            Its price and contents haven’t been decided. Nothing can be purchased on this site.
          </p>
        </section>
      </div>
    </Page>
  );
}
