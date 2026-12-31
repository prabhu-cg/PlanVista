import { Link } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { Section, type SectionProps } from '../components/Section';

export function Pricing({ as }: SectionProps) {
  const Plan = as === 'h1' ? 'h2' : 'h3';
  const plan = '!font-sans text-lg !font-semibold !tracking-normal';
  return (
    <Section
      id="pricing"
      as={as}
      title="Free to start"
      intro="Everything that works today costs nothing. A Pro plan will come later."
    >
      <div className="grid max-w-4xl gap-6 md:grid-cols-[3fr_2fr]">
        <div className="flex flex-col items-start rounded-card border border-hairline-strong bg-card p-8">
          <Plan className={plan}>Free</Plan>
          <p className="mt-2 font-display text-4xl text-ink-strong">No charge</p>
          <ul className="mt-6 mb-8 list-disc space-y-2 pl-5 marker:text-primary-text">
            <li>2D floor-plan editor with starter plans</li>
            <li>Import from PNG, JPG and PDF drawings</li>
            <li>Projects saved in your browser</li>
            <li>Several floors in each project</li>
            <li>No account or card</li>
          </ul>
          <Link to="/app/new" className={`mt-auto ${buttonClass('outline', 'lg')}`}>
            Create a free project
          </Link>
        </div>
        <div className="rounded-card border border-dashed border-hairline-strong p-8">
          <Plan className={plan}>Pro</Plan>
          <p className="mt-2 font-display text-4xl text-ink-muted">Not yet available</p>
          <p className="mt-6 text-ink-muted">
            Its price and contents haven’t been decided. Nothing can be bought on this site.
          </p>
        </div>
      </div>
    </Section>
  );
}
