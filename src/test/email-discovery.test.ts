import { describe, expect, it, vi } from 'vitest';
import { emailsInResults, isLeadResult, parseExaResults, parseHunterEmails, parseSerperResults, parseTavilyResults, publicHttpsUrl, websiteDomain } from '@/lib/email-discovery';
import { discoverWebEmails, findFreeEmails } from '@/lib/free-emails.server';

describe('no-card email discovery', () => {
  it('keeps only results naming the business and emails literally present', () => {
    const results = parseTavilyResults({ results: [
        { url: 'https://pizzeriabella.it/contatti', title: 'Pizzeria Bella Palermo', content: 'Scrivici: info@pizzeriabella.it' },
        { url: 'https://altra.it', title: 'Pizzeria diversa', content: 'wrong@altra.it' },
        { url: 'https://pizzeriabella.it/none', title: 'Pizzeria Bella Palermo', content: 'Telefono 091 123456' },
      ] }, 'Pizzeria Bella');
    expect(results).toHaveLength(2);
    expect(emailsInResults(results)).toEqual([{ email: 'info@pizzeriabella.it', source: 'https://pizzeriabella.it/contatti' }]);
  });

  it('returns an owner mobile only when a public result links it to the proprietor', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({
      results: [{
        url: 'https://pizzeriabella.it/chi-siamo',
        title: 'Pizzeria Bella Palermo - Chi siamo',
        content: 'Il titolare Mario Rossi risponde al 333 1234567 per informazioni.',
      }],
    }), { status: 200 }));
    const result = await discoverWebEmails(
      { name: 'Pizzeria Bella', city: 'Palermo', findOwnerPhone: true },
      {},
      fetcher,
    );
    expect(result.ownerPhones).toEqual(['3331234567']);
    expect(result.ownerPhoneSources).toEqual({ '3331234567': 'https://pizzeriabella.it/chi-siamo' });
  });

  it('reads the public result page when its search snippet omits the owner mobile', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        results: [{
          url: 'https://pizzeriabella.it/chi-siamo-titolare',
          title: 'Pizzeria Bella Palermo - Chi siamo',
          content: 'La nostra storia e il nostro locale.',
        }],
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response('<p>Titolare Mario Rossi, cellulare 333 1234567</p>', { status: 200 }));
    const result = await discoverWebEmails(
      { name: 'Pizzeria Bella', city: 'Palermo', findOwnerPhone: true },
      {},
      fetcher,
    );
    expect(result.ownerPhones).toEqual(['3331234567']);
    expect(result.ownerPhoneSources).toEqual({ '3331234567': 'https://pizzeriabella.it/chi-siamo-titolare' });
  });

  it('finds a business mobile published for the office without requiring an owner name', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        results: [{
          url: 'https://pizzeriabella.it/contatti',
          title: 'Pizzeria Bella Palermo - Contatti',
          content: 'Segreteria e WhatsApp: 333 1234567',
        }],
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response('<p>Segreteria WhatsApp 333 1234567</p>', { status: 200 }));
    const result = await discoverWebEmails(
      { name: 'Pizzeria Bella', city: 'Palermo', findOwnerPhone: true },
      {},
      fetcher,
    );
    expect(result.publicPhones).toEqual(['3331234567']);
    expect(result.publicPhoneSources).toEqual({ '3331234567': 'https://pizzeriabella.it/contatti' });
  });

  it('accepts a shortened directory title while rejecting another business', () => {
    const tripadvisor = { url: 'https://www.tripadvisor.com/Restaurant_Review-Mercato_Maqueda', title: 'MERCATO MAQUEDA - CUCINA & VINO, Palermo', content: 'Email (sanbon26@yahoo.it)' };
    expect(isLeadResult(tripadvisor, 'Mercato Maqueda Cucina Pizza e Vino')).toBe(true);
    expect(isLeadResult(tripadvisor, 'Mercato del Capo')).toBe(false);
  });

  it('rejects irrelevant results and non-public page addresses', () => {
    expect(isLeadResult({ url: 'https://x.it', title: 'Altra attività', content: '' }, 'Pizzeria Bella')).toBe(false);
    expect(publicHttpsUrl('http://pizzeriabella.it')).toBeUndefined();
    expect(publicHttpsUrl('https://127.0.0.1/admin')).toBeUndefined();
    expect(publicHttpsUrl('https://pizzeriabella.it/contatti')).toBe('https://pizzeriabella.it/contatti');
  });

  it('falls back from exhausted Tavily keyless and personal key to personal Firecrawl', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('quota', { status: 429 }))
      .mockResolvedValueOnce(new Response('quota', { status: 402 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { web: [{ url: 'https://pizzeriabella.it', title: 'Pizzeria Bella Palermo', description: 'Email info@pizzeriabella.it' }] } }), { status: 200 }));
    const result = await discoverWebEmails(
      { name: 'Pizzeria Bella', city: 'Palermo', category: 'Ristoranti & Pizzerie' },
      { tavilyKey: 'test-tavily', firecrawlOwnKey: 'test-own-firecrawl', lovableKey: 'test-gateway' },
      fetcher,
    );
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(result.found).toEqual([{ email: 'info@pizzeriabella.it', source: 'https://pizzeriabella.it/' }]);
    expect(result.attempts.map(a => a.status)).toEqual(['exhausted', 'exhausted', 'ok']);
    expect(result.retryable).toBe(false);
  });

  it('returns no email and marks the scan retryable when every provider is exhausted', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('quota', { status: 429 }))
      .mockResolvedValueOnce(new Response('quota', { status: 402 }))
      .mockResolvedValueOnce(new Response('quota', { status: 429 }));
    const result = await discoverWebEmails(
      { name: 'Pizzeria Bella', city: 'Palermo' },
      { tavilyKey: 'test-tavily', firecrawlOwnKey: 'test-own-firecrawl', lovableKey: 'test-gateway' },
      fetcher,
    );
    expect(result.found).toEqual([]);
    expect(result.retryable).toBe(true);
  });

  it('parses Exa and Serper results without accepting unrelated addresses', () => {
    const exa = parseExaResults({ results: [{ url: 'https://pizzeriabella.it/contatti', title: 'Pizzeria Bella', text: 'Email: info@pizzeriabella.it' }] }, 'Pizzeria Bella');
    const serper = parseSerperResults({ organic: [{ link: 'https://pizzeriabella.it/', title: 'Pizzeria Bella Palermo', snippet: 'Scrivi a info@pizzeriabella.it' }] }, 'Pizzeria Bella');
    expect(emailsInResults(exa)).toHaveLength(1);
    expect(emailsInResults(serper)).toHaveLength(1);
  });

  it('falls back from exhausted Exa and Serper to the next provider', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('quota', { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ balance: 2500 }), { status: 200 }))
      .mockResolvedValueOnce(new Response('quota', { status: 402 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ results: [{ url: 'https://pizzeriabella.it', title: 'Pizzeria Bella Palermo', content: 'info@pizzeriabella.it' }] }), { status: 200 }));
    const result = await discoverWebEmails({ name: 'Pizzeria Bella', city: 'Palermo' }, {
      exaKey: 'exa', serperKey: 'serper', lovableKey: 'gateway',
    }, fetcher);
    expect(result.found).toHaveLength(1);
    expect(result.attempts.map(a => a.status)).toEqual(['exhausted', 'exhausted', 'ok']);
  });

  it('keeps Hunter emails only with their published source', () => {
    const parsed = parseHunterEmails({ data: { emails: [
      { value: 'info@pizzeriabella.it', sources: [{ uri: 'https://pizzeriabella.it/contatti' }] },
      { value: 'no-source@pizzeriabella.it', sources: [] },
    ] } });
    expect(parsed).toEqual([{ email: 'info@pizzeriabella.it', source: 'https://pizzeriabella.it/contatti' }]);
    expect(websiteDomain('http://www.pizzeriabella.it/contatti')).toBe('pizzeriabella.it');
  });

  it('uses Hunter for a lead with a website and preserves its source', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { requests: { credits: { remaining: 50 } } } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { emails: [{ value: 'info@pizzeriabella.it', sources: [{ uri: 'https://pizzeriabella.it/contatti' }] }] } }), { status: 200 }));
    vi.stubGlobal('fetch', fetcher);
    try {
      const result = await findFreeEmails({ name: 'Pizzeria Bella', city: 'Palermo', website: 'https://www.pizzeriabella.it' }, { hunterKey: 'hunter', lovableKey: 'gateway' });
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(String(fetcher.mock.calls[1]?.[0])).toContain('domain-search');
      expect(result.found).toEqual([{ email: 'info@pizzeriabella.it', source: 'https://pizzeriabella.it/contatti' }]);
    } finally { vi.unstubAllGlobals(); }
  });
});

import { parseSerpApiResults as _serpApi } from '@/lib/email-discovery';
describe('SerpApi results', () => {
  it('keeps only results mentioning the business', () => {
    const r = _serpApi({ organic_results: [
      { link: 'https://example.it/contatti', title: 'Pizzeria Bella Napoli contatti', snippet: 'info@bellanapoli.it' },
      { link: 'https://other.it', title: 'Altro', snippet: 'x@other.it' },
    ] }, 'Pizzeria Bella Napoli');
    expect(r.map(x => x.url)).toEqual(['https://example.it/contatti']);
  });
});
