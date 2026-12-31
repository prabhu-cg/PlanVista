import { Link } from 'react-router';
import { buttonClass } from '@/design-system/button-class';
import { Block, Document } from '../components/Document';
import { usePageMeta } from '../usePageMeta';

export function SignIn() {
  usePageMeta('/sign-in');
  return (
    <Document title="No sign-in needed" intro="PlanVista has no accounts or passwords.">
      <Block heading="Your projects are already here">
        <p>
          They are saved in this browser. Open your project list to carry on where you left off.
        </p>
        <Link to="/app" className={`mt-4 ${buttonClass('primary')}`}>
          Open my projects
        </Link>
      </Block>
    </Document>
  );
}
