import { describe, expect, it, vi, afterEach } from 'vitest';
import { discordInteractionSchema, privateDiscordChannel, requireDiscordApprover, requireDiscordVersion } from '@/lib/discord-data';
import { verifyDiscordSignature } from '@/lib/discord-signature.server';
import { discordDraftMessage, discordWebhook } from '@/lib/discord.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { createHash } from 'node:crypto';
import { sendApproved } from '@/lib/agent.server';
import type { Lead } from '@/lib/leads-data';

vi.mock('@/lib/agent.server', () => ({ sendApproved: vi.fn(), rejectDraft: vi.fn(), rewriteDraft: vi.fn() }));

const owner = '1585825270294904907', channel = '1585826416505917462';
const interaction = { id: channel, application_id: channel, type: 3, token: 'test-token', channel_id: channel, member: { user: { id: owner } } };
const approval = {
  id: '12345678-1234-1234-1234-123456789abc',
  lead_id: 'lead-1',
  lead_name: 'Pizzeria Bella',
  subject: 'Bozza sito',
  body: 'Email di esempio.',
  recipient: 'info@example.test',
  preview_url: 'https://example.test/p/preview',
};
const hex = (v: ArrayBuffer) => Array.from(new Uint8Array(v), b => b.toString(16).padStart(2, '0')).join('');
async function signed(body: string, timestamp = Math.floor(Date.now() / 1000).toString()) {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const publicKey = hex(await crypto.subtle.exportKey('raw', pair.publicKey));
  const signature = hex(await crypto.subtle.sign('Ed25519', pair.privateKey, new TextEncoder().encode(timestamp + body)));
  return { publicKey, signature, timestamp };
}

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe('Discord approval rules', () => {
  it('adds a WhatsApp link button with the owner mobile and preview when available', () => {
    const lead: Lead = {
      id: 'lead-1', name: 'Pizzeria Bella', category: 'Ristoranti & Pizzerie',
      address: 'Via Roma 1', city: 'Palermo', lat: 0, lng: 0, rating: 4.5, reviews: 20,
      phone: '091 1234567', ownerPhones: ['3331234567'],
    };
    const message = discordDraftMessage(approval, lead);
    const waButton = message.components[0]?.components.find((component) => 'url' in component);
    expect(waButton).toMatchObject({ type: 2, style: 5, label: 'WhatsApp · titolare' });
    expect(new URL(waButton?.url ?? '').pathname).toBe('/393331234567');
    expect(decodeURIComponent(new URL(waButton?.url ?? '').searchParams.get('text') ?? '')).toContain(approval.preview_url);
  });
  it('omits the WhatsApp button when the lead has no usable phone number', () => {
    const message = discordDraftMessage(approval);
    expect(message.components[0]?.components).toHaveLength(4);
  });
  it('does not offer WhatsApp for a landline without a published WhatsApp contact', () => {
    const lead: Lead = {
      id: 'lead-1', name: 'Pizzeria Bella', category: 'Ristoranti & Pizzerie',
      address: 'Via Roma 1', city: 'Palermo', lat: 0, lng: 0, rating: 4.5, reviews: 20,
      phone: '091 1234567',
    };
    expect(discordDraftMessage(approval, lead).components[0]?.components).toHaveLength(4);
  });
  it('only the connected owner in the connected channel can approve', () => {
    const link = { channel_id: channel, approver_id: owner };
    expect(() => requireDiscordApprover(link, interaction)).not.toThrow();
    expect(() => requireDiscordApprover(link, { ...interaction, member: { user: { id: channel } } })).toThrow('Solo il proprietario');
    expect(() => requireDiscordApprover(link, { ...interaction, channel_id: owner })).toThrow();
    expect(() => requireDiscordApprover(null, interaction)).toThrow();
  });
  it('old Discord cards cannot approve a changed CRM email', () => {
    expect(() => requireDiscordVersion('updated', 'old')).toThrow('è cambiata');
    expect(() => requireDiscordVersion('same', 'same')).not.toThrow();
  });
  it('lead data is posted only to a private text channel', () => {
    expect(privateDiscordChannel({ type: 0, guild_id: owner, permission_overwrites: [{ id: owner, type: 0, deny: '1024' }] })).toBe(true);
    expect(privateDiscordChannel({ type: 0, guild_id: owner })).toBe(false);
    expect(privateDiscordChannel({ type: 1 })).toBe(false);
  });
  it('validates interaction identifiers before using callback paths', () => {
    expect(discordInteractionSchema.safeParse(interaction).success).toBe(true);
    expect(discordInteractionSchema.safeParse({ ...interaction, token: '../other/path' }).success).toBe(false);
  });
  it('verifies raw-body signatures and rejects forgery, changes and expired requests', async () => {
    const body = '{"type":1}';
    const s = await signed(body);
    expect(await verifyDiscordSignature(s.publicKey, s.signature, s.timestamp, body)).toBe(true);
    expect(await verifyDiscordSignature(s.publicKey, s.signature, s.timestamp, '{"type":3}')).toBe(false);
    expect(await verifyDiscordSignature(s.publicKey, '0'.repeat(128), s.timestamp, body)).toBe(false);
    expect(await verifyDiscordSignature(s.publicKey, s.signature, s.timestamp, body, Date.now() + 600_000)).toBe(false);
  });
  it('accepts the signed Discord setup ping and rejects unsigned requests before database reads', async () => {
    vi.stubEnv('DISCORD_API_KEY', 'test-connection'); vi.stubEnv('LOVABLE_API_KEY', 'test-gateway');
    const body = '{"type":1}'; const s = await signed(body);
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ id: channel, verify_key: s.publicKey }), { status: 200 })));
    const from = vi.fn(); const admin = { from } as unknown as SupabaseClient<Database>;
    const valid = await discordWebhook(admin, new Request('http://localhost/api/public/discord/interactions', { method: 'POST', body,
      headers: { 'X-Signature-Ed25519': s.signature, 'X-Signature-Timestamp': s.timestamp } }));
    expect(await valid.json()).toEqual({ type: 1 });
    const invalid = await discordWebhook(admin, new Request('http://localhost/api/public/discord/interactions', { method: 'POST', body }));
    expect(invalid.status).toBe(401); expect(from).not.toHaveBeenCalled();
  });
  it('sends only after a signed owner approval; duplicate callback acknowledgments never send twice', async () => {
    vi.stubEnv('DISCORD_API_KEY', 'test-connection'); vi.stubEnv('LOVABLE_API_KEY', 'test-gateway');
    const row = { id: '12345678-1234-1234-1234-123456789abc', user_id: 'owner-app-id', subject: 'Email', body: 'Approved text', recipient: 'owner@example.test', preview_url: 'https://example.test/p/preview', discord_message_id: channel };
    const version = createHash('sha256').update(JSON.stringify([row.subject, row.body, row.recipient, row.preview_url])).digest('hex').slice(0, 12);
    const payload = { ...interaction, message: { id: channel }, data: { custom_id: `lh:s:${row.id}:${version}` } };
    const body = JSON.stringify(payload), signature = await signed(body);
    let callbacks = 0;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('oauth2/applications/@me')) return Response.json({ id: channel, verify_key: signature.publicKey });
      if (url.endsWith('/callback')) return new Response(null, { status: ++callbacks === 1 ? 204 : 400 });
      return Response.json({ id: channel });
    }));
    const eq = vi.fn();
    const from = vi.fn((table: string) => {
      const chain = { select: () => chain, eq: (key: string, value: string) => { eq(key, value); return chain; }, maybeSingle: async () => ({ data: table === 'discord_links' ? { channel_id: channel, approver_id: owner, user_id: row.user_id } : row, error: null }) };
      return chain;
    });
    const admin = { from } as unknown as SupabaseClient<Database>;
    vi.mocked(sendApproved).mockResolvedValue({ ...row, status: 'sent' } as Awaited<ReturnType<typeof sendApproved>>);
    const request = () => new Request('http://localhost/api/public/discord/interactions', { method: 'POST', body, headers: { 'X-Signature-Ed25519': signature.signature, 'X-Signature-Timestamp': signature.timestamp } });
    expect((await discordWebhook(admin, request())).status).toBe(200);
    expect(sendApproved).toHaveBeenCalledExactlyOnceWith(admin, row.user_id, row.id, 'brevo', row);
    expect(eq).toHaveBeenCalledWith('user_id', row.user_id);
    expect(eq).toHaveBeenCalledWith('status', 'pending');
    await discordWebhook(admin, request());
    expect(sendApproved).toHaveBeenCalledTimes(1);
  });
  it('a signed click by another Discord user never reads or sends the approval', async () => {
    vi.stubEnv('DISCORD_API_KEY', 'test-connection'); vi.stubEnv('LOVABLE_API_KEY', 'test-gateway');
    const body = JSON.stringify({ ...interaction, member: { user: { id: channel } }, data: { custom_id: 'lh:s:12345678-1234-1234-1234-123456789abc:123456789abc' } });
    const s = await signed(body);
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => Response.json({ id: channel, verify_key: s.publicKey })));
    const from = vi.fn(() => {
      const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: { channel_id: channel, approver_id: owner }, error: null }) };
      return chain;
    });
    const result = await discordWebhook({ from } as unknown as SupabaseClient<Database>, new Request('http://localhost/api/public/discord/interactions', { method: 'POST', body, headers: { 'X-Signature-Ed25519': s.signature, 'X-Signature-Timestamp': s.timestamp } }));
    expect((await result.json()).data.content).toContain('Non sei autorizzato');
    expect(from).toHaveBeenCalledTimes(1);
    expect(sendApproved).not.toHaveBeenCalled();
  });
});
