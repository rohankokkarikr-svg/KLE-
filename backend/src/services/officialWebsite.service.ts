import { env } from '../config/env.js';

const OFFICIAL_ORIGIN = 'https://klebcagokak.com';
const CACHE_TTL_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 9000;
const MAX_EXCERPT_CHARS = 1800;

export type WebsiteTopic =
  | 'all'
  | 'events'
  | 'notices'
  | 'academics'
  | 'faculty'
  | 'placements'
  | 'admissions'
  | 'about'
  | 'grievance';

export interface OfficialWebsitePageSummary {
  slug: string;
  title: string;
  url: string;
  excerpt?: string;
}

export interface OfficialWebsiteLookupResult {
  source: 'OFFICIAL_WEBSITE';
  websiteUrl: string;
  retrievedAt: string;
  pages: OfficialWebsitePageSummary[];
  note: string;
}

const OFFICIAL_SITE_CATALOG: OfficialWebsitePageSummary[] = [
  {
    slug: 'home',
    title: "KLE Society's College of BCA, Gokak — Homepage & Latest Notices",
    url: `${OFFICIAL_ORIGIN}/`,
  },
  {
    slug: 'events',
    title: 'Events Organized — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/events/`,
  },
  {
    slug: 'seminar-workshop',
    title: 'Seminars & Workshops — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/seminar-workshop/`,
  },
  {
    slug: 'inception-8-0',
    title: 'Inception 8.0 Tech Fest — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/inception-8-0/`,
  },
  {
    slug: 'graduation-day',
    title: 'Graduation Day Celebrations — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/graduation-day/`,
  },
  {
    slug: 'sayonara-5-0',
    title: 'Sayonara 5.0 Farewell Event — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/sayonara-5-0/`,
  },
  {
    slug: 'faculty',
    title: 'Teaching & Non-Teaching Faculty — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/faculty/`,
  },
  {
    slug: 'principals-desk',
    title: "Principal's Desk (Prof. Prashant M. Kivati) — KLE BCA Gokak",
    url: `${OFFICIAL_ORIGIN}/index.php/principals-desk/`,
  },
  {
    slug: 'about-the-college',
    title: 'About the College & Infrastructure — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/about-the-college/`,
  },
  {
    slug: 'about-bca-course',
    title: 'About BCA Course & Curriculum — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/about-bca-course/`,
  },
  {
    slug: 'admission',
    title: 'Admissions & Eligibility — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/admission/`,
  },
  {
    slug: 'placement-2024-25',
    title: 'Placements 2024-25 — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/placement-2024-25/`,
  },
  {
    slug: 'felicitation-of-placed-students',
    title: 'Felicitation of Placed Students — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/felicitation-of-placed-students/`,
  },
  {
    slug: 'achievements',
    title: 'Student & College Achievements — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/achievements/`,
  },
  {
    slug: 'toppers',
    title: 'Academic Toppers — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/toppers/`,
  },
  {
    slug: 'grievance-portal',
    title: 'Student Grievance Portal — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/grievance-portal/`,
  },
  {
    slug: 'aicte',
    title: 'AICTE Approvals — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/aicte/`,
  },
  {
    slug: 'contact-us',
    title: 'Contact Details — KLE BCA Gokak',
    url: `${OFFICIAL_ORIGIN}/index.php/contact-us/`,
  },
];

const TOPIC_KEYWORDS: Record<WebsiteTopic, string[]> = {
  all: ['home', 'events', 'seminar', 'faculty', 'placement', 'admission', 'about'],
  events: ['events', 'seminar', 'workshop', 'inception', 'graduation', 'sayonara'],
  notices: ['home', 'events', 'admission', 'placement', 'seminar', 'aicte', 'grievance'],
  academics: ['about-bca', 'course', 'achievements', 'toppers', 'aicte'],
  faculty: ['faculty', 'principals-desk'],
  placements: ['placement', 'felicitation', 'achievements'],
  admissions: ['admission', 'about-bca', 'about-the-college', 'contact'],
  about: ['about-the-college', 'principals-desk', 'contact', 'home'],
  grievance: ['grievance', 'contact', 'aicte'],
};

let discoveredCatalogCache: { pages: OfficialWebsitePageSummary[]; expiresAt: number } | null = null;
let catalogRefreshPromise: Promise<void> | null = null;
const pageContentCache = new Map<string, { summary: OfficialWebsitePageSummary; expiresAt: number }>();

export function clearOfficialWebsiteCache(): void {
  discoveredCatalogCache = null;
  catalogRefreshPromise = null;
  pageContentCache.clear();
}

export function stripHtmlToText(html: string): string {
  const withoutChrome = html
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&#8217;|&#039;/g, "'")
    .replace(/&#8220;|&#8221;|&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

  // Remove repeated WP mobile-menu nav prefix if theme placed links outside <header>/<nav>
  return withoutChrome
    .replace(/^Skip to content[\s\S]{0,650}?Grievance\s*/i, '')
    .trim();
}

export function assertWhitelistedOfficialUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (
    parsed.protocol !== 'https:' ||
    (parsed.hostname !== 'klebcagokak.com' && parsed.hostname !== 'www.klebcagokak.com')
  ) {
    throw new Error(`Blocked non-official host: ${parsed.hostname}`);
  }
  return parsed;
}

