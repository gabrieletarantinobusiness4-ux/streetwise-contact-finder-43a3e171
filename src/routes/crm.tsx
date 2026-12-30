import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PreviewViewsBadge } from "@/components/PreviewViewsBadge";
import { recentPreviewFirst, type PreviewViewStats } from "@/lib/preview-views";
import { AlertTriangle, Bell, CheckCircle2, Download, Globe, Copy, ExternalLink, Pencil, MessageCircle, Phone, Trash2, Send, RefreshCw, LayoutTemplate } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { crm, flushCrmLead, previewLink, exportCsv, STAGES, useCrm, type CrmLead, type Stage } from "@/lib/crm-store";
import { bestWhatsappPhone, mapsUrl, needsOsmDetailsRefresh, whatsappFollowUpUrl, whatsappSafe, whatsappUrl, type Lead } from "@/lib/leads-data";
import { WhatsappSafeBadge } from "@/components/WhatsappSafeBadge";
import { MockupButton } from "@/components/MockupButton";
import { InstagramDmButton } from "@/components/InstagramDmButton";
import { ClaudeCoach } from "@/components/ClaudeCoach";
import { Switch } from "@/components/ui/switch";
import { encodePreview, previewFromLead } from '@/lib/site-preview';
import { ContactDiscovery } from '@/components/ContactDiscovery';
import { useSearchAuth } from '@/components/AuthProvider';
import { sendOutreachEmail } from '@/lib/email.functions';
import { EMAIL_DAILY_LIMIT, emailDraft, emailVariantIndex, nextEmailVariant } from '@/lib/email-message';
import { emailsSentToday, recordEmailsSent, remainingEmailsToday } from '@/lib/email-quota';
import { outreachPayload } from '@/lib/outreach-payload';
import { fetchPlaceDetails } from '@/lib/place-details.functions';
import { generateSiteContent } from '@/lib/ai-content.functions';
import { fetchStockMedia } from '@/lib/stock.functions';
import { findLeadEmailsFree } from '@/lib/free-emails.functions';
import { EMAIL_LOOKUP_DAILY_LIMIT, emailLookupsToday, remainingEmailLookupsToday } from '@/lib/email-scan-quota';
import { discoverLeadEmailAutomatically } from '@/lib/auto-email';
import { ExportZipButton } from '@/components/ExportZipButton';
import { VercelPublishButton } from '@/components/VercelPublishButton';
import { publishedSiteLink } from '@/lib/vercel';
import { AgentQueue } from '@/components/AgentQueue';

export const Route = createFileRoute("/crm")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { title: "CRM Pipeline — LeadHunter" },
      { name: "description", content: "Pipeline Kanban per seguire le trattative con le attività contattate." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:title", content: "CRM Pipeline — LeadHunter" },
      { property: "og:description", content: "Gestisci lead, note, follow-up e valore delle trattative." },
    ],
  }),
  component: CrmPage,
});

const euro = (n: number) => n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

