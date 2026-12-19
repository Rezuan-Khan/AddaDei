import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ASSETS_DIR = path.join(DIST_DIR, 'assets');
const TMP_DIR = path.join(ROOT_DIR, '.prerender-tmp');

const PRELOAD_FONT_PATTERNS = [
  /^bricolage-grotesque-latin-700-normal-.*\.woff2$/,
  /^hind-siliguri-bengali-700-normal-.*\.woff2$/,
  /^hind-siliguri-latin-400-normal-.*\.woff2$/,
];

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

async function resolvePreloadFontLinks() {
  let files = [];
  try {
    files = await fs.readdir(ASSETS_DIR);
  } catch {
    return [];
  }
  const matched = [];
  for (const pattern of PRELOAD_FONT_PATTERNS) {
    const found = files.find((name) => pattern.test(name));
    if (found) {
      matched.push(
        `    <link rel="preload" as="font" type="font/woff2" href="/assets/${escapeHtml(found)}" crossorigin />`,
      );
    }
  }
  return matched;
}

function injectFontPreloads(html, preloadLinks) {
  if (preloadLinks.length === 0) {
    return html;
  }
  return html.replace('</head>', `${preloadLinks.join('\n')}\n  </head>`);
}

function buildRouteHtml(template, route, appHtml, seo, options = {}) {
  const indexable = options.indexable !== false && route.indexable !== false;
  const ogImageUrl = `${seo.PRODUCTION_SITE_URL}${seo.DEFAULT_OG_IMAGE_PATH}`;
  const canonicalUrl = indexable ? `${seo.PRODUCTION_SITE_URL}${route.path}` : null;
  const jsonLd = indexable ? seo.buildJsonLd(route.path, seo.PRODUCTION_SITE_URL) : [];
  const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, '\\u003c');

  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(route.title)}</title>`);
  html = replaceMetaContent(html, 'name', 'description', route.description);
  html = replaceMetaContent(html, 'name', 'robots', indexable ? 'index, follow' : 'noindex, nofollow');

  if (canonicalUrl) {
    html = html.replace(
      /(<link\s+rel="canonical"\s+href=")([^"]*)("[^>]*>)/i,
      `$1${escapeHtml(canonicalUrl)}$3`,
    );
    html = replaceMetaContent(html, 'property', 'og:url', canonicalUrl);
  } else {
    html = html.replace(/\s*<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, '');
    html = html.replace(/\s*<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, '');
  }

  html = replaceMetaContent(html, 'property', 'og:title', route.title);
  html = replaceMetaContent(html, 'property', 'og:description', route.description);
  html = replaceMetaContent(html, 'property', 'og:image', ogImageUrl);
  html = replaceMetaContent(html, 'property', 'og:image:alt', seo.DEFAULT_OG_IMAGE_ALT);
  html = replaceMetaContent(html, 'name', 'twitter:title', route.title);
  html = replaceMetaContent(html, 'name', 'twitter:description', route.description);
  html = replaceMetaContent(html, 'name', 'twitter:image', ogImageUrl);
  html = replaceMetaContent(html, 'name', 'twitter:image:alt', seo.DEFAULT_OG_IMAGE_ALT);

  if (jsonLd.length > 0) {
    html = html.replace(
      /(<script\s+id="adda-jsonld"\s+type="application\/ld\+json">)[\s\S]*?(<\/script>)/i,
      `$1${safeJsonLd}$2`,
    );
  } else {
    html = html.replace(
      /\s*<script\s+id="adda-jsonld"\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
      '',
    );
  }

  if (!html.includes('<div id="root"></div>')) {
    throw new Error('Missing empty <div id="root"></div> mount point in dist/index.html');
  }
  html = html.replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`);
  return html;
}

async function main() {
  const templatePath = path.join(DIST_DIR, 'index.html');
  const rawTemplate = await fs.readFile(templatePath, 'utf8');
  const preloadLinks = await resolvePreloadFontLinks();
  const template = injectFontPreloads(rawTemplate, preloadLinks);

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

    // 1. Prerender all 10 indexable public routes.
    for (const route of mod.INDEXABLE_ROUTES) {
      const appHtml = mod.renderRoute(route.path);
      const html = buildRouteHtml(template, route, appHtml, mod, { indexable: true });
      const outPath =
        route.path === '/'
          ? path.join(DIST_DIR, 'index.html')
          : path.join(DIST_DIR, route.path.replace(/^\/+/, ''), 'index.html');

      await fs.mkdir(path.dirname(outPath), { recursive: true });
      await fs.writeFile(outPath, html, 'utf8');
    }

    // 2. Emit static noindex shells for /chat and /banned so crawlers never see index,follow before JS.
    for (const spaPath of ['/chat', '/banned']) {
      const route = mod.resolveRouteSeo(spaPath);
      const html = buildRouteHtml(template, route, '', mod, { indexable: false });
      const outPath = path.join(DIST_DIR, spaPath.replace(/^\/+/, ''), 'index.html');
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      await fs.writeFile(outPath, html, 'utf8');
    }

    // 3. Emit prerendered dist/404.html with noindex so Vercel serves HTTP 404 for unknown routes.
    const notFoundRoute = mod.resolveRouteSeo('/404');
    const notFoundHtml = buildRouteHtml(template, notFoundRoute, mod.renderRoute('/404'), mod, {
      indexable: false,
    });
    await fs.writeFile(path.join(DIST_DIR, '404.html'), notFoundHtml, 'utf8');

    console.log(
      `Prerendered ${mod.INDEXABLE_ROUTES.length} public routes, 2 noindex shells, 404.html, and ${preloadLinks.length} font preloads.`,
    );
  } finally {
    await fs.rm(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
