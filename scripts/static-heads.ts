/**
 * The app is rendered in the browser, so crawlers that don't run scripts would see one head for
 * every page. After the build this writes `<page>.html` per public route with its own metadata,
 * plus robots.txt, and a sitemap when VITE_SITE_URL is set.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { pageMeta } from '../src/marketing/seo.ts';

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

export function staticHeads(siteUrl?: string): Plugin {
  const site = siteUrl?.replace(/\/$/, '');
  let outDir = 'dist';
  return {
    name: 'planvista-static-heads',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    async closeBundle() {
      const template = await readFile(join(outDir, 'index.html'), 'utf8');
      for (const [path, meta] of Object.entries(pageMeta)) {
        const title = escape(meta.title);
        const description = escape(meta.description);
        let html = template
          .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
          .replace(/(name="description"\s+content=")[^"]*/, `$1${description}`)
          .replace(/(property="og:title"\s+content=")[^"]*/, `$1${title}`)
          .replace(/(property="og:description"\s+content=")[^"]*/, `$1${description}`);
        if (site) {
          html = html.replace(
            '</head>',
            `  <link rel="canonical" href="${site}${path}" />\n` +
              `    <meta property="og:url" content="${site}${path}" />\n` +
              `    <meta property="og:image" content="${site}/og.png" />\n` +
              `    <meta name="twitter:card" content="summary_large_image" />\n  </head>`,
          );
        }
        await writeFile(join(outDir, path === '/' ? 'index.html' : `${path.slice(1)}.html`), html);
      }
      const robots = ['User-agent: *', 'Disallow: /app', ''];
      if (site) {
        const urls = Object.keys(pageMeta)
          .map((path) => `  <url><loc>${site}${path}</loc></url>`)
          .join('\n');
        await writeFile(
          join(outDir, 'sitemap.xml'),
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
        );
        robots.splice(2, 0, `Sitemap: ${site}/sitemap.xml`);
      }
      await writeFile(join(outDir, 'robots.txt'), robots.join('\n'));
    },
  };
}
