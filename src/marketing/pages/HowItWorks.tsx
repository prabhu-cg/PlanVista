import { Page } from '../components/Page';

const steps = [
  ['Create a project', 'Name it and say how many floors the home has. This works today.'],
  ['Lay out each floor', 'Draw walls and rooms, or trace an existing plan. Planned.'],
  ['Add doors and windows', 'Openings attach to walls and keep their position. Planned.'],
  ['View it in 3D', 'The model is generated from your measurements, not guessed by AI. Planned.'],
  ['Furnish and present', 'Add furniture and materials, then render and export. Planned.'],
];

export function HowItWorks() {
  return (
    <Page
      title="How it works"
      heading="From a flat drawing to a room you can picture"
      intro="The workflow PlanVista is being built around, and how far along each step is."
    >
      <ol className="max-w-2xl space-y-8">
        {steps.map(([heading, body], index) => (
          <li key={heading} className="grid grid-cols-[3rem_1fr] gap-4">
            <span aria-hidden="true" className="font-display text-3xl font-bold text-blueprint">
              {index + 1}
            </span>
            <div>
              <h2 className="text-xl">{heading}</h2>
              <p className="mt-2 text-graphite">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </Page>
  );
}
