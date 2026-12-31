import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router';
import { NotFound, RouteError } from './RouteError';

/** Every page is its own chunk. */
const page = (load: () => Promise<ComponentType>) => async () => ({ Component: await load() });

export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    hydrateFallbackElement: <p className="p-8">Loading…</p>,
    children: [
      {
        lazy: page(async () => (await import('@/marketing/MarketingLayout')).MarketingLayout),
        children: [
          {
            errorElement: <RouteError />,
            children: [
              {
                index: true,
                lazy: page(async () => (await import('@/marketing/pages/Home')).Home),
              },
              {
                path: 'features',
                lazy: page(async () => (await import('@/marketing/pages/Features')).Features),
              },
              {
                path: 'how-it-works',
                lazy: page(async () => (await import('@/marketing/pages/HowItWorks')).HowItWorks),
              },
              {
                path: 'pricing',
                lazy: page(async () => (await import('@/marketing/pages/Pricing')).Pricing),
              },
              {
                path: 'about',
                lazy: page(async () => (await import('@/marketing/pages/About')).About),
              },
              {
                path: 'support',
                lazy: page(async () => (await import('@/marketing/pages/Support')).Support),
              },
              {
                path: 'privacy',
                lazy: page(async () => (await import('@/marketing/pages/Privacy')).Privacy),
              },
              {
                path: 'terms',
                lazy: page(async () => (await import('@/marketing/pages/Terms')).Terms),
              },
              { path: '*', element: <NotFound /> },
            ],
          },
        ],
      },
      {
        path: 'app',
        lazy: page(async () => (await import('@/dashboard/AppLayout')).AppLayout),
        children: [
          {
            errorElement: <RouteError />,
            children: [
              {
                index: true,
                lazy: page(async () => (await import('@/dashboard/Dashboard')).Dashboard),
              },
              {
                path: 'new',
                lazy: page(async () => (await import('@/dashboard/Dashboard')).Dashboard),
              },
              {
                path: 'import',
                lazy: page(async () => (await import('@/import/ui/ImportPage')).ImportPage),
              },
              {
                path: 'settings/:projectId',
                lazy: page(async () => (await import('@/dashboard/Settings')).Settings),
              },
              {
                path: 'editor/:projectId',
                lazy: page(async () => (await import('@/editor/Editor')).Editor),
              },
              { path: '*', element: <NotFound /> },
            ],
          },
        ],
      },
    ],
  },
];
