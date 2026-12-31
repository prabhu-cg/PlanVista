import type { ReactNode } from 'react';
import { polygonArea } from '@/geometry/measure';
import { sampleFloor } from '@/shared/models/sample-home';
import { FloorDrawing } from '../components/FloorDrawing';
import { Section } from '../components/Section';

const squareMetres = (mm2: number) => `${(mm2 / 1e6).toFixed(1)} m²`;

function AreaSchedule() {
  const rows = sampleFloor.rooms.map((r) => [r.name, polygonArea(r.polygon)] as const);
  const total = rows.reduce((sum, [, area]) => sum + area, 0);
  return (
    <table className="w-full text-left tabular-nums">
      <caption className="pb-3 text-left text-sm text-ink-muted">
        Room areas calculated from the sample flat
      </caption>
      <tbody>
        {rows.map(([name, area]) => (
          <tr key={name} className="border-t border-hairline">
            <th scope="row" className="py-3 font-normal">
              {name}
            </th>
            <td className="py-3 text-right">{squareMetres(area)}</td>
          </tr>
        ))}
        <tr className="border-t border-ink-strong font-semibold text-ink-strong">
          <th scope="row" className="py-3">
            Total
          </th>
          <td className="py-3 text-right">{squareMetres(total)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function Palette() {
  // Physical paint and timber samples: content, not interface colours.
  const samples = [
    ['Chalk white', '#eeeae2'],
    ['Sage', '#9aab95'],
    ['Clay', '#b9785a'],
    ['Oak', '#c29b6c'],
    ['Slate', '#56606a'],
  ];
  return (
    <figure>
      <ul className="grid grid-cols-5 gap-2">
        {samples.map(([name, colour]) => (
          <li key={name} className="text-center text-xs text-ink-muted">
            <span
              className="mb-2 block h-40 rounded-input border border-hairline"
              style={{ background: colour }}
            />
            {name}
          </li>
        ))}
      </ul>
      <figcaption className="mt-3 text-sm text-ink-muted">
        An illustrative set of finishes. The interior studio is planned.
      </figcaption>
    </figure>
  );
}

const cases: { id: string; title: string; body: string; points: string[]; visual: ReactNode }[] = [
  {
    id: 'homeowners',
    title: 'Homeowners',
    body: 'Picture an extension, a knocked-through wall or a new layout before you pay anyone to start.',
    points: ['Compare layouts before renovating', 'Check that your furniture fits'],
    visual: <FloorDrawing lift={1} label="3D view of the sample flat" />,
  },
  {
    id: 'interior-designers',
    title: 'Interior designers',
    body: 'Show a client how a scheme sits in their own rooms, not in a mood board alone.',
    points: ['Try finishes room by room', 'Present rendered views'],
    visual: <Palette />,
  },
  {
    id: 'architects',
    title: 'Architects',
    body: 'Turn a measured plan into a spatial model that stays in step with the drawing.',
    points: ['Work to exact dimensions', 'Model several storeys'],
    visual: <FloorDrawing lift={0} dimensions label="Dimensioned plan, 9 metres by 6.5 metres" />,
  },
  {
    id: 'real-estate',
    title: 'Real estate professionals',
    body: 'Help buyers understand a property’s size and flow before they visit.',
    points: ['List rooms with their areas', 'Share walkthroughs of a listing'],
    visual: <AreaSchedule />,
  },
];

export function UseCases() {
  return (
    <Section
      id="use-cases"
      ground="desk"
      title="Who it’s for"
      intro="Four ways people will use it. The drawings come from one sample flat; the workflows described are planned."
    >
      <div className="space-y-16 md:space-y-24">
        {cases.map((item, index) => (
          <article
            key={item.id}
            id={item.id}
            className="grid items-center gap-8 md:grid-cols-2 md:gap-16"
          >
            <div className={index % 2 ? 'md:order-last' : ''}>
              <h3 className="font-display text-3xl !font-medium">{item.title}</h3>
              <p className="mt-4 max-w-md text-lg">{item.body}</p>
              <ul className="mt-5 list-disc space-y-1 pl-5 text-ink-muted marker:text-primary-text">
                {item.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-card border border-hairline bg-card p-6">{item.visual}</div>
          </article>
        ))}
      </div>
    </Section>
  );
}
