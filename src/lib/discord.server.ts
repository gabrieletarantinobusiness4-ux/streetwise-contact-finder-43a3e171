import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { createHash } from 'node:crypto';
import { discordInteractionSchema, privateDiscordChannel, requireDiscordApprover, requireOwnDiscordServer, requireDiscordVersion, type DiscordInteraction } from './discord-data';
import { verifyDiscordSignature } from './discord-signature.server';
import { requireEmailAccess } from './email-message';
import { rejectDraft, rewriteDraft, sendApproved, type Approval } from './agent.server';
import { bestWhatsappPhone, CATEGORIES, whatsappSafe, whatsappUrl, type Category, type Lead } from './leads-data';

type Admin = SupabaseClient<Database>;
const GATEWAY = 'https://connector-gateway.lovable.dev/discord';
export const discordReady = () => !!process.env['DISCORD_API_KEY'] && !!process.env['LOVABLE_API_KEY'];
export const DISCORD_ENDPOINT = 'https://project--526189c5-c427-4198-a5e8-e541b5941f8c.lovable.app/api/public/discord/interactions';

async function discord<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (!discordReady()) throw new Error('Discord non è ancora collegato.');
  const response = await fetch(`${GATEWAY}/${path}`, {
    method, headers: { Authorization: `Bearer ${process.env['LOVABLE_API_KEY']}`, 'X-Connection-Api-Key': process.env['DISCORD_API_KEY'] ?? '', 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const raw = await response.text();
    console.error(`Discord [${response.status}]: ${raw}`);
    throw new Error(`Discord non ha completato l'operazione (${response.status}). Controlla invito e permessi del bot.`);
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}

interface Application { id: string; name: string; verify_key: string; owner?: { id: string }; interactions_endpoint_url: string | null }
export const discordApplication = () => discord<Application>('oauth2/applications/@me');
const version = (a: Pick<Approval, 'subject' | 'body' | 'recipient' | 'preview_url'>) => createHash('sha256').update(JSON.stringify([a.subject, a.body, a.recipient, a.preview_url])).digest('hex').slice(0, 12);
const button = (a: Pick<Approval, 'id' | 'subject' | 'body' | 'recipient' | 'preview_url'>, action: string, label: string, style: number) => ({ type: 2, style, label, custom_id: `lh:${action}:${a.id}:${version(a)}` });

function whatsappLead(value: unknown, approval: Pick<Approval, 'lead_id' | 'lead_name'>): Lead | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const data = value as Record<string, unknown>;
  if (typeof data['category'] !== 'string' || !CATEGORIES.includes(data['category'] as Category)) return undefined;
  const phoneList = (value: unknown) => Array.isArray(value) ? value.filter((phone): phone is string => typeof phone === 'string') : [];
  const source = data['source'];
  return {
    id: approval.lead_id,
    name: approval.lead_name,
    category: data['category'] as Category,
    address: typeof data['address'] === 'string' ? data['address'] : '',
    city: typeof data['city'] === 'string' ? data['city'] : '',
    lat: typeof data['lat'] === 'number' ? data['lat'] : 0,
    lng: typeof data['lng'] === 'number' ? data['lng'] : 0,
    rating: typeof data['rating'] === 'number' ? data['rating'] : 0,
    reviews: typeof data['reviews'] === 'number' ? data['reviews'] : 0,
    ...(typeof data['phone'] === 'string' ? { phone: data['phone'] } : {}),
    ...(typeof data['whatsapp'] === 'string' ? { whatsapp: data['whatsapp'] } : {}),
    ...(typeof data['owner'] === 'string' ? { owner: data['owner'] } : {}),
    ...(typeof data['messageVariant'] === 'number' ? { messageVariant: data['messageVariant'] } : {}),
    ...(source === 'osm' || source === 'pg' || source === 'apify' ? { source } : {}),
    ...(phoneList(data['ownerPhones']).length ? { ownerPhones: phoneList(data['ownerPhones']) } : {}),
    ...(phoneList(data['extraPhones']).length ? { extraPhones: phoneList(data['extraPhones']) } : {}),
  };
}

export function discordDraftMessage(
  a: Pick<Approval, 'id' | 'subject' | 'body' | 'recipient' | 'preview_url' | 'lead_id' | 'lead_name'>,
  lead?: Lead,
) {
  const parts = a.body.match(/[\s\S]{1,3900}/g) ?? [''];
  const whatsapp = lead ? whatsappSafe(lead) : undefined;
  const best = lead ? bestWhatsappPhone(lead) : undefined;
  const waUrl = whatsapp && lead ? whatsappUrl(lead, a.preview_url) : undefined;
  return { content: `Email da approvare · ${a.lead_name}`.slice(0, 2000), allowed_mentions: { parse: [] },
    embeds: parts.map((description, i) => ({ title: i === 0 ? a.subject : 'Email · continua', description,
      ...(i === 0 ? { fields: [{ name: 'Destinatario', value: a.recipient }, { name: 'Anteprima', value: a.preview_url }] } : {}) })),
    components: [{ type: 1, components: [
      button(a, 's', 'Approva e invia (Brevo)', 3),
      button(a, 'g', 'Invia da Gmail', 1),
      button(a, 'w', 'Chiedi modifica', 2),
      button(a, 'r', 'Rifiuta', 4),
      ...(waUrl ? [{ type: 2, style: 5, label: best?.owner ? 'WhatsApp · titolare' : 'Manda su WhatsApp', url: waUrl }] : []),
    ] }],
  };
}

export async function notifyDiscord(admin: Admin, a: Approval) {
  if (!discordReady()) return false;
  const { data: link, error } = await admin.from('discord_links').select('channel_id').eq('user_id', a.user_id).maybeSingle();
  if (error || !link) return false;
  try {
    // Recheck the destination before exposing any lead data.
    const channel = await discord<{ type: number; guild_id?: string; permission_overwrites?: { id: string; type: number; deny?: string }[] }>(`channels/${link.channel_id}`);
    if (!privateDiscordChannel(channel)) throw new Error('Il canale Discord deve essere privato.');
    const { data: leadRow, error: leadError } = await admin.from('crm_leads').select('data').eq('user_id', a.user_id).eq('lead_id', a.lead_id).maybeSingle();
    if (leadError) console.error('Discord lead read', leadError);
    const lead = whatsappLead(leadRow?.data, a);
    const message = a.discord_message_id
      ? await discord<{ id: string }>(`channels/${link.channel_id}/messages/${a.discord_message_id}`, 'PATCH', discordDraftMessage(a, lead))
      : await discord<{ id: string }>(`channels/${link.channel_id}/messages`, 'POST', discordDraftMessage(a, lead));
    const { error: saveError } = await admin.from('ai_approvals').update({ discord_message_id: message.id }).eq('id', a.id).eq('user_id', a.user_id).eq('status', 'pending');
    if (saveError) throw new Error('Non riesco a collegare la bozza al messaggio.');
    return true;
  } catch (e) { console.error('Discord notification failed', e instanceof Error ? e.message : 'error'); return false; }
}

export async function discordStatus(admin: Admin, userId: string) {
  const { data, error } = await admin.from('discord_links').select('channel_id,channel_name').eq('user_id', userId).maybeSingle();
  if (error) throw new Error('Non riesco a leggere il collegamento Discord.');
  if (!discordReady()) return { available: false, linked: false, channelName: '', inviteUrl: '', endpoint: DISCORD_ENDPOINT, endpointConfigured: false };
  const app = await discordApplication();
  return { available: true, linked: !!data, channelName: data?.channel_name ?? '',
    inviteUrl: `https://discord.com/oauth2/authorize?client_id=${app.id}&scope=bot%20applications.commands&permissions=68608`, endpoint: DISCORD_ENDPOINT,
    endpointConfigured: app.interactions_endpoint_url === DISCORD_ENDPOINT };
}

export async function configureDiscord(admin: Admin, userId: string, channelId: string) {
  const { data: access, error: accessError } = await admin.from('outreach_email_access').select('user_id').eq('user_id', userId).maybeSingle();
  requireEmailAccess(!accessError && !!access);
  const app = await discordApplication();
  if (!app.owner?.id) throw new Error('Serve un bot Discord personale con un proprietario identificabile.');
  const channel = await discord<{ id: string; name: string; type: number; guild_id?: string; permission_overwrites?: { id: string; type: number; deny?: string }[] }>(`channels/${channelId}`);
  if (!privateDiscordChannel(channel)) throw new Error('Scegli un canale testuale privato: @everyone non deve poterlo vedere.');
  // The destination must be a server owned by the bot's owner, so the bot never writes where it was merely invited.
  const guild = await discord<{ owner_id?: string }>(`guilds/${channel.guild_id}`);
  requireOwnDiscordServer(guild.owner_id, app.owner.id);
  // The notice is posted once per destination: re-linking the same channel sends nothing.
  const { data: current } = await admin.from('discord_links').select('channel_id').eq('user_id', userId).maybeSingle();
  if (current?.channel_id !== channelId) await discord(`channels/${channelId}/messages`, 'POST', { content: 'LeadHunter collegato. Qui riceverai le bozze: solo il proprietario del bot può approvare, rifiutare o chiedere modifiche. Nessuna email parte automaticamente.', allowed_mentions: { parse: [] } });
  const { error } = await admin.from('discord_links').upsert({ user_id: userId, channel_id: channelId, channel_name: channel.name, approver_id: app.owner.id, updated_at: new Date().toISOString() });
  if (error) throw new Error('Non riesco a salvare il canale: potrebbe essere già collegato a un altro account.');
  return { channelName: channel.name };
}

export async function syncDiscordDrafts(admin: Admin, userId: string) {
  const { data, error } = await admin.from('ai_approvals').select().eq('user_id', userId).eq('status', 'pending').order('created_at').order('id').limit(20);
  if (error) throw new Error('Non riesco a leggere le bozze.');
  let notified = 0;
  for (const row of data ?? []) if (await notifyDiscord(admin, row)) notified++;
  return { notified, total: data?.length ?? 0 };
}

const reply = (content: string) => Response.json({ type: 4, data: { content, flags: 64, allowed_mentions: { parse: [] } } });

export async function discordWebhook(admin: Admin, request: Request) {
  const body = await request.text();
  if (body.length > 32_000) return new Response('Payload too large', { status: 413 });
  const app = await discordApplication();
  if (!await verifyDiscordSignature(app.verify_key, request.headers.get('X-Signature-Ed25519') ?? '', request.headers.get('X-Signature-Timestamp') ?? '', body)) return new Response('Unauthorized', { status: 401 });
  let raw: unknown;
  try { raw = JSON.parse(body); } catch { return new Response('Invalid request', { status: 400 }); }
  // Pings do not contain the full interaction fields.
  if (raw && typeof raw === 'object' && 'type' in raw && raw.type === 1) return Response.json({ type: 1 });
  const parsed = discordInteractionSchema.safeParse(raw);
  if (!parsed.success || parsed.data.application_id !== app.id) return new Response('Invalid request', { status: 400 });
  const i = parsed.data;
  const m = /^lh:([sgwrm]):([0-9a-f-]{36}):([0-9a-f]{12})$/.exec(i.data?.custom_id ?? '');
  if (!m?.[1] || !m[2] || !m[3] || ![3, 5].includes(i.type)) return reply('Pulsante non valido.');
  const [, action, id, shownVersion] = m;
  const { data: link, error: linkError } = await admin.from('discord_links').select().eq('channel_id', i.channel_id ?? '').maybeSingle();
  try { if (linkError) throw new Error('Collegamento non disponibile.'); requireDiscordApprover(link, i); } catch { return reply('Non sei autorizzato ad approvare in questo canale.'); }
  if (!link) return reply('Canale non collegato.');
  const { data: row } = await admin.from('ai_approvals').select().eq('id', id).eq('user_id', link.user_id).eq('status', 'pending').maybeSingle();
  if (!row) return reply('Questa bozza è già stata inviata, rifiutata o non appartiene al tuo account.');
  try {
    requireDiscordVersion(version(row), shownVersion);
    if (i.type === 3 && i.message?.id !== row.discord_message_id) throw new Error('Messaggio non valido.');
    if ((i.type === 5) !== (action === 'm')) throw new Error('Azione non valida.');
  } catch (e) { return reply(e instanceof Error ? e.message : 'Bozza non valida.'); }
  if (action === 'w') return Response.json({ type: 9, data: { title: 'Chiedi modifica all’AI', custom_id: `lh:m:${id}:${shownVersion}`, components: [{ type: 1, components: [{ type: 4, custom_id: 'instruction', label: 'Cosa deve cambiare?', style: 2, required: true, min_length: 3, max_length: 500 }] }] } });
  const instruction = i.data?.components?.flatMap((c) => c.component ? [c.component] : c.components ?? []).find((c) => c.custom_id === 'instruction')?.value?.trim() ?? '';
  if (action === 'm' && instruction.length < 3) return reply('Scrivi una richiesta di almeno tre caratteri.');
  // Acknowledge via Discord's callback API before the email/AI call. Work stays awaited by this request.
  // Duplicate deliveries cannot pass the callback twice, and sendApproved claims the draft atomically.
  try { await discord(`interactions/${i.id}/${i.token}/callback`, 'POST', { type: 5, data: { flags: 64 } }); }
  catch { return new Response(null, { status: 200 }); }
  let result = '';
  try {
    if (action === 'm') {
      const updated = await rewriteDraft(admin, link.user_id, id, instruction);
      result = await notifyDiscord(admin, updated) ? 'Bozza riscritta. Leggila di nuovo prima di approvare.' : 'Bozza riscritta nel CRM. Aggiorna le bozze su Discord prima di approvare.';
    } else {
      const done = action === 'r' ? await rejectDraft(admin, link.user_id, id) : await sendApproved(admin, link.user_id, id, action === 'g' ? 'gmail' : 'brevo', row);
      result = action === 'r' ? `Rifiutata: ${done.lead_name}. Nessuna email inviata.` : `Email inviata a ${done.recipient}.`;
      if (row.discord_message_id) await discord(`channels/${link.channel_id}/messages/${row.discord_message_id}`, 'PATCH', { content: result, embeds: [], components: [], allowed_mentions: { parse: [] } }).catch(() => null);
    }
  } catch (e) { result = e instanceof Error ? e.message : 'Operazione non riuscita. La bozza resta nel CRM.'; }
  await discord(`webhooks/${app.id}/${i.token}/messages/@original`, 'PATCH', { content: result.slice(0, 1900), allowed_mentions: { parse: [] } }).catch(() => null);
  return new Response(null, { status: 200 });
}
