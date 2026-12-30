import { extractPublishedEmails, type FoundEmail } from './free-emails';
import { extractContacts, extractOwnerPhones, isMobile } from './contact-extract';
import { readPgDetails } from './pg-details.server';
import { PG_LISTING_URL } from './pg-data';
import {
  emailsInResults, parseExaResults, parseSerpApiResults, parseFirecrawlResults, parseHunterEmails, parseSerperResults,
  parseTavilyResults, publicHttpsUrl, websiteDomain,
  type EmailDiscoveryResult, type ProviderAttempt, type ProviderStatus, type SearchResult,
} from './email-discovery';

const UA = 'Mozilla/5.0 (compatible; LeadHunter/1.0; +https://streetwise-contact-finder.lovable.app)';
const cache = new Map<string, { expires: number; value: string[]; ownerPhones: string[]; publicPhones: string[]; ok: boolean }>();

type Fetcher = typeof fetch;
interface DiscoveryKeys {
  tavilyKey?: string | undefined;
  firecrawlOwnKey?: string | undefined;
  lovableKey?: string | undefined;
  exaKey?: string | undefined;
  serperKey?: string | undefined;
  hunterKey?: string | undefined;
  serpApiKey?: string | undefined;
  scraperApiKey?: string | undefined;
}
interface ProviderResponse { response: Response; body: unknown }
interface DiscoveryInput { name: string; city: string; category?: string | undefined; website?: string | undefined; owner?: string | undefined; findOwnerPhone?: boolean | undefined; skipProviders?: string[] | undefined }
interface PublicPageContacts { emails: string[]; ownerPhones: string[]; publicPhones: string[]; ok: boolean }

const visibleText = (html: string) => html
  .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&(?:#x([0-9a-f]+)|#(\d+));/gi, (_, hex: string | undefined, dec: string | undefined) => {
    const code = Number.parseInt(hex ?? dec ?? '', hex ? 16 : 10);
    return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
  })
  .replace(/\s+/g, ' ');

function publicOwnerContacts(text: string, owner?: string): string[] {
  const contacts = extractContacts(text, []);
  return [...new Set([
    ...contacts.ownerPhones,
    ...(owner ? extractOwnerPhones(text, owner) : []),
  ])].slice(0, 3);
}

async function directPage(url: string, fetcher: Fetcher = fetch, owner?: string): Promise<PublicPageContacts> {
  const cacheKey = owner ? `${url}\n${owner}` : url;
  const hit = cache.get(cacheKey);   if (hit && hit.expires > Date.now()) return { emails: hit.value, ownerPhones: hit.ownerPhones, publicPhones: hit.publicPhones, ok: hit.ok };
  let value: string[] = [];
  let ownerPhones: string[] = [];
  let publicPhones: string[] = [];
  let ok = false;
  try {
    const safe = publicHttpsUrl(url);
    if (!safe) return { emails: [], ownerPhones: [], publicPhones: [], ok: false };
    const res = await fetcher(safe, { headers: { 'User-Agent': UA, 'Accept-Language': 'it-IT' }, signal: AbortSignal.timeout(12000), redirect: 'manual' });
    if (res.ok) {
      const html = (await res.text()).slice(0, 600000);
      value = extractPublishedEmails(html);
      const text = visibleText(html);
      const contacts = extractContacts(text, []);
      ownerPhones = publicOwnerContacts(text, owner);
      publicPhones = contacts.phones.filter(isMobile);
      ok = true;
    }
  } catch { /* unreachable page: another reader will try */ }
  if (cache.size >= 500) { const k = cache.keys().next().value; if (k) cache.delete(k); }
  cache.set(cacheKey, { value, ownerPhones, publicPhones, ok, expires: Date.now() + 86400000 });
  return { emails: value, ownerPhones, publicPhones, ok };
}

async function pageEmails(url: string): Promise<string[]> { return (await directPage(url)).emails; }

const social = (u: string | undefined, host: RegExp) => {
  if (!u) return undefined;
  try { const url = new URL(u.startsWith('http') ? u : `https://${u}`); return host.test(url.hostname) ? url.toString() : undefined; } catch { return undefined; }
};

function statusFor(status: number): ProviderStatus { return status === 402 || status === 429 ? 'exhausted' : 'error'; }

