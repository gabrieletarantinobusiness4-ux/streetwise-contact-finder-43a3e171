import { CATEGORIES, distanceKm, type Category, type Lead, type PlaceDetails } from './leads-data';

export interface OsmElement {
  type: 'node' | 'way' | 'relation'; id: number;
  lat?: number; lon?: number; center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export const OSM_FILTERS: Record<Category, string[]> = {
  'Ristoranti & Pizzerie': ['[amenity~"^(restaurant|fast_food|food_court)$"]'],
  Bar: ['[amenity~"^(bar|cafe|pub)$"]'],
  Idraulici: ['[craft=plumber]'],
  'Meccanici & Carrozzerie': ['[shop=car_repair]', '[craft~"^(car_repair|car_bodywork)$"]'],
  'Parrucchieri & Barbieri': ['[shop=hairdresser]'],
  'Centri Estetici': ['[shop~"^(beauty|massage)$"]'],
  Dentisti: ['[amenity=dentist]', '[healthcare=dentist]'],
  Nutrizionisti: ['[healthcare~"^(dietitian|nutritionist)$"]', '[healthcare]["healthcare:speciality"~"(^|;)(nutrition|dietetics|nutritional_medicine)(;|$)"]'],
  Palestre: ['[leisure=fitness_centre]', '[leisure=fitness_station]'],
};

function categoryOf(t: Record<string, string>): Category | undefined {
  if (/^(restaurant|fast_food|food_court)$/.test(t['amenity'] ?? '')) return 'Ristoranti & Pizzerie';
  if (/^(bar|cafe|pub)$/.test(t['amenity'] ?? '')) return 'Bar';
  if (t['craft'] === 'plumber') return 'Idraulici';
  if (t['shop'] === 'car_repair' || /^(car_repair|car_bodywork)$/.test(t['craft'] ?? '')) return 'Meccanici & Carrozzerie';
  if (t['shop'] === 'hairdresser') return 'Parrucchieri & Barbieri';
  if (/^(beauty|massage)$/.test(t['shop'] ?? '')) return 'Centri Estetici';
  if (/^(dietitian|nutritionist)$/.test(t['healthcare'] ?? '') || (!!t['healthcare'] && /(^|;)(nutrition|dietetics|nutritional_medicine)(;|$)/.test(t['healthcare:speciality'] ?? ''))) return 'Nutrizionisti';
  if (t['amenity'] === 'dentist' || t['healthcare'] === 'dentist') return 'Dentisti';
  if (/^(fitness_centre|fitness_station)$/.test(t['leisure'] ?? '')) return 'Palestre';
  return undefined;
}

export function safeWebsite(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.') ? url.href : undefined;
  } catch { return undefined; }
}

function osmPhotoUrl(value: string): string | undefined {
  const url = safeWebsite(value.trim());
  if (!url?.startsWith("https://")) return undefined;
  return /\.(?:jpe?g|png|webp|avif)(?:$|[?#])/i.test(url) ? url : undefined;
}

/** Public images explicitly attached to the OSM business listing. */
function osmPhotos(tags: Record<string, string>): string[] {
  const imageTags = Object.keys(tags)
    .filter((key) => /^image(?::\d+)?$/i.test(key))
    .sort((a, b) => {
      if (a.toLowerCase() === "image") return -1;
      if (b.toLowerCase() === "image") return 1;
      return Number(a.split(":")[1]) - Number(b.split(":")[1]);
    });
  const values = [
    ...imageTags.flatMap((key) => (tags[key] ?? "").split(";")),
  ];
  return [...new Set(values.map(osmPhotoUrl).filter((url): url is string => !!url))].slice(0, 6);
}

export function osmDetails(e: OsmElement): PlaceDetails {
  const t = e.tags ?? {};
  const photos = osmPhotos(t);
  const fetchedAt = new Date().toISOString();
  return { photos, photoCheckedAt: fetchedAt, reviews: [], fetchedAt,
    ...(t['opening_hours'] ? { hours: [`Orari OpenStreetMap: ${t['opening_hours']}`] } : {}),
    ...(t['description:it'] || t['description'] ? { summary: t['description:it'] ?? t['description'] ?? '' } : {}),
  };
}

export function osmToLead(e: OsmElement, city: string): Lead | null {
  const t = e.tags ?? {}; const category = categoryOf(t);
  const point = e.type === 'node' ? { lat: e.lat, lon: e.lon } : e.center;
  if (!t['name'] || !category || !point || typeof point.lat !== 'number' || typeof point.lon !== 'number' || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return null;
  const phone = t['contact:phone'] ?? t['phone'] ?? t['contact:mobile'] ?? t['mobile'];
  const website = safeWebsite(t['contact:website'] ?? t['website'] ?? t['url']);
  const facebook = safeWebsite(t['contact:facebook']);
  const instagram = safeWebsite(t['contact:instagram']);
  const emails = (t['contact:email'] ?? t['email'] ?? '').split(/[;,]/).map(s => s.trim()).filter(s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s));
  const address = [t['addr:street'], t['addr:housenumber'], t['addr:postcode'], t['addr:city']].filter(Boolean).join(' ');
  const id = `osm:${e.type}:${e.id}`;
  return { id, osmId: id, source: 'osm', name: t['name'], category, city: t['addr:city'] ?? city,
    address: address || 'Indirizzo non indicato', lat: point.lat, lng: point.lon, rating: 0, reviews: 0,
    ...(phone ? { phone } : {}), ...(website ? { website } : {}), ...(emails.length ? { emails } : {}),
    ...(facebook ? { facebook } : {}),
    ...(instagram ? { instagram } : {}),
    contactSources: [`https://www.openstreetmap.org/${e.type}/${e.id}`], place: osmDetails(e),
  };
}

export function osmSearchQuery(center: { lat: number; lng: number }, radius: number, categories: Category[]) {
  const filters = [...new Set((categories.length ? categories : CATEGORIES).flatMap(c => OSM_FILTERS[c]))];
  return `[out:json][timeout:25][maxsize:16777216];(${filters.map(f => `nwr${f}(around:${radius * 1000},${center.lat},${center.lng});`).join('')});out center tags;`;
}

export function osmSearchLeads(elements: OsmElement[], city: string, center: { lat: number; lng: number }, radius: number, categories: Category[]) {
  const leads = elements.map(e => osmToLead(e, city)).filter((l): l is Lead => !!l)
    .filter(l => (!categories.length || categories.includes(l.category)) && distanceKm(center, l) <= radius);
  return [...new Map(leads.map(l => [l.id, l])).values()].sort((a,b) => distanceKm(center,a) - distanceKm(center,b));
}