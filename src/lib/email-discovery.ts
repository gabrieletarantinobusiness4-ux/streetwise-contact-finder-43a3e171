import { extractPublishedEmails, isRealEmail, type FoundEmail } from './free-emails';

export type ProviderStatus = 'ok' | 'empty' | 'exhausted' | 'error';
export interface ProviderAttempt { provider: string; status: ProviderStatus }
export interface SearchResult { url: string; title: string; content: string }
export interface EmailDiscoveryResult {
  found: FoundEmail[];
  attempts: ProviderAttempt[];
  retryable: boolean;
  ownerPhones?: string[];
  ownerPhoneSources?: Record<string, string>;
  publicPhones?: string[];
  publicPhoneSources?: Record<string, string>;
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Accept the full name or a close listing title retaining every distinctive name token. */
export function isLeadResult(result: SearchResult, name: string): boolean {
  const business = normalize(name);
  const haystack = normalize(`${result.title} ${result.content} ${result.url.replace(/[-_/]/g, ' ')}`);
  if (business.length < 4) return false;
  if (haystack.includes(business)) return true;
  const generic = new Set(['a', 'di', 'del', 'della', 'dei', 'da', 'e', 'il', 'lo', 'la', 'i', 'gli', 'le', 'ristorante', 'ristoranti', 'pizzeria', 'pizzerie', 'pizza', 'bar', 'cafe', 'caffetteria', 'cucina', 'trattoria', 'hotel', 'srl', 'snc', 'societa']);
  const distinctive = business.split(' ').filter(token => token.length >= 3 && !generic.has(token));
  return distinctive.length >= 2 && distinctive.every(token => haystack.split(' ').includes(token));
}

/** Search providers can return arbitrary URLs: fetch only public HTTPS pages. */
export function publicHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    const privateHost = host === 'localhost' || host.endsWith('.local') || host === '::1' || host === '[::1]' ||
      /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^\[?(fc|fd|fe80)/.test(host);
    if (url.protocol !== 'https:' || url.username || url.password || privateHost) return undefined;
    return url.href;
  } catch { return undefined; }
}

function parseResults(value: unknown, name: string, firecrawl = false): SearchResult[] {
  if (!value || typeof value !== 'object') return [];
  const container = firecrawl && 'data' in value ? value.data : value;
  const list = container && typeof container === 'object' && 'results' in container ? container.results :
    container && typeof container === 'object' && 'web' in container ? container.web : [];
  if (!Array.isArray(list)) return [];
  return list.flatMap((item): SearchResult[] => {
    if (!item || typeof item !== 'object') return [];
    const url = publicHttpsUrl('url' in item ? item.url : undefined);
    if (!url) return [];
    const title = 'title' in item && typeof item.title === 'string' ? item.title : '';
    const content = ['content', 'description', 'markdown', 'text', 'snippet'].flatMap((key) => {
      const field = key in item ? item[key as keyof typeof item] : undefined;
      return typeof field === 'string' ? [field] : [];
    });
    if ('highlights' in item && Array.isArray(item.highlights)) content.push(...item.highlights.filter((h: unknown): h is string => typeof h === 'string'));
    return [{ url, title, content: content.join('\n').slice(0, 600000) }];
  }).filter((r) => isLeadResult(r, name)).slice(0, 5);
}

export const parseTavilyResults = (value: unknown, name: string) => parseResults(value, name);
export const parseFirecrawlResults = (value: unknown, name: string) => parseResults(value, name, true);
export const parseExaResults = (value: unknown, name: string) => parseResults(value, name);

export function parseSerperResults(value: unknown, name: string): SearchResult[] {
  if (!value || typeof value !== 'object' || !('organic' in value) || !Array.isArray(value.organic)) return [];
  const results = value.organic.flatMap(item => item && typeof item === 'object' ? [{
    url: 'link' in item ? item.link : undefined,
    title: 'title' in item ? item.title : '',
    snippet: 'snippet' in item ? item.snippet : '',
  }] : []);
  return parseResults({ results }, name);
}

/** SerpApi returns Google results under organic_results with the same link/title/snippet fields. */
export function parseSerpApiResults(value: unknown, name: string): SearchResult[] {
  if (!value || typeof value !== 'object' || !('organic_results' in value) || !Array.isArray(value.organic_results)) return [];
  return parseSerperResults({ organic: value.organic_results }, name);
}

export function websiteDomain(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
    // Only the domain is sent to Hunter; an HTTP website itself is never fetched.
    return publicHttpsUrl(`https://${url.hostname}`) ? url.hostname.replace(/^www\./i, '') : undefined;
  } catch { return undefined; }
}

/** Hunter emails are retained only with the public page Hunter actually cites. */
export function parseHunterEmails(value: unknown): FoundEmail[] {
  if (!value || typeof value !== 'object' || !('data' in value) || !value.data || typeof value.data !== 'object' || !('emails' in value.data) || !Array.isArray(value.data.emails)) return [];
  const found = new Map<string, FoundEmail>();
  for (const item of value.data.emails) {
    if (!item || typeof item !== 'object' || !('value' in item) || typeof item.value !== 'string' || !isRealEmail(item.value)) continue;
    const sources = 'sources' in item && Array.isArray(item.sources) ? item.sources : [];
    for (const entry of sources) {
      const source = entry && typeof entry === 'object' && 'uri' in entry ? publicHttpsUrl(entry.uri) : undefined;
      if (source) { found.set(item.value.toLowerCase(), { email: item.value, source }); break; }
    }
  }
  return [...found.values()];
}

/** Emails must be literally present in a result snippet or published page. */
export function emailsInResults(results: SearchResult[]): FoundEmail[] {
  const byEmail = new Map<string, FoundEmail>();
  for (const result of results) {
    for (const email of extractPublishedEmails(`${result.title}\n${result.content}`)) {
      if (isRealEmail(email) && !byEmail.has(email)) byEmail.set(email, { email, source: result.url });
    }
  }
  return [...byEmail.values()];
}
