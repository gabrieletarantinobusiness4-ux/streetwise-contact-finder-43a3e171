import type { Lead } from "./leads-data";
import { aiContentSchema, type AiContent } from "./ai-content";
import { parseCustomization, type PreviewCustomization } from "./preview-custom";

/** Free Pixabay stock media for a sector, copied once into our storage (Pixabay forbids permanent hotlinking); credit in the footer. */
export interface StockMedia {
  q: string; // search used
  photos: { src: string; by: string; url: string }[]; // url = page on Pixabay
  video?: { src: string; poster: string; by: string; url: string };
}

export type PreviewSubpage = "storia" | "menu" | "servizi" | "team" | "contatti";
const PREVIEW_SUBPAGES: PreviewSubpage[] = ["storia", "menu", "servizi", "team", "contatti"];
export function isPreviewSubpage(value: unknown): value is PreviewSubpage {
  return typeof value === "string" && PREVIEW_SUBPAGES.includes(value as PreviewSubpage);
}

/** Minimal business data embedded in the shareable preview link (no server storage, zero cost). */
export interface PreviewData {
  src?: "osm";
  n: string; // name
  c: string; // category
  a: string; // address
  t: string; // city
  p?: string; // phone
  r: number; // rating
  v: number; // reviews
  m?: string; // google maps url
  lat: number;
  lng: number;
  ph?: string[]; // real Google Maps photos
  h?: string[]; // opening hours lines
  s?: string; // google description
  rv?: { a: string; r: number; t: string }[]; // real reviews
  ig?: string;
  fb?: string;
  ai?: AiContent; // tailored texts
  sx?: StockMedia; // Pixabay stock photos/video when there are no real photos
  custom?: PreviewCustomization; // manual Studio presentation overrides
}

export function previewFromLead(l: Lead): PreviewData {
  const pl = l.place;
  const custom = parseCustomization(l.customPreview);
  const data: PreviewData = {
    n: l.name, c: l.category, a: l.address, t: l.city, r: l.rating, v: l.reviews, lat: l.lat, lng: l.lng,
    ...(l.phone ? { p: l.phone } : {}),
    ...(l.source === "osm" ? { src: "osm" as const, m: `https://www.openstreetmap.org/${(l.osmId ?? l.id).split(":").slice(1).join("/")}` } : l.googleMapsUri ? { m: l.googleMapsUri } : {}),
    ...(pl?.photos.length ? { ph: pl.photos } : {}),
    ...(pl?.hours?.length ? { h: pl.hours } : {}),
    ...(pl?.summary ? { s: pl.summary } : {}),
    ...(pl?.reviews.length ? { rv: pl.reviews } : {}),
    ...(l.instagram ? { ig: l.instagram } : {}),
    ...(l.facebook ? { fb: l.facebook } : {}),
    ...(aiContentSchema.safeParse(l.aiContent).success ? { ai: l.aiContent } : {}),
    ...(custom ? { custom } : {}),
    ...(l.stock?.photos?.length || l.stock?.video ? { sx: l.stock } : {}),
  };
  if (custom?.phone !== undefined) {
    if (custom.phone.trim()) data.p = custom.phone;
    else delete data.p;
  }
  if (custom?.address !== undefined) data.a = custom.address;
  if (custom?.photos !== undefined) {
    if (custom.photos.length) data.ph = custom.photos;
    else delete data.ph;
  }
  return data;
}

export function encodePreview(d: PreviewData): string {
  const bytes = new TextEncoder().encode(JSON.stringify(d));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodePreview(s: string): PreviewData | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
    if (typeof d?.n !== "string" || typeof d?.c !== "string") return null;
    // Drop incomplete or old-format AI texts so the page falls back to the sector texts.
    if (d.ai !== undefined && !aiContentSchema.safeParse(d.ai).success) delete d.ai;
    return d as PreviewData;
  } catch {
    return null;
  }
}

/** Only these categories have their own opening film, independent of the shared theme. */
export function dedicatedFilm(category: string) {
  if (/dentist|odontoi/i.test(category)) return "dental";
  if (/ristorant|pizzeri|trattoria|osteria/i.test(category)) return "restaurant";
  return undefined;
}

/** Decode the preview data without dropping stock media fetched by the server. */
export function displayPreview(encoded: string) {
  return decodePreview(encoded);
}

export type PreviewTheme = "food" | "craft" | "beauty" | "health";
export function themeFor(category: string): PreviewTheme {
  if (/ristorant|pizzeri|bar\b|trattoria|osteria|pub\b|caff/i.test(category)) return "food";
  if (/parrucchier|barbier|estetic|beauty|unghie|nail/i.test(category)) return "beauty";
  if (/dentist|nutrizion|dietolog|dietist|palestr|fisioterap|medic|clinic|studio/i.test(category)) return "health";
  return "craft";
}

