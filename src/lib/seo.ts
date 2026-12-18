import {
  DEFAULT_OG_IMAGE_ALT,
  DEFAULT_OG_IMAGE_PATH,
  SITE_NAME,
  buildJsonLd,
  resolveCanonicalBaseUrl,
  resolveRouteSeo,
} from '@/shared/seo';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  const selector = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string | null): void {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(entries: Array<Record<string, unknown>>): void {
  let el = document.head.querySelector<HTMLScriptElement>('script#adda-jsonld');
  if (entries.length === 0) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('script');
    el.id = 'adda-jsonld';
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(entries.length === 1 ? entries[0] : entries);
}

export function applyClientSeo(pathname: string): void {
  const meta = resolveRouteSeo(pathname);
  const origin = resolveCanonicalBaseUrl(window.location.origin);
  const canonicalUrl = meta.indexable ? (origin ? `${origin}${meta.path}` : meta.path) : null;
  const imageUrl = origin ? `${origin}${DEFAULT_OG_IMAGE_PATH}` : DEFAULT_OG_IMAGE_PATH;

  document.title = meta.title;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'robots', meta.indexable ? 'index, follow' : 'noindex, nofollow');
  upsertCanonical(canonicalUrl);

  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:locale', 'en_US');
  upsertMeta('property', 'og:locale:alternate', 'bn_BD');
  if (canonicalUrl) {
    upsertMeta('property', 'og:url', canonicalUrl);
  } else {
    document.head.querySelector('meta[property="og:url"]')?.remove();
  }
  upsertMeta('property', 'og:image', imageUrl);
  upsertMeta('property', 'og:image:alt', DEFAULT_OG_IMAGE_ALT);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', imageUrl);
  upsertMeta('name', 'twitter:image:alt', DEFAULT_OG_IMAGE_ALT);

  upsertJsonLd(buildJsonLd(pathname, origin));
}
