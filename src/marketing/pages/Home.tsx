import { Link } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { EditorShot } from '../components/EditorShot';
import { ProductPreview } from '../components/ProductPreview';
import { Features } from '../sections/Features';
import { HowItWorks } from '../sections/HowItWorks';
import { Pricing } from '../sections/Pricing';
import { UseCases } from '../sections/UseCases';
import { usePageMeta } from '../usePageMeta';

export function Home() {
  usePageMeta('/');
  return (
    <>
      <section aria-labelledby="hero-heading" className="bg-desk">
        <div className="mx-auto grid max-w-6xl items-end gap-8 px-6 pt-12 pb-12 md:pt-20 lg:grid-cols-[6fr_5fr] lg:gap-16">
          <h1 id="hero-heading" className="text-5xl !leading-none sm:text-7xl">
            Your floor plan. <span className="text-primary-text">Brought to life.</span>
          </h1>
          <div>
            <p className="max-w-lg text-lg text-ink-muted">
              Transform 2D floor plans into editable 3D homes. Design interiors, explore your spaces
              and visualise your dream home before you build.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/app/new" className={buttonClass('primary', 'lg')}>
                Start designing
              </Link>
              <Link to="/features" className={buttonClass('outline', 'lg')}>
                Explore features
              </Link>
            </div>
            <p className="mt-4 max-w-lg text-sm text-ink-muted">
              In early development: you can draw or import a floor plan, furnish it, walk through it
              in 3D, render a still with bounced light and export it today. Share links aren’t
              available yet.
            </p>
          </div>
        </div>
      </section>
      {/* The preview sheet straddles the hard edge between desk and paper. */}
      <div id="product" className="relative border-b border-hairline pb-16">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-2/5 bg-desk" />
        <div className="relative mx-auto max-w-6xl px-6">
          <ProductPreview />
        </div>
      </div>
      <EditorShot />
      <HowItWorks />
      <Features />
      <UseCases />
      <Pricing />
      <section aria-labelledby="final-heading" className="bg-desk">
        <div className="mx-auto flex max-w-6xl flex-col items-center px-6 py-24 text-center">
          <h2 id="final-heading" className="max-w-2xl text-4xl md:text-6xl">
            Your next home starts with a plan.
          </h2>
          <Link to="/app/new" className={`mt-8 ${buttonClass('primary', 'lg')}`}>
            Start designing
          </Link>
        </div>
      </section>
    </>
  );
}
