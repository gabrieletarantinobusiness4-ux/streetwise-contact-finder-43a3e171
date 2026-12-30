import { describe, expect, it } from 'vitest';
import { extractContacts, extractOwnerPhones } from '@/lib/contact-extract';
import { bestWhatsappPhone, whatsappUrl, type Lead } from '@/lib/leads-data';

const base = { id: 'x', name: 'Pizzeria Test', city: 'Roma', category: 'Pizzerie', address: 'Via Roma 1', lat: 0, lng: 0, rating: 4.5, reviews: 20 } as unknown as Lead;

describe('owner phone', () => {
  it('finds a phone written next to the owner name', () => {
    expect(extractOwnerPhones('Il titolare Mario Rossi risponde al 333 1234567.', 'Mario Rossi')).toContain('3331234567');
    expect(extractContacts('Il Titolare Mario Rossi risponde al 333 1234567.', []).ownerPhones).toContain('3331234567');
  });
  it('uses the owner mobile when the business only publishes a landline', () => {
    const l = { ...base, phone: '+39 06 1234567', ownerPhones: ['3471112223'] };
    expect(bestWhatsappPhone(l)).toEqual({ phone: '3471112223', owner: true });
    expect(whatsappUrl(l)).toContain('wa.me/393471112223');
  });
  it('prefers a published business mobile over an owner mobile', () => {
    expect(bestWhatsappPhone({ ...base, phone: '06 1234567', extraPhones: ['3209998887'], ownerPhones: ['3471112223'] }))
      .toEqual({ phone: '3209998887', owner: false });
  });
  it('prefers the mobile verified on the business website', () => {
    expect(bestWhatsappPhone({
      ...base,
      extraPhones: ['3209998887', '3331234567'],
      extraPhoneSources: { '3331234567': 'https://azienda.it/contatti' },
    })).toEqual({ phone: '3331234567', owner: false });
  });
  it('without owner, a business mobile beats a landline', () => {
    expect(bestWhatsappPhone({ ...base, phone: '06 1234567', extraPhones: ['3209998887'] })).toEqual({ phone: '3209998887', owner: false });
  });
  it('falls back to the Google phone', () => {
    expect(bestWhatsappPhone({ ...base, phone: '06 1234567' })?.phone).toBe('061234567');
  });
});