async function providerCall(
  provider: string,
  attempts: ProviderAttempt[],
  fetcher: Fetcher,
  url: string,
  init: RequestInit,
): Promise<ProviderResponse | null> {
  try {
    const response = await fetcher(url, { ...init, signal: AbortSignal.timeout(25000), redirect: 'manual' });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      attempts.push({ provider, status: statusFor(response.status) });
      return null;
    }
    const body: unknown = await response.json();
    attempts.push({ provider, status: 'ok' });
    return { response, body };
  } catch {
    attempts.push({ provider, status: 'error' });
    return null;
  }
}

function gatewayCall(
  provider: string,
  connector: string,
  connectionKey: string | undefined,
  keys: DiscoveryKeys,
  attempts: ProviderAttempt[],
  fetcher: Fetcher,
  path: string,
  init: RequestInit,
) {
  if (!connectionKey || !keys.lovableKey) return Promise.resolve(null);
  return providerCall(provider, attempts, fetcher, `https://connector-gateway.lovable.dev/${connector}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${keys.lovableKey}`,
      'X-Connection-Api-Key': connectionKey,
      ...init.headers,
    },
  });
}

/** Free account endpoints prevent spending a call when the provider already reports zero quota. */
async function quotaAllows(
  provider: string,
  connector: string,
  connectionKey: string | undefined,
  keys: DiscoveryKeys,
  attempts: ProviderAttempt[],
  fetcher: Fetcher,
  path: string,
  remaining: (body: unknown) => number,
): Promise<boolean> {
  if (!connectionKey || !keys.lovableKey) return false;
  try {
    const response = await fetcher(`https://connector-gateway.lovable.dev/${connector}${path}`, {
      headers: { Authorization: `Bearer ${keys.lovableKey}`, 'X-Connection-Api-Key': connectionKey },
      signal: AbortSignal.timeout(15000), redirect: 'manual',
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      attempts.push({ provider, status: statusFor(response.status) });
      return false;
    }
    const body: unknown = await response.json();
    if (remaining(body) > 0) return true;
    attempts.push({ provider, status: 'exhausted' });
    return false;
  } catch {
    attempts.push({ provider, status: 'error' });
    return false;
  }
}

async function exaSearch(query: string, name: string, keys: DiscoveryKeys, attempts: ProviderAttempt[], fetcher: Fetcher) {
  const result = await gatewayCall('Exa', 'exa', keys.exaKey, keys, attempts, fetcher, '/search', {
    method: 'POST',
    body: JSON.stringify({ query, type: 'auto', numResults: 5, contents: { text: true } }),
  });
  return result ? parseExaResults(result.body, name) : null;
}

async function serperSearch(query: string, name: string, keys: DiscoveryKeys, attempts: ProviderAttempt[], fetcher: Fetcher) {
  if (!keys.serperKey) return null;
  const allowed = await quotaAllows('Serper', 'udc_serper', keys.serperKey, keys, attempts, fetcher, '/account', body => {
    if (body && typeof body === 'object' && 'balance' in body && typeof body.balance === 'number') return body.balance;
    return 0;
  });
  if (!allowed) return null;
  const result = await gatewayCall('Serper', 'udc_serper', keys.serperKey, keys, attempts, fetcher, '/search', {
    method: 'POST', body: JSON.stringify({ q: query, gl: 'it', hl: 'it', num: 5 }),
  });
  return result ? parseSerperResults(result.body, name) : null;
}

const numberField = (body: unknown, field: string) => {
  if (!body || typeof body !== 'object' || !(field in body)) return 0;
  const v = (body as Record<string, unknown>)[field];
  return typeof v === 'number' ? v : 0;
};

async function serpApiSearch(query: string, name: string, keys: DiscoveryKeys, attempts: ProviderAttempt[], fetcher: Fetcher) {
  if (!keys.serpApiKey) return null;
  const allowed = await quotaAllows('SerpApi', 'udc_serpapi_2', keys.serpApiKey, keys, attempts, fetcher, '/account.json', b => numberField(b, 'total_searches_left'));
  if (!allowed) return null;
  const q = new URLSearchParams({ engine: 'google', q: query, gl: 'it', hl: 'it', num: '5' }).toString();
  const result = await gatewayCall('SerpApi', 'udc_serpapi_2', keys.serpApiKey, keys, attempts, fetcher, `/search.json?${q}`, { method: 'GET' });
  return result ? parseSerpApiResults(result.body, name) : null;
}

/** ScraperAPI renders pages that block simple readers; checked against the account's remaining credits first. */
async function scraperApiEmails(url: string, keys: DiscoveryKeys, attempts: ProviderAttempt[], fetcher: Fetcher): Promise<{ found: FoundEmail[]; ok: boolean }> {
  const provider = 'ScraperAPI';
  if (!keys.scraperApiKey || !keys.lovableKey || attempts.some(a => a.provider === provider && a.status === 'exhausted')) return { found: [], ok: false };
  const safe = publicHttpsUrl(url);
  if (!safe) return { found: [], ok: false };
  const allowed = await quotaAllows(provider, 'udc_scraperapi', keys.scraperApiKey, keys, attempts, fetcher, '/account', b => numberField(b, 'creditsLeft'));
  if (!allowed) return { found: [], ok: false };
  try {
    const response = await fetcher(`https://connector-gateway.lovable.dev/udc_scraperapi/?${new URLSearchParams({ url: safe, country_code: 'it' })}`, {
      headers: { Authorization: `Bearer ${keys.lovableKey}`, 'X-Connection-Api-Key': keys.scraperApiKey },
      signal: AbortSignal.timeout(60000), redirect: 'manual',
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      attempts.push({ provider, status: statusFor(response.status) });
      return { found: [], ok: false };
    }
    const text = (await response.text()).slice(0, 600000);
    attempts.push({ provider, status: 'ok' });
    return { found: extractPublishedEmails(text).map(email => ({ email, source: url })), ok: true };
  } catch {
    attempts.push({ provider, status: 'error' });
    return { found: [], ok: false };
  }
}

async function hunterEmails(website: string | undefined, keys: DiscoveryKeys, attempts: ProviderAttempt[], fetcher: Fetcher): Promise<FoundEmail[] | null> {
  const domain = websiteDomain(website);
  if (!domain || !keys.hunterKey) return null;
  const allowed = await quotaAllows('Hunter', 'udc_hunter', keys.hunterKey, keys, attempts, fetcher, '/v2/account', body => {
    if (!body || typeof body !== 'object' || !('data' in body) || !body.data || typeof body.data !== 'object' || !('requests' in body.data) || !body.data.requests || typeof body.data.requests !== 'object') return 0;
    const requests = body.data.requests;
    if ('credits' in requests && requests.credits && typeof requests.credits === 'object' && 'remaining' in requests.credits && typeof requests.credits.remaining === 'number') return requests.credits.remaining;
    return 0;
  });
  if (!allowed) return null;
  const query = new URLSearchParams({ domain, limit: '10' }).toString();
  const result = await gatewayCall('Hunter', 'udc_hunter', keys.hunterKey, keys, attempts, fetcher, `/v2/domain-search?${query}`, { method: 'GET' });
  return result ? parseHunterEmails(result.body) : null;
}

async function tavilySearch(query: string, name: string, key: string | undefined, attempts: ProviderAttempt[], fetcher: Fetcher) {
  const provider = key ? 'Tavily (chiave personale)' : 'Tavily gratuito';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers['Authorization'] = `Bearer ${key}`;
  else headers['X-Tavily-Access-Mode'] = 'keyless';
  const result = await providerCall(provider, attempts, fetcher, 'https://api.tavily.com/search', {
    method: 'POST', headers,
    body: JSON.stringify({ query, max_results: 5, search_depth: 'basic', country: 'italy', include_answer: false }),
  });
  return result ? parseTavilyResults(result.body, name) : null;
}

function ownFirecrawl(provider: string, attempts: ProviderAttempt[], keys: DiscoveryKeys, fetcher: Fetcher, path: string, body: object) {
  if (!keys.firecrawlOwnKey || !keys.lovableKey) return Promise.resolve(null);
  if (attempts.some(a => a.provider.startsWith('Firecrawl personale') && a.status === 'exhausted')) return Promise.resolve(null);
  return providerCall(provider, attempts, fetcher, `https://connector-gateway.lovable.dev/firecrawl/v2${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${keys.lovableKey}`, 'X-Connection-Api-Key': keys.firecrawlOwnKey },
    body: JSON.stringify(body),
  });
}

