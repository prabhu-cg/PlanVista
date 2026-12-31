import { useEffect } from 'react';
import { pageMeta, type PublicPath } from './seo';

export function usePageMeta(path: PublicPath) {
  useEffect(() => {
    const { title, description } = pageMeta[path];
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', description);
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', new URL(path, canonical.getAttribute('href') ?? '').href);
    }
  }, [path]);
}
