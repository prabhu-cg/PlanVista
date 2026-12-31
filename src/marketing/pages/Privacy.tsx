import { Block, Document } from '../components/Document';
import { usePageMeta } from '../usePageMeta';

export function Privacy() {
  usePageMeta('/privacy');
  return (
    <Document
      title="Privacy policy"
      intro="Draft, not yet legally reviewed. It describes how this version of PlanVista behaves."
    >
      <Block heading="What is stored">
        Drawings you import are read on your device and are never uploaded. Your projects are saved
        in this browser’s IndexedDB storage, and your light or dark theme choice in its local
        storage. PlanVista has no accounts, and the application does not send project data to any
        server.
      </Block>
      <Block heading="Cookies and analytics">
        PlanVista sets no cookies and includes no analytics or advertising scripts. Fonts are served
        with the site, not from a third party.
      </Block>
      <Block heading="Hosting">
        The company hosting this website may keep standard server logs, such as IP address and time
        of request.
      </Block>
      <Block heading="Deleting your data">
        Delete a project from the dashboard, or clear this site’s data in your browser settings. We
        can’t recover it afterwards.
      </Block>
    </Document>
  );
}
