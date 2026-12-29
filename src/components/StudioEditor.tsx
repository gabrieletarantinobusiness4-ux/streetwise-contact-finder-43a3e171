import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp, Check, Copy, ExternalLink, ImagePlus, LoaderCircle, MessageSquareText, Monitor, Plus, Smartphone, SlidersHorizontal, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ExportZipButton } from "@/components/ExportZipButton";
import { VercelPublishButton } from "@/components/VercelPublishButton";
import { StudioChat } from "@/components/StudioChat";
import { crm, flushCrmLead, previewLink, type CrmLead } from "@/lib/crm-store";
import { aiContentFingerprint, aiContentSchema, type AiContent } from "@/lib/ai-content";
import { fileToPreviewPhoto, isPreviewPhoto, parseCustomization, PREVIEW_DESIGN_IDS, type PreviewCustomization, type PreviewDesignId } from "@/lib/preview-custom";
import { applyStudioCustomization, type StudioEdit } from "@/lib/studio-chat";
import { encodePreview, previewFromLead, THEME_COPY, themeFor, type PreviewData } from "@/lib/site-preview";
import { EXTRA, PreviewPage, STORY } from "@/routes/anteprima";
import { enhanceLeadPhotos } from "@/lib/photo-enhance.functions";
import { reviewPreviewCopy } from "@/lib/preview-review.functions";

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function initialContent(data: PreviewData): AiContent {
  if (data.ai) return clone(data.ai);
  const theme = themeFor(data.c);
  const extra = EXTRA[theme];
  return {
    headline: THEME_COPY[theme].tagline,
    subheadline: data.s ?? extra.story.slice(0, 180),
    tagline: THEME_COPY[theme].tagline,
    story: extra.story,
    services: [...THEME_COPY[theme].services],
    menuTitle: extra.menuTitle,
    menu: Object.entries(extra.menu).map(([title, items]) => ({ title, items: clone(items) })),
    timeline: STORY[theme].map(([title, text]) => ({ title, text: text.replace("{city}", data.t || "città") })),
    faq: extra.faq.map(([q, a]) => ({ q, a })),
  };
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <div className="grid gap-1.5"><Label>{label}</Label>{children}{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>;
}

const DESIGN_LABELS: Record<PreviewDesignId, string> = {
  immersive: "Immersione",
  split: "Diviso",
  editorial: "Editoriale",
  product: "Prodotto chiaro",
  productDark: "Prodotto grigio",
  poster: "Poster tecnico",
};

export function StudioEditor({ lead }: { lead: CrmLead }) {
  const original = useMemo(() => previewFromLead(lead), [lead.id]);
  const [ai, setAi] = useState<AiContent>(() => initialContent(original));
  const [custom, setCustom] = useState<PreviewCustomization>(() => parseCustomization(lead.customPreview) ?? {});
  const [device, setDevice] = useState<"desktop" | "mobile">("mobile");
  const [panel, setPanel] = useState<"chat" | "fields" | "preview">("chat");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "invalid">("saved");
  const [chatUndo, setChatUndo] = useState<{ ai: AiContent; custom: PreviewCustomization } | null>(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const lastValidAi = useRef(aiContentSchema.safeParse(ai).success ? ai : initialContent(original));
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  const saving = () => {
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => setSaveState("saved"), 900);
  };
  const commit = (nextAi: AiContent, nextCustom: PreviewCustomization) => {
    setAi(nextAi);
    lastValidAi.current = nextAi;
    setCustom(nextCustom);
    crm.update(lead.id, { aiContent: nextAi, customPreview: nextCustom });
    saving();
  };
  const updateAi = (next: AiContent) => {
    setChatUndo(null);
    setAi(next);
    if (!aiContentSchema.safeParse(next).success) { setSaveState("invalid"); return; }
    lastValidAi.current = next;
    crm.update(lead.id, { aiContent: next });
    saving();
  };
  const updateCustom = (next: PreviewCustomization) => {
    setChatUndo(null);
    setCustom(next);
    crm.update(lead.id, { customPreview: next });
    saving();
  };
  const applyChatEdit = (edit: StudioEdit, attachments: string[]) => {
    setChatUndo({ ai, custom });
    commit(edit.content, applyStudioCustomization(custom, edit, attachments, lead.place?.photos ?? []));
  };
  const undoChatEdit = () => {
    if (!chatUndo) return;
    commit(chatUndo.ai, chatUndo.custom);
    setChatUndo(null);
    toast.success("Ultima modifica della chat annullata");
  };
  const reviewFn = useServerFn(reviewPreviewCopy);
  const review = useMutation({
    mutationFn: async () => {
      await flushCrmLead(lead.id);
      return reviewFn({ data: { leadId: lead.id, content: ai } });
    },
    onSuccess: (result) => {
      if (result.error || !result.content || !result.summary) {
        toast.error(result.error ?? "Controllo non riuscito: nessuna modifica applicata.");
        return;
      }
      setChatUndo({ ai, custom });
      commit(result.content, custom);
      crm.update(lead.id, {
        previewCheck: {
          copy: true,
          layout: lead.previewCheck?.layout ?? false,
          checkedAt: new Date().toISOString(),
          copyFingerprint: aiContentFingerprint(result.content),
          ...(lead.previewCheck?.reason ? { reason: lead.previewCheck.reason } : {}),
        },
      });
      toast.success(result.summary);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Controllo non riuscito: nessuna modifica applicata.");
    },
  });
  const enhancePhotosFn = useServerFn(enhanceLeadPhotos);
  const enhancePhotos = useMutation({
    mutationFn: async (photos: string[]) => {
      await flushCrmLead(lead.id);
      return enhancePhotosFn({
        data: {
          leadId: lead.id,
          photos: photos.slice(0, 6),
          business: {
            name: lead.name,
            category: lead.category,
            city: (lead.city || "").split(",")[0] || lead.city,
          },
        },
      });
    },
    onSuccess: (result) => {
      if (result.error && result.enhanced === 0) {
        toast.error(result.error);
        return;
      }
      setChatUndo({ ai, custom });
      const nextCustom = { ...custom, photos: result.photos };
      setCustom(nextCustom);
      crm.update(lead.id, { customPreview: nextCustom, aiPhotosEnhanced: true });
      saving();
      toast.success(`${result.enhanced} foto migliorate con l’AI`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Miglioramento foto non riuscito.");
    },
  });
  const patchCustom = (patch: Partial<PreviewCustomization>) => updateCustom({ ...custom, ...patch });
  const patchAi = (patch: Partial<AiContent>) => updateAi({ ...ai, ...patch });
  const optionalText = (key: "headline" | "subheadline", value: string) => {
    const next = { ...ai };
    if (value) next[key] = value;
    else delete next[key];
    updateAi(next);
  };

  const previewLead = { ...lead, aiContent: lastValidAi.current, customPreview: custom };
  const previewData = previewFromLead(previewLead);
  const encoded = encodePreview(previewData);
  const publicUrl = previewLink(previewLead);
  const effectivePhotos = custom.photos ?? lead.place?.photos ?? [];

  const setPhotos = (photos: string[]) => patchCustom({ photos });
  const addPhotoUrl = () => {
    const value = photoUrl.trim();
    if (!isPreviewPhoto(value)) { toast.error("Usa un indirizzo foto HTTPS valido."); return; }
    if (effectivePhotos.length >= 6) { toast.error("Puoi usare al massimo 6 foto."); return; }
    setPhotos([...effectivePhotos, value]);
    setPhotoUrl("");
  };
  const uploadPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setPhotoBusy(true);
    try {
      const next = [...effectivePhotos];
      for (const file of Array.from(files).slice(0, 6 - next.length)) next.push(await fileToPreviewPhoto(file));
      setPhotos(next);
      toast.success("Foto aggiunte all’anteprima");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Foto non caricata");
    } finally {
      setPhotoBusy(false);
    }
  };
  const movePhoto = (index: number, direction: -1 | 1) => {
    const next = [...effectivePhotos];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setPhotos(next);
  };

  return (
    <div className="mx-auto grid max-w-[1800px] gap-0 lg:grid-cols-[minmax(340px,460px)_minmax(0,1fr)]">
      <div className="sticky top-14 z-30 col-span-full grid grid-cols-3 gap-2 border-b bg-background/95 p-2 backdrop-blur lg:hidden">
        <Button className="min-h-11 px-2" variant={panel === "chat" ? "default" : "outline"} onClick={() => setPanel("chat")}><MessageSquareText />Chat</Button>
        <Button className="min-h-11 px-2" variant={panel === "fields" ? "default" : "outline"} onClick={() => setPanel("fields")}><SlidersHorizontal />Campi</Button>
        <Button className="min-h-11 px-2" variant={panel === "preview" ? "default" : "outline"} onClick={() => setPanel("preview")}><Smartphone />Anteprima</Button>
      </div>
      <aside className={`${panel === "preview" ? "hidden" : "block"} border-r bg-background lg:block lg:h-[calc(100vh-11rem)] lg:overflow-y-auto`}>
        <div className="sticky top-0 z-10 border-b bg-background/95 p-4 backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0"><h2 className="truncate font-display text-lg font-bold">{lead.name}</h2><p className="truncate text-xs text-muted-foreground">{lead.category} · {lead.city}</p></div>
            <span className={`flex shrink-0 items-center gap-1.5 text-xs font-medium ${saveState === "invalid" ? "text-warning" : "text-success"}`}>
              {saveState === "saving" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              {saveState === "saving" ? "Salvataggio…" : saveState === "invalid" ? "Completa il campo" : "Salvato"}
            </span>
          </div>
          <div className={`mt-3 flex-wrap gap-2 ${panel === "chat" ? "hidden lg:flex" : "flex"}`}>
            <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(publicUrl); toast.success("Link breve copiato"); }}><Copy />Copia link</Button>
            <Button asChild size="sm" variant="outline"><a href={publicUrl} target="_blank" rel="noreferrer"><ExternalLink />Apri pubblico</a></Button>
            <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => review.mutate()}>
              {review.isPending ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
              {review.isPending ? "Controllo testi…" : "Controlla e correggi testi"}
            </Button>
            <ExportZipButton name={lead.name} encoded={encoded} className="h-9" />
            <VercelPublishButton lead={previewLead} className="w-full" />
          </div>
          <p className={`mt-2 text-xs text-muted-foreground ${panel === "chat" ? "hidden lg:block" : ""}`}>Il link breve e lo ZIP usano queste modifiche. Testi e prezzi restano bozze da confermare con l’attività.</p>
          <p className={`mt-1 text-xs text-muted-foreground ${panel === "chat" ? "hidden lg:block" : ""}`}>Il controllo corregge solo i testi usando i dati del lead; design, immagini e contatti non cambiano. Puoi annullare la modifica.</p>
        </div>

        <div className={panel === "chat" ? "block" : "hidden lg:block"}>
          <StudioChat lead={lead} content={ai} custom={custom} onApply={applyChatEdit} canUndo={!!chatUndo} onUndo={undoChatEdit} />
        </div>

        <Accordion type="multiple" defaultValue={["hero", "style"]} className={`${panel === "fields" ? "block" : "hidden"} px-4 pb-8 lg:block`}>
          <AccordionItem value="hero">
            <AccordionTrigger>Hero & messaggio</AccordionTrigger>
            <AccordionContent className="grid gap-4">
              <Field label="Titolo principale"><Input aria-label="Titolo principale" maxLength={80} value={ai.headline ?? ""} onChange={(event) => optionalText("headline", event.target.value)} /></Field>
              <Field label="Sottotitolo"><Textarea aria-label="Sottotitolo" rows={3} maxLength={220} value={ai.subheadline ?? ""} onChange={(event) => optionalText("subheadline", event.target.value)} /></Field>
              <Field label="Frase breve"><Textarea aria-label="Frase breve" rows={2} maxLength={200} value={ai.tagline} onChange={(event) => patchAi({ tagline: event.target.value })} /></Field>
              <Field label="Testo del pulsante"><Input aria-label="Testo del pulsante" maxLength={60} value={custom.cta ?? ""} placeholder={THEME_COPY[themeFor(lead.category)].cta} onChange={(event) => patchCustom({ cta: event.target.value })} /></Field>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="photos">
            <AccordionTrigger>Foto & media</AccordionTrigger>
            <AccordionContent className="grid gap-4">
              <p className="text-xs text-muted-foreground">La prima foto diventa la hero. {custom.photos === undefined ? "Ora usi le foto reali del lead, quando disponibili." : custom.photos.length === 0 ? "Ora usi le foto di settore." : "Ora usi una galleria personalizzata."}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => { crm.update(lead.id, { aiPhotosEnhanced: false }); patchCustom({ photos: undefined }); }}>Foto del lead</Button>
                <Button size="sm" variant="outline" onClick={() => setPhotos([])}>Foto di settore</Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={enhancePhotos.isPending || photoBusy || effectivePhotos.length === 0}
                  onClick={() => enhancePhotos.mutate(effectivePhotos)}
                >
                  {enhancePhotos.isPending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {enhancePhotos.isPending ? "Miglioro le foto…" : "Migliora foto con AI"}
                </Button>
              </div>
              <Field label="Aggiungi foto da indirizzo HTTPS">
                <div className="flex gap-2"><Input value={photoUrl} onChange={(event) => setPhotoUrl(event.target.value)} placeholder="https://…/foto.jpg" /><Button type="button" size="icon" variant="outline" aria-label="Aggiungi indirizzo foto" onClick={addPhotoUrl}><Plus /></Button></div>
              </Field>
              <Field label="Oppure carica dal dispositivo" hint="JPEG, PNG o WebP, massimo 8 MB; le foto vengono compresse.">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-sm font-medium hover:bg-muted">
                  {photoBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{photoBusy ? "Preparo le foto…" : "Scegli foto"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={photoBusy || effectivePhotos.length >= 6} onChange={(event) => { void uploadPhotos(event.target.files); event.target.value = ""; }} />
                </label>
              </Field>
              <div className="grid gap-2">
                {effectivePhotos.map((photo, index) => (
                  <div key={`${photo.slice(0, 50)}-${index}`} className="flex items-center gap-2 rounded-xl border p-2">
                    <img src={photo} alt={`Foto ${index + 1}`} className="h-14 w-14 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{index === 0 ? "Hero · " : ""}Foto {index + 1}</span>
                    <Button size="icon" variant="ghost" aria-label={`Sposta foto ${index + 1} prima`} disabled={index === 0} onClick={() => movePhoto(index, -1)}><ArrowUp /></Button>
                    <Button size="icon" variant="ghost" aria-label={`Sposta foto ${index + 1} dopo`} disabled={index === effectivePhotos.length - 1} onClick={() => movePhoto(index, 1)}><ArrowDown /></Button>
                    <Button size="icon" variant="ghost" aria-label={`Rimuovi foto ${index + 1}`} onClick={() => setPhotos(effectivePhotos.filter((_, i) => i !== index))}><Trash2 /></Button>
                  </div>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="services">
            <AccordionTrigger>Servizi & listino</AccordionTrigger>
            <AccordionContent className="grid gap-5">
              <Field label="Tre servizi in evidenza">
                <div className="grid gap-2">{ai.services.map((service, index) => <Input key={index} maxLength={60} value={service} aria-label={`Servizio ${index + 1}`} onChange={(event) => patchAi({ services: ai.services.map((item, i) => i === index ? event.target.value : item) })} />)}</div>
              </Field>
              <Field label="Nome del listino"><Input maxLength={60} value={ai.menuTitle} onChange={(event) => patchAi({ menuTitle: event.target.value })} /></Field>
              {ai.menu.map((section, sectionIndex) => (
                <div key={sectionIndex} className="grid gap-3 rounded-xl border p-3">
                  <div className="flex items-center gap-2">
                    <Input maxLength={60} value={section.title} aria-label={`Sezione listino ${sectionIndex + 1}`} onChange={(event) => patchAi({ menu: ai.menu.map((item, i) => i === sectionIndex ? { ...item, title: event.target.value } : item) })} />
                    <Button size="icon" variant="ghost" aria-label={`Rimuovi sezione ${section.title}`} disabled={ai.menu.length <= 2} onClick={() => patchAi({ menu: ai.menu.filter((_, i) => i !== sectionIndex) })}><Trash2 /></Button>
                  </div>
                  {section.items.map((item, itemIndex) => (
                    <div key={itemIndex} className="grid gap-2 rounded-lg bg-muted/50 p-3">
                      <div className="flex gap-2"><Input maxLength={100} value={item.name} aria-label="Nome voce" onChange={(event) => patchAi({ menu: ai.menu.map((s, i) => i === sectionIndex ? { ...s, items: s.items.map((v, j) => j === itemIndex ? { ...v, name: event.target.value } : v) } : s) })} /><Button size="icon" variant="ghost" aria-label={`Rimuovi ${item.name}`} disabled={section.items.length <= 1} onClick={() => patchAi({ menu: ai.menu.map((s, i) => i === sectionIndex ? { ...s, items: s.items.filter((_, j) => j !== itemIndex) } : s) })}><Trash2 /></Button></div>
                      <Textarea rows={2} maxLength={240} value={item.desc} aria-label="Descrizione voce" onChange={(event) => patchAi({ menu: ai.menu.map((s, i) => i === sectionIndex ? { ...s, items: s.items.map((v, j) => j === itemIndex ? { ...v, desc: event.target.value } : v) } : s) })} />
                      <Input maxLength={40} value={item.price} aria-label="Prezzo" onChange={(event) => patchAi({ menu: ai.menu.map((s, i) => i === sectionIndex ? { ...s, items: s.items.map((v, j) => j === itemIndex ? { ...v, price: event.target.value } : v) } : s) })} />
                    </div>
                  ))}
                  <Button size="sm" variant="outline" disabled={section.items.length >= 5} onClick={() => patchAi({ menu: ai.menu.map((s, i) => i === sectionIndex ? { ...s, items: [...s.items, { name: "Nuova voce", desc: "Descrizione da confermare", price: "Da definire" }] } : s) })}><Plus />Aggiungi voce</Button>
                </div>
              ))}
              <Button size="sm" variant="outline" disabled={ai.menu.length >= 4} onClick={() => patchAi({ menu: [...ai.menu, { title: "Nuova sezione", items: [{ name: "Nuova voce", desc: "Descrizione da confermare", price: "Da definire" }] }] })}><Plus />Aggiungi sezione</Button>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="story">
            <AccordionTrigger>Storia & chi siamo</AccordionTrigger>
            <AccordionContent className="grid gap-4">
              <Field label="Presentazione"><Textarea rows={6} maxLength={1000} value={ai.story} onChange={(event) => patchAi({ story: event.target.value })} /></Field>
              {ai.timeline.map((step, index) => <div key={index} className="grid gap-2 rounded-xl border p-3"><Field label={`Capitolo ${index + 1}`}><Input maxLength={50} value={step.title} onChange={(event) => patchAi({ timeline: ai.timeline.map((item, i) => i === index ? { ...item, title: event.target.value } : item) })} /></Field><Textarea rows={3} maxLength={220} value={step.text} aria-label={`Testo capitolo ${index + 1}`} onChange={(event) => patchAi({ timeline: ai.timeline.map((item, i) => i === index ? { ...item, text: event.target.value } : item) })} /></div>)}
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="style">
            <AccordionTrigger>Stile & colori</AccordionTrigger>
            <AccordionContent className="grid gap-4">
              <div className="grid grid-cols-2 gap-2">
                <Button variant={!custom.design ? "default" : "outline"} onClick={() => patchCustom({ design: undefined })}>Automatico</Button>
                {PREVIEW_DESIGN_IDS.map((design) => <Button key={design} variant={custom.design === design ? "default" : "outline"} onClick={() => patchCustom({ design })}>{DESIGN_LABELS[design]}</Button>)}
              </div>
              <Field label="Colore d’accento" hint="Ripristina il colore automatico rimuovendo la scelta.">
                <div className="flex gap-2"><Input aria-label="Colore d’accento" type="color" className="h-10 w-16 p-1" value={custom.accent ?? "#e85d3d"} onChange={(event) => patchCustom({ accent: event.target.value })} /><Input aria-label="Valore colore" value={custom.accent ?? ""} placeholder="Automatico" readOnly /><Button variant="outline" onClick={() => patchCustom({ accent: undefined })}>Auto</Button></div>
              </Field>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="contacts">
            <AccordionTrigger>Contatti & prenotazioni</AccordionTrigger>
            <AccordionContent className="grid gap-4">
              <Field label="Telefono mostrato"><Input maxLength={40} value={custom.phone ?? lead.phone ?? ""} onChange={(event) => patchCustom({ phone: event.target.value })} /></Field>
              <Field label="WhatsApp" hint="Dopo una modifica, vuoto significa nascosto; «Usa il telefono» ripristina il numero principale."><Input maxLength={40} value={custom.whatsapp ?? ""} placeholder={lead.phone ?? "Nessun numero"} onChange={(event) => patchCustom({ whatsapp: event.target.value })} /><Button size="sm" variant="outline" onClick={() => patchCustom({ whatsapp: undefined })}>Usa il telefono</Button></Field>
              <Field label="Indirizzo mostrato"><Textarea rows={2} maxLength={240} value={custom.address ?? lead.address} onChange={(event) => patchCustom({ address: event.target.value })} /></Field>
              <Field label="Percorso Cal.com" hint="Esempio: studio-rossi/appuntamento. Vuoto = contatti diretti."><Input maxLength={200} value={custom.calLink ?? ""} placeholder="studio-rossi/appuntamento" onChange={(event) => patchCustom({ calLink: event.target.value.replace(/^https:\/\/cal\.com\//, "") })} /></Field>
              <Field label="ID pubblico Typebot" hint="Vuoto = assistente locale basato sui dati reali."><Input maxLength={100} value={custom.typebotId ?? ""} onChange={(event) => patchCustom({ typebotId: event.target.value })} /></Field>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="faq">
            <AccordionTrigger>FAQ</AccordionTrigger>
            <AccordionContent className="grid gap-4">
              {ai.faq.map((item, index) => <div key={index} className="grid gap-2 rounded-xl border p-3"><div className="flex items-center gap-2"><Input maxLength={120} value={item.q} aria-label={`Domanda ${index + 1}`} onChange={(event) => patchAi({ faq: ai.faq.map((f, i) => i === index ? { ...f, q: event.target.value } : f) })} /><Button size="icon" variant="ghost" aria-label={`Rimuovi domanda ${index + 1}`} disabled={ai.faq.length <= 3} onClick={() => patchAi({ faq: ai.faq.filter((_, i) => i !== index) })}><Trash2 /></Button></div><Textarea rows={3} maxLength={300} value={item.a} aria-label={`Risposta ${index + 1}`} onChange={(event) => patchAi({ faq: ai.faq.map((f, i) => i === index ? { ...f, a: event.target.value } : f) })} /></div>)}
              <Button size="sm" variant="outline" disabled={ai.faq.length >= 4} onClick={() => patchAi({ faq: [...ai.faq, { q: "Nuova domanda", a: "Risposta da confermare con l’attività." }] })}><Plus />Aggiungi domanda</Button>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </aside>

      <section className={`${panel === "preview" ? "block" : "hidden"} min-w-0 bg-muted/50 p-2 md:p-5 lg:block`}>
        <div className="mb-2 flex items-center justify-between gap-2 px-1 md:mb-3">
            <div><p className="text-sm font-semibold">Anteprima live</p><p className="hidden text-xs text-muted-foreground sm:block">Scorri e apri le sezioni senza lasciare lo Studio.</p></div>
          <div className="flex rounded-lg border bg-card p-1">
            <Button size="sm" className="min-h-9" variant={device === "desktop" ? "default" : "ghost"} onClick={() => setDevice("desktop")}><Monitor /><span className="hidden sm:inline">Desktop</span></Button>
            <Button size="sm" className="min-h-9" variant={device === "mobile" ? "default" : "ghost"} onClick={() => setDevice("mobile")}><Smartphone /><span className="hidden sm:inline">Mobile</span></Button>
          </div>
        </div>
        <div className={`relative mx-auto h-[calc(100dvh-14rem)] min-h-[420px] overflow-y-auto overscroll-contain border bg-background shadow-card transition-[max-width] duration-300 lg:h-[calc(100vh-15rem)] ${device === "mobile" ? "max-w-[390px] rounded-[1.5rem]" : "max-w-full rounded-xl"}`}>
          <PreviewPage encoded={encoded} embedded />
        </div>
      </section>
    </div>
  );
}
