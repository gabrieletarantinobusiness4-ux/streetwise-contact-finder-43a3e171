import { aiContentFingerprint, type AiContent } from "./ai-content";

// Rules of the "Avvia agenti" run: a first-contact draft is proposed only for a lead whose
// preview passed BOTH checks (texts reviewed, page rendering fine), so the emailed link is never
// a page with unreviewed copy, leftover template text or a broken layout.

export interface PreviewChecks {
  /** The text review ran and its corrected texts were saved on the lead. */
  copy: boolean;
  /** The public preview loads, fits phone and desktop and shows no leftover or broken content. */
  layout: boolean;
}

export function previewCopyReviewReusable(
  check: { copy: boolean; copyFingerprint?: string | undefined } | undefined,
  content: AiContent,
): boolean {
  return check?.copy === true && check.copyFingerprint === aiContentFingerprint(content);
}

export function draftAllowed(
  lead: { emails?: readonly string[] | undefined; website?: string | null | undefined; source?: string | undefined; websiteCheck?: string | undefined; pgWebsiteChecked?: boolean | undefined },
  checks: PreviewChecks,
): boolean {
  return !!lead.emails?.length && agentWithoutWebsite(lead) && checks.copy && checks.layout;
}

export function agentWithoutWebsite(lead: { website?: string | null | undefined; source?: string | undefined; websiteCheck?: string | undefined; pgWebsiteChecked?: boolean | undefined }): boolean {
  return !lead.website && lead.websiteCheck !== 'found' &&
    (lead.source !== 'pg' || (lead.pgWebsiteChecked === true && lead.websiteCheck === 'none'));
}

const LEFTOVERS: [RegExp, string][] = [
  [/lorem ipsum/i, "testo di esempio"],
  [/\{\{[^}]*\}\}|\$\{[^}]*\}/, "segnaposto non compilato"],
  [/\[(?:nome|città|citta|attività|attivita|telefono|indirizzo|email)[^\]]*\]/i, "segnaposto non compilato"],
  [/(?:^|[\s:>(])(?:undefined|null|NaN|\[object Object\])(?=$|[\s.,;:!?)<])/, "valore mancante"],
];

/** Names what is visibly wrong in the rendered preview text, or null when nothing is. */
export function previewTextProblem(text: string): string | null {
  for (const [pattern, reason] of LEFTOVERS) if (pattern.test(text)) return reason;
  return null;
}

const PROVINCE_PREFIX_RE =
  /^(?:(?:città|citta)\s+metropolitana\s+di\s+|libero\s+consorzio\s+comunale\s+di\s+|provincia\s+autonoma\s+di\s+|provincia\s+(?:(?:di|del|della|degli|delle)\s+|dell'\s*))/i;

/** Strips administrative prefixes and trailing province codes (e.g. "Roma, RM" → "Roma"). */
export function normalizeProvinceName(input: string): string {
  return input
    .trim()
    .replace(PROVINCE_PREFIX_RE, "")
    .replace(/,\s*[A-Za-z]{2}\s*$/, "")
    .replace(/\s*\([A-Za-z]{2}\)\s*$/, "")
    .replace(/[^\p{L}\s'-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Puts the entered town/capoluogo first instead of starting alphabetically with tiny villages. */
export function prioritizeTowns(towns: string[], query: string): string[] {
  const target = normalizeProvinceName(query).toLowerCase();
  const unique = [...new Set(towns.map((t) => t.trim()).filter(Boolean))];
  if (!target) return unique.sort((a, b) => a.localeCompare(b, "it"));
  return unique.sort((a, b) => {
    const al = a.toLowerCase();
    const bl = b.toLowerCase();
    const aScore = al === target ? 0 : al.startsWith(target) ? 1 : 2;
    const bScore = bl === target ? 0 : bl.startsWith(target) ? 1 : 2;
    if (aScore !== bScore) return aScore - bScore;
    return a.localeCompare(b, "it");
  });
}
