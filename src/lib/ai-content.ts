// Shape and validation of AI-written preview content (client-safe).
import { z } from 'zod';

const item = z.object({ name: z.string().min(1).max(100), desc: z.string().max(240), price: z.string().max(40) });
export const aiContentSchema = z.object({
  tagline: z.string().min(1).max(200),
  story: z.string().min(1).max(1000),
  services: z.array(z.string().min(1).max(60)).min(3).max(3),
  menuTitle: z.string().min(1).max(60),
  menu: z.array(z.object({ title: z.string().min(1).max(60), items: z.array(item).min(1).max(5) })).min(2).max(4),
  timeline: z.array(z.object({ title: z.string().min(1).max(50), text: z.string().min(1).max(220) })).length(3),
  faq: z.array(z.object({ q: z.string().min(1).max(120), a: z.string().min(1).max(300) })).min(3).max(4),
  // Optional so content cached before these fields existed stays valid.
  headline: z.string().min(1).max(80).optional(),
  subheadline: z.string().min(1).max(220).optional(),
  steps: z.array(z.object({ title: z.string().min(1).max(50), text: z.string().min(1).max(200) })).length(3).optional(),
});
export type AiContent = z.infer<typeof aiContentSchema>;

export const reviewedAiContentSchema = z.object({
  content: aiContentSchema,
  summary: z.string().min(1).max(300),
});
export type ReviewedAiContent = z.infer<typeof reviewedAiContentSchema>;

/** Stable compact fingerprint for reusing an editorial review of unchanged copy. */
export function aiContentFingerprint(content: AiContent): string {
  const value = JSON.stringify(content);
  let hash = 0xcbf29ce484222325n;
  for (let index = 0; index < value.length; index++) {
    hash ^= BigInt(value.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}

/** Copy budget for a 390px phone screen. Enforced on every newly generated/edited text; Zod stays
 *  more permissive so previews saved before these limits still decode. */
export const MOBILE_COPY_LIMITS = {
  headline: 48, subheadline: 90, tagline: 60, story: 220, service: 32,
  menuTitle: 24, menuSection: 28, menuName: 36, menuDesc: 70, price: 18,
  timelineTitle: 28, timelineText: 130, faqQ: 70, faqA: 160,
  stepTitle: 28, stepText: 130,
} as const;

const str = { type: 'string' } as const;
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
export const AI_CONTENT_JSON_SCHEMA = obj({
  tagline: str, story: str,
  services: { type: 'array', items: str },
  menuTitle: str,
  menu: { type: 'array', items: obj({
    title: str,
    items: { type: 'array', items: obj({
      name: str,
      desc: str,
      price: str,
    }) },
  }) },
  timeline: { type: 'array', items: obj({ title: str, text: str }) },
  faq: { type: 'array', items: obj({ q: str, a: str }) },
  headline: str, subheadline: str,
  steps: { type: 'array', items: obj({ title: str, text: str }) },
});

/** Names the first field that would be too long for a phone screen, or null when the copy fits. */
export function mobileCopyIssue(c: AiContent): string | null {
  const check = (value: string, max: number, label: string) =>
    value.length > max ? `${label} (${value.length}/${max} caratteri)` : null;
  const issues: (string | null)[] = [
    check(c.tagline, MOBILE_COPY_LIMITS.tagline, "tagline"),
    check(c.story, MOBILE_COPY_LIMITS.story, "storia"),
    ...c.services.map((s, i) => check(s, MOBILE_COPY_LIMITS.service, `servizio ${i + 1}`)),
    check(c.menuTitle, MOBILE_COPY_LIMITS.menuTitle, "titolo menu"),
    ...c.menu.flatMap((s, si) => [
      check(s.title, MOBILE_COPY_LIMITS.menuSection, `sezione menu ${si + 1}`),
      ...s.items.flatMap((it, ii) => [
        check(it.name, MOBILE_COPY_LIMITS.menuName, `voce ${si + 1}.${ii + 1}`),
        check(it.desc, MOBILE_COPY_LIMITS.menuDesc, `descrizione ${si + 1}.${ii + 1}`),
        check(it.price, MOBILE_COPY_LIMITS.price, `prezzo ${si + 1}.${ii + 1}`),
      ]),
    ]),
    ...c.timeline.flatMap((s, i) => [
      check(s.title, MOBILE_COPY_LIMITS.timelineTitle, `tappa ${i + 1}`),
      check(s.text, MOBILE_COPY_LIMITS.timelineText, `testo tappa ${i + 1}`),
    ]),
    ...c.faq.flatMap((f, i) => [
      check(f.q, MOBILE_COPY_LIMITS.faqQ, `domanda ${i + 1}`),
      check(f.a, MOBILE_COPY_LIMITS.faqA, `risposta ${i + 1}`),
    ]),
  ];
  if (c.headline) issues.push(check(c.headline, MOBILE_COPY_LIMITS.headline, "titolo"));
  if (c.subheadline) issues.push(check(c.subheadline, MOBILE_COPY_LIMITS.subheadline, "sottotitolo"));
  if (c.steps) issues.push(...c.steps.flatMap((s, i) => [
    check(s.title, MOBILE_COPY_LIMITS.stepTitle, `passo ${i + 1}`),
    check(s.text, MOBILE_COPY_LIMITS.stepText, `testo passo ${i + 1}`),
  ]));
  return issues.find(Boolean) ?? null;
}
export const REVIEWED_AI_CONTENT_JSON_SCHEMA = obj({
  content: AI_CONTENT_JSON_SCHEMA,
  summary: str,
});
