import { personalizedMessage } from "./messages";
import type { AiContent } from "./ai-content";
import type { PreviewCustomization } from "./preview-custom";
import type { VercelPublication } from "./vercel";
export type Category =
  | "Ristoranti & Pizzerie"
  | "Bar"
  | "Idraulici"
  | "Meccanici & Carrozzerie"
  | "Parrucchieri & Barbieri"
  | "Centri Estetici"
  | "Nutrizionisti"
  | "Dentisti"
  | "Palestre";

export const CATEGORIES: Category[] = [
  "Ristoranti & Pizzerie",
  "Bar",
  "Idraulici",
  "Meccanici & Carrozzerie",
  "Parrucchieri & Barbieri",
  "Centri Estetici",
  "Dentisti",
  "Nutrizionisti",
  "Palestre",
];

export interface Lead {
  id: string;
  name: string;
  category: Category;
  address: string;
  city: string;
  lat: number;
  lng: number;
  phone?: string | undefined;
  website?: string | undefined;
  placeId?: string;
  source?: 'osm' | 'pg' | 'apify';
  // PagineGialle listing page (source 'pg').
  listingUrl?: string;
  osmId?: string;
  googleMapsUri?: string;
  rating: number;
  reviews: number;
  // Contacts found via web enrichment (not from Google Maps).
  emails?: string[];
  // Where each email was published (email -> source URL), from the free finder.
  emailSources?: Record<string, string>;
  freeEmailCheckedAt?: string;
  // Full no-card provider chain outcome; incomplete/exhausted scans retry the next day.
  emailLookupCheckedAt?: string;
  emailLookupComplete?: boolean;
  extraPhones?: string[];
  extraPhoneSources?: Record<string, string>;
  ownerPhones?: string[];
  ownerPhoneSources?: Record<string, string>;
  ownerPhoneCheckedAt?: string;
  // Number the directory listing publishes as a WhatsApp contact (verified by the listing itself).
  whatsapp?: string;
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  owner?: string;
  messageVariant?: number;
  contactSources?: string[];
  contactsCheckedAt?: string;
  // Result of the web search done to confirm a missing website.
  websiteCheck?: "found" | "none";
  // Individual PagineGialle page was readable and its website CTA checked.
  pgWebsiteChecked?: boolean;
  // Real photos, hours and reviews from the Google Maps listing (loaded on click, cached).
  place?: PlaceDetails;
  // AI-written menu, services, story and FAQ for the site preview (generated once, cached).
  aiContent?: AiContent;
  // Free Pixabay sector photos/video for the preview (fetched once on an explicit click, cached).
  stock?: import("./site-preview").StockMedia;
  // Manual Studio overrides: style, contacts, booking and optional custom gallery.
  customPreview?: PreviewCustomization;
  // True once the lead's real photos have been enhanced by AI.
  aiPhotosEnhanced?: boolean;
  // Result of the agent preview QA checks (copy review + mobile/desktop layout).
  previewCheck?: {
    copy: boolean;
    layout: boolean;
    checkedAt: string;
    copyFingerprint?: string;
    reason?: string;
  };
  vercel?: VercelPublication;
  outreachLinkType?: "preview" | "vercel";
}

export interface PlaceDetails {
  photos: string[];
  photoCheckedAt?: string;
  hours?: string[];
  summary?: string;
  reviews: { a: string; r: number; t: string }[];
  fetchedAt: string;
}

