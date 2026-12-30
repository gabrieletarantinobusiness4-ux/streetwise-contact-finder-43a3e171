import { describe, expect, it } from 'vitest';
import { osmToLead, osmSearchQuery, osmSearchLeads, osmDetails, type OsmElement } from '@/lib/osm-data';
import { mapsUrl, needsOsmDetailsRefresh } from '@/lib/leads-data';
import { emailDraft } from '@/lib/email-message';
import { personalizedMessage } from '@/lib/messages';

const business: OsmElement = { type: 'node', id: 123, lat: 38.1157, lon: 13.3615,
  tags: { name: 'Pizzeria test', amenity: 'restaurant', 'contact:phone': '+39 091 123', 'contact:email': 'info@example.it', opening_hours: 'Mo-Sa 18:00-23:00' } };

describe('Free OpenStreetMap business data', () => {
  it('preserves only published contacts and does not invent ratings or reviews', () => {
    expect(osmToLead(business, 'Palermo')).toMatchObject({ id:'osm:node:123', source:'osm', phone:'+39 091 123', emails:['info@example.it'], rating:0, reviews:0 });
    expect(osmToLead({ ...business, tags:{name:'Other', amenity:'restaurant'} }, 'Palermo')?.phone).toBeUndefined();
  });
  it('opens the exact OSM entity without a Google lookup', () => {
    const lead = osmToLead(business, 'Palermo'); if (!lead) throw new Error('Missing lead');
    expect(mapsUrl(lead)).toBe('https://www.openstreetmap.org/node/123');
  });
  it('matches categories from actual OSM tags, not the business name', () => {
    expect(osmToLead({...business,tags:{name:'Pizzeria Hotel',tourism:'hotel'}},'Palermo')).toBeNull();
    expect(osmToLead({...business,tags:{name:'Dentista',healthcare:'dentist'}},'Palermo')?.category).toBe('Dentisti');
  });
  it('deduplicates and keeps only businesses in the requested radius and category', () => {
    const far = {...business,id:999,lat:41.9,lon:12.5};
    expect(osmSearchLeads([business,business,far], 'Palermo', {lat:38.1157,lng:13.3615},5,['Ristoranti & Pizzerie']).map(l => l.id)).toEqual(['osm:node:123']);
  });
  it('returns OSM hours without fabricated photos or reviews', () => {
    expect(osmDetails(business)).toMatchObject({photos:[],reviews:[],hours:['Orari OpenStreetMap: Mo-Sa 18:00-23:00']});
  });
  it('uses unique secure photos from all OSM image tags on the business lead', () => {
    const details = osmDetails({ ...business, tags: {
      image: 'https://example.org/main.jpg',
      'image:1': 'https://example.org/inside.webp',
      'image:2': 'https://example.org/main.jpg',
      'image:3': 'http://example.org/insecure.jpg',
    } });
    expect(details.photos).toEqual([
      'https://example.org/main.jpg',
      'https://example.org/inside.webp',
    ]);
    expect(details.photoCheckedAt).toBe(details.fetchedAt);
  });
  it('refreshes legacy OSM details once when older saved listings have no photo check', () => {
    expect(needsOsmDetailsRefresh({ osmId: 'osm:node:123', place: { photos: [], reviews: [], fetchedAt: '2026-12-01' } })).toBe(true);
    expect(needsOsmDetailsRefresh({ osmId: 'osm:node:123', place: { photos: [], reviews: [], fetchedAt: '2026-12-01', photoCheckedAt: '2026-12-30' } })).toBe(false);
    expect(needsOsmDetailsRefresh({ osmId: 'osm:node:123', place: { photos: ['https://example.org/real.jpg'], reviews: [], fetchedAt: '2026-12-01' } })).toBe(false);
    expect(needsOsmDetailsRefresh({ place: undefined })).toBe(false);
  });
  it('queries a bounded area for the selected category', () => {
    const q = osmSearchQuery({lat:38,lng:13},5,['Idraulici']);
    expect(q).toContain('[craft=plumber](around:5000,38,13)');
    expect(q).not.toContain('restaurant');
  });
  it('never claims Google reviews in outreach for OSM businesses', () => {
    const lead=osmToLead(business,'Palermo'); if(!lead) throw new Error('Missing lead');
    for(let v=0;v<20;v++) {
      expect(emailDraft(lead,'https://example.it',v).text).not.toMatch(/recensioni|stelle|scheda Google/);
      expect(personalizedMessage(lead,v)).not.toMatch(/recensioni|stelle|scheda Google/);
    }
  });
});