async function firecrawlSearch(query: string, name: string, keys: DiscoveryKeys, attempts: ProviderAttempt[], fetcher: Fetcher) {
  const result = await ownFirecrawl('Firecrawl personale', attempts, keys, fetcher, '/search', { query, limit: 5, lang: 'it', country: 'IT' });
  return result ? parseFirecrawlResults(result.body, name) : null;
}

async function jinaEmails(url: string, attempts: ProviderAttempt[], fetcher: Fetcher): Promise<{ found: FoundEmail[]; ok: boolean }> {
  try {
    const response = await fetcher(`https://r.jina.ai/${url}`, { headers: { Accept: 'text/plain' }, signal: AbortSignal.timeout(25000), redirect: 'manual' });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      attempts.push({ provider: 'Jina Reader anonimo', status: statusFor(response.status) });
      return { found: [], ok: false };
    }
    const text = (await response.text()).slice(0, 600000);
    attempts.push({ provider: 'Jina Reader anonimo', status: 'ok' });
    return { found: extractPublishedEmails(text).map(email => ({ email, source: url })), ok: true };
  } catch {
    attempts.push({ provider: 'Jina Reader anonimo', status: 'error' });
    return { found: [], ok: false };
  }
}

const unique = (found: FoundEmail[]) => [...new Map(found.map(f => [f.email.toLowerCase(), f])).values()];

