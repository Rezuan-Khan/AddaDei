export interface SeoRouteMeta {
  path: string;
  label: string;
  title: string;
  description: string;
  indexable: boolean;
  changefreq?: 'daily' | 'weekly' | 'monthly';
  priority?: string;
}

export interface SharedFaqItem {
  id: string;
  question: string;
  answer: string;
}

export const SITE_NAME = 'Adda Dei';
// Set your real production domain here (e.g. 'https://example.com') once connected.
// When empty, non-preview production request origins are used automatically;
// ais-dev / ais-pre / run.app preview hosts are never emitted in sitemap or canonical tags.
export const PRODUCTION_SITE_URL = '';
export const DEFAULT_OG_IMAGE_PATH = '/og-image.png';
export const DEFAULT_OG_IMAGE_ALT =
  'Adda Dei logo featuring two clay tea cups whose rising steam forms two speech bubbles';

export const SUPPORT_FAQ: SharedFaqItem[] = [
  {
    id: 'saved-chats',
    question: 'Are my normal chats saved anywhere?',
    answer:
      'No. Regular text messages stay only in server memory while both people are connected. As soon as someone leaves, presses Next, or the reconnect window ends, the chat is deleted from memory. Nothing is saved to a database — if a chat is reported, up to the last 50 messages are logged for review.',
  },
  {
    id: 'bangla-banglish',
    question: 'Can I type in Bangla, Banglish, or English?',
    answer:
      'Yes. Adda Dei loads Bangla-friendly typography and supports Unicode Bangla, Banglish, and English in the same chat. Choose "Only Bangladesh" on the entry gate to match locally, or "Anyone worldwide" to meet people abroad.',
  },
  {
    id: 'reconnect',
    question: 'What happens if my internet drops or I reload the page?',
    answer:
      'A sudden network drop keeps your room open for up to 2 minutes so you can return automatically. A normal page refresh gives you about 10 seconds to reconnect. Pressing Leave or confirming Next ends the chat right away.',
  },
  {
    id: 'masking',
    question: 'Why were parts of my message masked or blocked?',
    answer:
      'To protect anonymity and reduce scams, Adda Dei automatically masks phone numbers, email addresses, and many links, and blocks certain abusive or unsafe terms across Bangla, Banglish, and English.',
  },
  {
    id: 'spam-protection',
    question: 'How does Adda Dei slow down spam and bots?',
    answer:
      'Without blocking real visitors behind a widget, the server uses in-memory rate limits, a short delay before the first message in a new chat, a hidden honeypot field on forms, and automatic spam cooldowns.',
  },
  {
    id: 'report-block',
    question: 'How do reporting and blocking work?',
    answer:
      'Use the report or block controls inside any chat menu. Reporting logs up to the last 50 messages of that chat for review. Blocking stores a one-way SHA-256 hashed pair in server memory so you are not matched with that person again while the server runs.',
  },
  {
    id: 'country-display',
    question: 'Does the stranger see my city or IP address?',
    answer:
      'No. If you and the stranger are in different countries, only the country flag and country name may appear (derived from a two-letter country header). Your IP address, city, and device ID are never shared with other users.',
  },
  {
    id: 'underage',
    question: 'Who is allowed to use Adda Dei?',
    answer:
      'Adults aged 18 or older only. If you meet someone who says they are under 18, end the chat and report it as "Underage or unsafe" right away.',
  },
];

