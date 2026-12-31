import { Pricing as PricingSection } from '../sections/Pricing';
import { usePageMeta } from '../usePageMeta';

export function Pricing() {
  usePageMeta('/pricing');
  return <PricingSection as="h1" />;
}