/** Search/read fallback chain. Only explicitly linked personal provider keys are accepted. */
export async function discoverWebEmails(
  d: DiscoveryInput,
  keys: DiscoveryKeys,
  fetcher: Fetcher = fetch,
): Promise<EmailDiscoveryResult> {
  const attempts: ProviderAttempt[] = [];
  const query = `"${d.name.replace(/"/g, '')}" ${d.owner ? `"${d.owner.replace(/"/g, '')}"` : ''} ${d.city} ${d.category ?? ''} email contatti${d.findOwnerPhone ? ' segreteria WhatsApp cellulare telefono' : ''}`;
  let results: SearchResult[] = [];
  let searchSucceeded = false;
  const skipped = new Set(d.skipProviders ?? []);
  const searches: [string, () => Promise<SearchResult[] | null>][] = [
    ['Exa', () => exaSearch(query, d.name, keys, attempts, fetcher)],
    ['Serper', () => serperSearch(query, d.name, keys, attempts, fetcher)],
    ['SerpApi', () => serpApiSearch(query, d.name, keys, attempts, fetcher)],
    ['Tavily gratuito', () => tavilySearch(query, d.name, undefined, attempts, fetcher)],
    ['Tavily (chiave personale)', () => tavilySearch(query, d.name, keys.tavilyKey, attempts, fetcher)],
    ['Firecrawl personale', () => firecrawlSearch(query, d.name, keys, attempts, fetcher)],
  ];

  for (const [provider, search] of searches) {
    if (skipped.has(provider)) continue;
    const foundResults = await search();
    if (foundResults) searchSucceeded = true;
    if (foundResults?.length) { results = foundResults; break; }
    if (foundResults && !foundResults.length) attempts.push({ provider: 'Risultati pertinenti', status: 'empty' });
  }

  let found = emailsInResults(results);
  const ownerPhoneSources: Record<string, string> = {};
  const publicPhoneSources: Record<string, string> = {};
  const addOwnerPhones = (phones: string[], source: string) => {
    for (const phone of phones) ownerPhoneSources[phone] ??= source;
  };
  const addPublicPhones = (phones: string[], source: string) => {
    for (const phone of phones) publicPhoneSources[phone] ??= source;
  };
  for (const result of results) {
    const text = `${result.title}\n${result.content}`;
    addOwnerPhones(publicOwnerContacts(text, d.owner), result.url);
    addPublicPhones(extractContacts(text, []).phones.filter(isMobile), result.url);
  }
  let successfulPageReads = 0;
  if (!found.length || (d.findOwnerPhone && !Object.keys(ownerPhoneSources).length)) {
    for (const result of results.slice(0, 3)) {
      const page = await directPage(result.url, fetcher, d.owner);
      if (page.ok) successfulPageReads++;
      found.push(...page.emails.map(email => ({ email, source: result.url })));
      addOwnerPhones(page.ownerPhones, result.url);
      addPublicPhones(page.publicPhones, result.url);
      if (found.length && (!d.findOwnerPhone || Object.keys(ownerPhoneSources).length)) break;
    }
  }
  if (!found.length) {
    for (const result of results.slice(0, 2)) {
      const page = await jinaEmails(result.url, attempts, fetcher);
      if (page.ok) successfulPageReads++;
      found.push(...page.found);
      if (found.length) break;
    }
  }
  if (!found.length) {
    for (const result of results.slice(0, 2)) {
      const page = await scraperApiEmails(result.url, keys, attempts, fetcher);
      if (page.ok) successfulPageReads++;
      found.push(...page.found);
      if (found.length) break;
    }
  }
  if (!found.length) {
    for (const result of results.slice(0, 2)) {
      const page = await ownFirecrawl('Firecrawl personale (lettura pagina)', attempts, keys, fetcher, '/scrape', { url: result.url, formats: ['markdown'], onlyMainContent: false });
      if (page) {
        successfulPageReads++;
        const body = page.body && typeof page.body === 'object' && 'data' in page.body ? page.body.data : page.body;
        const markdown = body && typeof body === 'object' && 'markdown' in body && typeof body.markdown === 'string' ? body.markdown : '';
        found.push(...extractPublishedEmails(markdown).map(email => ({ email, source: result.url })));
      }
      if (found.length) break;
    }
  }

  found = unique(found);
  const retryable = !found.length && (!searchSucceeded || (results.length > 0 && successfulPageReads === 0 && attempts.some(a => a.status === 'error' || a.status === 'exhausted')));
  return {
    found,
    attempts,
    retryable,
    ownerPhones: Object.keys(ownerPhoneSources),
    ownerPhoneSources,
    publicPhones: Object.keys(publicPhoneSources),
    publicPhoneSources,
  };
}

