import { streamMessage } from '@lovable.dev/ai-gateway';
import { hasOpenRouterKey, openRouterText } from './openrouter.server';

export type CoachMode = 'reply' | 'script' | 'advice';
export type CoachLead = { name: string; category: string; city: string; hasWebsite: boolean; rating?: number | undefined; reviews?: number | undefined; previewUrl?: string | undefined };

const TASK: Record<CoachMode, string> = {
  reply: "Il titolare ha risposto al nostro messaggio. Scrivi la risposta da inviargli su WhatsApp: breve, cordiale, che gestisce l'obiezione e propone un passo concreto (chiamata o vedere la bozza). Poi, su una riga separata che inizia con «Perché:», spiega in una frase la strategia.",
  script: "Scrivi uno script di telefonata di massimo 120 parole per proporre un sito web a questa attività: apertura, gancio specifico, domanda, risposta a 2 obiezioni comuni, chiusura con appuntamento.",
  advice: "In massimo 5 punti elenco: quanto è promettente questo lead, quale angolo usare nel pitch e cosa evitare.",
};

export async function coach(mode: CoachMode, lead: CoachLead, text?: string): Promise<string> {
  const facts = [`Attività: ${lead.name}`, `Categoria: ${lead.category}`, `Città: ${lead.city}`, `Sito web: ${lead.hasWebsite ? 'sì' : 'no'}`,
    lead.rating && lead.reviews ? `Valutazione: ${lead.rating}/5 su ${lead.reviews} recensioni` : '', lead.previewUrl ? `Bozza sito: ${lead.previewUrl}` : ''].filter(Boolean).join('\n');
  const system = "Sei un coach di vendita italiano per un freelance che vende siti web a piccole attività locali. Scrivi in italiano, tono umano e diretto, niente emoji in eccesso. Usa solo i fatti forniti: non inventare recensioni, numeri o dettagli sull'attività.";
  const user = `${TASK[mode]}\n\n${facts}${text ? `\n\nRisposta del titolare:\n"""${text}"""` : ''}`;
  if (hasOpenRouterKey()) {
    return (await openRouterText({
      model: process.env["OPENROUTER_COACH_MODEL"] || "anthropic/claude-3.5-haiku",
      maxTokens: 800,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    })).trim();
  }
  const stream = await streamMessage({
    model: 'anthropic/claude-sonnet-5-5',
    max_tokens: 800,
    system,
    messages: [{ role: 'user', content: user }],
  });
  let out = '';
  for await (const ev of stream) if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') out += ev.delta.text;
  return out.trim();
}
