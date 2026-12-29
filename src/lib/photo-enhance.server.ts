import { createHash } from 'node:crypto';
import { editImage } from '@lovable.dev/ai-gateway';
import { hasOpenRouterKey, openRouterImageEdit } from './openrouter.server';

const BUCKET = 'stock-media';
const DIR = 'enhanced';
const MAX_PHOTOS = 6;
const MAX_BYTES = 10 * 1024 * 1024;
const FIVE_YEARS_SECONDS = 5 * 365 * 24 * 3600;

const PRIVATE_HOST_RE =
  /^(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|0\.0\.0\.0|\[::1?\]|::1$)/i;

export function isSafePhotoUrl(raw: string): boolean {
  if (/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(raw)) return true;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return false;
    if (PRIVATE_HOST_RE.test(url.hostname) || url.hostname.endsWith('.local')) return false;
    return true;
  } catch {
    return false;
  }
}

async function sourceToBlob(source: string, fetcher: typeof fetch): Promise<Blob> {
  const dataMatch = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=]+)$/i.exec(source);
  if (dataMatch?.[1] && dataMatch[2]) {
    const bytes = Buffer.from(dataMatch[2], 'base64');
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) {
      throw new Error('Immagine non valida o troppo grande.');
    }
    return new Blob([bytes], { type: dataMatch[1] });
  }
  if (!isSafePhotoUrl(source)) throw new Error('Indirizzo foto non consentito.');
  const res = await fetcher(source, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Download foto fallito (${res.status})`);
  const type = res.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
  if (!type.startsWith('image/')) throw new Error('Il file scaricato non è un’immagine.');
  const buf = await res.arrayBuffer();
  if (buf.byteLength === 0 || buf.byteLength > MAX_BYTES) {
    throw new Error('Immagine vuota o superiore a 10 MB.');
  }
  return new Blob([buf], { type });
}

export function buildEnhancePrompt(business: { name: string; category: string; city: string }): string {
  return [
    `Migliora e rendi professionale questa foto reale dell'attività "${business.name}" (${business.category} a ${business.city}) per un sito web moderno.`,
    'Bilancia luci, esposizione, colori, nitidezza e contrasto in modo naturale ed editoriale.',
    'Rimuovi eventuale foschia o leggera sfocatura mantenendo fedelmente il soggetto, gli ambienti, i piatti/prodotti e i dettagli reali.',
    'Non inventare elementi nuovi e non aggiungere testo, loghi o filigrane.',
  ].join(' ');
}

export interface EnhancePhotosDeps {
  fetcher?: typeof fetch;
  editor?: typeof editImage;
  storage?: {
    exists: (filename: string) => Promise<boolean>;
    upload: (path: string, data: Uint8Array, contentType: string) => Promise<void>;
    signedUrl: (path: string) => Promise<string>;
  };
}

async function defaultStorage() {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const store = supabaseAdmin.storage.from(BUCKET);
  return {
    async exists(filename: string) {
      const { data } = await store.list(DIR, { search: filename, limit: 1 });
      return !!data?.some((item) => item.name === filename);
    },
    async upload(path: string, data: Uint8Array, contentType: string) {
      const { error } = await store.upload(path, data, { contentType, upsert: true });
      if (error) throw error;
    },
    async signedUrl(path: string) {
      const { data, error } = await store.createSignedUrl(path, FIVE_YEARS_SECONDS);
      if (error || !data) throw error ?? new Error('sign failed');
      return data.signedUrl;
    },
  };
}

export async function enhanceSinglePhoto(
  source: string,
  business: { name: string; category: string; city: string },
  deps: EnhancePhotosDeps = {},
): Promise<{ url: string; enhanced: boolean }> {
  if (!isSafePhotoUrl(source)) return { url: source, enhanced: false };
  const fetcher = deps.fetcher ?? fetch;
  const editor = deps.editor ?? editImage;
  const storage = deps.storage ?? (await defaultStorage());

  const hash = createHash('sha1')
    .update(`${source}|${business.name}|${business.category}`)
    .digest('hex')
    .slice(0, 20);

  try {
    for (const extension of ['webp', 'png', 'jpeg']) {
      const filename = `${hash}.${extension}`;
      if (await storage.exists(filename)) {
        return { url: await storage.signedUrl(`${DIR}/${filename}`), enhanced: true };
      }
    }
    const blob = await sourceToBlob(source, fetcher);
    let bytes: Uint8Array;
    let contentType = 'image/webp';
    if (!deps.editor && hasOpenRouterKey()) {
      const image = await openRouterImageEdit({
        model: process.env["OPENROUTER_IMAGE_MODEL"] || "google/gemini-2.5-flash-image",
        image: blob,
        prompt: buildEnhancePrompt(business),
      });
      const data = /^data:image\/(png|jpeg|webp);base64,([a-z0-9+/=]+)$/i.exec(image);
      if (!data?.[2]) throw new Error('Immagine OpenRouter non valida.');
      contentType = `image/${data[1]!.toLowerCase()}`;
      bytes = Buffer.from(data[2], 'base64');
    } else {
      const response = await editor({
        model: 'openai/gpt-image-2',
        image: blob,
        prompt: buildEnhancePrompt(business),
        output_format: 'webp',
        quality: 'medium',
        size: 'auto',
      });
      const first = response.data?.[0];
      if (first?.b64_json) {
        bytes = Buffer.from(first.b64_json, 'base64');
      } else if (first?.url && isSafePhotoUrl(first.url)) {
        const dl = await fetcher(first.url, { signal: AbortSignal.timeout(15_000) });
        if (!dl.ok) throw new Error(`Download risultato AI fallito (${dl.status})`);
        bytes = new Uint8Array(await dl.arrayBuffer());
      } else {
        throw new Error('Nessuna immagine restituita dall’AI.');
      }
    }
    if (!bytes.byteLength) throw new Error('Immagine AI vuota.');
    const extension = contentType === 'image/png' ? 'png' : contentType === 'image/jpeg' ? 'jpeg' : 'webp';
    const path = `${DIR}/${hash}.${extension}`;
    await storage.upload(path, bytes, contentType);
    return { url: await storage.signedUrl(path), enhanced: true };
  } catch (error) {
    console.error('AI photo enhance failed', error);
    return { url: source, enhanced: false };
  }
}

export async function enhanceBusinessPhotos(
  photos: readonly string[],
  business: { name: string; category: string; city: string },
  deps: EnhancePhotosDeps = {},
): Promise<{ photos: string[]; enhanced: number }> {
  const list = photos.slice(0, MAX_PHOTOS);
  const results: { url: string; enhanced: boolean }[] = [];
  for (let i = 0; i < list.length; i += 2) {
    const chunk = list.slice(i, i + 2);
    const done = await Promise.all(
      chunk.map((src) => enhanceSinglePhoto(src, business, deps)),
    );
    results.push(...done);
  }
  return {
    photos: results.map((r) => r.url),
    enhanced: results.filter((r) => r.enhanced).length,
  };
}