export const INDEXABLE_ROUTES: SeoRouteMeta[] = [
  {
    path: '/',
    label: 'Home',
    title: 'Adda Dei — Anonymous 1-to-1 Text Chat for Adults',
    description:
      'Anonymous, text-only 1-to-1 chat for adults 18+. Built for Bangladesh first and open worldwide — chat in Bangla, Banglish, or English.',
    indexable: true,
    changefreq: 'weekly',
    priority: '1.0',
  },
  {
    path: '/how-it-works',
    label: 'How it works',
    title: 'How Adda Dei Works — Start, Chat, and Leave',
    description:
      'See how random 1-to-1 matching works on Adda Dei, including region choice, keyboard shortcuts, reconnect grace windows, and ending chats cleanly.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/safety',
    label: 'Safety',
    title: 'Safety on Adda Dei — Guardrails & Crisis Support',
    description:
      'Read how Adda Dei protects adults with contact masking, Bangla/Banglish/English filters, reporting, blocking, and 999 / Kaan Pete Roi crisis help.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/about',
    label: 'About',
    title: 'About Adda Dei — Quiet Anonymous Evening Chat',
    description:
      'Learn why we built Adda Dei: a calm, text-only 1-to-1 chat for adults in Bangladesh and worldwide, with no accounts, no bots, and temporary chats.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.7',
  },
  {
    path: '/support',
    label: 'Support & FAQ',
    title: 'Support & FAQ — Get Help With Adda Dei',
    description:
      'Find answers to common questions about privacy, Bangla typing, reconnects, and reporting, or send a support message or feature request to Adda Dei.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.7',
  },
  {
    path: '/community-rules',
    label: 'Community rules',
    title: 'Community Rules — Adda Dei Guidelines for Adults',
    description:
      'Review the six ground rules for respectful 18+ anonymous chats on Adda Dei, how automated safety limits work, and how to appeal a ban.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.6',
  },
  {
    path: '/privacy',
    label: 'Privacy policy',
    title: 'Privacy Policy — Adda Dei',
    description:
      'Understand what Adda Dei never collects, why live chats stay in server memory only, how reported chats are logged for review, and how hashing protects your privacy.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.5',
  },
  {
    path: '/terms',
    label: 'Terms of use',
    title: 'Terms of Use — Adda Dei Service Agreement',
    description:
      'Read the terms for using Adda Dei, including 18+ eligibility, prohibited conduct, safety enforcement, disclaimers, and governing law in Bangladesh.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.5',
  },
  {
    path: '/feedback',
    label: 'Feedback',
    title: 'Share Feedback — Help Improve Adda Dei',
    description:
      'Tell us how Adda Dei feels on your phone or desktop. Send an optional 1–5 star rating and feedback with no account required.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.5',
  },
  {
    path: '/cookies',
    label: 'Cookies & storage',
    title: 'Cookies & Storage Policy — Adda Dei',
    description:
      'See the localStorage and sessionStorage keys Adda Dei uses, why regular chatters get no login cookies, and how Google may use cookies if ads are enabled.',
    indexable: true,
    changefreq: 'monthly',
    priority: '0.4',
  },
];

const NOINDEX_ROUTES: Record<string, SeoRouteMeta> = {
  '/chat': {
    path: '/chat',
    label: 'Chat',
    title: 'Chat — Adda Dei',
    description: 'Private 1-to-1 anonymous text chat session on Adda Dei.',
    indexable: false,
  },
  '/banned': {
    path: '/banned',
    label: 'Access paused',
    title: 'Access Paused — Adda Dei',
    description: 'View your restriction details and submit a ban appeal on Adda Dei.',
    indexable: false,
  },
};

const NOT_FOUND_META: SeoRouteMeta = {
  path: '/404',
  label: 'Not found',
  title: 'Page Not Found — Adda Dei',
  description: 'The page you requested could not be found on Adda Dei.',
  indexable: false,
};

const INDEXABLE_BY_PATH = new Map<string, SeoRouteMeta>(
  INDEXABLE_ROUTES.map((entry) => [entry.path, entry]),
);

export function normalizeSeoPath(rawPath: string): string {
  const pathOnly = rawPath.split('?')[0].split('#')[0] || '/';
  if (pathOnly.length > 1) {
    return pathOnly.replace(/\/+$/, '') || '/';
  }
  return pathOnly;
}

