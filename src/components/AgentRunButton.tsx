import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Search, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSearchAuth } from "@/components/AuthProvider";
import { crm, flushCrmLead, previewLink, useCrm } from "@/lib/crm-store";
import { discoverLeadEmailAutomatically, ownerPhoneLookupDue } from "@/lib/auto-email";
import { findLeadEmailsFree } from "@/lib/free-emails.functions";
import { prepareAgentEmailsFor } from "@/lib/agent.functions";
import { generateSiteContent } from "@/lib/ai-content.functions";
import { enhanceLeadPhotos } from "@/lib/photo-enhance.functions";
import { reviewPreviewCopy } from "@/lib/preview-review.functions";
import { agentWithoutWebsite, draftAllowed, normalizeProvinceName, previewCopyReviewReusable, previewTextProblem } from "@/lib/agent-run";
import { aiContentFingerprint, aiContentSchema } from "@/lib/ai-content";
import { provinceTowns, searchPlaces } from "@/lib/places.functions";
import { checkDirectoryWebsite, searchDirectory } from "@/lib/directory.functions";
import { mergeFound } from "@/lib/free-emails";
import { mergeLeads } from "@/lib/sweep";
import { leadScore, type Category, type Lead } from "@/lib/leads-data";
import { previewFromLead } from "@/lib/site-preview";
import { PREVIEW_DESIGN_IDS } from "@/lib/preview-custom";
import { previewDesign } from "@/lib/site-engine";
import { sectorFor } from "@/lib/sectors";

const BATCH_SIZE = 20;

interface LayoutCheck {
  ok: boolean;
  reason?: string;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function checkPreviewLayout(url: string): Promise<LayoutCheck> {
  const frame = document.createElement("iframe");
  frame.title = "Controllo anteprima";
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:390px;height:844px;border:0;opacity:0;pointer-events:none";
  document.body.appendChild(frame);
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(
        () => reject(new Error("Anteprima non caricata in tempo")),
        15_000,
      );
      frame.onload = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      frame.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error("Anteprima non raggiungibile"));
      };
      frame.src = url;
    });
    let doc = frame.contentDocument;
    const readyAt = Date.now() + 4500;
    while (Date.now() < readyAt) {
      doc = frame.contentDocument;
      if (doc?.body && doc.querySelector(".pv-glass-bg") && doc.querySelector("h1")) break;
      await delay(150);
    }
    if (!doc?.body || !doc.querySelector(".pv-glass-bg") || !doc.querySelector("h1")) {
      return { ok: false, reason: "contenuto principale mancante" };
    }
    if (!doc.querySelector('meta[name="viewport"]')) {
      return { ok: false, reason: "viewport mobile mancante" };
    }
    for (const width of [390, 1280]) {
      frame.style.width = `${width}px`;
      await delay(220);
      const root = doc.documentElement;
      if (
        root.scrollWidth > frame.clientWidth + 2 ||
        doc.body.scrollWidth > frame.clientWidth + 2
      ) {
        return { ok: false, reason: `elementi oltre il bordo a ${width}px` };
      }
      const isMobileLayout = doc.querySelector(".pv-glass-bg")?.classList.contains("pv-mobile");
      if (width === 390 && !isMobileLayout) return { ok: false, reason: "layout telefono non attivo a 390px" };
      if (width === 1280 && isMobileLayout) return { ok: false, reason: "layout desktop non attivo a 1280px" };
      const view = doc.defaultView;
      const clipped = Array.from(
        doc.querySelectorAll(".pv-glass-bg :is(h1, h2, h3, p, dt, dd, li, blockquote)"),
      ).find((el) => {
        if (el.clientWidth === 0 || el.clientHeight === 0) return false;
        const style = view?.getComputedStyle(el);
        return style?.overflowX === "visible" && el.scrollWidth > el.clientWidth + 2;
      });
      if (clipped) return { ok: false, reason: `testo oltre il bordo a ${width}px` };
      const heroTitle = doc.querySelector<HTMLElement>(".pv-glass-bg h1");
      if (heroTitle) {
        const rect = heroTitle.getBoundingClientRect();
        if (rect.height === 0 || rect.right > width + 2 || rect.left < -2) {
          return { ok: false, reason: `titolo fuori area a ${width}px` };
        }
        if (width === 390) {
          // Count layout lines without transforms; heroes may frame a textless decorative pill inside the h1.
          const lineHeightOf = (node: HTMLElement) => {
            const style = view?.getComputedStyle(node);
            return parseFloat(style?.lineHeight ?? "0") || parseFloat(style?.fontSize ?? "16") * 1.2 || 20;
          };
          const isPill = (node: Element) =>
            node.getAttribute("aria-hidden") === "true" && !(node.textContent ?? "").trim();
          const children = Array.from(heroTitle.children) as HTMLElement[];
          const lines = children.some(isPill)
            ? children
                .filter((child) => !isPill(child))
                .reduce((sum, part) => sum + part.offsetHeight / lineHeightOf(part), 0)
            : heroTitle.offsetHeight / lineHeightOf(heroTitle);
          if (lines > 4.5) {
            return { ok: false, reason: "titolo troppo lungo per il telefono" };
          }
        }
      }
    }
    const leftover = previewTextProblem(doc.body.innerText ?? "");
    if (leftover) return { ok: false, reason: leftover };
    const imgsDeadline = Date.now() + 3000;
    while (Date.now() < imgsDeadline) {
      const pendingEager = Array.from(doc.images).some(
        (image) => image.loading !== "lazy" && !image.complete,
      );
      if (!pendingEager) break;
      await delay(150);
    }
    const broken = Array.from(doc.images).some((image) => image.complete && !image.naturalWidth);
    if (broken) return { ok: false, reason: "foto non caricata" };
    const brokenVideo = Array.from(doc.querySelectorAll("video")).some((video) => video.error !== null);
    if (brokenVideo) return { ok: false, reason: "video non caricato" };
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "controllo anteprima non riuscito",
    };
  } finally {
    frame.remove();
  }
}