async function refreshCatalogInBackground(): Promise<void> {
  if (env.NODE_ENV === 'test') return;
  if (catalogRefreshPromise) return catalogRefreshPromise;

  catalogRefreshPromise = (async () => {
    const catalog = [...OFFICIAL_SITE_CATALOG];
    const knownUrls = new Set(catalog.map((p) => p.url));
    try {
      const safeHome = assertWhitelistedOfficialUrl(`${OFFICIAL_ORIGIN}/`);
      const res = await fetch(safeHome.toString(), { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (res.ok) {
        const html = await res.text();
        const homeExcerpt = stripHtmlToText(html).slice(0, MAX_EXCERPT_CHARS);
        if (homeExcerpt) {
          pageContentCache.set(`${OFFICIAL_ORIGIN}/`, {
            summary: { ...catalog[0]!, excerpt: homeExcerpt },
            expiresAt: Date.now() + CACHE_TTL_MS,
          });
        }
        for (const match of html.matchAll(/href=["'](https?:\/\/(?:www\.)?klebcagokak\.com\/[^"'#?]+)["']/gi)) {
          const href = match[1]!;
          if (
            knownUrls.has(href) ||
            /\.(css|js|png|jpg|jpeg|svg|webp|ico|woff|json|xml)$/i.test(href) ||
            href.includes('/wp-') ||
            href.includes('/feed/')
          ) {
            continue;
          }
          knownUrls.add(href);
          const slug = href.replace(/\/+$/, '').split('/').pop() || 'page';
          const title = slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
          catalog.push({ slug, title: `${title} — KLE BCA Gokak`, url: href });
        }
      }
    } catch {
      // Keep curated catalog safely when homepage check times out
    }
    discoveredCatalogCache = { pages: catalog, expiresAt: Date.now() + CACHE_TTL_MS };
    catalogRefreshPromise = null;
  })();

  return catalogRefreshPromise;
}

function getCatalogFast(): OfficialWebsitePageSummary[] {
  if (env.NODE_ENV !== 'test' && discoveredCatalogCache && discoveredCatalogCache.expiresAt > Date.now()) {
    return discoveredCatalogCache.pages;
  }
  if (env.NODE_ENV !== 'test') {
    void refreshCatalogInBackground();
  }
  return OFFICIAL_SITE_CATALOG;
}

async function fetchPageSummary(page: OfficialWebsitePageSummary): Promise<OfficialWebsitePageSummary> {
  if (env.NODE_ENV !== 'test') {
    const cached = pageContentCache.get(page.url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.summary;
    }
  }

  let excerpt = '';
  try {
    const safeUrl = assertWhitelistedOfficialUrl(page.url);
    const res = await fetch(safeUrl.toString(), {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.ok) {
      const html = await res.text();
      excerpt = stripHtmlToText(html).slice(0, MAX_EXCERPT_CHARS);
    }
  } catch {
    // Non-fatal timeout/network fallback
  }

  const summary: OfficialWebsitePageSummary = {
    ...page,
    excerpt: excerpt || `Official page available at ${page.url}`,
  };

  if (env.NODE_ENV !== 'test' && excerpt) {
    pageContentCache.set(page.url, { summary, expiresAt: Date.now() + CACHE_TTL_MS });
  }
  return summary;
}

/**
 * Warms high-traffic official website pages cleanly in the background on server startup.
 */
export async function warmOfficialWebsiteCache(): Promise<void> {
  if (env.NODE_ENV === 'test') return;
  try {
    await refreshCatalogInBackground();
    await Promise.all(
      OFFICIAL_SITE_CATALOG.slice(0, 3)
        .concat(OFFICIAL_SITE_CATALOG.filter((p) => p.slug === 'faculty' || p.slug === 'placement-2024-25'))
        .map((p) => fetchPageSummary(p))
    );
  } catch {
    // Ignore startup warm-up errors silently
  }
}

export async function lookupOfficialWebsiteInfo(
  query: string,
  topic: WebsiteTopic = 'all',
  maxPages = 2
): Promise<OfficialWebsiteLookupResult> {
  const retrievedAt = new Date().toISOString();
  const catalog = getCatalogFast();

  const queryTokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  const topicBoosts = TOPIC_KEYWORDS[topic] ?? TOPIC_KEYWORDS.all;

  const scored = catalog
    .map((page) => {
      const hay = `${page.slug} ${page.title}`.toLowerCase();
      let score = 0;
      for (const tok of queryTokens) {
        if (hay.includes(tok)) score += 4;
      }
      for (const boost of topicBoosts) {
        if (hay.includes(boost)) score += 2;
      }
      return { page, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxPages)
    .map((x) => x.page);

  const targets = scored.length > 0 ? scored : catalog.slice(0, maxPages);
  const hydrated = await Promise.all(targets.map((p) => fetchPageSummary(p)));

  return {
    source: 'OFFICIAL_WEBSITE',
    websiteUrl: OFFICIAL_ORIGIN,
    retrievedAt,
    pages: hydrated,
    note:
      'Live content retrieved from official KLE BCA Gokak website (https://klebcagokak.com/). Distinguish organized/past events shown on the site from newly dated upcoming events, and cite the exact page URL.',
  };
}
