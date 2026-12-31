import { ProductPreview } from '../components/ProductPreview';
import { HowItWorks as HowItWorksSection } from '../sections/HowItWorks';
import { usePageMeta } from '../usePageMeta';

export function HowItWorks() {
  usePageMeta('/how-it-works');
  return (
    <>
      <HowItWorksSection as="h1" />
      <div className="mx-auto max-w-6xl px-6 py-16">
        <ProductPreview />
      </div>
    </>
  );
}
