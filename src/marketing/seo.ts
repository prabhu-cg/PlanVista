/** Metadata for every public page. Also read at build time to write static HTML heads. */
export const pageMeta = {
  '/': {
    title: 'PlanVista: your floor plan, brought to life',
    description:
      'PlanVista turns 2D floor plans into 3D homes in your browser. In early development: project and floor setup work today.',
  },
  '/features': {
    title: 'Features · PlanVista',
    description:
      'The floor-plan editor, 3D generation, interior studio and more, with what is available now and what is planned.',
  },
  '/how-it-works': {
    title: 'How it works · PlanVista',
    description: 'Four steps from a floor plan to a furnished 3D home you can explore.',
  },
  '/pricing': {
    title: 'Pricing · PlanVista',
    description: 'PlanVista is free to start. A Pro plan is planned and not yet on sale.',
  },
  '/about': {
    title: 'About · PlanVista',
    description: 'Why PlanVista is measurements-first, local-first and free of AI-made geometry.',
  },
  '/support': {
    title: 'Support · PlanVista',
    description: 'Report a problem or ask a question about PlanVista.',
  },
  '/sign-in': {
    title: 'Sign in · PlanVista',
    description: 'PlanVista needs no account. Your projects are saved in this browser.',
  },
  '/privacy': {
    title: 'Privacy policy · PlanVista',
    description: 'What PlanVista stores, where it is kept and how to delete it.',
  },
  '/terms': {
    title: 'Terms and conditions · PlanVista',
    description: 'The terms for using PlanVista while it is in early development.',
  },
};

export type PublicPath = keyof typeof pageMeta;
