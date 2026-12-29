import { describe, expect, it } from "vitest";
import { aiContentFingerprint, type AiContent } from "@/lib/ai-content";
import { draftAllowed, normalizeProvinceName, previewCopyReviewReusable, previewTextProblem, prioritizeTowns } from "@/lib/agent-run";

const lead = { emails: ["info@pizzeriadamario.it"], website: null };

describe("agent run: draft only after both preview checks", () => {
  it("allows a draft when texts and layout both passed", () => {
    expect(draftAllowed(lead, { copy: true, layout: true })).toBe(true);
  });
  it('holds PagineGialle prospects until the individual page is checked', () => {
    const pg = { ...lead, source: 'pg' };
    expect(draftAllowed(pg, { copy: true, layout: true })).toBe(false);
    expect(draftAllowed({ ...pg, pgWebsiteChecked: true, websiteCheck: 'none' }, { copy: true, layout: true })).toBe(true);
    expect(draftAllowed({ ...pg, pgWebsiteChecked: true, websiteCheck: 'found' }, { copy: true, layout: true })).toBe(false);
  });
  it("holds the draft when the text check did not pass", () => {
    expect(draftAllowed(lead, { copy: false, layout: true })).toBe(false);
  });
  it("holds the draft when the layout check did not pass", () => {
    expect(draftAllowed(lead, { copy: true, layout: false })).toBe(false);
  });
  it("never drafts without a public email or for a business that has a site", () => {
    expect(draftAllowed({ emails: [], website: null }, { copy: true, layout: true })).toBe(false);
    expect(
      draftAllowed({ ...lead, website: "https://pizzeriadamario.it" }, { copy: true, layout: true }),
    ).toBe(false);
  });
});

describe("preview copy review reuse", () => {
  it("reuses an unchanged successful review and rejects stale or legacy checks", () => {
    const content: AiContent = {
      tagline: "Servizi chiari", story: "Una storia breve.", services: ["Uno", "Due", "Tre"],
      menuTitle: "Servizi", menu: [{ title: "Prima", items: [{ name: "Voce", desc: "Descrizione", price: "Su richiesta" }] }, { title: "Dopo", items: [{ name: "Voce", desc: "Descrizione", price: "Su richiesta" }] }],
      timeline: [{ title: "Uno", text: "Passo uno" }, { title: "Due", text: "Passo due" }, { title: "Tre", text: "Passo tre" }],
      faq: [{ q: "Domanda uno?", a: "Risposta." }, { q: "Domanda due?", a: "Risposta." }, { q: "Domanda tre?", a: "Risposta." }],
    };
    const fingerprint = aiContentFingerprint(content);
    expect(previewCopyReviewReusable({ copy: true, copyFingerprint: fingerprint }, content)).toBe(true);
    expect(previewCopyReviewReusable(
      { copy: true, copyFingerprint: fingerprint },
      { ...content, tagline: "Testo modificato" },
    )).toBe(false);
    expect(previewCopyReviewReusable({ copy: true }, content)).toBe(false);
    expect(previewCopyReviewReusable({ copy: false, copyFingerprint: fingerprint }, content)).toBe(false);
  });
});

describe("agent run: leftover text in the preview", () => {
  it("flags sample text, unfilled placeholders and missing values", () => {
    expect(previewTextProblem("Benvenuti. Lorem ipsum dolor sit amet")).toBe("testo di esempio");
    expect(previewTextProblem("Chiama {{telefono}} oggi")).toBe("segnaposto non compilato");
    expect(previewTextProblem("Siamo a [Città] dal lunedì")).toBe("segnaposto non compilato");
    expect(previewTextProblem("Orari: undefined")).toBe("valore mancante");
  });
  it("accepts ordinary Italian copy", () => {
    expect(
      previewTextProblem("Pizzeria Da Mario a Bagheria. Prezzi su richiesta, chiamaci per prenotare."),
    ).toBeNull();
  });
});

describe("agent run: province normalization and town order", () => {
  it("strips Italian administrative prefixes and province codes", () => {
    expect(normalizeProvinceName("Provincia di Palermo")).toBe("Palermo");
    expect(normalizeProvinceName("Città metropolitana di Roma")).toBe("Roma");
    expect(normalizeProvinceName("Provincia dell'Aquila")).toBe("Aquila");
    expect(normalizeProvinceName("Milano, MI")).toBe("Milano");
    expect(normalizeProvinceName("Catania (CT)")).toBe("Catania");
  });
  it("puts the entered capoluogo before tiny villages in alphabetical order", () => {
    expect(prioritizeTowns(["Alia", "Bagheria", "Palermo", "Alimena"], "Provincia di Palermo")).toEqual([
      "Palermo",
      "Alia",
      "Alimena",
      "Bagheria",
    ]);
  });
});
