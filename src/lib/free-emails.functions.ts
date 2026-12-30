import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** No-card sources only: never managed Firecrawl, Brave, Google or Lovable AI. */
export const findLeadEmailsFree = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({
    name: z.string().trim().min(2).max(200),
    city: z.string().trim().min(1).max(100),
    category: z.string().trim().max(100).optional(),
    osmId: z.string().regex(/^osm:(node|way|relation):\d+$/).optional(),
    listingUrl: z.string().url().max(300).optional(),
    facebook: z.string().max(300).optional(),
    instagram: z.string().max(300).optional(),
    website: z.string().url().max(500).optional(),
    owner: z.string().trim().max(120).optional(),
    findOwnerPhone: z.boolean().optional(),
    skipProviders: z.array(z.string().max(80)).max(12).optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { claimEmailLookup } = await import('./email-lookup-quota.server');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    await claimEmailLookup(supabaseAdmin, context.userId);
    const { findFreeEmails } = await import('./free-emails.server');
    return findFreeEmails(data, {
      tavilyKey: process.env['TAVILY_API_KEY'],
      firecrawlOwnKey: process.env['FIRECRAWL_API_KEY_1'],
      lovableKey: process.env['LOVABLE_API_KEY'],
      exaKey: process.env['EXA_CONNECTION_KEY'],
      serperKey: process.env['UDC_SERPER_API_KEY'],
      hunterKey: process.env['UDC_HUNTER_API_KEY'],
      serpApiKey: process.env['UDC_SERPAPI_2_API_KEY'],
      scraperApiKey: process.env['UDC_SCRAPERAPI_API_KEY'],
    });
  });
