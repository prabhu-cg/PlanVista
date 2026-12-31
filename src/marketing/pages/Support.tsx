import { buttonClass } from '@/design-system/button-class';
import { ISSUES_URL } from '../links';
import { Block, Document } from '../components/Document';
import { usePageMeta } from '../usePageMeta';

export function Support() {
  usePageMeta('/support');
  return (
    <Document title="Support" intro="Report a problem, ask a question or suggest something.">
      <Block heading="Open an issue on GitHub">
        <p>
          PlanVista support happens on its public issue tracker. You need a GitHub account. Anyone
          can read what you post, so leave out your address and other personal details.
        </p>
        <a
          href={ISSUES_URL}
          target="_blank"
          rel="noreferrer"
          className={`mt-4 ${buttonClass('primary')}`}
        >
          Open the issue tracker
        </a>
      </Block>
      <Block heading="Missing a project?">
        Projects are saved only in the browser where you created them. Try that browser and device.
        If its site data was cleared, the project can’t be recovered.
      </Block>
    </Document>
  );
}
