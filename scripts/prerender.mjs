import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const TMP_DIR = path.join(ROOT_DIR, '.prerender-tmp');

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function replaceMetaContent(html, attr, key, value) {
  const escaped = escapeHtml(value);
  const pattern = new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")([^"]*)("[^>]*>)`, 'i');
  if (pattern.test(html)) {
    return html.replace(pattern, `$1${escaped}$3`);
  }
  const reversed = new RegExp(`(<meta\\s+content=")([^"]*)("\\s+${attr}="${key}"[^>]*>)`, 'i');
  if (reversed.test(html)) {
    return html.replace(reversed, `$1${escaped}$3`);
  }
  throw new Error(`Missing meta tag ${attr}="${key}" in dist/index.html`);
}

function buildRouteHtml(template, route, appHtml, seo) {
  const canonicalUrl = `${seo.PRODUCTION_SITE_URL}${route.path}`;
  const ogImageUrl = `${seo.PRODUCTION_SITE_URL}${seo.DEFAULT_OG_IMAGE_PATH}`;
  const jsonLd = seo.buildJsonLd(route.path, seo.PRODUCTION_SITE_URL);
  const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, '\\u003c');

  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(route.title)}</title>`);
  html = replaceMetaContent(html, 'name', 'description', route.description);
  html = replaceMetaContent(html, 'name', 'robots', 'index, follow');
  html = html.replace(
    /(<link\s+rel="canonical"\s+href=")([^"]*)("[^>]*>)/i,
    `$1${escapeHtml(canonicalUrl)}$3`,
  );
  html = replaceMetaContent(html, 'property', 'og:url', canonicalUrl);
  html = replaceMetaContent(html, 'property', 'og:title', route.title);
  html = replaceMetaContent(html, 'property', 'og:description', route.description);
  html = replaceMetaContent(html, 'property', 'og:image', ogImageUrl);
  html = replaceMetaContent(html, 'property', 'og:image:alt', seo.DEFAULT_OG_IMAGE_ALT);
  html = replaceMetaContent(html, 'name', 'twitter:title', route.title);
  html = replaceMetaContent(html, 'name', 'twitter:description', route.description);
  html = replaceMetaContent(html, 'name', 'twitter:image', ogImageUrl);
  html = replaceMetaContent(html, 'name', 'twitter:image:alt', seo.DEFAULT_OG_IMAGE_ALT);
  html = html.replace(
    /(<script\s+id="adda-jsonld"\s+type="application\/ld\+json">)[\s\S]*?(<\/script>)/i,
    `$1${safeJsonLd}$2`,
  );
  if (!html.includes('<div id="root"></div>')) {
    throw new Error('Missing empty <div id="root"></div> mount point in dist/index.html');
  }
  html = html.replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`);
  return html;
}

async function main() {
  const templatePath = path.join(DIST_DIR, 'index.html');
  const template = await fs.readFile(templatePath, 'utf8');

  try {
    await build({
      root: ROOT_DIR,
      logLevel: 'warn',
      build: {
        ssr: path.join(ROOT_DIR, 'src/prerender.tsx'),
        outDir: TMP_DIR,
        emptyOutDir: true,
        rollupOptions: {
          output: {
            entryFileNames: 'prerender.mjs',
          },
        },
      },
    });

    const entryUrl = pathToFileURL(path.join(TMP_DIR, 'prerender.mjs')).href;
    const mod = await import(entryUrl);

    for (const route of mod.INDEXABLE_ROUTES) {
      const appHtml = mod.renderRoute(route.path);
      const html = buildRouteHtml(template, route, appHtml, mod);
      const outPath =
        route.path === '/'
          ? path.join(DIST_DIR, 'index.html')
          : path.join(DIST_DIR, route.path.replace(/^\/+/, ''), 'index.html');

      await fs.mkdir(path.dirname(outPath), { recursive: true });
      await fs.writeFile(outPath, html, 'utf8');
    }

    console.log(`Prerendered ${mod.INDEXABLE_ROUTES.length} public routes.`);
  } finally {
    await fs.rm(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