export function needsOsmDetailsRefresh(lead: Pick<Lead, "osmId" | "place">): boolean {
  return !!lead.osmId && (!lead.place || (!lead.place.photos.length && !lead.place.photoCheckedAt));
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export function mapsUrl(l: Lead) {
  if (l.source === 'pg' && l.listingUrl?.startsWith('https://www.paginegialle.it/')) return l.listingUrl;
  if (l.osmId && /^osm:(node|way|relation):\d+$/.test(l.osmId)) return `https://www.openstreetmap.org/${l.osmId.split(':').slice(1).join('/')}`;
  if (l.googleMapsUri?.startsWith("https://") && ["www.google.com", "maps.google.com", "maps.app.goo.gl"].includes(new URL(l.googleMapsUri).hostname)) return l.googleMapsUri;
  // With a Place ID, Google resolves the exact business; the query text is only a
  // display hint, so use the precise business name — including the street address
  // can make Google open the street instead of the listing.
  const query = l.placeId ? l.name : `${l.name} ${l.address}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}${l.placeId ? `&query_place_id=${encodeURIComponent(l.placeId)}` : ""}`;
}

// Sales priority: no website is the core requirement, then reviews prove the
// business is active, rating proves quality, and a phone number makes it reachable.
// Directory and OSM listings carry no review counts.
export const hasNoReviews = (l: Lead) => l.source === 'osm' || l.source === 'pg';

export function leadScore(l: Lead): number {
  let s = 0;
  if (!l.website) s += 40;
  s += Math.min(l.reviews, 50);
  if (l.rating >= 4) s += 10;
  if (l.phone) s += 10;
  return s;
}

// A "hot" lead: no website, reachable by phone, and with enough reviews to
// prove the business is real and active.
export const isHotLead = (l: Lead) => !l.website && !!l.phone && l.reviews >= 10;

const digits = (p: string) => p.replace(/\D/g, "").replace(/^39(?=3\d{8,9}$)/, "");
const isMobileNum = (p: string) => /^3\d{8,9}$/.test(digits(p));

// Prefer a published business mobile, then an owner's public mobile, then the Google phone.
export function bestWhatsappPhone(l: Lead): { phone: string; owner: boolean } | undefined {
  if (l.whatsapp) return { phone: digits(l.whatsapp), owner: false };
  const sourcedBusinessMobile = Object.keys(l.extraPhoneSources ?? {}).find(isMobileNum);
  if (sourcedBusinessMobile) return { phone: digits(sourcedBusinessMobile), owner: false };
  const biz = [...(l.extraPhones ?? []), l.phone ?? ""].find((p) => p && isMobileNum(p));
  if (biz) return { phone: digits(biz), owner: false };
  const owner = (l.ownerPhones ?? []).find(isMobileNum);
  if (owner) return { phone: digits(owner), owner: true };
  return l.phone ? { phone: digits(l.phone), owner: false } : undefined;
}

/** WhatsApp-safe contact: a number listed as WhatsApp, else an Italian mobile (starts with 3). Landlines never qualify. */
export function whatsappSafe(l: Lead): { phone: string; verified: boolean } | undefined {
  if (l.whatsapp) return { phone: digits(l.whatsapp), verified: true };
  const sourcedBusinessMobile = Object.keys(l.extraPhoneSources ?? {}).find(isMobileNum);
  const m = sourcedBusinessMobile ?? [...(l.extraPhones ?? []), l.phone ?? "", ...(l.ownerPhones ?? [])].find((p) => p && isMobileNum(p));
  return m ? { phone: digits(m), verified: false } : undefined;
}

const waNumber = (p: string) => (/^[03]/.test(p) ? `39${p}` : p);

export function whatsappUrl(l: Lead, siteLink?: string) {
  const best = bestWhatsappPhone(l);
  const text = `${personalizedMessage(l)}${siteLink ? `\n\nEcco il sito preparato per voi: ${siteLink}` : ""}`;
  return `https://wa.me/${best ? waNumber(best.phone) : ""}?text=${encodeURIComponent(text)}`;
}

export function whatsappFollowUpUrl(l: Lead) {
  const best = bestWhatsappPhone(l);
  const text = `Buongiorno ${l.name}, sono il web designer che vi aveva scritto qualche giorno fa 🙂 L'anteprima gratuita del vostro sito è pronta: ve la mando qui su WhatsApp? Bastano 30 secondi per vederla, senza impegno.`;
  return `https://wa.me/${best ? waNumber(best.phone) : ""}?text=${encodeURIComponent(text)}`;
}
