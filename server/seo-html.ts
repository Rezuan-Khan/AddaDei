import {
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
  SITE_NAME,
  buildJsonLd,
  normalizeBaseUrl,
  resolveCanonicalBaseUrl,
  resolveRouteSeo,
} from '../shared/seo.ts';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeJsonLdString(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function resolveRequestBaseUrl(headers: {
  'x-forwarded-proto'?: string | string[];
  'x-forwarded-host'?: string | string[];
  host?: string;
}): string {
  const rawProto = Array.isArray(headers['x-forwarded-proto'])
    ? headers['x-forwarded-proto'][0]
    : headers['x-forwarded-proto'];
  const proto = rawProto?.split(',')[0].trim().toLowerCase() === 'https' ? 'https' : 'http';
  const rawHost = Array.isArray(headers['x-forwarded-host'])
    ? headers['x-forwarded-host'][0]
    : headers['x-forwarded-host'];
  const host = (rawHost || headers.host || '').split(',')[0].trim();
  if (!host || !/^[a-zA-Z0-9.:-]+$/.test(host)) {
    return '';
  }
  return normalizeBaseUrl(`${proto}://${host}`);
}

export function injectSeoIntoHtml(html: string, rawPath: string, baseUrl: string): string {
  const meta = resolveRouteSeo(rawPath);
  const cleanBase = resolveCanonicalBaseUrl(baseUrl);
  const robots = meta.indexable ? 'index, follow' : 'noindex, nofollow';
  const canonicalUrl = meta.indexable ? (cleanBase ? `${cleanBase}${meta.path}` : meta.path) : '';
  const imageUrl = cleanBase ? `${cleanBase}${DEFAULT_OG_IMAGE_PATH}` : DEFAULT_OG_IMAGE_PATH;
  const jsonLdEntries = buildJsonLd(rawPath, cleanBase);

  const headTags = [
    `<title>${escapeHtmlAttr(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="robots" content="${robots}" />`,
    canonicalUrl ? `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />` : '',
    `<meta property="og:site_name" content="${escapeHtmlAttr(SITE_NAME)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:locale:alternate" content="bn_BD" />`,
    canonicalUrl ? `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />` : '',
    `<meta property="og:image" content="${escapeHtmlAttr(imageUrl)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeHtmlAttr(DEFAULT_OG_IMAGE_ALT)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(imageUrl)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtmlAttr(DEFAULT_OG_IMAGE_ALT)}" />`,
    jsonLdEntries.length > 0
      ? `<script id="adda-jsonld" type="application/ld+json">${safeJsonLdString(
          jsonLdEntries.length === 1 ? jsonLdEntries[0] : jsonLdEntries,
        )}</script>`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  const stripped = html
    .replace(/<title>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta\s+name="(?:description|robots|twitter:[^"]+)"[^>]*>\s*/gi, '')
    .replace(/<meta\s+property="og:[^"]+"[^>]*>\s*/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, '')
    .replace(/<script\s+id="adda-jsonld"[^>]*>[\s\S]*?<\/script>\s*/gi, '');

  return stripped.replace('</head>', `    ${headTags}\n  </head>`);
}