export function normalizeBaseUrl(raw: string | undefined | null): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function isPreviewHost(rawHostOrUrl: string): boolean {
  const lower = rawHostOrUrl.trim().toLowerCase();
  if (!lower) {
    return false;
  }
  return (
    lower.includes('ais-dev-') ||
    lower.includes('ais-pre-') ||
    lower.includes('.run.app') ||
    lower.endsWith('run.app')
  );
}

export function resolveCanonicalBaseUrl(raw?: string | null): string {
  const configured = normalizeBaseUrl(PRODUCTION_SITE_URL);
  if (configured && !isPreviewHost(configured)) {
    return configured;
  }
  const candidate = normalizeBaseUrl(raw);
  if (!candidate || isPreviewHost(candidate)) {
    return '';
  }
  return candidate;
}

export function resolveRouteSeo(rawPath: string): SeoRouteMeta {
  const pathname = normalizeSeoPath(rawPath);
  const indexable = INDEXABLE_BY_PATH.get(pathname);
  if (indexable) {
    return indexable;
  }
  const lower = pathname.toLowerCase();
  if (lower === '/chat' || lower.startsWith('/chat/')) {
    return NOINDEX_ROUTES['/chat'];
  }
  if (lower === '/banned' || lower.startsWith('/banned/')) {
    return NOINDEX_ROUTES['/banned'];
  }
  return NOT_FOUND_META;
}

export function buildJsonLd(
  rawPath: string,
  baseUrl: string,
): Array<Record<string, unknown>> {
  const meta = resolveRouteSeo(rawPath);
  if (!meta.indexable) {
    return [];
  }
  const cleanBase = normalizeBaseUrl(baseUrl);
  const pageUrl = cleanBase ? `${cleanBase}${meta.path}` : meta.path;
  const homeUrl = cleanBase ? `${cleanBase}/` : '/';
  const logoUrl = cleanBase ? `${cleanBase}/icon-512.png` : '/icon-512.png';

  if (meta.path === '/') {
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: SITE_NAME,
        url: homeUrl,
        applicationCategory: 'CommunicationApplication',
        operatingSystem: 'All',
        isAccessibleForFree: true,
        inLanguage: ['en', 'bn'],
        description: meta.description,
        image: cleanBase ? `${cleanBase}${DEFAULT_OG_IMAGE_PATH}` : DEFAULT_OG_IMAGE_PATH,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: SITE_NAME,
        url: homeUrl,
        logo: logoUrl,
      },
    ];
  }

  const graph: Array<Record<string, unknown>> = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: meta.title,
      url: pageUrl,
      description: meta.description,
      inLanguage: ['en', 'bn'],
      isPartOf: {
        '@type': 'WebSite',
        name: SITE_NAME,
        url: homeUrl,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: SITE_NAME,
          item: homeUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: meta.label,
          item: pageUrl,
        },
      ],
    },
  ];

  if (meta.path === '/support') {
    graph.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: SUPPORT_FAQ.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    });
  }

  return graph;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildSitemapXml(baseUrl: string, lastmodDate?: string): string {
  const cleanBase = resolveCanonicalBaseUrl(baseUrl);
  const lastmod = lastmodDate ?? new Date().toISOString().slice(0, 10);
  const urls = INDEXABLE_ROUTES.map((entry) => {
    const loc = cleanBase ? `${cleanBase}${entry.path}` : entry.path;
    const lines = [
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
    ];
    if (entry.changefreq) {
      lines.push(`    <changefreq>${entry.changefreq}</changefreq>`);
    }
    if (entry.priority) {
      lines.push(`    <priority>${entry.priority}</priority>`);
    }
    lines.push('  </url>');
    return lines.join('\n');
  }).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
    '',
  ].join('\n');
}

export function buildRobotsTxt(baseUrl?: string): string {
  const cleanBase = resolveCanonicalBaseUrl(baseUrl);
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /chat',
    'Disallow: /banned',
  ];
  if (cleanBase) {
    lines.push('', `Sitemap: ${cleanBase}/sitemap.xml`);
  }
  lines.push('');
  return lines.join('\n');
}
