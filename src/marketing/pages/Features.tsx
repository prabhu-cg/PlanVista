import { Features as FeaturesSection } from '../sections/Features';
import { UseCases } from '../sections/UseCases';
import { usePageMeta } from '../usePageMeta';

export function Features() {
  usePageMeta('/features');
  return (
    <>
      <FeaturesSection as="h1" />
      <UseCases />
    </>
  );
}