export const THEME_COPY: Record<PreviewTheme, { tagline: string; services: string[]; cta: string }> = {
  food: { tagline: "Sapori autentici, ogni giorno.", services: ["Menu della casa", "Prenotazione tavoli", "Asporto e consegna"], cta: "Prenota un tavolo" },
  beauty: { tagline: "Il tuo momento di bellezza.", services: ["Trattamenti su misura", "Prodotti professionali", "Prenotazione rapida"], cta: "Prenota un appuntamento" },
  health: { tagline: "Professionalità e cura per te.", services: ["Consulenza personalizzata", "Staff qualificato", "Orari flessibili"], cta: "Richiedi una visita" },
  craft: { tagline: "Interventi rapidi, lavoro garantito.", services: ["Preventivi gratuiti", "Interventi in zona", "Assistenza affidabile"], cta: "Richiedi un preventivo" },
};

/** Stima prudente del fatturato perso ogni mese senza sito (valori indicativi, dichiarati come stima). */
export const LOSS_ASSUMPTIONS: Record<PreviewTheme, { searches: number; ticket: number; conversion: number }> = {
  food: { searches: 900, ticket: 25, conversion: 0.08 },
  beauty: { searches: 400, ticket: 45, conversion: 0.06 },
  health: { searches: 300, ticket: 70, conversion: 0.05 },
  craft: { searches: 250, ticket: 150, conversion: 0.04 },
};
export const LOST_SHARE = 0.4;
export function estimateLostRevenue(theme: PreviewTheme, reviews: number) {
  const a = LOSS_ASSUMPTIONS[theme];
  const boost = 1 + Math.min(1, Math.max(0, reviews) / 500);
  const searches = Math.round(a.searches * boost);
  const lostCustomers = Math.round(searches * LOST_SHARE * a.conversion);
  return { searches, lostCustomers, ticket: a.ticket, monthly: lostCustomers * a.ticket, yearly: lostCustomers * a.ticket * 12 };
}

/** Approximate residents of the main Italian towns (ISTAT, rounded); unknown towns use a small-town default. */
const CITY_POP: Record<string, number> = {
  roma: 2750000, milano: 1370000, napoli: 910000, torino: 850000, palermo: 630000, genova: 560000, bologna: 390000,
  firenze: 360000, bari: 315000, catania: 300000, verona: 255000, venezia: 250000, messina: 220000, padova: 205000,
  trieste: 200000, brescia: 196000, parma: 196000, prato: 195000, taranto: 190000, modena: 184000, "reggio calabria": 170000,
  "reggio emilia": 170000, perugia: 162000, livorno: 155000, ravenna: 155000, cagliari: 150000, rimini: 150000,
  foggia: 148000, salerno: 127000, ferrara: 130000, sassari: 125000, latina: 127000, monza: 123000, pescara: 120000,
  bergamo: 120000, siracusa: 117000, trento: 118000, vicenza: 110000, novara: 102000, ancona: 99000, lecce: 95000,
};
export const DEFAULT_TOWN_POP = 25000;
export const townPopulation = (city: string) => CITY_POP[(city.split(",")[0] ?? city).trim().toLowerCase()] ?? DEFAULT_TOWN_POP;

/** Per category: Google searches per month per 1,000 residents, businesses per 1,000 residents, average spend, customer word. */
const DEMAND: Record<string, { per1k: number; density: number; ticket: number; unit: string }> = {
  "Ristoranti & Pizzerie": { per1k: 60, density: 3.5, ticket: 25, unit: "coperti" },
  Bar: { per1k: 15, density: 2.5, ticket: 8, unit: "clienti" },
  Idraulici: { per1k: 6, density: 0.8, ticket: 150, unit: "interventi" },
  "Meccanici & Carrozzerie": { per1k: 8, density: 1, ticket: 220, unit: "clienti" },
  "Parrucchieri & Barbieri": { per1k: 12, density: 1.6, ticket: 30, unit: "clienti" },
  "Centri Estetici": { per1k: 10, density: 1, ticket: 50, unit: "clienti" },
  Dentisti: { per1k: 7, density: 0.7, ticket: 120, unit: "pazienti" },
  Palestre: { per1k: 8, density: 0.25, ticket: 45, unit: "iscritti" },
};
export const NEARBY_COMPETITORS = 20;
export const VISIT_CONVERSION = 0.15;
const DEFAULT_DEMAND = { per1k: 8, density: 1, ticket: 60, unit: "clienti" };

/**
 * Local demand estimate: category searches in town, the share a single business would get,
 * and the customers lost to competitors with a website (LOST_SHARE; VISIT_CONVERSION of those visits become customers).
 */
export function estimateLocalDemand(category: string, city: string) {
  const d = DEMAND[category] ?? DEFAULT_DEMAND;
  const pop = townPopulation(city);
  const searches = Math.round((pop / 1000) * d.per1k / 10) * 10;
  const competitors = Math.max(3, Math.round((pop / 1000) * d.density));
  // People pick among the ~20 closest results, so a business competes with its neighbourhood, not the whole town.
  const reach = Math.max(20, Math.round(searches / Math.min(competitors, NEARBY_COMPETITORS)));
  const lostCustomers = Math.max(1, Math.round(reach * LOST_SHARE * VISIT_CONVERSION));
  const monthly = lostCustomers * d.ticket;
  return { searches, competitors, reach, lostCustomers, unit: d.unit, ticket: d.ticket, monthly, yearly: monthly * 12 };
}