export async function findFreeEmails(
  d: { name: string; city: string; category?: string | undefined; osmId?: string | undefined; listingUrl?: string | undefined; facebook?: string | undefined; instagram?: string | undefined; website?: string | undefined; owner?: string | undefined; findOwnerPhone?: boolean | undefined; skipProviders?: string[] | undefined },
  keys: DiscoveryKeys = {},
) {
  const found: FoundEmail[] = [];
  let directory: { website?: string; websiteCheck?: 'found' | 'none'; pgWebsiteChecked?: boolean } = {};
  if (d.osmId) {
    try { const { getOsmEmails } = await import('./osm.server');
      for (const e of await getOsmEmails(d.osmId)) found.push({ email: e, source: `https://www.openstreetmap.org/${d.osmId.split(':').slice(1).join('/')}` });
    } catch { /* Overpass busy */ }
  }
  if (d.listingUrl && PG_LISTING_URL.test(d.listingUrl)) {
    const detail = await readPgDetails(d.listingUrl);
    if (detail.status !== 'unknown') directory = { pgWebsiteChecked: true, websiteCheck: detail.status,
      ...(detail.website ? { website: detail.website } : {}) };
    for (const e of detail.emails) found.push({ email: e, source: d.listingUrl });
  }
  const fb = social(d.facebook, /(^|\.)facebook\.com$/i);
  if (fb) for (const e of await pageEmails(fb)) found.push({ email: e, source: fb });
  let ig = social(d.instagram, /(^|\.)instagram\.com$/i);
  if (!ig && d.instagram && /^@?[a-z0-9._]{2,30}$/i.test(d.instagram)) ig = `https://www.instagram.com/${d.instagram.replace(/^@/, '')}/`;
  if (ig) for (const e of await pageEmails(ig)) found.push({ email: e, source: ig });
  if (found.length && !d.findOwnerPhone) return { ...directory, found: unique(found), attempts: [{ provider: 'OSM / directory / social', status: 'ok' as const }], retryable: false };

  const hunterAttempts: ProviderAttempt[] = [];
  const hunter = (d.skipProviders ?? []).includes('Hunter') ? null : await hunterEmails(d.website, keys, hunterAttempts, fetch);
  if (hunter?.length && !d.findOwnerPhone) return { ...directory, found: unique(hunter), attempts: hunterAttempts, retryable: false };
  const discovered = await discoverWebEmails(d, keys, fetch);
  const hunterRetry = !discovered.found.length && hunterAttempts.some(a => a.status === 'error' || a.status === 'exhausted');
  return {
    ...discovered,
    found: unique([...found, ...(hunter ?? []), ...discovered.found]),
    ...directory,
    retryable: discovered.retryable || hunterRetry,
    attempts: [{ provider: 'OSM / directory / social', status: 'empty' as const }, ...hunterAttempts, ...discovered.attempts],
  };
}
