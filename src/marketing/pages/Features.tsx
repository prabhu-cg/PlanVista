import { Page } from '../components/Page';

const groups = [
  {
    heading: 'Available now',
    items: [
      ['Projects in your browser', 'Create, rename and delete projects without an account.'],
      ['Multiple floors', 'Set up each storey of a home with its own ceiling height.'],
    ],
  },
  {
    heading: 'Planned',
    items: [
      ['2D floor plan editor', 'Draw walls and rooms, then place doors and windows.'],
      ['Plan import', 'Trace over an image or PDF of an existing drawing.'],
      ['3D view', 'Walk through the home generated from your plan.'],
      ['Interiors', 'Furnish rooms and choose materials.'],
      ['Images and export', 'Render views and take your design elsewhere.'],
    ],
  },
];

export function Features() {
  return (
    <Page
      title="Features"
      heading="What PlanVista does"
      intro="PlanVista is being built in stages. This page separates what works today from what is still to come."
    >
      <div className="space-y-14">
        {groups.map((group) => (
          <section key={group.heading} className="grid gap-6 md:grid-cols-[1fr_2fr]">
            <h2 className="text-2xl">{group.heading}</h2>
            <dl className="divide-y divide-rule border-y border-rule">
              {group.items.map(([term, detail]) => (
                <div key={term} className="grid gap-1 py-4 sm:grid-cols-2 sm:gap-6">
                  <dt className="font-semibold">{term}</dt>
                  <dd className="text-graphite">{detail}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Page>
  );
}