function CrmPage() {
  const leads = useCrm();
  const [openId, setOpenId] = useState<string | null>(null);
  const [mobileOnly, setMobileOnly] = useState(false);
  const [dragOver, setDragOver] = useState<Stage | null>(null);
  const [bulk, setBulk] = useState<{ total: number; done: number } | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const sending = useRef(false);
  const [left, setLeft] = useState(() => remainingEmailsToday());
  const { user } = useSearchAuth();
  const [previewOrder, setPreviewOrder] = useState("saved");
  const leadIds = leads.map(l => l.id).sort();
  const views = useQuery({
    queryKey: ["preview-views", user?.id, leadIds],
    enabled: !!user && leadIds.length > 0,
    refetchInterval: 30_000,
    queryFn: async () => {
      if (!user) return {};
      const result: Record<string, PreviewViewStats> = {};
      for (let offset = 0; offset < leadIds.length; offset += 200) {
        const { data, error } = await supabase.from("preview_links")
          .select("lead_id,views_count,first_viewed_at,last_viewed_at")
          .eq("user_id", user.id).in("lead_id", leadIds.slice(offset, offset + 200))
          .order("id").limit(200);
        if (error) throw error;
        for (const row of data ?? []) result[row.lead_id] = row;
      }
      return result;
    },
  });
  const viewStats = views.data ?? {};
  const orderedLeads = previewOrder === "recent" ? recentPreviewFirst(leads, viewStats) : leads;
  const sendEmail = useServerFn(sendOutreachEmail);
  const findFree = useServerFn(findLeadEmailsFree);
  const [emailScan, setEmailScan] = useState<{ total: number; done: number; found: number } | null>(null);
  const [lookupLeft, setLookupLeft] = useState(EMAIL_LOOKUP_DAILY_LIMIT);
  useEffect(() => setLookupLeft(remainingEmailLookupsToday()), []);
  const stopScan = useRef(false);
  const autoStartedFor = useRef<string | null>(null);

  const findAllEmails = useCallback(async (automatic = false) => {
    if (!user) { if (!automatic) toast.error("Accedi per cercare le email"); return; }
    const day = new Date().toISOString().slice(0, 10);
    const available = remainingEmailLookupsToday();
    const targets = leads.filter((l) =>
      !l.emails?.length && l.emailLookupComplete !== true &&
      (!l.emailLookupCheckedAt || l.emailLookupCheckedAt.slice(0, 10) !== day),
    ).slice(0, available);
    if (!targets.length) {
      if (!automatic) toast.error(available < 1 ? `Limite di ${EMAIL_LOOKUP_DAILY_LIMIT} lead al giorno raggiunto` : "Nessun lead da controllare: le ricerche complete non consumano altre quote");
      return;
    }
    stopScan.current = false;
    let found = 0;
    let retryable = 0;
    const exhausted = new Set<string>();
    setEmailScan({ total: targets.length, done: 0, found: 0 });
    for (const [i, l] of targets.entries()) {
      if (stopScan.current) break;
      const before = l.emails?.length ?? 0;
      const result = await discoverLeadEmailAutomatically(l, findFree);
      if (result.patch?.emails) found += result.patch.emails.length - before;
      if (result.status === 'retry') retryable++;
      result.attempts.filter(a => a.status === 'exhausted').forEach(a => exhausted.add(a.provider));
      setLookupLeft(remainingEmailLookupsToday());
      setEmailScan({ total: targets.length, done: i + 1, found });
      await new Promise((res) => setTimeout(res, 400));
    }
    setEmailScan(null);
    if (found) toast.success(`${found} nuove email pubblicate trovate, con fonte`);
    else if (retryable) toast.warning(`${retryable} lead da riprovare domani${exhausted.size ? ` · esauriti: ${[...exhausted].join(', ')}` : ''}`);
    else if (!automatic) toast.success("Nessuna nuova email pubblicata trovata");
  }, [user, leads, findFree]);

  useEffect(() => {
    if (!user || !leads.length || autoStartedFor.current === user.id) return;
    autoStartedFor.current = user.id;
    void findAllEmails(true);
  }, [user, leads.length, findAllEmails]);
  const open = leads.find((l) => l.id === openId) ?? null;
  const won = leads.filter((l) => l.stage === "won").reduce((s, l) => s + (l.value ?? 0), 0);
  const pipeline = leads.filter((l) => l.stage !== "lost" && l.stage !== "won").reduce((s, l) => s + (l.value ?? 0), 0);
  const emailTargets = leads.filter((l) => !l.emailSentAt && !!l.emails?.[0]);
  const bulkCount = Math.min(emailTargets.length, left);

  const move = (id: string, stage: Stage) => {
    crm.update(id, { stage });
    if (stage === "won") toast.success("Sito venduto! 🎉");
  };

  const sendLead = async (lead: CrmLead, provider: 'brevo' | 'gmail' = 'brevo') => {
    if (sending.current || bulk) return;
    if (!user) { toast.error("Accedi per inviare email"); return; }
    if (!lead.emails?.[0]) { toast.error("Nessuna email disponibile: cerca prima i contatti del lead."); return; }
    if (lead.emailSentAt) { toast.info("L’email è già stata inviata a questo lead."); return; }
    if (remainingEmailsToday() < 1) { toast.error(`Limite di ${EMAIL_DAILY_LIMIT} email raggiunto: riprova domani.`); return; }
    sending.current = true;
    setSendingId(`${provider}:${lead.id}`);
    try {
      await flushCrmLead(lead.id);
      const p = outreachPayload(lead, window.location.origin, previewUrl(lead));
      const data = { leadId: lead.id, to: p.to, subject: p.subject, text: p.text, previewUrl: p.previewUrl, provider };
      await sendEmail({ data });
      recordEmailsSent(1);
      setLeft(remainingEmailsToday());
      crm.update(lead.id, { emailSentAt: new Date().toISOString() });
      toast.success(`Email con bozza del sito inviata a ${data.to}${provider === 'gmail' ? ' da Gmail' : ''}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Invio non riuscito");
    } finally {
      sending.current = false;
      setSendingId(null);
    }
  };

  // Sends one email per lead, in order, stopping at the first failure so a
  // rejected send never turns into a burst of errors.
  const sendBulk = async () => {
    const targets = emailTargets.slice(0, bulkCount);
    if (!targets.length) return;
    if (!window.confirm(`Sto per inviare ${targets.length} email di outreach oggi (limite ${EMAIL_DAILY_LIMIT}). Continuare?`)) return;
    setBulk({ total: targets.length, done: 0 });
    let ok = 0;
    for (const l of targets) {
      const url = previewUrl(l);
      const d = emailDraft(l, url);
      try {
        await sendEmail({ data: { leadId: l.id, to: d.to, subject: d.subject, text: d.text, previewUrl: url } });
        crm.update(l.id, { emailSentAt: new Date().toISOString() });
        recordEmailsSent(1);
        ok++;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Invio interrotto");
        break;
      }
      setLeft(remainingEmailsToday());
      setBulk({ total: targets.length, done: ok });
      await new Promise((r) => setTimeout(r, 350));
    }
    setBulk(null);
    if (ok) toast.success(`${ok} email inviate · oggi ${emailsSentToday()}/${EMAIL_DAILY_LIMIT}`);
  };

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Pipeline di vendita</h1>
          <p className="text-sm text-muted-foreground">
            {leads.length} lead · in trattativa {euro(pipeline)} · venduto <span className="font-semibold text-success">{euro(won)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={previewOrder} onValueChange={setPreviewOrder}>
            <SelectTrigger className="w-60" aria-label="Ordina lead"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="saved">Ordine di salvataggio</SelectItem>
              <SelectItem value="recent">Anteprime viste di recente</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" title="Aggiorna aperture anteprime" aria-label="Aggiorna aperture anteprime" disabled={!user || views.isFetching} onClick={() => void views.refetch()}><RefreshCw className={views.isFetching ? "animate-spin" : ""} /></Button>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <Switch checked={mobileOnly} onCheckedChange={setMobileOnly} />
            Solo Cellulari / WhatsApp sicuro
          </label>
          <span className="text-xs text-muted-foreground">ricerche email {emailLookupsToday()}/{EMAIL_LOOKUP_DAILY_LIMIT} · invii {emailsSentToday()}/{EMAIL_DAILY_LIMIT}</span>
          <Button variant="outline" disabled={!user || !bulkCount || !!bulk || !!sendingId} title={user ? undefined : "Accedi per inviare email"} onClick={sendBulk}>
            <Send className="h-4 w-4" />{bulk ? `Invio ${bulk.done}/${bulk.total}…` : `Invia email (${bulkCount})`}
          </Button>
          {emailScan ? (
            <Button variant="outline" onClick={() => { stopScan.current = true; }}>
              Ferma · {emailScan.done}/{emailScan.total} ({emailScan.found} email)
            </Button>
          ) : (
            <Button variant="outline" disabled={!user || !leads.length || lookupLeft < 1} title={user ? `Fonti gratuite, Tavily, Jina e Firecrawl personale · massimo ${EMAIL_LOOKUP_DAILY_LIMIT} lead al giorno` : "Accedi per cercare le email"} onClick={() => void findAllEmails()}>
              <Send className="h-4 w-4" />Trova email per tutti
            </Button>
          )}
          <Button variant="outline" disabled={!leads.length} onClick={() => { exportCsv(leads); toast.success("CSV scaricato"); }}>
            <Download className="h-4 w-4" />Esporta CSV
          </Button>
        </div>
      </div>

      {user && leads.length > 0 && <AgentQueue userId={user.id} onSent={() => setLeft(remainingEmailsToday())} />}
      {views.isError && <p role="alert" className="mt-3 text-sm text-destructive">Aperture non disponibili: riprova con il pulsante di aggiornamento.</p>}
      {leads.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed p-12 text-center">
          <p className="text-muted-foreground">Nessun lead salvato ancora.</p>
          <Button asChild className="mt-4"><Link to="/">Vai al Lead Finder</Link></Button>
        </div>
      ) : (
        <div className="mt-6 flex snap-x gap-4 overflow-x-auto pb-4">
          {STAGES.map((s) => {
            const col = orderedLeads.filter((l) => l.stage === s.id && (!mobileOnly || !!whatsappSafe(l)));
            return (
              <section
                key={s.id}
                onDragOver={(e) => { e.preventDefault(); setDragOver(s.id); }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => { e.preventDefault(); setDragOver(null); move(e.dataTransfer.getData("id"), s.id); }}
                className={`flex w-[82vw] max-w-xs shrink-0 snap-start flex-col rounded-xl border bg-muted/50 p-3 transition-colors sm:w-72 ${dragOver === s.id ? "border-primary bg-accent" : ""}`}
              >
                <header className="mb-3 flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${s.tone}`} />
                  <h2 className="text-sm font-semibold">{s.label}</h2>
                  <span className="ml-auto text-xs text-muted-foreground">{col.length}</span>
                </header>
                <div className="flex min-h-24 flex-col gap-2">
                  {col.map((l) => (
                    <div
                      key={l.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("id", l.id)}
                      onClick={() => window.open(mapsUrl(l), "_blank", "noopener,noreferrer")}
                      className="cursor-pointer rounded-lg border bg-card p-3 shadow-card transition-shadow hover:shadow-glow"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <a href={mapsUrl(l)} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} className="font-semibold leading-tight hover:underline">{l.name}</a>
                        {l.value ? <span className="shrink-0 rounded-full bg-accent px-2 text-xs font-semibold text-accent-foreground">{euro(l.value)}</span> : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{l.category} · {l.city}</p>
                      <PreviewViewsBadge stats={viewStats[l.id]} />
                      <PreviewCheckBadge lead={l} />
                      {whatsappSafe(l) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <WhatsappSafeBadge lead={l} />
                          <a href={whatsappUrl(l, previewUrl(l))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-whatsapp px-2 py-0.5 text-xs font-semibold text-whatsapp-foreground" aria-label={`WhatsApp a ${l.name}`}><MessageCircle className="h-3 w-3" />WhatsApp</a>
                        </div>
                      )}
                      {l.followUp && (
                        <p className="mt-2 flex items-center gap-1 text-xs text-primary">
                          <Bell className="h-3 w-3" />{new Date(l.followUp).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" })}
                        </p>
                      )}
                      {l.emailSentAt && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-success">
                          <Send className="h-3 w-3" />Email inviata
                        </p>
                      )}
                      <div onClick={(e) => e.stopPropagation()} className="mt-2">
                        <div className="mb-2 flex flex-wrap gap-1">
                          <PreviewButton lead={l} />
                          <Button asChild variant="outline" size="sm"><Link to="/studio" search={{ lead: l.id }}><LayoutTemplate />Modifica anteprima</Link></Button>
                          <MockupButton data={previewFromLead(l)} />
                          <InstagramDmButton lead={l} previewUrl={previewUrl(l)} />
                          <Button variant="ghost" size="sm" aria-label={`Modifica ${l.name}`} onClick={() => setOpenId(l.id)}><Pencil />Modifica</Button>
                          <ExportZipButton name={l.name} encoded={encodePreview(previewFromLead(l))} className="h-auto min-h-8 w-full whitespace-normal py-2" />
                          <VercelPublishButton lead={l} className="w-full" />
                        </div>
                        <Button
                          variant="success"
                          size="sm"
                          className="mb-2 h-auto min-h-8 w-full whitespace-normal py-2"
                          disabled={!user || !l.emails?.[0] || !!l.emailSentAt || !!sendingId || !!bulk || left < 1}
                          title={!user ? "Accedi per inviare email" : !l.emails?.[0] ? "Cerca contatti per trovare l’email" : l.emailSentAt ? "Email già inviata" : left < 1 ? "Limite giornaliero raggiunto" : `Invia a ${l.emails[0]} con la bozza del sito`}
                          onClick={() => sendLead(l, "brevo")}
                        >
                          <Send className={sendingId === `brevo:${l.id}` ? "animate-pulse" : ""} />
                          {sendingId === `brevo:${l.id}` ? "Invio in corso…" : "Manda email con Brevo"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="mb-2 h-auto min-h-8 w-full whitespace-normal py-2"
                          disabled={!user || !l.emails?.[0] || !!l.emailSentAt || !!sendingId || !!bulk || left < 1}
                          title={!user ? "Accedi per inviare email" : !l.emails?.[0] ? "Cerca contatti per trovare l’email" : l.emailSentAt ? "Email già inviata" : left < 1 ? "Limite giornaliero raggiunto" : `Invia a ${l.emails[0]} con la bozza del sito`}
                          onClick={() => sendLead(l, "gmail")}
                        >
                          <Send className={sendingId === `gmail:${l.id}` ? "animate-pulse" : ""} />
                          {sendingId === `gmail:${l.id}` ? "Invio in corso…" : "Manda email con Gmail"}
                        </Button>
                        {!l.emails?.[0] && <p className="mb-2 text-xs text-muted-foreground">Email non disponibile</p>}
                        <Select value={l.stage} onValueChange={(v) => move(l.id, v as Stage)}>
                          <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>{STAGES.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="z-[1100] overflow-y-auto">{open && <LeadDetail lead={open} stats={viewStats[open.id]} onClose={() => setOpenId(null)} />}</SheetContent>
      </Sheet>
    </div>
  );
}

function LeadDetail({ lead, stats, onClose }: { lead: CrmLead; stats: PreviewViewStats | undefined; onClose: () => void }) {
  const whatsappPhone = bestWhatsappPhone(lead);
  return (
    <>
      <SheetHeader>
        <SheetTitle>{lead.name}</SheetTitle>
        <SheetDescription>{lead.category} · {lead.address}</SheetDescription>
      </SheetHeader>
      <div className="mt-4 grid gap-5 px-4 pb-6">
        <PreviewViewsBadge stats={stats} />
        <PreviewCheckBadge lead={lead} />
        <Button asChild variant="outline"><a href={mapsUrl(lead)} target="_blank" rel="noreferrer"><ExternalLink />{lead.source === 'osm' ? 'Scheda OpenStreetMap' : lead.source === 'pg' ? 'Scheda PagineGialle' : lead.source === 'apify' ? 'Scheda Google Maps' : 'Scheda salvata'}</a></Button>
        <div className="grid grid-cols-2 gap-2">
          <InstagramDmButton lead={lead} previewUrl={previewUrl(lead)} full />
          <PreviewButton lead={lead} label="Crea anteprima sito" />
          <Button asChild variant="outline" size="sm" className="col-span-2"><Link to="/studio" search={{ lead: lead.id }}><LayoutTemplate className="h-4 w-4" />Modifica anteprima nello Studio</Link></Button>
          <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(previewUrl(lead)); toast.success("Link anteprima copiato"); }}><Copy className="h-4 w-4" />Copia link</Button>
          <ExportZipButton name={lead.name} encoded={encodePreview(previewFromLead(lead))} className="col-span-2 h-auto whitespace-normal py-2" />
          <VercelPublishButton lead={lead} className="col-span-2" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button asChild variant="outline" size="sm" disabled={!lead.phone}>
            <a href={lead.phone ? `tel:${lead.phone.replace(/\s/g, "")}` : undefined}><Phone className="h-4 w-4" />{lead.phone ?? "No tel."}</a>
          </Button>
          <Button asChild variant="whatsapp" size="sm" disabled={!whatsappPhone}>
            <a href={whatsappPhone ? whatsappUrl(lead, previewUrl(lead)) : undefined} aria-disabled={!whatsappPhone} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" />WhatsApp</a>
          </Button>
        </div>
        <Button asChild variant="outline" size="sm" disabled={!whatsappPhone}>
          <a href={whatsappPhone ? whatsappFollowUpUrl(lead) : undefined} aria-disabled={!whatsappPhone} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" />Messaggio di follow-up</a>
        </Button>
        <EmailPanel lead={lead} />
        <ClaudeCoach lead={lead} previewUrl={previewUrl(lead)} />
        <ContactDiscovery lead={lead} onUpdate={(patch) => crm.update(lead.id, patch)} />
        <div className="grid gap-1.5">
          <Label>Stato</Label>
          <Select value={lead.stage} onValueChange={(v) => crm.update(lead.id, { stage: v as Stage })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent className="z-[1200]">{STAGES.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label>Valore potenziale (€)</Label>
          <Input type="number" min={0} step={100} value={lead.value ?? ""} placeholder="es. 1200" onChange={(e) => crm.update(lead.id, { value: e.target.value ? Number(e.target.value) : undefined })} />
          <div className="flex gap-1.5">
            {[500, 800, 1200, 2000].map((v) => (
              <button key={v} onClick={() => crm.update(lead.id, { value: v })} className="rounded-full border px-2 py-0.5 text-xs hover:bg-muted">{euro(v)}</button>
            ))}
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label>Promemoria follow-up</Label>
          <Input type="datetime-local" value={lead.followUp ?? ""} onChange={(e) => crm.update(lead.id, { followUp: e.target.value || undefined })} />
        </div>
        <div className="grid gap-1.5">
          <Label>Note della chiamata</Label>
          <Textarea rows={6} value={lead.notes} placeholder="Cosa ha detto il titolare…" onChange={(e) => crm.update(lead.id, { notes: e.target.value })} />
        </div>
        <Button variant="ghost" className="text-destructive" onClick={() => { crm.remove(lead.id); onClose(); toast("Lead rimosso"); }}>
          <Trash2 className="h-4 w-4" />Rimuovi dal CRM
        </Button>
      </div>
    </>
  );
}

const previewUrl = (l: Lead) => publishedSiteLink(l, previewLink(l));

function PreviewCheckBadge({ lead }: { lead: CrmLead }) {
  const check = lead.previewCheck;
  if (!check) return null;
  if (check.copy && check.layout) {
    return (
      <p className="mt-1 flex items-center gap-1 text-xs font-medium text-success">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Anteprima verificata (testi e layout ok)
      </p>
    );
  }
  const issue = !check.copy && !check.layout
    ? check.reason ? `testi da rivedere · ${check.reason}` : "testi e layout da rivedere"
    : !check.copy
      ? "testi da rivedere"
      : check.reason ?? "layout da sistemare";
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-warning" onClick={(e) => e.stopPropagation()}>
      <span className="flex items-center gap-1 font-medium">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        Anteprima: {issue}
      </span>
      <Link to="/studio" search={{ lead: lead.id }} className="underline hover:text-foreground">
        Apri Studio
      </Link>
    </div>
  );
}

function EmailPanel({ lead }: { lead: CrmLead }) {
  const sendEmail = useServerFn(sendOutreachEmail);
  const { user } = useSearchAuth();
  const [variant, setVariant] = useState(() => emailVariantIndex(lead));
  const [draft, setDraft] = useState(() => emailDraft(lead, previewUrl(lead)));
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(() => remainingEmailsToday());

  if (!lead.emails?.length) {
    return (
      <div className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
        Nessuna email trovata per questo lead: usa «Trova email per tutti» in alto per cercarla online.
      </div>
    );
  }

  const rewrite = () => {
    const v = nextEmailVariant(lead, variant);
    setVariant(v);
    setDraft(emailDraft(lead, previewUrl(lead), v));
  };

  const send = async () => {
    const to = draft.to.trim();
    if (!to) { toast.error("Inserisci un indirizzo email"); return; }
    if (!user) { toast.error("Accedi per inviare email"); return; }
    if (left < 1) { toast.error(`Hai già inviato ${EMAIL_DAILY_LIMIT} email oggi: riprova domani.`); return; }
    setBusy(true);
    try {
      await sendEmail({ data: { leadId: lead.id, to, subject: draft.subject, text: draft.text, previewUrl: previewUrl(lead) } });
      recordEmailsSent(1);
      setLeft(remainingEmailsToday());
      crm.update(lead.id, { emailSentAt: new Date().toISOString() });
      toast.success(`Email inviata a ${to}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Invio non riuscito");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-2 rounded-xl border bg-muted/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm font-semibold">Email di outreach</Label>
        <span className="text-xs text-muted-foreground">oggi {emailsSentToday()}/{EMAIL_DAILY_LIMIT}</span>
      </div>
      <Input value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} placeholder="email@attività.it" />
      <Input value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
      <Textarea rows={7} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy || !user || left < 1} onClick={send}>
          <Send className="h-4 w-4" />{busy ? "Invio…" : "Invia email"}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={rewrite}>
          <RefreshCw className="h-4 w-4" />Riscrivi
        </Button>
      </div>
      {!user && <p className="text-xs text-warning">Accedi per poter inviare.</p>}
      {left < 1 && <p className="text-xs text-warning">Limite di {EMAIL_DAILY_LIMIT} email al giorno raggiunto: riprova domani.</p>}
      {lead.emailSentAt && (
        <p className="text-xs text-success">Inviata il {new Date(lead.emailSentAt).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" })}</p>
      )}
    </div>
  );
}

/** Opens the site preview; the first time it loads the free OpenStreetMap details and writes tailored texts with AI, then caches both on the lead. */
function PreviewButton({ lead, label = "Anteprima sito" }: { lead: CrmLead; label?: string }) {
  const { user } = useSearchAuth();
  const load = useServerFn(fetchPlaceDetails);
  const write = useServerFn(generateSiteContent);
  const stock = useServerFn(fetchStockMedia);
  const [busy, setBusy] = useState(false);
  const href = user ? previewLink(lead, user.id) : `/anteprima?d=${encodePreview(previewFromLead(lead))}`;
  const needsPlace = needsOsmDetailsRefresh(lead);
  const needsStock = !lead.stock;
  const needsData = !!user && (needsPlace || !lead.aiContent || needsStock);
  const onClick = async (e: React.MouseEvent) => {
    if (busy) { e.preventDefault(); return; }
    // Texts already written: open the short link at once (phones block delayed tabs) and refresh it in background.
    if (!needsData) { if (user) void flushCrmLead(lead.id); return; }
    e.preventDefault();
    const win = window.open("about:blank", "_blank");
    setBusy(true);
    const patch: Partial<Lead> = {};
    const [place, ai, sx] = await Promise.allSettled([
      needsPlace && lead.osmId ? load({ data: { placeId: lead.osmId } }) : Promise.resolve(null),
      lead.aiContent || !user ? Promise.resolve(null) : write({ data: { name: lead.name, category: lead.category, city: (lead.city || "").split(",")[0] || lead.city, ...(lead.address ? { address: lead.address } : {}) } }),
      needsStock ? stock({ data: { category: lead.category } }) : Promise.resolve(null),
    ]);
    if (sx.status === "fulfilled" && sx.value?.media) {
      patch.stock = sx.value.media;
      if (!sx.value.media.video)
        toast.error(
          "Pixabay non ha trovato un video per questa categoria: uso il filmato standard.",
        );
    } else if (sx.status === "fulfilled" && sx.value?.error) toast.error(sx.value.error);
    else if (sx.status === "rejected")
      toast.error("Ricerca foto e video Pixabay non disponibile: uso le immagini standard.");
    if (place.status === "fulfilled" && place.value) patch.place = place.value;
    else if (place.status === "rejected") toast.error("Dettagli OpenStreetMap non disponibili");
    if (ai.status === "fulfilled" && ai.value?.content) patch.aiContent = ai.value.content;
    else if (ai.status === "fulfilled" && ai.value?.error) toast.error(ai.value.error);
    else if (ai.status === "rejected") toast.error("Testi su misura non disponibili ora: uso i testi standard.");
    if (Object.keys(patch).length) { crm.update(lead.id, patch); toast.success("Anteprima personalizzata pronta"); }
    if (user) await flushCrmLead(lead.id);
    const url = user ? previewLink({ ...lead, ...patch }, user.id) : `/anteprima?d=${encodePreview(previewFromLead({ ...lead, ...patch }))}`;
    if (win) win.location.href = url; else window.location.href = url;
    setBusy(false);
  };
  return (
    <Button asChild size="sm">
      <a href={href} target="_blank" rel="noreferrer" onClick={onClick}>
        <Globe className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />{busy ? "Scrivo i testi…" : label}
      </a>
    </Button>
  );
}
