import { Page, Prose } from '../components/Page';

export function About() {
  return (
    <Page
      title="About"
      heading="About PlanVista"
      intro="A tool for seeing a home before it is built or changed."
    >
      <Prose
        sections={[
          {
            heading: 'Who it is for',
            body: 'Homeowners weighing up a renovation, architects testing a layout, and interior designers showing a client how a room could feel.',
          },
          {
            heading: 'Measurements first',
            body: 'Walls, doors and windows are calculated from the dimensions you give. PlanVista doesn’t use AI to invent architectural geometry.',
          },
          {
            heading: 'Local first',
            body: 'Your work is stored on your own device and doesn’t depend on a paid cloud service.',
          },
        ]}
      />
    </Page>
  );
}
