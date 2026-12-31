import { Page, Prose } from '../components/Page';

export function Terms() {
  return (
    <Page
      title="Terms and conditions"
      heading="Terms and conditions"
      intro="Draft, not yet legally reviewed. These terms need checking by a qualified person before launch."
    >
      <Prose
        sections={[
          {
            heading: 'Early software',
            body: 'PlanVista is in development and provided as it is, without warranty. Features may change.',
          },
          {
            heading: 'Not professional advice',
            body: 'Drawings and models are for visualisation. Don’t rely on them for construction, structural, planning or building-regulation decisions. Check measurements on site and consult a qualified professional.',
          },
          {
            heading: 'Your work',
            body: 'You keep ownership of the designs you make. Keep your own copies: browser storage can be cleared or lost.',
          },
        ]}
      />
    </Page>
  );
}
