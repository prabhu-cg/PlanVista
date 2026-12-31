import { Block, Document } from '../components/Document';
import { usePageMeta } from '../usePageMeta';

export function Terms() {
  usePageMeta('/terms');
  return (
    <Document
      title="Terms and conditions"
      intro="Draft, not yet legally reviewed. These terms need checking by a qualified person before launch."
    >
      <Block heading="Early software">
        PlanVista is in development and provided as it is, without warranty. Features may change.
      </Block>
      <Block heading="Not professional advice">
        Drawings and models are for visualisation. Don’t rely on them for construction, structural,
        planning or building-regulation decisions. Check measurements on site and consult a
        qualified professional.
      </Block>
      <Block heading="Your work">
        You keep ownership of the designs you make. Keep your own copies: browser storage can be
        cleared or lost.
      </Block>
    </Document>
  );
}
