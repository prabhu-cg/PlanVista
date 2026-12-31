import { Block, Document } from '../components/Document';
import { usePageMeta } from '../usePageMeta';

export function About() {
  usePageMeta('/about');
  return (
    <Document title="About PlanVista" intro="Imagine. Design. Build.">
      <Block heading="Why it exists">
        A flat drawing is hard to picture. PlanVista is meant to let you see a home in three
        dimensions before it is built or changed.
      </Block>
      <Block heading="Measurements first">
        Walls, doors and windows are calculated from the dimensions in your plan. PlanVista doesn’t
        use AI to invent architectural geometry.
      </Block>
      <Block heading="Local first">
        Your work is stored on your own device and doesn’t depend on a paid cloud service.
      </Block>
    </Document>
  );
}
