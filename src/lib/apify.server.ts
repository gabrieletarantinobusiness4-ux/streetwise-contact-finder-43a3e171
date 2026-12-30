import { CATEGORIES, type Category } from './leads-data';
import { QUERY_TERMS } from './places-data';
import { apifyLeads } from './apify-data';

const GATEWAY = 'https://connector-gateway.lovable.dev/apify';
const ACTOR = 'compass~crawler-google-places';
const results = new Map<string, { at: number; value: ApifySearchResult }>();
interface ApifySearchResult {
  status: 'SUCCEEDED';
  leads: ReturnType<typeof apifyLeads>;
  center: { lat: number; lng: number };
  city: string;
  truncated: boolean;
  source: 'apify';
}

function trimCache() {
  const dayAgo = Date.now() - 86400000;
  for (const [key, value] of results) if (value.at < dayAgo) results.delete(key);
}

async function apifyFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const lovableKey = process.env['LOVABLE_API_KEY'];
  const connectionKey = process.env['APIFY_API_KEY'];
  if (!lovableKey || !connectionKey) throw new Error('Collega la tua chiave Apify personale per usare questa ricerca.');
  const response = await fetch(`${GATEWAY}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${lovableKey}`,
      'X-Connection-Api-Key': connectionKey,
      ...init.headers,
    },
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 1000);
    console.error(`Apify [${response.status}]: ${detail}`);
    if (response.status === 402) throw new Error('Il credito gratuito Apify è esaurito. Nessun altro servizio a pagamento verrà avviato.');
    if (response.status === 429) throw new Error('Apify ha raggiunto il limite temporaneo. Riprova più tardi.');
    throw new Error(`Apify non disponibile (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

export const apifyRunKey = (query: string, categories: Category[]) =>
  `${query.trim().toLowerCase()}|${[...(categories.length ? categories : CATEGORIES)].sort().join('|')}`;

// Starts a new run; the caller records who owns it before handing the ids out.
export async function startApifySearch(data: { query: string; categories: Category[] }) {
  trimCache();
  const selected = data.categories.length ? data.categories : CATEGORIES;
  const perSearch = Math.max(1, Math.floor(100 / selected.length));
  const started = await apifyFetch<{ data?: { id?: string; defaultDatasetId?: string } }>(`/acts/${ACTOR}/runs`, {
    method: 'POST',
    body: JSON.stringify({
      searchStringsArray: selected.map(category => `${QUERY_TERMS[category]} a ${data.query}, Italia`),
      maxCrawledPlacesPerSearch: perSearch,
      language: 'it',
      maxImages: 6,
      maxReviews: 0,
    }),
  });
  const runId = started.data?.id;
  const datasetId = started.data?.defaultDatasetId;
  if (!runId || !datasetId) throw new Error('Apify non ha avviato la ricerca Google Maps.');
  return { runId, datasetId };
}

// runId and datasetId come from the caller's own saved run, never from the request; results are cached per owner.
export async function pollApifySearch(data: { userId: string; runId: string; datasetId: string; query: string; categories: Category[] }) {
  const resultKey = `${data.userId}:${data.runId}`;
  const cached = results.get(resultKey);
  if (cached && cached.at > Date.now() - 86400000) return cached.value;
  const run = await apifyFetch<{ data?: { status?: string } }>(`/actor-runs/${data.runId}`);
  const status = run.data?.status ?? 'UNKNOWN';
  if (status === 'RUNNING' || status === 'READY') return { status: status as 'RUNNING' | 'READY' };
  if (status !== 'SUCCEEDED') throw new Error(`Ricerca Apify non completata (${status.toLowerCase()}).`);
  const items = await apifyFetch<unknown>(`/datasets/${data.datasetId}/items?limit=100`);
  const leads = apifyLeads(items, data.query, data.categories);
  const first = leads[0];
  if (!first) throw new Error('Apify non ha trovato attività compatibili con questa ricerca.');
  const value: ApifySearchResult = {
    status: 'SUCCEEDED', leads, center: { lat: first.lat, lng: first.lng }, city: data.query,
    truncated: leads.length >= 100, source: 'apify',
  };
  results.set(resultKey, { at: Date.now(), value });
  return value;
}
