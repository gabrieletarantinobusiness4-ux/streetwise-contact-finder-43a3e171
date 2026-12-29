import { createFileRoute } from "@tanstack/react-router";
import { PreviewPage } from "./anteprima";
import { encodePreview, type PreviewData } from "@/lib/site-preview";
import type { PreviewDesignId } from "@/lib/site-engine";
import food from "@/assets/preview-food.jpg";
import food2 from "@/assets/preview-food-2.jpg";
import food3 from "@/assets/preview-food-3.jpg";
import craft from "@/assets/preview-craft.jpg";
import craft2 from "@/assets/preview-craft-2.jpg";
import craft3 from "@/assets/preview-craft-3.jpg";
import beauty from "@/assets/preview-beauty.jpg";
import beauty2 from "@/assets/preview-beauty-2.jpg";
import health from "@/assets/preview-health.jpg";
import health2 from "@/assets/preview-health-2.jpg";

const HOURS = ["lunedì: 12:00–15:00, 19:00–23:00", "martedì: 12:00–15:00, 19:00–23:00", "mercoledì: 12:00–15:00", "giovedì: 12:00–15:00, 19:00–23:00", "venerdì: 12:00–15:00, 19:00–23:30", "sabato: 19:00–23:30", "domenica: Chiuso"];

const SAMPLES: Record<string, PreviewData> = {
  food: { n: "Trattoria da Nonna Rosa", c: "Ristoranti & Pizzerie", a: "Via Roma 12, Palermo", t: "Palermo, PA", p: "+39 091 123 4567", r: 4.8, v: 214, lat: 38.1157, lng: 13.3615, ph: [food, food2, food3], h: HOURS, s: "Cucina siciliana di famiglia, pesce fresco e pizza a lievitazione naturale nel cuore di Palermo." },
  craft: { n: "Idraulica Rossi", c: "Idraulici", a: "Via Garibaldi 44, Palermo", t: "Palermo, PA", p: "+39 091 555 8899", r: 4.9, v: 87, lat: 38.1157, lng: 13.3615, ph: [craft, craft2, craft3], h: HOURS },
  beauty: { n: "Atelier Bellezza", c: "Parrucchieri e Centri Estetici", a: "Via Libertà 78, Palermo", t: "Palermo, PA", p: "+39 091 777 1122", r: 4.7, v: 56, lat: 38.1157, lng: 13.3615, ph: [beauty, beauty2], h: HOURS },
  health: { n: "Studio Medico Salute", c: "Medici e Studi Medici", a: "Via Notarbartolo 10, Palermo", t: "Palermo, PA", p: "+39 091 888 3344", r: 4.6, v: 41, lat: 38.1157, lng: 13.3615, ph: [health, health2], h: HOURS },
};

const LONG: PreviewData = { ...SAMPLES["food"]!, n: "Trattoria Pizzeria Antica Osteria del Borgo", c: "Ristoranti & Pizzerie", s: "Cucina tradizionale siciliana con ingredienti freschi del mercato, pasta fatta a mano ogni mattina e una cantina di etichette locali nel cuore del centro storico di Palermo." };

const AI = {
  tagline: "Cucina palermitana di stagione, nel cuore della città.",
  headline: "La cucina di casa, ogni giorno",
  subheadline: "Piatti di stagione e pasta fatta a mano, a due passi dal centro.",
  story: "Dal 1987 portiamo in tavola la cucina palermitana di famiglia: materie prime del mercato, pasta tirata a mano e una cantina di etichette locali. Ogni piatto nasce al momento.",
  services: ["Piatti della tradizione", "Menu del giorno", "Cene per gruppi"],
  menuTitle: "Il nostro menu",
  menu: [
    { title: "Specialità", items: [
      { name: "Anelletti al forno", desc: "Ragù di carne, piselli e caciocavallo", price: "12€" },
      { name: "Sarde a beccafico", desc: "Uvetta, pinoli e alloro", price: "11€" },
      { name: "Pasta con le sarde", desc: "Finocchietto selvatico e briciole", price: "12€" },
    ] },
    { title: "Antipasti", items: [
      { name: "Caponata", desc: "Agrodolce di casa, servita tiepida", price: "7€" },
      { name: "Panelle e crocchè", desc: "Fritti al momento in cono di carta", price: "6€" },
    ] },
    { title: "Dolci", items: [
      { name: "Cassata siciliana", desc: "Ricotta di pecora e pasta reale", price: "6€" },
      { name: "Cannolo", desc: "Scorza croccante riempita al momento", price: "4€" },
    ] },
  ],
  timeline: [
    { title: "Le origini", text: "Nonna Rosa apre una trattoria di quartiere nel 1987, con sei tavoli e il forno sempre acceso." },
    { title: "La cucina oggi", text: "Lo chef Luca rinnova il menu ogni stagione, scegliendo solo prodotti freschi dal mercato." },
    { title: "La sala", text: "Trenta coperti raccolti, luci calde e un servizio che ti fa sentire a casa." },
  ],
  steps: [
    { title: "Scegli il piatto", text: "Consulta il menu o chiedici il suggerimento del giorno." },
    { title: "Prenota in un minuto", text: "Scrivici su WhatsApp con giorno, ora e numero di persone." },
    { title: "Siediti e gusta", text: "Ti aspettiamo al tavolo: pensiamo noi a tutto il resto." },
  ],
  faq: [
    { q: "Serve prenotare?", a: "Consigliamo di prenotare nel weekend: ti confermiamo subito su WhatsApp." },
    { q: "Avete piatti senza glutine?", a: "Sì, segnalacelo in fase di prenotazione e prepariamo alternative adatte." },
    { q: "Posso portare il cane?", a: "Certo, in sala è il benvenuto: chiedici un tavolo vicino all'ingresso." },
    { q: "Fate menù per gruppi?", a: "Sì, da 8 persone prepariamo un menù fisso su misura, da concordare insieme." },
  ],
};

function DevPreview() {
  const search = Route.useSearch();
  const variant = search.long ? "food" : (search.v ?? "food");
  const base = search.long ? LONG : (SAMPLES[variant] ?? SAMPLES["food"]!);
  const useAi = search.ai && variant === "food";
  const data: PreviewData = { ...base, ...(useAi ? { ai: AI } : {}), ...(search.design ? { custom: { design: search.design as PreviewDesignId } } : {}) };
  const encoded = encodePreview(data);
  if (search.embedded) {
    return (
      <div className="min-h-screen bg-muted/50 p-3">
        <div className="relative mx-auto h-[720px] max-w-[390px] overflow-y-auto overscroll-contain scroll-pt-20 rounded-[1.5rem] border bg-background shadow-card">
          <PreviewPage encoded={encoded} embedded />
        </div>
      </div>
    );
  }
  return <PreviewPage encoded={encoded} pg={search.pg} />;
}

export const Route = createFileRoute("/anteprima-dev")({
  validateSearch: (s: Record<string, unknown>) => ({
    v: typeof s["v"] === "string" ? s["v"] : undefined,
    design: typeof s["design"] === "string" ? s["design"] : undefined,
    pg: s["pg"] === "storia" || s["pg"] === "menu" ? (s["pg"] as "storia" | "menu") : undefined,
    long: s["long"] === true || s["long"] === 1 || s["long"] === "1" ? true : undefined,
    ai: s["ai"] === true || s["ai"] === 1 || s["ai"] === "1" ? true : undefined,
    embedded: s["embedded"] === true || s["embedded"] === 1 || s["embedded"] === "1" ? true : undefined,
  }),
  component: DevPreview,
});
