import { createHash } from "node:crypto";
import type { StockMedia } from "./site-preview";

/**
 * Pixabay (free key): max 100 requests/60s and results must be cached 24h; permanent hotlinking is not allowed,
 * so each sector's files are copied once into the private `stock-media` bucket (served by long-lived signed URLs) and reused forever (2 API calls per sector, ever).
 */
const BUCKET = "stock-media";
let windowStart = 0,
  used = 0;

type PixabayImage = { largeImageURL?: string; user?: string; pageURL?: string };
type PixabayVideo = {
  user?: string;
  pageURL?: string;
  videos?: { medium?: { url?: string; size?: number; thumbnail?: string } };
};
type PixabayResponse<T> = { hits?: T[] };

async function api<T>(path: string, key: string): Promise<PixabayResponse<T>> {
  const now = Date.now();
  if (now - windowStart > 60_000) {
    windowStart = now;
    used = 0;
  }
  if (used >= 60) throw new Error("quota");
  used++;
  const res = await fetch(`https://pixabay.com/api/${path}&key=${encodeURIComponent(key)}`);
  if (!res.ok) {
    console.error(
      `Pixabay ${path.split("?")[0]} failed [${res.status}]: ${(await res.text()).slice(0, 200)}`,
    );
    throw new Error(`pixabay ${res.status}`);
  }
  return res.json() as Promise<PixabayResponse<T>>;
}

export async function stockFor(q: string, key: string): Promise<StockMedia> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const dir = createHash("sha1").update(q).digest("hex").slice(0, 16);
  const store = supabaseAdmin.storage.from(BUCKET);
  const copy = async (url: string, path: string, type: string) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`download ${r.status}`);
    const { error } = await store.upload(path, await r.arrayBuffer(), {
      contentType: type,
      upsert: true,
    });
    if (error) throw error;
    const { data, error: signError } = await store.createSignedUrl(path, 5 * 365 * 24 * 3600);
    if (signError || !data) throw signError ?? new Error("sign failed");
    return data.signedUrl;
  };
  const videoFrom = async (
    response: PixabayResponse<PixabayVideo>,
    photos: StockMedia["photos"],
  ) => {
    const hit = response.hits?.find((item) => (item.videos?.medium?.size ?? 0) < 25e6);
    const medium = hit?.videos?.medium;
    if (!hit || !medium?.url) return undefined;
    const src = await copy(medium.url, `${dir}/hero.mp4`, "video/mp4");
    const poster = medium.thumbnail
      ? await copy(medium.thumbnail, `${dir}/hero.jpg`, "image/jpeg")
      : (photos[0]?.src ?? "");
    return {
      src,
      poster,
      by: hit.user ?? "Pixabay",
      url: hit.pageURL ?? "https://pixabay.com",
    };
  };
  const saved = await store.download(`${dir}/meta.json`);
  if (saved.data) {
    const media = JSON.parse(await saved.data.text()) as StockMedia;
    if (media.video) return media;
    const checked = await store.download(`${dir}/video-check.json`);
    const checkedAt = checked.data ? Number(await checked.data.text()) : 0;
    if (Date.now() - checkedAt < 24 * 60 * 60 * 1000) return media;
    const videoResponse = await api<PixabayVideo>(
      `videos/?q=${encodeURIComponent(q)}&safesearch=true&per_page=5`,
      key,
    );
    const video = await videoFrom(videoResponse, media.photos);
    const updated = { ...media, ...(video ? { video } : {}) };
    await store.upload(`${dir}/meta.json`, JSON.stringify(updated), {
      contentType: "application/json",
      upsert: true,
    });
    await store.upload(`${dir}/video-check.json`, String(Date.now()), {
      contentType: "text/plain",
      upsert: true,
    });
    return updated;
  }

  const enc = encodeURIComponent(q);
  const [p, v] = await Promise.allSettled([
    api<PixabayImage>(
      `?q=${enc}&image_type=photo&orientation=horizontal&safesearch=true&per_page=8&min_width=1200`,
      key,
    ),
    api<PixabayVideo>(`videos/?q=${enc}&safesearch=true&per_page=5`, key),
  ]);
  const hits = p.status === "fulfilled" ? (p.value.hits ?? []).slice(0, 6) : [];
  const photos = (
    await Promise.allSettled(
      hits.map(async (h, i) => ({
        src: await copy(String(h.largeImageURL), `${dir}/p${i}.jpg`, "image/jpeg"),
        by: String(h.user ?? "Pixabay"),
        url: String(h.pageURL ?? "https://pixabay.com"),
      })),
    )
  ).flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const video =
    v.status === "fulfilled"
      ? await videoFrom(v.value, photos).catch((e) => {
          console.error("Pixabay video copy failed", e);
          return undefined;
        })
      : undefined;
  if (!photos.length && !video) throw new Error("no results");
  const out: StockMedia = { q, photos, ...(video ? { video } : {}) };
  await store.upload(`${dir}/meta.json`, JSON.stringify(out), {
    contentType: "application/json",
    upsert: true,
  });
  if (v.status === "fulfilled")
    await store.upload(`${dir}/video-check.json`, String(Date.now()), {
      contentType: "text/plain",
      upsert: true,
    });
  return out;
}