type AgentTask = "find" | "previews" | "discord";

export function AgentRunButton({
  province,
  categories = [],
  disabled = false,
  onBusyChange,
  onLeadsFound,
}: {
  province: string;
  categories?: Category[];
  disabled?: boolean;
  onBusyChange: (busy: boolean) => void;
  onLeadsFound?: (leads: Lead[], center: { lat: number; lng: number }, city: string) => void;
}) {
  const { user } = useSearchAuth();
  const crmLeads = useCrm();
  const listTowns = useServerFn(provinceTowns);
  const findDirectory = useServerFn(searchDirectory);
  const checkPgWebsite = useServerFn(checkDirectoryWebsite);
  const findPlaces = useServerFn(searchPlaces);
  const findFree = useServerFn(findLeadEmailsFree);
  const writeContent = useServerFn(generateSiteContent);
  const enhancePhotos = useServerFn(enhanceLeadPhotos);
  const reviewCopy = useServerFn(reviewPreviewCopy);
  const prepareEmails = useServerFn(prepareAgentEmailsFor);
  const cancelled = useRef(false);
  const [run, setRun] = useState<{ task: AgentTask; phase: string; done: number; total: number } | null>(null);

  const pendingPreviews = useMemo(
    () =>
      crmLeads
        .filter((l) => !l.website && l.websiteCheck !== 'found' && !l.emailSentAt && (!l.previewCheck?.copy || !l.previewCheck?.layout))
        .sort((a, b) => Number(!!b.emails?.length) - Number(!!a.emails?.length) || leadScore(b) - leadScore(a)),
    [crmLeads],
  );

  const readyForDiscord = useMemo(
    () =>
      crmLeads
        .filter(
          (l) =>
            !l.emailSentAt &&
            l.previewCheck &&
            draftAllowed(l, { copy: l.previewCheck.copy, layout: l.previewCheck.layout }),
        )
        .sort((a, b) => leadScore(b) - leadScore(a)),
    [crmLeads],
  );

  const guard = async (work: () => Promise<void>, failure: string) => {
    if (!user || run || disabled) return;
    cancelled.current = false;
    try {
      onBusyChange(true);
      await work();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : failure);
    } finally {
      setRun(null);
      onBusyChange(false);
    }
  };

  const verifyDirectory = async (lead: Lead): Promise<Lead | null> => {
    if (lead.website || lead.websiteCheck === 'found') return null;
    if (lead.source !== 'pg' || lead.pgWebsiteChecked) return agentWithoutWebsite(lead) ? lead : null;
    if (!lead.listingUrl) return null;
    const result = await checkPgWebsite({ data: { listingUrl: lead.listingUrl } });
    if (result.status === 'unknown') return null;
    const patch: Partial<Lead> = {
      pgWebsiteChecked: true, websiteCheck: result.status,
      ...(result.website ? { website: result.website } : {}),
      ...mergeFound(lead.emails, lead.emailSources, result.emails.map(email => ({ email, source: lead.listingUrl! }))),
    };
    if (crm.isSaved(lead.id)) {
      crm.update(lead.id, patch);
      await flushCrmLead(lead.id);
    }
    return result.status === 'none' ? { ...lead, ...patch } : null;
  };

  const findStep = async (): Promise<Lead[]> => {
    let failedReads = 0;
    let all: Lead[] = [];
    setRun({ task: "find", phase: "Cerco attività", done: 0, total: 0 });
    const rawProvince = province.trim();
    const targetName = normalizeProvinceName(rawProvince) || rawProvince;
    let towns: string[] = [];
    let fallbackSingleCity = false;
    try {
      towns = await listTowns({ data: { province: targetName } });
    } catch (err) {
      console.warn("listProvinceTowns failed, falling back to direct city search", err);
    }
    if (!towns.length) {
      fallbackSingleCity = true;
      towns = [targetName];
      toast.info(
        `Elenco comuni non disponibile ora: cerco direttamente a ${targetName} (raggio 15 km).`,
      );
    }
    let firstCenter: { lat: number; lng: number } | null = null;
    let lastError = "";
    setRun({ task: "find", phase: "Cerco attività", done: 0, total: towns.length });
    for (let i = 0; i < towns.length; i++) {
      if (cancelled.current) break;
      const town = towns[i]!;
      setRun({ task: "find", phase: `Cerco a ${town}`, done: i, total: towns.length });
      const osmQuery = fallbackSingleCity ? targetName : `${town}, ${targetName}`;
      const osmRadius: 5 | 15 = fallbackSingleCity ? 15 : 5;
      const [pg, osm] = await Promise.allSettled([
        findDirectory({ data: { query: town, categories, maxPages: fallbackSingleCity ? 2 : 1 } }),
        findPlaces({ data: { query: osmQuery, radius: osmRadius, categories } }),
      ]);
      for (const result of [pg, osm]) {
        if (result.status === "rejected") {
          failedReads++;
          lastError =
            result.reason instanceof Error ? result.reason.message : "Errore durante la ricerca";
          continue;
        }
        if (!firstCenter && (result.value.center.lat !== 0 || result.value.center.lng !== 0)) {
          firstCenter = result.value.center;
        }
        all = mergeLeads(all, result.value.leads);
      }
      if (all.length) {
        onLeadsFound?.(
          all,
          firstCenter ?? { lat: 41.9028, lng: 12.4964 },
          fallbackSingleCity ? targetName : `Provincia di ${targetName}`,
        );
      }
      const freshNoSite = all.filter((lead) => !lead.website && lead.websiteCheck !== 'found' && !crm.isSaved(lead.id));
      if (freshNoSite.length >= BATCH_SIZE) break;
    }
    if (cancelled.current) {
      toast.info("Ricerca leads fermata. I risultati trovati restano visibili.");
      return [];
    }
    if (!all.length && failedReads > 0) {
      toast.error(
        lastError || "Nessuna fonte gratuita ha risposto. Riprova tra poco o scegli una categoria.",
      );
      return [];
    }
    const batch = all
      .filter((lead) => !lead.website && lead.websiteCheck !== 'found' && !crm.isSaved(lead.id))
      .sort((a, b) => leadScore(b) - leadScore(a))
      .slice(0, BATCH_SIZE * 3);
    if (!batch.length) {
      toast.info("Non ho trovato nuovi lead senza sito indicato in questa scansione.");
      return [];
    }

    const saved: Lead[] = [];
    let foundEmails = 0;
    let foundPublicMobiles = 0;
    for (let i = 0; i < batch.length; i++) {
      if (cancelled.current || saved.length >= BATCH_SIZE) break;
      let lead = batch[i]!;
      setRun({ task: "find", phase: `Controllo sito: ${lead.name}`, done: i, total: batch.length });
      const verified = await verifyDirectory(lead);
      if (!verified) continue;
      lead = verified;
      setRun({ task: "find", phase: `Salvo e cerco contatti pubblici: ${lead.name}`, done: i, total: batch.length });
      crm.add(lead);
      await flushCrmLead(lead.id);
      if (!lead.emails?.length || ownerPhoneLookupDue(lead)) {
        const lookup = await discoverLeadEmailAutomatically(lead, findFree);
        if (lookup.patch) {
          lead = { ...lead, ...lookup.patch };
          if (lookup.patch.emails?.length) foundEmails += lookup.patch.emails.length;
          foundPublicMobiles += Object.keys(lookup.patch.extraPhoneSources ?? {}).length;
          if (lookup.patch.ownerPhones?.length) foundPublicMobiles += lookup.patch.ownerPhones.length;
          await flushCrmLead(lead.id);
        }
      } else {
        foundEmails += lead.emails.length;
      }
      saved.push(lead);
    }
    if (cancelled.current) {
      toast.info("Fermato. I lead già salvati restano nel CRM.");
      return [];
    }
    toast.success(
      `${saved.length} nuovi lead salvati nel CRM${foundEmails ? ` · ${foundEmails} email trovate` : ""}${foundPublicMobiles ? ` · ${foundPublicMobiles} numeri mobili pubblici trovati` : ""}${failedReads ? ` · ${failedReads} letture non riuscite` : ""}. Ora controllo le anteprime.`,
    );
    return saved;
  };

  const previewStep = async (batch: Lead[]): Promise<Lead[]> => {
    if (!user) return [];
    const checked: Lead[] = [];
    let passed = 0;
    let fixedCopies = 0;
    let repairedLayouts = 0;
    let copyFallbacks = 0;
    let copyIssues = 0;
    let layoutIssues = 0;
    let enhancedPhotosCount = 0;
    for (let i = 0; i < batch.length; i++) {
      if (cancelled.current) break;
      let lead: Lead = batch[i]!;
      const verified = await verifyDirectory(lead);
      if (!verified) continue;
      lead = verified;
      setRun({ task: "previews", phase: `Genero testi: ${lead.name}`, done: i, total: batch.length });

      if (!aiContentSchema.safeParse(lead.aiContent).success) {
        const ai = await writeContent({
          data: {
            name: lead.name,
            category: lead.category,
            city: (lead.city || "").split(",")[0] || lead.city,
            ...(lead.address ? { address: lead.address } : {}),
          },
        });
        if (ai.content && aiContentSchema.safeParse(ai.content).success) {
          lead = { ...lead, aiContent: ai.content };
          crm.update(lead.id, { aiContent: ai.content });
        } else if (ai.error) {
          copyFallbacks++;
        }
      }
      await flushCrmLead(lead.id);

      let copyOk = false;
      const written = aiContentSchema.safeParse(lead.aiContent);
      if (written.success) {
        copyOk = previewCopyReviewReusable(lead.previewCheck, written.data);
        if (!copyOk) {
          setRun({ task: "previews", phase: `Correggo testi: ${lead.name}`, done: i, total: batch.length });
          try {
            const reviewed = await reviewCopy({ data: { leadId: lead.id, content: written.data } });
            if (reviewed.content && !reviewed.error) {
              if (JSON.stringify(reviewed.content) !== JSON.stringify(written.data)) fixedCopies++;
              lead = { ...lead, aiContent: reviewed.content };
              crm.update(lead.id, { aiContent: reviewed.content });
              await flushCrmLead(lead.id);
              copyOk = true;
            }
          } catch (error) {
            console.error("agent copy review", error);
          }
        }
      }
      if (!copyOk) copyIssues++;

      const realPhotos = lead.customPreview?.photos?.length ? lead.customPreview.photos : (lead.place?.photos ?? []);
      if (realPhotos.length > 0 && !lead.aiPhotosEnhanced) {
        setRun({ task: "previews", phase: `Miglioro le foto: ${lead.name}`, done: i, total: batch.length });
        try {
          const enhanced = await enhancePhotos({
            data: {
              leadId: lead.id,
              photos: realPhotos.slice(0, 6),
              business: {
                name: lead.name,
                category: lead.category,
                city: (lead.city || "").split(",")[0] || lead.city,
              },
            },
          });
          if (enhanced.enhanced > 0) {
            const customPreview = { ...lead.customPreview, photos: enhanced.photos };
            lead = { ...lead, customPreview, aiPhotosEnhanced: true };
            crm.update(lead.id, { customPreview, aiPhotosEnhanced: true });
            await flushCrmLead(lead.id);
            enhancedPhotosCount += enhanced.enhanced;
          }
        } catch (error) {
          console.error("agent photo enhance", error);
        }
      }

      setRun({ task: "previews", phase: `Controllo pagina: ${lead.name}`, done: i, total: batch.length });
      const previewPath = new URL(previewLink(lead, user.id)).pathname;
      const url = `${window.location.origin}${previewPath}?qa=${Date.now()}`;
      let layout = await checkPreviewLayout(url);
      if (!layout.ok && !lead.customPreview?.design) {
        const current = previewDesign(previewFromLead(lead)).id;
        const variants = sectorFor(lead.category).designs.filter(
          (design) => PREVIEW_DESIGN_IDS.includes(design) && design !== current,
        );
        for (const design of variants) {
          const customPreview = { ...lead.customPreview, design };
          crm.update(lead.id, { customPreview });
          await flushCrmLead(lead.id);
          const candidate = { ...lead, customPreview };
          const candidatePath = new URL(previewLink(candidate, user.id)).pathname;
          layout = await checkPreviewLayout(
            `${window.location.origin}${candidatePath}?qa=${Date.now()}`,
          );
          if (layout.ok) {
            lead = candidate;
            repairedLayouts++;
            break;
          }
        }
        if (!layout.ok) {
          crm.update(lead.id, { customPreview: lead.customPreview ?? {} });
          await flushCrmLead(lead.id);
        }
      }
      if (!layout.ok) layoutIssues++;

      const finalContent = aiContentSchema.safeParse(lead.aiContent);
      const previewCheck = {
        copy: copyOk,
        layout: layout.ok,
        checkedAt: new Date().toISOString(),
        ...(copyOk && finalContent.success
          ? { copyFingerprint: aiContentFingerprint(finalContent.data) }
          : {}),
        ...(layout.reason ? { reason: layout.reason } : {}),
      };
      crm.update(lead.id, { previewCheck });
      await flushCrmLead(lead.id);
      if (copyOk && layout.ok) passed++;
      checked.push({ ...lead, previewCheck });
    }

    if (cancelled.current) {
      toast.info("Controllo anteprime fermato. I controlli salvati restano nel CRM.");
      return [];
    }
    toast.success(
      `${passed}/${batch.length} anteprime ok${fixedCopies ? ` · ${fixedCopies} testi corretti` : ""}${enhancedPhotosCount ? ` · ${enhancedPhotosCount} foto migliorate con AI` : ""}${repairedLayouts ? ` · ${repairedLayouts} impaginazioni sistemate` : ""}${copyIssues || layoutIssues ? ` · ${copyIssues + layoutIssues} controlli non superati` : ""}.`,
    );
    if (copyFallbacks) {
      toast.warning(
        `${copyFallbacks} anteprime usano ancora i testi standard perché l'AI non ha risposto.`,
      );
    }
    return checked;
  };

  const discordStep = async (batch: Lead[]) => {
    setRun({ task: "discord", phase: "Scrivo le email e invio su Discord", done: 0, total: batch.length });
    await Promise.all(batch.map((lead) => flushCrmLead(lead.id)));
    const result = await prepareEmails({ data: { leadIds: batch.map((l) => l.id) } });
    if (result.created) {
      toast.success(
        `${result.created} bozze pronte${result.discordNotified ? ` · ${result.discordNotified} inviate su Discord` : " (collega Discord nel CRM per riceverle lì)"}${result.remaining ? ` · altre ${result.remaining} al prossimo clic` : ""}`,
      );
    } else {
      toast.info(
        result.noEmail
          ? `Nessuna nuova bozza: ${result.noEmail} lead non hanno un'email.`
          : "Nessuna nuova bozza: questi lead sono già in coda o già contattati.",
      );
    }
  };

  // One click on «Trova leads» runs the whole chain; customer emails still wait for approval.
  const runAll = () =>
    guard(async () => {
      if (!province.trim()) return;
      const saved = await findStep();
      if (!saved.length) return;
      const withEmailFirst = [...saved].sort(
        (a, b) => Number(!!b.emails?.length) - Number(!!a.emails?.length),
      );
      const checked = await previewStep(withEmailFirst);
      if (cancelled.current) return;
      const ready = checked.filter(
        (l) => l.previewCheck && draftAllowed(l, { copy: l.previewCheck.copy, layout: l.previewCheck.layout }),
      );
      if (!ready.length) {
        toast.info(
          "Nessuna bozza inviata su Discord: tra i nuovi lead nessuno ha sia un'email pubblica sia l'anteprima approvata.",
        );
        return;
      }
      await discordStep(ready);
    }, "Giro degli agenti non riuscito.");

  const fixPreviews = () => {
    const batch = pendingPreviews.slice(0, BATCH_SIZE);
    if (!batch.length) {
      toast.info("Tutte le anteprime dei lead nel CRM risultano già controllate.");
      return;
    }
    void guard(async () => {
      await previewStep(batch);
    }, "Controllo anteprime non riuscito.");
  };

  const sendToDiscord = () => {
    const batch = readyForDiscord.slice(0, BATCH_SIZE);
    if (!batch.length) {
      const hasAnyVerified = crmLeads.some(
        (l) => !l.emailSentAt && l.previewCheck?.copy && l.previewCheck?.layout,
      );
      toast.info(
        hasAnyVerified
          ? "I lead con anteprima verificata non hanno ancora un'email pubblica salvata."
          : "Prima premi «Correggi le anteprime» per verificare testi e impaginazione.",
      );
      return;
    }
    void guard(() => discordStep(batch), "Invio bozze su Discord non riuscito.");
  };

  const busy = !!run;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        disabled={!user || busy || disabled || !province.trim()}
        onClick={() => void runAll()}
        title="Fa tutto da solo: trova fino a 20 nuovi lead senza sito, cerca le email, controlla le anteprime e manda le bozze su Discord. Nessuna email parte senza il tuo ok."
      >
        {run?.task === "find" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        Trova leads
      </Button>
      <Button
        size="sm"
        variant="secondary"
        disabled={!user || busy || disabled || pendingPreviews.length === 0}
        onClick={() => void fixPreviews()}
        title="Genera/corregge i testi e verifica l'anteprima su telefono e desktop (max 20 lead)."
      >
        {run?.task === "previews" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
        Correggi le anteprime
        {pendingPreviews.length > 0 && (
          <span className="ml-1 rounded-full bg-background/80 px-1.5 text-xs text-foreground">
            {pendingPreviews.length}
          </span>
        )}
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!user || busy || disabled || readyForDiscord.length === 0}
        onClick={() => void sendToDiscord()}
        title="Scrive le email per i lead con email e anteprima verificata e invia le bozze su Discord (nessun invio automatico ai clienti)."
      >
        {run?.task === "discord" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        Scrivi le email e invia su Discord
        {readyForDiscord.length > 0 && (
          <span className="ml-1 rounded-full bg-primary/15 px-1.5 text-xs text-primary">
            {readyForDiscord.length}
          </span>
        )}
      </Button>
      {run && (
        <>
          <span className="text-xs text-muted-foreground">
            {run.phase} · {run.done}/{run.total}
          </span>
          {run.task !== "discord" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                cancelled.current = true;
              }}
            >
              Ferma
            </Button>
          )}
        </>
      )}
    </div>
  );
}
