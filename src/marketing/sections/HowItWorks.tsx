import { Section, type SectionProps } from '../components/Section';
import { Status } from '../components/Status';

const steps = [
  [
    'Upload or draw your floor plan',
    'Start from an image or PDF you already have, or draw walls to your own measurements.',
  ],
  [
    'Review and correct the detected layout',
    'Check every wall, door and window against the original and fix what was misread.',
  ],
  [
    'Generate your editable 3D home',
    'The model is built from the plan’s dimensions, so what you change in 2D changes in 3D.',
  ],
  [
    'Furnish, style and visualise',
    'Add furniture, choose materials and look around before anything is bought or built.',
  ],
];

export function HowItWorks({ as }: SectionProps) {
  const Step = as === 'h1' ? 'h2' : 'h3';
  return (
    <Section
      id="how-it-works"
      as={as}
      ground="desk"
      title="Four steps from drawing to home"
      intro="This is the workflow PlanVista is being built around. None of the four steps is available yet; today you can set up a project and its floors."
    >
      <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([title, body], index) => (
          <li key={title} className="flex flex-col items-start border-t border-ink-strong pt-4">
            <span aria-hidden="true" className="font-display text-4xl text-primary-text">
              {index + 1}
            </span>
            <Step className="mt-3 !font-sans text-lg !leading-snug !font-semibold !tracking-normal">
              {title}
            </Step>
            <p className="mt-2 mb-4 text-ink-muted">{body}</p>
            <span className="mt-auto">
              <Status value="planned" />
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}
