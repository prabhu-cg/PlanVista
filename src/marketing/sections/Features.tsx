import { Section, type SectionProps } from '../components/Section';
import { Status, type Availability } from '../components/Status';

const features: [string, string, Availability][] = [
  [
    '2D floor-plan editor',
    'Draw walls and rooms to exact dimensions, then place doors and windows.',
    'available',
  ],
  [
    'Intelligent plan recognition',
    'Read a clean PNG, JPG or PDF drawing and propose walls, doors and windows for you to check.',
    'available',
  ],
  [
    'Automatic 3D generation',
    'Walls, openings, floors, stairs and roofs in 3D, built from the plan’s measurements.',
    'available',
  ],
  [
    'Interior design studio',
    'Furnish rooms from a library, start from seven styles and try paints, woods, tiles and fabrics.',
    'available',
  ],
  [
    'Realistic rendering',
    'Live 3D with sun shadows and room lights, plus a path-traced still you can download.',
    'partial',
  ],
  ['Interactive walkthrough', 'Move through the home at eye height.', 'available'],
  [
    'Multi-floor modelling',
    'Draw each storey with its own rooms and ceiling height, and join them with stairs.',
    'available',
  ],
  [
    'Export and sharing',
    'Plans as PNG, JPEG or PDF, 3D files, walkthrough videos and project files. No share links yet.',
    'partial',
  ],
];

export function Features({ as }: SectionProps) {
  return (
    <Section
      id="features"
      as={as}
      title="What PlanVista is being built to do"
      intro="Each line says whether you can use it yet."
    >
      <dl className="grid gap-x-12 border-t border-hairline lg:grid-cols-2">
        {features.map(([name, detail, status]) => (
          <div key={name} className="border-b border-hairline py-5">
            <dt className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-lg font-semibold text-ink-strong">{name}</span>
              <Status value={status} />
            </dt>
            <dd className="mt-1.5 max-w-md text-ink-muted">{detail}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
