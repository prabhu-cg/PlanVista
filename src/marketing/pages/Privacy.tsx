import { Page, Prose } from '../components/Page';

export function Privacy() {
  return (
    <Page
      title="Privacy policy"
      heading="Privacy policy"
      intro="Draft, not yet legally reviewed. It describes how this version of PlanVista behaves."
    >
      <Prose
        sections={[
          {
            heading: 'What is stored',
            body: 'Your projects are saved in this browser’s IndexedDB storage on your device. PlanVista has no accounts, and the application does not send project data to any server.',
          },
          {
            heading: 'Cookies and analytics',
            body: 'PlanVista sets no cookies and includes no analytics or advertising scripts. Fonts are served with the site, not from a third party.',
          },
          {
            heading: 'Hosting',
            body: 'The company hosting this website may keep standard server logs, such as IP address and time of request.',
          },
          {
            heading: 'Deleting your data',
            body: 'Delete a project from the dashboard, or clear this site’s data in your browser settings. We can’t recover it afterwards.',
          },
        ]}
      />
    </Page>
  );
}
