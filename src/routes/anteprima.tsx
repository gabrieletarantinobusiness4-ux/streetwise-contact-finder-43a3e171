import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react";
import { MapPin, Phone, Star, Clock, MessageCircle, Navigation, Check, Quote, ChevronDown, ChevronLeft, ChevronRight, Award, Heart, Sparkles, Instagram, Facebook, CalendarDays, Bot, X, Send, Menu, Users, Wrench, Hammer, Cog, Ruler, Drill, Settings, UtensilsCrossed, Pizza, ChefHat, Wine, Coffee, Soup, Scissors, Flower2, Brush, Droplet, Stethoscope, HeartPulse, Pill, Activity, Syringe, ShieldPlus, Plus, Minus, ArrowLeft, ArrowRight, Trash2, type LucideIcon } from "lucide-react";
import { MotionConfig, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import useEmblaCarousel from "embla-carousel-react";
import { Button } from "@/components/ui/button";
import { PreviewActivation } from "@/components/PreviewActivation";
import { useSearchAuth } from "@/components/AuthProvider";
import { ENGINE, previewDesign, calUrl, typebotUrl, socialProof, assistantReply, openStatus, strengths } from "@/lib/site-engine";
import { planFor, sectionsFor, sectorFor, type InfoBlock, type SectionId } from "@/lib/sectors";
import { displayPreview, dedicatedFilm, estimateLocalDemand, isPreviewSubpage, themeFor, type PreviewSubpage, type PreviewTheme } from "@/lib/site-preview";
import food from "@/assets/preview-food.jpg";
import beauty from "@/assets/preview-beauty.jpg";
import health from "@/assets/preview-health.jpg";
import craft from "@/assets/preview-craft.jpg";
import food2 from "@/assets/preview-food-2.jpg";
import beauty2 from "@/assets/preview-beauty-2.jpg";
import health2 from "@/assets/preview-health-2.jpg";
import craft2 from "@/assets/preview-craft-2.jpg";
import craft3 from "@/assets/preview-craft-3.jpg";
import food3 from "@/assets/preview-food-3.jpg";

import foodVideo from "@/assets/preview-food.mp4.asset.json";
import beautyVideo from "@/assets/preview-beauty.mp4.asset.json";
import healthVideo from "@/assets/preview-health.mp4.asset.json";
import craftVideo from "@/assets/preview-craft.mp4.asset.json";

/** Calm, light mood loops from the MotionSites free backgrounds (motionsites.ai/backgrounds; usable in client sites, URLs checked). */
const MOOD_VIDEOS: Record<PreviewTheme, string> = {
  food: "https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/6b0bd33e-2a03-471d-b61d-3d49f25ca16f.mp4", // Golden Stairwell
  beauty: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260815_034306_b4af8200-cdba-4dc8-b46d-ba7eb9c68c44.mp4", // Mossy Islets
  health: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260815_034306_165449ef-7d2e-4e81-850f-1939c5cb442d.mp4", // Blue Silk
  craft: "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261029_084140_0b1278a9-189f-4d9e-9a36-00f6a21e4788.mp4", // Lone Tree
};
const VIDEOS: Record<PreviewTheme, string> = { food: foodVideo.url, beauty: beautyVideo.url, health: healthVideo.url, craft: craftVideo.url };
const DEDICATED_VIDEOS = {
  restaurant: "/videos/restaurant.mp4",
} as const;
const PreviewScrollContainer = createContext<RefObject<HTMLElement | null> | undefined>(undefined);
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const DAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const SHORT_DAYS = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"];
const SHORT_MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const TIME_SLOTS: Record<PreviewTheme, string[]> = {
  food: ["12:30", "13:30", "19:30", "20:00", "20:30", "21:30"],
  beauty: ["09:00", "10:30", "12:00", "15:00", "17:00", "18:30"],
  health: ["09:00", "10:00", "11:30", "15:00", "16:30", "18:00"],
  craft: ["08:30", "10:00", "12:00", "14:30", "16:30", "18:00"],
};
const QUICK_CHAT = ["Orari", "Dove siete", "Come prenoto", "Quanto costa"];
function usePreviewScroll(options: NonNullable<Parameters<typeof useScroll>[0]> = {}) {
  const container = useContext(PreviewScrollContainer);
  return useScroll({ ...options, ...(container ? { container } : {}) });
}
const STAFF: Record<PreviewTheme, [string, string][]> = {
  food: [["Il titolare", "Sceglie le materie prime e segue ogni piatto."], ["In cucina", "Preparazioni fresche, ogni giorno."], ["In sala", "Ti accoglie e ti consiglia cosa provare."]],
  beauty: [["La titolare", "Cura ogni cliente come fosse l’unica."], ["Il team", "Tecniche aggiornate e prodotti selezionati."], ["Accoglienza", "Appuntamenti puntuali, niente attese."]],
  health: [["Il titolare", "Ascolta, spiega e ti segue nel tempo."], ["Lo staff", "Professionisti aggiornati e attenti."], ["Segreteria", "Ti aiuta con orari e appuntamenti."]],
  craft: [["Il titolare", "Diagnosi chiara e preventivo prima di iniziare."], ["I tecnici", "Attrezzatura moderna e lavoro pulito."], ["Accettazione", "Ti aggiorna su tempi e stato del lavoro."]],
};

/** Muted looping hero video that cannot be paused: no controls, no taps, and it restarts itself whenever the browser stops it. */
function AlwaysOnVideo({ src, poster, lazy = false }: { src: string; poster: string; lazy?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    v.setAttribute("muted", "");
    v.setAttribute("playsinline", "");
    v.setAttribute("webkit-playsinline", "");
    const play = () => { if (!v.error && v.paused) void v.play().catch(() => undefined); };
    play();
    const onVisible = () => { if (!document.hidden) play(); };
    const events = ["pause", "suspend", "stalled", "loadeddata", "canplay"] as const;
    events.forEach((e) => v.addEventListener(e, play));
    document.addEventListener("visibilitychange", onVisible);
    const gestures = ["touchstart", "pointerdown", "scroll", "keydown"] as const;
    gestures.forEach((e) => window.addEventListener(e, play, { passive: true, capture: true }));
    const timer = window.setInterval(play, 1500);
    return () => {
      events.forEach((e) => v.removeEventListener(e, play));
      document.removeEventListener("visibilitychange", onVisible);
      gestures.forEach((e) => window.removeEventListener(e, play, { capture: true }));
      window.clearInterval(timer);
    };
  }, [src]);
  return (
    <video ref={ref} autoPlay muted loop playsInline preload={lazy ? "none" : "auto"} poster={poster} src={src} controls={false}
      disablePictureInPicture disableRemotePlayback controlsList="nodownload nofullscreen noremoteplayback" tabIndex={-1} aria-hidden="true"
      onContextMenu={(e) => e.preventDefault()} className="pv-always-video pointer-events-none h-full w-full select-none object-cover" />
  );
}

const HERO_MARKS: Record<PreviewTheme, LucideIcon> = {
  food: Pizza,
  beauty: Flower2,
  health: HeartPulse,
  craft: Cog,
};

/** Shared cinematic opening: pinned background media plays independently of scrolling. */
function CinematicHero({ name, label, place, video, poster, theme, embedded = false, children }: { name: string; label: string; place: string; video?: string | undefined; poster: string; theme: PreviewTheme; embedded?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const Mark = HERO_MARKS[theme];
  const title = name.trim();
  // The longest word sets the size, so names never break mid-word on narrow phones.
  const longest = Math.max(1, ...title.split(/\s+/).map((w) => w.length));
  const fontSize = `clamp(1.75rem, min(${title.length > 24 ? 10 : 13}cqw, ${(145 / longest).toFixed(1)}cqw), ${title.length > 24 ? "5rem" : "6.75rem"})`;
  const explore = () => ref.current?.nextElementSibling?.scrollIntoView({ behavior: "smooth" });
  return (
    <section ref={ref} data-pv-hero className={`pv-hero-theme-${theme} relative text-preview-hero ${embedded ? "h-[calc(var(--pv-viewport-h,42rem)*1.9)]" : "h-[190svh]"}`}>
      <div className={`sticky top-0 isolate flex flex-col justify-end overflow-hidden bg-preview-shade ${embedded ? "min-h-[var(--pv-viewport-h,42rem)]" : "min-h-[100svh]"}`}>
        <div className="absolute inset-0 -z-10">
          {video ? <AlwaysOnVideo src={video} poster={poster} /> : poster ? <img src={poster} alt="" className="h-full w-full object-cover" /> : null}
        </div>
        <div className="pv-cine-overlay absolute inset-0 -z-10" />
        <div aria-hidden="true" className={`pv-hero-art pv-hero-art-${theme}`}>
          <div className="pv-hero-art-orbit pv-hero-art-orbit-one" />
          <div className="pv-hero-art-orbit pv-hero-art-orbit-two" />
          <div className="pv-hero-art-orb">
            <span className="pv-hero-art-orb-glint" />
            <Mark strokeWidth={1.15} className="pv-hero-art-mark" />
          </div>
          <span className="pv-hero-art-satellite pv-hero-art-satellite-one" />
          <span className="pv-hero-art-satellite pv-hero-art-satellite-two" />
          <span className="pv-hero-art-caption">Concept · {label.split(" · ")[0]}</span>
        </div>
        <div className="pv-media-copy relative z-10 w-full px-5 pt-24 pv-md:px-10 pv-lg:px-14">
          <p className="pv-hero-chip pv-drop mb-6 pv-md:mb-5">{label}</p>
          <h1 style={{ fontSize }} className="pv-drop max-w-5xl text-balance font-display font-medium leading-[0.96] tracking-[-0.045em]">{title}</h1>
          {children}
        </div>
        <div className="mt-8 flex items-center justify-between gap-6 px-5 pb-[calc(9rem+env(safe-area-inset-bottom))] text-[0.68rem] font-medium uppercase tracking-[0.18em] text-preview-hero/80 pv-md:mt-14 pv-md:px-10 pv-md:pb-6 pv-lg:px-14">
          <button type="button" onClick={explore} className="inline-flex min-h-11 items-center gap-3 uppercase tracking-[0.18em] transition-colors hover:text-preview-hero"><span aria-hidden="true" className="h-px w-8 bg-preview-hero/60" />Scorri per esplorare</button>
          <span className="hidden pr-20 pv-md:block">{place}</span>
        </div>
      </div>
    </section>
  );
}

/** Swipeable photo carousel (embla). Tap the centre photo to open the lightbox. */
function StudioCarousel({ slides, onOpen }: { slides: { src: string; title: string }[]; onOpen: (index: number) => void }) {
  const [ref, api] = useEmblaCarousel({ loop: true, align: "center" });
  const [sel, setSel] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;
  useEffect(() => {
    if (!api) return;
    const on = () => setSel(api.selectedScrollSnap());
    on(); api.on("select", on);
    return () => { api.off("select", on); };
  }, [api]);
  useEffect(() => {
    if (!api || !auto || hover || reduceMotion) return;
    const id = window.setInterval(() => { if (!document.hidden) api.scrollNext(); }, 5000);
    return () => window.clearInterval(id);
  }, [api, auto, hover, reduceMotion]);
  return (
    <div className="pv-carousel-stage relative mx-auto mt-10 max-w-5xl pv-md:mt-14" onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <div ref={ref} className="overflow-hidden" onPointerDown={() => setAuto(false)}>
        <div className="flex touch-pan-y">
          {slides.map((s, i) => {
            const d = ((i - sel + slides.length + slides.length / 2) % slides.length) - slides.length / 2;
            return (
              <div key={i} className="min-w-0 shrink-0 grow-0 basis-[84%] px-2 pv-md:basis-[58%]">
                <button type="button" aria-label={d === 0 ? `Ingrandisci foto ${i + 1}` : `Vai alla foto ${i + 1}`} onClick={() => { if (d === 0) onOpen(i); else api?.scrollTo(i); }}
                  className="pv-carousel-slide relative block w-full overflow-hidden rounded-[calc(var(--radius)*1.1)] text-left transition-opacity duration-300 ease-out"
                  style={{ opacity: d === 0 ? 1 : 0.6 }}>
                  <img src={s.src} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-[4/3] w-full object-cover pv-md:aspect-[16/11]" />
                  <div className="absolute inset-0 bg-gradient-to-t from-preview-shade/80 via-preview-shade/15 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5 text-preview-hero pv-md:p-6">
                    <p className="font-display text-lg font-medium tracking-tight pv-md:text-xl">{s.title}</p>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-6 flex items-center justify-center gap-4">
        <button type="button" aria-label="Precedente" onClick={() => { setAuto(false); api?.scrollPrev(); }} className="grid h-11 w-11 place-items-center rounded-full border border-foreground/10 bg-card text-card-foreground shadow-card transition hover:border-primary hover:text-primary"><ChevronLeft className="h-5 w-5" /></button>
        <div className="flex items-center gap-1">{slides.map((_, i) => <button type="button" key={i} aria-label={`Vai alla foto ${i + 1}`} onClick={() => { setAuto(false); api?.scrollTo(i); }} className="grid h-8 w-8 place-items-center"><span className={`block h-1.5 rounded-full bg-primary transition-all duration-300 ${i === sel ? "w-8" : "w-2.5 opacity-30"}`} /></button>)}</div>
        <button type="button" aria-label="Successiva" onClick={() => { setAuto(false); api?.scrollNext(); }} className="grid h-11 w-11 place-items-center rounded-full border border-foreground/10 bg-card text-card-foreground shadow-card transition hover:border-primary hover:text-primary"><ChevronRight className="h-5 w-5" /></button>
      </div>
    </div>
  );
}

const IMAGES: Record<PreviewTheme, string[]> = { food: [food, food2, food3], beauty: [beauty, beauty2], health: [health, health2], craft: [craft, craft2, craft3] };

type Item = { name: string; desc: string; price: string };
export const EXTRA: Record<PreviewTheme, {
  story: string; menuTitle: string; menu: Record<string, Item[]>;
  faq: [string, string][];
}> = {
  food: {
    story: "Piatti preparati sul momento, orari chiari e un menu essenziale. Esempio di presentazione: sostituiamo ogni voce con il vostro listino reale.",
    menuTitle: "Menu",
    menu: {
      Specialità: [
        { name: "Margherita", desc: "Pomodoro, fiordilatte, basilico", price: "7€" },
        { name: "Diavola", desc: "Salame piccante e mozzarella", price: "9€" },
        { name: "Bufala e crudo", desc: "Mozzarella di bufala, crudo, rucola", price: "12€" },
      ],
      Antipasti: [
        { name: "Fritto misto", desc: "Supplì, crocchette e verdure pastellate", price: "8€" },
        { name: "Bruschette", desc: "Pane abbrustolito, pomodoro e origano", price: "5€" },
      ],
      Dolci: [
        { name: "Tiramisù", desc: "Porzione singola fatta in casa", price: "5€" },
        { name: "Cannolo", desc: "Ricotta e granella", price: "4€" },
      ],
    },
    faq: [["Serve prenotare il tavolo?", "Nel weekend conviene chiamare o scrivere su WhatsApp per avere il posto confermato."], ["Fate asporto?", "Chiedici tempi e disponibilità direttamente al telefono o in messaggio."], ["Avete opzioni vegetariane?", "Segnalaci esigenze e intolleranze prima di ordinare: ti indichiamo cosa possiamo preparare."]],
  },
  beauty: {
    story: "Appuntamenti su orario concordato e trattamenti spiegati prima di iniziare. Esempio di presentazione da personalizzare con i vostri servizi reali.",
    menuTitle: "Trattamenti",
    menu: {
      Capelli: [{ name: "Taglio e piega", desc: "Confronto iniziale e asciugatura", price: "da 30€" }, { name: "Colore", desc: "Valutato in base a lunghezza e base", price: "da 45€" }],
      Viso: [{ name: "Pulizia viso", desc: "Trattamento base su appuntamento", price: "da 40€" }],
      Corpo: [{ name: "Massaggio 50 min", desc: "Durata e modalità concordate in cabina", price: "da 50€" }],
    },
    faq: [["Devo prenotare prima?", "Sì, così ti riserviamo la fascia oraria senza attese."], ["Come scelgo il trattamento?", "Se hai dubbi descrivici cosa cerchi: ti consigliamo prima dell'appuntamento."], ["Avete buoni regalo?", "Chiedici in salone o su WhatsApp come funziona la consegna."]],
  },
  health: {
    story: "Primo incontro per capire la richiesta, tempi indicati in anticipo e contatti diretti. Testo di esempio da verificare con lo studio.",
    menuTitle: "Prestazioni",
    menu: {
      Visite: [{ name: "Prima visita", desc: "Inquadramento iniziale e domande", price: "su richiesta" }, { name: "Controllo", desc: "Verifica periodica del percorso", price: "su richiesta" }],
      Percorsi: [{ name: "Valutazione dedicata", desc: "Definita insieme in base al caso", price: "su richiesta" }],
    },
    faq: [["Come fisso un appuntamento?", "Chiama in orario di studio o manda un messaggio su WhatsApp."], ["Quali orari avete?", "Controlla la tabella orari qui sotto; per urgenze telefonare direttamente."], ["Dove parcheggio?", "Puoi aprire le indicazioni sulla mappa per vedere accessi e vie vicine."]],
  },
  craft: {
    story: "Sopralluogo, stima chiara prima dei lavori e tempi comunicati in anticipo. Testo di esempio da adattare agli interventi reali dell'attività.",
    menuTitle: "Interventi",
    menu: {
      Interventi: [{ name: "Riparazione guasti", desc: "Diagnosi e preventivo prima di procedere", price: "su preventivo" }, { name: "Installazioni", desc: "Posa concordata in base al locale", price: "su preventivo" }],
      Assistenza: [{ name: "Chiamate urgenti", desc: "Verifica disponibilità in giornata", price: "su preventivo" }],
    },
    faq: [["Fate un preventivo prima di iniziare?", "Sì: ti spieghiamo lavoro e costi prima di procedere."], ["In quali zone intervenite?", "Chiamaci con il nome del quartiere o del comune per confermare la copertura."], ["Serve un sopralluogo?", "Per i lavori più complessi passiamo a vedere di persona."]],
  },
};

export const STORY: Record<PreviewTheme, [string, string][]> = {
  food: [["In cucina", "Preparazioni fatte al momento e ingredienti verificati in giornata."], ["Menu chiaro", "Prezzi leggibili e indicazioni per allergeni su richiesta."], ["A {city}", "Contatti diretti, orari aggiornati e indicazioni per raggiungerci."]],
  beauty: [["Primo contatto", "Ascoltiamo cosa ti serve e definiamo il trattamento prima di iniziare."], ["Appuntamenti", "Fasce orarie chiare per evitare attese inutili in salone."], ["A {city}", "Raggiungibile facilmente, con prenotazione rapida via telefono o WhatsApp."]],
  health: [["Prima visita", "Spieghiamo cosa facciamo, tempi e passaggi in modo comprensibile."], ["Continuità", "Un riferimento chiaro quando serve un controllo o un aggiornamento."], ["A {city}", "Indirizzo, orari e recapiti diretti sempre in evidenza."]],
  craft: [["Sopralluogo", "Guardiamo il problema, spieghiamo le opzioni e stimiamo i tempi."], ["Lavoro chiaro", "Nessun intervento avviato senza aver condiviso il preventivo."], ["A {city}", "Attivi in città e zone vicine su conferma telefonica."]],
};

export const Route = createFileRoute("/anteprima")({
  validateSearch: (s: Record<string, unknown>) => ({
    d: typeof s["d"] === "string" ? s["d"] : "",
    pg: isPreviewSubpage(s["pg"]) ? s["pg"] : undefined,
  }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { title: "Anteprima sito — LeadHunter" },
      { name: "description", content: "Bozza del nuovo sito web per la tua attività." },
      { property: "og:title", content: "Ecco la bozza del tuo nuovo sito" },
      { property: "og:description", content: "Un'anteprima creata apposta per la tua attività." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivatePreview,
});

function Reveal({ children, className = "" }: { children: ReactNode; className?: string; delay?: number; from?: "up" | "left" | "right" | "zoom" }) {
  return <div className={className}>{children}</div>;
}

function Tilt({ children, className = "" }: { children: ReactNode; className?: string; max?: number }) {
  return <div className={className}>{children}</div>;
}

function SpotlightCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  const trackPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--pv-spot-x", `${event.clientX - bounds.left}px`);
    event.currentTarget.style.setProperty("--pv-spot-y", `${event.clientY - bounds.top}px`);
  };
  return (
    <motion.div
      className={`pv-spotlight-card ${className}`}
      onPointerMove={trackPointer}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 360, damping: 28 }}
    >
      {children}
    </motion.div>
  );
}

function Spot({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

function Counter({ to, decimals = 0 }: { to: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const k = Math.min(1, (t - start) / 1600);
        setV(to * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref}>{v.toFixed(decimals)}</span>;
}

function SplitTitle({ text }: { text: string }) {
  return <span>{text}</span>;
}

function Stars({ r }: { r: number }) {
  return <div className="flex text-warning">{Array.from({ length: 5 }, (_, i) => <Star key={i} strokeWidth={1.75} className={`h-4 w-4 ${i < Math.round(r) ? "fill-current" : "opacity-40"}`} />)}</div>;
}

function Eyebrow({ children, center = false, light = false }: { children: ReactNode; center?: boolean; light?: boolean }) {
  return (
    <p className={`pv-eyebrow text-xs font-medium uppercase tracking-[0.14em] ${light ? "text-preview-hero/85" : "text-muted-foreground"} ${center ? "text-center" : ""}`}>
      {children}
    </p>
  );
}

function SectionHead({ eyebrow, title, text, center = false, className = "" }: {
  eyebrow: ReactNode; title?: ReactNode; text?: ReactNode; center?: boolean; className?: string;
}) {
  return (
    <div className={`pv-section-head ${center ? "mx-auto text-center" : ""} ${className}`}>
      <Eyebrow center={center}>{eyebrow}</Eyebrow>
      {title && <h2 className="mt-3 text-balance font-display text-3xl font-medium leading-[1.08] tracking-[-0.025em] pv-md:text-5xl">{title}</h2>}
      {text && <p className={`pv-prose mt-4 text-base leading-[1.6] text-muted-foreground ${center ? "mx-auto" : ""}`}>{text}</p>}
    </div>
  );
}


/** Statement whose words gently settle on scroll (respects reduced motion). */
function ScrollWord({ w, i, n, p }: { w: string; i: number; n: number; p: ReturnType<typeof useScroll>["scrollYProgress"] }) {
  const o = useTransform(p, [i / n, (i + 1) / n], [0.45, 1]);
  return <motion.span style={{ opacity: o }} className="mr-[0.25em] inline-block">{w}</motion.span>;
}
function ScrollStatement({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion() ?? false;
  const { scrollYProgress } = usePreviewScroll({ target: ref, offset: ["start 0.85", "end 0.4"] });
  const words = text.split(" ");
  if (reduce) {
    return <div ref={ref} className="pv-scroll-statement"><p className="max-w-[26ch] font-display text-3xl font-medium leading-[1.12] tracking-[-0.025em] pv-md:text-5xl">{text}</p></div>;
  }
  return <div ref={ref} className="pv-scroll-statement"><p className="max-w-[26ch] font-display text-3xl font-medium leading-[1.12] tracking-[-0.025em] pv-md:text-5xl">{words.map((w, i) => <ScrollWord key={i} w={w} i={i} n={words.length} p={scrollYProgress} />)}</p></div>;
}

type ServiceItem = { title: string; text: string; src: string };

/** Pinned horizontal scroll on desktop; native swipeable track on mobile, embedded preview, or reduced motion. */
function HorizontalServices({ items, extra, title, embedded = false, mobile = false }: { items: ServiceItem[]; extra: ServiceItem[]; title: string; theme: PreviewTheme; embedded?: boolean; mobile?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const trackA = useRef<HTMLDivElement>(null);
  const trackB = useRef<HTMLDivElement>(null);
  const container = useContext(PreviewScrollContainer);
  const reduce = useReducedMotion() ?? false;
  const useNative = reduce || mobile || embedded;
  const [dist, setDist] = useState({ a: 0, b: 0 });
  const [viewportHeight, setViewportHeight] = useState(0);
  useIsoLayoutEffect(() => {
    const measure = () => {
      const viewportWidth = ref.current?.clientWidth ?? window.innerWidth;
      setViewportHeight(container?.current?.clientHeight ?? window.innerHeight);
      setDist({ a: Math.max(0, (trackA.current?.scrollWidth ?? 0) - viewportWidth), b: Math.max(0, (trackB.current?.scrollWidth ?? 0) - viewportWidth) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (ref.current) ro.observe(ref.current);
    if (trackA.current) ro.observe(trackA.current);
    if (trackB.current) ro.observe(trackB.current);
    if (container?.current) ro.observe(container.current);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [items.length, extra.length, container]);
  const { scrollYProgress } = usePreviewScroll({ target: ref, offset: ["start start", "end end"] });
  const xa = useTransform(scrollYProgress, [0, 1], [0, useNative ? 0 : -dist.a]);
  const xb = useTransform(scrollYProgress, [0, 1], [0, useNative ? 0 : -dist.b]);
  const pin = Math.max(dist.a, dist.b);
  return (
    <section ref={ref} aria-label="Servizi in dettaglio" className={`pv-service-scroll relative bg-muted/45 text-foreground ${useNative ? "pv-service-native" : ""} ${embedded ? "pv-service-embedded" : ""}`} style={!useNative && viewportHeight > 0 ? ({ height: viewportHeight + pin, "--pv-scroll-height": `${viewportHeight}px` } as CSSProperties) : undefined}>
      <div className="pv-service-pin sticky top-0 flex h-[100svh] flex-col justify-center gap-4 overflow-hidden" style={!useNative && viewportHeight > 0 ? { height: "var(--pv-scroll-height, 100svh)" } : undefined}>
        <p className="pv-eyebrow relative px-5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground pv-md:px-12">{title}</p>
        <motion.div ref={trackA} style={{ x: xa }} className="pv-service-track relative flex w-max gap-4 px-5 will-change-transform pv-md:gap-5 pv-md:px-12" tabIndex={0} role="region" aria-label="Foto dei servizi">
          {items.map((it) => <ServiceCard key={it.title} it={it} />)}
        </motion.div>
        {extra.length > 0 && (
          <motion.div ref={trackB} style={{ x: xb }} className="pv-service-track relative flex w-max gap-4 px-5 will-change-transform pv-md:gap-5 pv-md:px-12" tabIndex={0} role="region" aria-label="Punti di forza">
            {extra.map((it, i) => <ServiceCard key={i} it={it} small />)}
          </motion.div>
        )}
      </div>
    </section>
  );
}
function ServiceCard({ it, small }: { it: ServiceItem; n?: number; small?: boolean }) {
  return (
    <article className={`pv-service-card group relative shrink-0 overflow-hidden rounded-[calc(var(--radius)*1.1)] ${small ? "h-[24svh] w-[60cqw] pv-md:w-[30cqw]" : "h-[38svh] w-[78cqw] pv-md:w-[42cqw]"}`}>
      <img src={it.src} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-preview-shade/90 via-preview-shade/40 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-5 text-preview-hero pv-md:p-7">
        <h3 className={`line-clamp-2 font-display font-medium tracking-[-0.02em] ${small ? "text-lg pv-md:text-2xl" : "text-2xl pv-md:text-3xl"}`}>{it.title}</h3>
        {!small && <p className="mt-2 line-clamp-2 max-w-md text-sm leading-relaxed text-white/85">{it.text}</p>}
      </div>
    </article>
  );
}

/** Video carousel used in every preview, with only the active muted video autoplaying. */
function CarouselVideo({ src, poster, title, active, reduceMotion }: { src: string; poster: string; title: string; active: boolean; reduceMotion: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (active && !reduceMotion) void video.play().catch(() => undefined);
    else video.pause();
  }, [active, reduceMotion, src]);
  return (
    <video
      ref={ref}
      src={src}
      poster={poster || undefined}
      muted
      loop
      playsInline
      controls
      preload={active ? "metadata" : "none"}
      aria-label={title}
      className="h-full w-full object-cover"
    />
  );
}

function VideoCarousel({ slides }: { slides: { src: string; poster: string; title: string; by?: string; url?: string }[] }) {
  const [ref, api] = useEmblaCarousel({ loop: true, align: "center" });
  const [selected, setSelected] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hover, setHover] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;
  useEffect(() => {
    if (!api) return;
    const onSelect = () => setSelected(api.selectedScrollSnap());
    onSelect();
    api.on("select", onSelect);
    return () => { api.off("select", onSelect); };
  }, [api]);
  useEffect(() => {
    if (!api || !auto || hover || reduceMotion || slides.length < 2) return;
    const timer = window.setInterval(() => { if (!document.hidden) api.scrollNext(); }, 8000);
    return () => window.clearInterval(timer);
  }, [api, auto, hover, reduceMotion, slides.length]);
  return (
    <section aria-label="Video d'atmosfera" className="pv-video-carousel mx-auto max-w-6xl px-5 py-16 pv-md:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <Eyebrow center>In movimento</Eyebrow>
        <h2 className="mt-3 text-balance font-display text-3xl font-medium leading-[1.08] tracking-[-0.025em] pv-md:text-5xl">Un’anteprima in video</h2>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground pv-md:text-base">Video d’atmosfera selezionati per il settore, da personalizzare con i contenuti dell’attività.</p>
      </div>
      <div className="relative mt-8 pv-md:mt-12" onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
        <div ref={ref} className="overflow-hidden" onPointerDown={() => setAuto(false)}>
          <div className="flex touch-pan-y">
            {slides.map((slide, index) => {
              const distance = ((index - selected + slides.length + slides.length / 2) % slides.length) - slides.length / 2;
              const active = distance === 0;
              return (
                <div key={slide.src} className="min-w-0 shrink-0 grow-0 basis-[92%] px-2 pv-md:basis-[72%]">
                  <motion.div
                    className="relative aspect-video overflow-hidden rounded-[calc(var(--radius)*1.1)] bg-preview-shade shadow-[var(--pv-elev-lg)]"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                  >
                    <CarouselVideo
                      src={slide.src}
                      poster={slide.poster}
                      title={slide.title}
                      active={active}
                      reduceMotion={reduceMotion}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-12 bg-gradient-to-t from-preview-shade/80 to-transparent px-4 pb-4 pt-10 text-preview-hero pv-md:px-6">
                      <p className="font-display text-lg font-medium tracking-tight pv-md:text-xl">{slide.title}</p>
                      {slide.by && (
                        <p className="mt-1 text-xs text-white/80">
                          Da{" "}
                          {slide.url
                            ? <a href={slide.url} target="_blank" rel="noreferrer" className="pointer-events-auto underline underline-offset-2">{slide.by}</a>
                            : slide.by}
                        </p>
                      )}
                    </div>
                  </motion.div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-5 flex items-center justify-center gap-4">
          <button type="button" aria-label="Video precedente" onClick={() => { setAuto(false); api?.scrollPrev(); }} className="grid h-11 w-11 place-items-center rounded-full border border-foreground/10 bg-card text-card-foreground shadow-card transition hover:border-primary hover:text-primary"><ChevronLeft className="h-5 w-5" /></button>
          <div className="flex items-center gap-1">
            {slides.map((slide, index) => <button key={slide.src} type="button" aria-label={`Vai al video ${index + 1}`} onClick={() => { setAuto(false); api?.scrollTo(index); }} className="grid h-8 w-8 place-items-center"><span className={`block h-1.5 rounded-full bg-primary transition-all duration-300 ${index === selected ? "w-8" : "w-2.5 opacity-30"}`} /></button>)}
          </div>
          <button type="button" aria-label="Video successivo" onClick={() => { setAuto(false); api?.scrollNext(); }} className="grid h-11 w-11 place-items-center rounded-full border border-foreground/10 bg-card text-card-foreground shadow-card transition hover:border-primary hover:text-primary"><ChevronRight className="h-5 w-5" /></button>
        </div>
      </div>
    </section>
  );
}

function ParallaxShowcase({ name, category, city, images, mobile }: { name: string; category: string; city: string; images: string[]; mobile: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion() ?? false;
  const { scrollYProgress } = usePreviewScroll({ target: ref, offset: ["start end", "end start"] });
  const active = !mobile && !reduceMotion;
  const backgroundY = useTransform(scrollYProgress, [0, 1], active ? [30, -30] : [0, 0]);
  const foregroundY = useTransform(scrollYProgress, [0, 1], active ? [50, -50] : [0, 0]);
  const titleY = useTransform(scrollYProgress, [0, 1], active ? [20, -20] : [0, 0]);
  return (
    <section ref={ref} aria-label={`Galleria fotografica di ${name}`} className="relative isolate mx-auto my-16 flex h-[min(72svh,44rem)] min-h-[28rem] max-w-6xl items-center overflow-hidden bg-preview-shade px-6 text-preview-hero pv-md:my-24 pv-md:px-14">
      <motion.div aria-hidden="true" className="absolute inset-[-12%]" style={{ y: backgroundY }}>
        <img src={images[0]!} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover opacity-75" />
      </motion.div>
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-preview-shade/90 via-preview-shade/45 to-preview-shade/20" />
      {images[1] && (
        <motion.div aria-hidden="true" className="absolute right-[7%] top-[13%] h-[52%] w-[44%] max-w-[26rem] overflow-hidden rounded-[calc(var(--radius)*1.1)] border border-white/20 shadow-[0_24px_64px_-28px_rgba(0,0,0,0.8)]" style={{ y: foregroundY }}>
          <img src={images[1]} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        </motion.div>
      )}
      {images[2] && (
        <motion.div aria-hidden="true" className="absolute bottom-[10%] right-[34%] h-[26%] w-[23%] max-w-[13rem] overflow-hidden rounded-[calc(var(--radius)*0.9)] border border-white/25 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.8)]" style={{ y: foregroundY }}>
          <img src={images[2]} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        </motion.div>
      )}
      <motion.div className="relative z-10 max-w-xl" style={{ y: titleY }}>
        <Eyebrow light>Un primo sguardo</Eyebrow>
        <h2 className="mt-4 text-balance font-display text-4xl font-medium leading-[1.04] tracking-[-0.04em] pv-md:text-6xl">{name}</h2>
        <p className="mt-4 text-sm font-medium uppercase tracking-[0.14em] text-white/80 pv-md:text-base">{category} · {city}</p>
      </motion.div>
    </section>
  );
}

/** Masonry photo wall: tapping a tile opens the shared lightbox. */
function Mosaic({ photos, onOpen }: { photos: string[]; onOpen: (index: number) => void }) {
  const tiles = photos.slice(0, 6);
  const spans = ["pv-md:col-span-2 pv-md:row-span-2", "", "", "pv-md:row-span-2", "", "pv-md:col-span-2"];
  return (
    <div className="grid auto-rows-[9rem] grid-cols-2 gap-3 pv-md:auto-rows-[12rem] pv-md:gap-4 pv-md:grid-cols-4">
      {tiles.map((src, i) => (
        <Reveal key={i} from="zoom" delay={i * 80} className={spans[i] ?? ""}>
          <button onClick={() => onOpen(i % photos.length)} aria-label={`Apri foto ${i + 1}`} className="group relative h-full w-full overflow-hidden rounded-[calc(var(--radius)*1.1)] border border-foreground/5 shadow-card">
            <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />
            <span className="absolute inset-0 bg-gradient-to-t from-preview-shade/40 via-transparent to-transparent opacity-70 transition group-hover:opacity-100" />
            <span className="pv-tile-hint absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full border border-white/25 bg-preview-shade/45 text-preview-hero opacity-0 transition group-hover:opacity-100"><Plus className="h-4 w-4" /></span>
          </button>
        </Reveal>
      ))}
    </div>
  );
}

const SERVICE_TEXT: Record<PreviewTheme, string[]> = {
  food: ["Ingredienti scelti ogni mattina e ricette preparate al momento.", "Porzioni generose, sapori veri, niente scorciatoie.", "Perfetto per una cena tra amici o un pranzo veloce.", "Chiedi consiglio: ti diciamo cosa provare oggi."],
  beauty: ["Consulenza iniziale per capire cosa ti serve davvero.", "Prodotti professionali e tecniche aggiornate.", "Un ambiente rilassante, senza fretta.", "Consigli pratici per mantenere il risultato a casa."],
  health: ["Ascolto, valutazione e un percorso spiegato con chiarezza.", "Strumenti aggiornati e protocolli seri.", "Appuntamenti puntuali e attese ridotte.", "Ti seguiamo anche dopo, passo dopo passo."],
  craft: ["Diagnosi accurata e preventivo chiaro prima di iniziare.", "Attrezzatura professionale e ricambi di qualità.", "Tempi certi: ti aggiorniamo a ogni passaggio.", "Lavoro pulito, garantito e controllato."],
};

type LightboxState = { photos: string[]; index: number; label: string };

/** Full-screen photo lightbox: swipe, arrow keys, thumbnail strip and counter. */
function Lightbox({ photos, index, label, onIndex, onClose }: { photos: string[]; index: number; label: string; onIndex: (index: number) => void; onClose: () => void }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const count = photos.length;
  const go = (dir: number) => onIndex((index + dir + count) % count);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") onIndex((index - 1 + count) % count);
      else if (e.key === "ArrowRight") onIndex((index + 1) % count);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, count, onIndex, onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={`Foto di ${label}`} className="pv-layer-fill pv-fade-in inset-0 z-[85] flex flex-col bg-preview-shade/95 text-preview-hero backdrop-blur-md">
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4 pv-sm:px-6">
        <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold tabular-nums backdrop-blur-md">{index + 1} / {count}</span>
        <button type="button" aria-label="Chiudi foto" onClick={onClose} autoFocus className="grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-white/10 backdrop-blur-md transition hover:bg-white/20"><X className="h-5 w-5" /></button>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pv-sm:px-20"
        onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => { const s = start.current; start.current = null; if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1); }}>
        {count > 1 && <button type="button" aria-label="Foto precedente" onClick={() => go(-1)} className="absolute left-2 z-10 grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-preview-shade/65 backdrop-blur-md transition hover:bg-white/15 pv-sm:left-5"><ChevronLeft className="h-5 w-5" /></button>}
        <img key={index} src={photos[index]} alt="" draggable={false} referrerPolicy="no-referrer" className="pv-lightbox-img max-h-full max-w-full select-none rounded-2xl object-contain shadow-glow" />
        {count > 1 && <button type="button" aria-label="Foto successiva" onClick={() => go(1)} className="absolute right-2 z-10 grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-preview-shade/65 backdrop-blur-md transition hover:bg-white/15 pv-sm:right-5"><ChevronRight className="h-5 w-5" /></button>}
      </div>
      {count > 1 && (
        <div className="flex items-center justify-center gap-2 overflow-x-auto px-4 pb-5 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {photos.map((p, i) => (
            <button key={i} type="button" aria-label={`Vai alla foto ${i + 1}`} onClick={() => onIndex(i)} className={`h-11 w-11 shrink-0 overflow-hidden rounded-[0.7rem] border-2 transition ${i === index ? "scale-105 border-white" : "border-white/15 opacity-55 hover:opacity-90"}`}>
              <img src={p} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Interactive booking sheet: pick services, day, time and party size, then send the recap on WhatsApp. */
function BookingWizard({ name, theme, menu, services, wa, tel, initialItems = [], initialDay = 0, closedDays = [], onClose }: {
  name: string; theme: PreviewTheme; menu: Record<string, Item[]>; services: string[]; wa?: string | undefined; tel?: string | undefined;
  initialItems?: string[]; initialDay?: number; closedDays?: number[]; onClose: () => void;
}) {
  const isFood = theme === "food";
  const options: { name: string; price?: string; group?: string }[] = Object.entries(menu).flatMap(([group, items]) => items.map((it) => ({ name: it.name, price: it.price, group })));
  const choices = options.length ? options : services.map((s) => ({ name: s, price: undefined, group: undefined }));
  const startRef = useRef(new Date());
  const days = Array.from({ length: 8 }, (_, i) => {
    const dt = new Date(startRef.current.getFullYear(), startRef.current.getMonth(), startRef.current.getDate() + i);
    const wd = dt.getDay();
    return { offset: i, short: SHORT_DAYS[wd]!, num: dt.getDate(), month: SHORT_MONTHS[dt.getMonth()]!, closed: closedDays.includes(i % 7) };
  });
  const openFrom = (from: number) => {
    const start = Math.max(0, Math.min(7, from));
    for (let k = 0; k < days.length; k++) {
      const d = days[(start + k) % days.length]!;
      if (!d.closed) return d.offset;
    }
    return start;
  };
  const [step, setStep] = useState(0);
  const [items, setItems] = useState<string[]>(initialItems);
  const [dayIdx, setDayIdx] = useState(() => openFrom(initialDay));
  const [time, setTime] = useState<string | null>(null);
  const [people, setPeople] = useState(2);
  const [who, setWho] = useState("");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [canCopy, setCanCopy] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const day = days[dayIdx]!;
  const whenText = `${day.short} ${day.num} ${day.month}${time ? ` alle ${time}` : ""}${isFood ? ` · ${people} ${people === 1 ? "persona" : "persone"}` : ""}`;
  const message = [
    `Ciao ${name}, sono ${who.trim() || "un cliente"}.`,
    items.length ? `Vorrei prenotare: ${items.join(", ")}.` : "Vorrei fare una prenotazione.",
    `Quando: ${day.short} ${day.num} ${day.month}${time ? ` alle ${time}` : " (orario da concordare)"}${isFood ? `, ${people} ${people === 1 ? "persona" : "persone"}` : ""}.`,
    note.trim() ? `Nota: ${note.trim()}` : "",
  ].filter(Boolean).join("\n");
  const toggle = (n: string) => setItems((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));
  const steps = ["Cosa", "Quando", "Riepilogo"];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => { panelRef.current?.focus({ preventScroll: true }); setCanCopy(!!navigator.clipboard); }, []);
  const copy = () => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(message).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }).catch(() => undefined);
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={`Prenota da ${name}`} className="pv-layer-fill z-[80] flex items-end justify-center pv-sm:items-center pv-sm:p-4">
      <div aria-hidden="true" onClick={onClose} className="pv-fade-in absolute inset-0 bg-preview-shade/65 backdrop-blur-sm" />
      <div ref={panelRef} tabIndex={-1} className="pv-sheet-up relative flex max-h-[94%] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] border border-foreground/10 bg-background text-foreground shadow-[var(--pv-elev-lg)] outline-hidden pv-sm:max-h-[90%] pv-sm:rounded-[2rem]">
        <header className="relative shrink-0 overflow-hidden bg-preview-shade px-5 pb-5 pt-5 text-preview-hero pv-sm:px-7">
          <span aria-hidden="true" className="mx-auto mb-4 block h-1.5 w-10 rounded-full bg-white/30 pv-sm:hidden" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-accent/30 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -left-10 bottom-0 h-32 w-32 rounded-full bg-primary/40 blur-3xl" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="pv-hero-chip">Prenotazione</p>
              <p className="mt-3 truncate font-display text-xl font-semibold tracking-tight pv-sm:text-2xl">{name}</p>
            </div>
            <button type="button" aria-label="Chiudi prenotazione" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 transition hover:bg-white/20"><X className="h-5 w-5" /></button>
          </div>
          <ol className="relative mt-5 grid grid-cols-3 gap-2">
            {steps.map((label, i) => (
              <li key={label}>
                <button type="button" disabled={i > step} onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined} className={`w-full text-left ${i > step ? "cursor-default" : ""}`}>
                  <span className={`block h-1 rounded-full transition ${i <= step ? "bg-white" : "bg-white/20"}`} />
                  <span className={`mt-1.5 block text-[0.65rem] font-semibold uppercase tracking-[0.14em] ${i === step ? "text-white" : "text-white/55"}`}>{label}</span>
                </button>
              </li>
            ))}
          </ol>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 pv-sm:px-7">
          {step === 0 && (
            <div>
              <h3 className="font-semibold tracking-tight">Cosa vuoi prenotare?</h3>
              <p className="mt-1 text-sm text-muted-foreground">Scegli una o più voci: puoi anche decidere dopo.</p>
              <div className="mt-4 grid gap-2">
                {choices.map((o, i) => {
                  const on = items.includes(o.name);
                  return (
                    <button key={`${i}-${o.name}`} type="button" aria-pressed={on} onClick={() => toggle(o.name)} className={`pv-pick flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition ${on ? "pv-pick-on" : ""}`}>
                      <span className="pv-pick-mark grid h-8 w-8 shrink-0 place-items-center rounded-full border">{on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-snug">{o.name}</span>
                        {o.group && <span className="mt-0.5 block text-xs text-muted-foreground">{o.group}</span>}
                      </span>
                      {o.price && <span className="pv-price shrink-0 text-sm font-semibold text-primary">{o.price}</span>}
                    </button>
                  );
                })}
              </div>
              {items.length > 0 && <p className="mt-3 text-xs font-semibold text-primary">{items.length} {items.length === 1 ? "voce selezionata" : "voci selezionate"}</p>}
            </div>
          )}
          {step === 1 && (
            <div>
              <h3 className="font-semibold tracking-tight">Quando ti va?</h3>
              <p className="mt-1 text-sm text-muted-foreground">Scegli giorno e orario: ti confermiamo subito.</p>
              <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {days.map((d, i) => (
                  <button key={d.offset} type="button" disabled={d.closed} onClick={() => setDayIdx(i)} aria-pressed={i === dayIdx} aria-label={`${i === 0 ? "Oggi" : d.short} ${d.num} ${d.month}${d.closed ? ", chiuso" : ""}`} className={`pv-day-chip flex w-[3.4rem] shrink-0 flex-col items-center gap-0.5 rounded-2xl border px-2 py-2.5 ${i === dayIdx ? "pv-day-chip-on" : ""} ${d.closed ? "pv-day-chip-off" : ""}`}>
                    <span className="text-[0.62rem] font-semibold uppercase tracking-[0.12em]">{i === 0 ? "Oggi" : d.short}</span>
                    <span className="font-display text-lg font-bold leading-none">{d.num}</span>
                    <span className="text-[0.6rem] uppercase opacity-70">{d.closed ? "Chiuso" : d.month}</span>
                  </button>
                ))}
              </div>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Orario</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {TIME_SLOTS[theme].map((t) => (
                  <button key={t} type="button" onClick={() => setTime(time === t ? null : t)} aria-pressed={time === t} className={`pv-slot rounded-xl border py-2.5 text-sm font-semibold tabular-nums transition ${time === t ? "pv-slot-on" : ""}`}>{t}</button>
                ))}
              </div>
              {isFood && (
                <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-foreground/10 bg-card p-3 pl-4">
                  <span className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4 text-primary" />Persone</span>
                  <span className="flex items-center gap-2">
                    <button type="button" aria-label="Una persona in meno" onClick={() => setPeople((p) => Math.max(1, p - 1))} className="grid h-10 w-10 place-items-center rounded-full border border-foreground/10 transition hover:border-primary hover:text-primary"><Minus className="h-4 w-4" /></button>
                    <span className="w-7 text-center font-display text-lg font-bold tabular-nums" aria-live="polite">{people}</span>
                    <button type="button" aria-label="Una persona in più" onClick={() => setPeople((p) => Math.min(12, p + 1))} className="grid h-10 w-10 place-items-center rounded-full border border-foreground/10 transition hover:border-primary hover:text-primary"><Plus className="h-4 w-4" /></button>
                  </span>
                </div>
              )}
              <p className="mt-4 text-xs text-muted-foreground">Non sai ancora l’orario? Puoi inviare la richiesta e concordarlo su WhatsApp.</p>
            </div>
          )}
          {step === 2 && (
            <div>
              <h3 className="font-semibold tracking-tight">Ultimo passo</h3>
              <p className="mt-1 text-sm text-muted-foreground">Controlla il riepilogo e invia la richiesta.</p>
              <label className="mt-4 block">
                <span className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Il tuo nome</span>
                <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Nome e cognome" autoComplete="name" className="mt-1.5 h-11 w-full rounded-xl border border-foreground/10 bg-background px-4 text-sm outline-hidden transition placeholder:text-muted-foreground/75 focus:border-primary focus:ring-2 focus:ring-primary/25" />
              </label>
              <label className="mt-3 block">
                <span className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Note (facoltativo)</span>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={isFood ? "Allergie, seggiolone, tavolo esterno…" : "Preferenze o dettagli utili"} className="mt-1.5 min-h-16 w-full resize-none rounded-xl border border-foreground/10 bg-background px-4 py-2.5 text-sm outline-hidden transition placeholder:text-muted-foreground/75 focus:border-primary focus:ring-2 focus:ring-primary/25" />
              </label>
              <div className="pv-ticket mt-4 rounded-2xl border border-dashed border-foreground/20 bg-card p-4">
                <div className="flex items-center justify-between gap-2"><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Riepilogo</p><span className="rounded-full bg-primary/10 px-2.5 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-primary">Bozza</span></div>
                <dl className="mt-3 grid gap-2.5 text-sm">
                  <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-muted-foreground">Servizi</dt><dd className="min-w-0 text-right font-semibold">{items.length ? items.join(", ") : "Da definire"}</dd></div>
                  <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-muted-foreground">Quando</dt><dd className="min-w-0 text-right font-semibold">{whenText}</dd></div>
                  <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-muted-foreground">Nome</dt><dd className="min-w-0 break-words text-right font-semibold">{who.trim() || "Da indicare"}</dd></div>
                  {note.trim() && <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-muted-foreground">Note</dt><dd className="min-w-0 break-words text-right font-semibold">{note.trim()}</dd></div>}
                </dl>
                {canCopy && (
                  <button type="button" onClick={copy} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}{copied ? "Testo copiato" : "Copia il testo del messaggio"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        <footer className="flex shrink-0 items-center gap-2 border-t border-foreground/10 bg-background/95 px-5 py-4 pv-sm:px-7">
          {step > 0 && <Button type="button" variant="outline" className="pv-cta h-11 shrink-0 px-4" onClick={() => setStep((s) => Math.max(0, s - 1))}><ArrowLeft />Indietro</Button>}
          {step < 2 ? (
            <Button type="button" className="pv-cta h-11 min-w-0 flex-1 shadow-glow" onClick={() => setStep((s) => Math.min(2, s + 1))}>Continua<ArrowRight /></Button>
          ) : wa ? (
            <Button asChild variant="whatsapp" className="pv-cta h-11 min-w-0 flex-1 px-4"><a href={`${wa}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"><MessageCircle />Invia su WhatsApp</a></Button>
          ) : tel ? (
            <Button asChild className="pv-cta h-11 min-w-0 flex-1 px-4 shadow-glow"><a href={`tel:${tel}`}><Phone />Chiama {tel}</a></Button>
          ) : (
            <p className="text-xs text-muted-foreground">Contatta l’attività per completare la prenotazione.</p>
          )}
        </footer>
      </div>
    </div>
  );
}

function PrivatePreview() {
  const { d, pg } = Route.useSearch();
  const { user, ready } = useSearchAuth();
  if (!ready) return null;
  if (!user) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-10 text-center text-muted-foreground">
      <p>Questo è un vecchio link privato: per vederlo accedi al tuo account. I clienti devono usare il link breve /p/… ricevuto.</p>
      <a href={`/?accesso&next=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname + window.location.search : "/anteprima")}`} className="rounded-md bg-primary px-5 py-2 font-medium text-primary-foreground">Accedi e apri l'anteprima</a>
    </div>
  );
  return <PreviewPage encoded={d} pg={pg} />;
}

/** Keeps long third-party descriptions from turning into a wall of text on a phone. */
function shortSummary(text: string | undefined, max = 140): string | undefined {
  const clean = text?.replace(/\s+/g, " ").trim();
  if (!clean) return undefined;
  if (clean.length <= max) return clean;
  const head = clean.slice(0, max);
  const sentence = Math.max(head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "));
  if (sentence >= max * 0.55) return head.slice(0, sentence + 1);
  return `${head.replace(/\s+\S*$/, "").replace(/[,;:\s]+$/, "")}…`;
}

export function PreviewPage({ encoded: d, pg, publicId, embedded = false }: { encoded: string; pg?: PreviewSubpage | undefined; publicId?: string | undefined; embedded?: boolean | undefined }) {
  const navigate = useNavigate();
  const scrollContainer = useRef<HTMLElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [rootWidth, setRootWidth] = useState(0);
  const [curtain, setCurtain] = useState(false);
  const [embeddedPage, setEmbeddedPage] = useState<"home" | PreviewSubpage>("home");
  const page = embedded ? embeddedPage : pg ?? "home";
  const go = (to: "home" | PreviewSubpage, hash?: string) => {
    if (to === page && !hash) return;
    setCurtain(true);
    setTimeout(() => {
      const scrollAfter = () => {
        if (hash) window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth" }), 90);
        else if (embedded) scrollContainer.current?.scrollTo({ top: 0 });
        else window.scrollTo(0, 0);
        setTimeout(() => setCurtain(false), 80);
      };
      if (embedded) {
        setEmbeddedPage(to);
        scrollAfter();
        return;
      }
      const nextPage = to === "home" ? undefined : to;
      const navigation = publicId
        ? navigate({ to: "/p/$id", params: { id: publicId }, search: { pg: nextPage } })
        : navigate({ to: "/anteprima", search: { d, pg: nextPage } });
      navigation.then(scrollAfter);
    }, 450);
  };
  const data = displayPreview(d);
  const [tab, setTab] = useState(0);
  const [faq, setFaq] = useState<number | null>(0);
  const [overHero, setOverHero] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const { scrollYProgress: pageProgress } = useScroll(embedded ? { container: scrollContainer } : {});
  const [today, setToday] = useState<string | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chat, setChat] = useState<{ me: boolean; t: string }[]>([]);
  const [ask, setAsk] = useState("");
  const [now, setNow] = useState<Date | null>(null);
  const [req, setReq] = useState({ name: "", when: "", msg: "" });
  const [reqConsent, setReqConsent] = useState(false);
  const [reqTrap, setReqTrap] = useState("");
  const [reqError, setReqError] = useState<string | null>(null);
  const [reqSent, setReqSent] = useState(false);
  const [legalOpen, setLegalOpen] = useState<"privacy" | "cookie" | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [wizard, setWizard] = useState<{ items: string[]; day: number } | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [hoursSel, setHoursSel] = useState(0);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatSeen, setChatSeen] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);
  useIsoLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => setRootWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const source = embedded ? scrollContainer.current : window;
    const on = () => {
      const top = embedded ? scrollContainer.current?.scrollTop ?? 0 : window.scrollY;
      const hero = rootRef.current?.querySelector("[data-pv-hero]");
      const edge = embedded ? scrollContainer.current?.getBoundingClientRect().top ?? 0 : 0;
      setOverHero(!!hero && hero.getBoundingClientRect().bottom - edge > 72);
      if (embedded && rootRef.current) {
        rootRef.current.style.setProperty("--pv-scroll-y", `${top}px`);
        rootRef.current.style.setProperty("--pv-viewport-h", `${scrollContainer.current?.clientHeight ?? 720}px`);
      }
    };
    source?.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    on();
    setToday(DAYS[new Date().getDay()] ?? null);
    return () => { source?.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, [embedded, page]);
  useEffect(() => {
    if (!menuOpen && !bookOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenuOpen(false); setBookOpen(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen, bookOpen]);
  const modalOpen = menuOpen || bookOpen || wizard !== null || lightbox !== null;
  useEffect(() => {
    if (!modalOpen) return;
    const scroller = embedded ? scrollContainer.current : null;
    const el: HTMLElement | null = scroller ?? (typeof document === "undefined" ? null : document.body);
    if (!el) return;
    const previous = el.style.overflow;
    el.style.overflow = "hidden";
    return () => { el.style.overflow = previous; };
  }, [modalOpen, embedded]);
  useEffect(() => { const el = chatScrollRef.current; if (el) el.scrollTop = el.scrollHeight; }, [chat, chatBusy, chatOpen]);
  const fallbackPool = IMAGES[data ? themeFor(data.c) : "craft"];
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    let cursor = 0;
    const repair = (img: HTMLImageElement) => {
      const current = img.getAttribute("src") ?? "";
      if (fallbackPool.includes(current)) return;
      if (img.dataset["pvFallbackSrc"] === current) return;
      img.dataset["pvFallbackSrc"] = current;
      img.src = fallbackPool[cursor++ % fallbackPool.length]!;
    };
    const onErr = (e: Event) => {
      if (e.target instanceof HTMLImageElement) repair(e.target);
    };
    el.addEventListener("error", onErr, true);
    el.querySelectorAll("img").forEach((img) => {
      if (img.complete && img.naturalWidth === 0) repair(img);
    });
    return () => el.removeEventListener("error", onErr, true);
  }, [fallbackPool]);
  const photos = data?.ph?.length ? data.ph : null;

  if (!data) return <p className="p-10 text-center text-muted-foreground">Anteprima non valida.</p>;
  const theme = themeFor(data.c);
  const design = previewDesign(data);
  const ai = data.ai;
  const sector = sectorFor(data.c);
  const sectorCopy = { tagline: sector.tagline, services: sector.services, cta: sector.cta };
  const baseCopy = ai ? { ...sectorCopy, tagline: ai.tagline, services: ai.services } : sectorCopy;
  const copy = { ...baseCopy, cta: data.custom?.cta?.trim() || baseCopy.cta };
  const extra = ai ? { story: ai.story, menuTitle: ai.menuTitle, menu: Object.fromEntries(ai.menu.map((s) => [s.title, s.items])), faq: ai.faq.map((f) => [f.q, f.a] as [string, string]) } : EXTRA[theme];
  const story: [string, string][] = ai ? ai.timeline.map((s) => [s.title, s.text]) : STORY[theme];
  const nameHash = Array.from(data.n).reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const stockPhotos = data.sx?.photos?.length ? data.sx.photos.map((p) => p.src) : null;
  const gallery = photos ?? stockPhotos ?? (nameHash % 2 ? [...IMAGES[theme]].reverse() : IMAGES[theme]);
  const dedicated = dedicatedFilm(data.c);
  const heroVideo = data.sx?.video?.src ?? (dedicated === "dental" ? undefined : dedicated === "restaurant" ? DEDICATED_VIDEOS.restaurant : VIDEOS[theme]);
  const heroPoster = data.sx?.video?.poster || (dedicated === "dental" && !photos && !stockPhotos ? "" : gallery[0]!);
  const proof = socialProof(data);
  const cal = calUrl(data.custom?.calLink ?? ENGINE.calLink);
  const bot = typebotUrl(data.custom?.typebotId ?? ENGINE.typebotId);
  const send = (raw?: string) => {
    const q = (raw ?? ask).trim();
    if (!q || chatBusy) return;
    setChat((c) => [...c, { me: true, t: q }]);
    setAsk("");
    setChatBusy(true);
    window.setTimeout(() => { setChat((c) => [...c, { me: false, t: assistantReply(data, q) }]); setChatBusy(false); }, 700);
  };
  const tabs = Object.keys(extra.menu);
  const activeTab = Math.min(tab, Math.max(0, tabs.length - 1));
  const loss = estimateLocalDemand(data.c, data.t);
  const town = (data.t.split(",")[0] ?? data.t).trim() || "zona";
  const localTaglines: Record<PreviewTheme, string> = {
    food: `Sapori autentici a ${town}, ogni giorno.`,
    beauty: `Il tuo momento di bellezza a ${town}.`,
    health: `Professionalità e cura per te, a ${town}.`,
    craft: `Interventi rapidi a ${town}, lavoro garantito.`,
  };
  const summary = shortSummary(data.s);
  const heroText = ai?.headline ? <><span className="block text-balance font-display text-2xl font-semibold tracking-tight pv-md:text-3xl">{ai.headline}</span><span className="mt-2 block">{ai.subheadline ?? summary ?? ai.tagline}</span></> : summary ?? (ai ? ai.tagline : localTaglines[theme]);
  const tel = data.p?.replace(/[^\d+]/g, "") || undefined;
  const waSource = data.custom?.whatsapp !== undefined ? data.custom.whatsapp : data.p;
  const waDigits = waSource?.replace(/\D/g, "") ?? "";
  const wa = waDigits ? `https://wa.me/${waDigits.replace(/^(?!39)/, "39")}` : undefined;
  const openWizard = (items: string[] = [], day = 0) => { setMenuOpen(false); setChatOpen(false); if (cal) { setBookOpen(true); return; } setWizard({ items, day }); };
  const book = () => openWizard();
  const togglePick = (item: string) => setPicked((cur) => (cur.includes(item) ? cur.filter((x) => x !== item) : [...cur, item]));
  const openLightbox = (photosList: string[], index: number, label: string) => setLightbox({ photos: photosList, index, label });
  const directions = `https://www.openstreetmap.org/?mlat=${data.lat}&mlon=${data.lng}#map=16/${data.lat}/${data.lng}`;
  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${data.lng-0.01},${data.lat-0.006},${data.lng+0.01},${data.lat+0.006}&layer=mapnik&marker=${data.lat},${data.lng}`;
  const todayLine = today ? data.h?.find((l) => l.toLowerCase().startsWith(today)) : undefined;
  const todayHours = todayLine ? (todayLine.split(": ").slice(1).join(": ") || todayLine) : undefined;
  const live = now ? openStatus(data.h, now) : null;
  const week = now ? Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const wd = dt.getDay();
    const line = data.h?.find((l) => l.toLowerCase().startsWith(DAYS[wd]!)) ?? null;
    const closed = !line || /chiuso/i.test(line);
    return { offset: i, wd, num: dt.getDate(), month: SHORT_MONTHS[dt.getMonth()]!, short: SHORT_DAYS[wd]!, hours: line ? line.slice(line.indexOf(":") + 1).trim() || line : "Chiuso", closed };
  }) : [];
  const selectedDay = week[Math.min(hoursSel, Math.max(0, week.length - 1))];
  const weekKnown = week.some((d) => !d.closed);
  const hoursBookDay = (() => {
    if (!week.length) return 0;
    const start = selectedDay && !selectedDay.closed ? hoursSel : (hoursSel + 1) % week.length;
    for (let k = 0; k < week.length; k++) {
      const d = week[(start + k) % week.length]!;
      if (!d.closed) return d.offset;
    }
    return 0;
  })();
  const perks = strengths(data);
  const reqText = `Ciao ${data.n}, sono ${req.name || "…"}.${req.when ? ` Vorrei ${theme === "food" ? "prenotare per" : "un appuntamento il"} ${req.when}.` : ""} ${req.msg}`.trim();
  const jump = (hash?: string) => {
    setMenuOpen(false);
    if (page !== "home") return go("home", hash);
    if (hash) document.getElementById(hash)?.scrollIntoView({ behavior: "smooth" });
    else if (embedded) scrollContainer.current?.scrollTo({ top: 0, behavior: "smooth" });
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const plan = planFor(sector);
  const order = sectionsFor(sector);
  const fill = (t: string) => t.replaceAll("{n}", data.n).replaceAll("{town}", town);
  const ttl = (k: SectionId, i: 0 | 1, fallback: string) => fill(plan?.titles?.[k]?.[i] || fallback);
  const galleryId = order.includes("carousel") ? "carousel" : "mosaic";
  const sectionNav: Partial<Record<SectionId, [string, string]>> = { story: [ttl("story", 0, "Chi siamo"), "storia"], [galleryId]: [ttl(galleryId, 0, sector.place), "studio"], services: ["Servizi", "servizi"] };
  const sectionLinks: [string, () => void][] = [];
  for (const k of order) {
    const hit = typeof k === "string" ? sectionNav[k] : k.nav ? ([k.nav, k.id] as [string, string]) : undefined;
    if (hit) sectionLinks.push([hit[0], () => jump(hit[1])]);
  }
  const faqs = !ai && plan?.faq ? plan.faq : extra.faq;
  const menuNavLabel = sectionLinks.some(([label]) => label.toLowerCase() === extra.menuTitle.toLowerCase())
    ? "Listino e prezzi"
    : extra.menuTitle;
  const coreSectionLabels = new Set(["servizi", "team", "il team", "chi siamo", "la nostra storia", "storia"]);
  const customSectionLinks = sectionLinks.filter(([label]) => !coreSectionLabels.has(label.toLowerCase()));
  const links: [string, () => void][] = [
    ["Home", () => jump()],
    ["Servizi", () => { setMenuOpen(false); go("servizi"); }],
    ["Team", () => { setMenuOpen(false); go("team"); }],
    [menuNavLabel, () => { setMenuOpen(false); go("menu"); }],
    ["La nostra storia", () => { setMenuOpen(false); go("storia"); }],
    ["Contatti", () => { setMenuOpen(false); go("contatti"); }],
    ...customSectionLinks,
  ];
  const slides = gallery.map((src, i) => ({ src, title: copy.services[i % copy.services.length] ?? data.n }));
  const videoSlides = [
    ...(data.sx?.video ? [{ ...data.sx.video, title: "Video selezionato" }] : []),
    {
      src: dedicated === "restaurant" ? DEDICATED_VIDEOS.restaurant : VIDEOS[theme],
      poster: gallery[1 % gallery.length]!,
      title: "Film del settore",
    },
    { src: MOOD_VIDEOS[theme], poster: gallery[gallery.length - 1]!, title: "Atmosfera" },
  ].filter((slide, index, all) => all.findIndex((candidate) => candidate.src === slide.src) === index);
  const heroFacts = (data.v > 0 || live || todayHours) && (
    <div className="pv-drop mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-preview-hero/90">
      {data.v > 0 && <span className="inline-flex items-center gap-2"><Stars r={data.r} /><span className="font-semibold tabular-nums">{data.r.toFixed(1)}</span><span>· {data.v} recensioni</span></span>}
      {(live || todayHours) && <span className="inline-flex items-center gap-2"><span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${live && !live.open ? "bg-warning" : "bg-success"}`} />{live ? live.label : `Oggi: ${todayHours}`}</span>}
    </div>
  );
  const heroActions = (
    <div className="pv-drop mt-7 flex flex-wrap gap-3">
      {sector.callFirst && tel ? (
        <Button asChild size="lg" className="pv-cta pv-hero-solid"><a href={`tel:${tel}`}>{copy.cta}</a></Button>
      ) : (
        <Button size="lg" className="pv-cta pv-hero-solid" onClick={book}>{copy.cta}</Button>
      )}
      {wa ? <Button asChild size="lg" variant="outline" className="pv-cta pv-hero-ghost"><a href={wa} target="_blank" rel="noreferrer">WhatsApp</a></Button>
        : <Button asChild size="lg" variant="outline" className="pv-cta pv-hero-ghost"><a href={directions} target="_blank" rel="noreferrer">Indicazioni</a></Button>}
    </div>
  );

  const flow = sector.flow;
  const fieldClass = "h-11 w-full rounded-lg border border-foreground/15 bg-background px-3.5 text-sm text-foreground outline-hidden transition placeholder:text-muted-foreground/75 focus:border-primary focus:ring-2 focus:ring-primary/20";
  const info = (b: InfoBlock) => (
    <section id={b.id} aria-label={b.eyebrow} className={`scroll-mt-32 px-5 py-20 pv-md:py-28 ${b.look === "cards" ? "pv-band" : ""}`}>
      <div className={`mx-auto max-w-6xl ${b.look === "rows" || b.look === "steps" ? "grid gap-10 pv-md:grid-cols-[0.78fr_1.22fr] pv-md:gap-16" : ""}`}>
        <div className={b.look === "rows" || b.look === "steps" ? "pv-md:sticky pv-md:top-28 pv-md:self-start" : "max-w-2xl"}>
          <SectionHead eyebrow={b.eyebrow} title={fill(b.title)} text={b.text ? fill(b.text) : undefined} />
          {b.action === "book" && <Button className="pv-cta mt-6" onClick={book}><CalendarDays strokeWidth={1.75} />{copy.cta}</Button>}
          {b.action === "call" && (tel ? <Button asChild className="pv-cta mt-6"><a href={`tel:${tel}`}><Phone strokeWidth={1.75} />{data.p}</a></Button> : <Button className="pv-cta mt-6" onClick={book}><CalendarDays strokeWidth={1.75} />{copy.cta}</Button>)}
          {b.action === "social" && data.ig && <Button asChild variant="secondary" className="pv-cta mt-6"><a href={data.ig} target="_blank" rel="noreferrer"><Instagram strokeWidth={1.75} />Seguici su Instagram</a></Button>}
        </div>
        <div className="min-w-0">
          {b.look === "rows" && (
            <ul className="border-t border-foreground/12">
              {b.items.map(([t, d]) => (
                <li key={t} className="pv-list-row border-b border-foreground/12 py-6">
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-medium tracking-[-0.02em] pv-md:text-2xl">{fill(t)}</h3>
                    <p className="pv-prose mt-2 text-sm leading-relaxed text-muted-foreground pv-md:text-base">{fill(d)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {b.look === "cards" && (
            <ul className="pv-info-card-grid mt-10 grid gap-x-10 gap-y-8 border-t border-foreground/12 pt-8 pv-sm:grid-cols-2">
              {b.items.map(([t, d]) => (
                <li key={t} className="pv-info-card flex flex-col gap-2">
                  <h3 className="font-display text-xl font-medium tracking-[-0.02em]">{fill(t)}</h3>
                  <p className="pv-prose text-sm leading-relaxed text-muted-foreground pv-md:text-base">{fill(d)}</p>
                </li>
              ))}
            </ul>
          )}
          {b.look === "steps" && (
            <ol className="border-t border-foreground/12">
              {b.items.map(([t, d], i) => (
                <li key={t} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 border-b border-foreground/12 py-6">
                  <span className="mt-0.5 text-xs font-medium tabular-nums text-muted-foreground">{i + 1}.</span>
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-medium tracking-[-0.02em]">{fill(t)}</h3>
                    <p className="pv-prose mt-2 text-sm leading-relaxed text-muted-foreground pv-md:text-base">{fill(d)}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {b.look === "chips" && (
            <ul className="mt-8 grid gap-x-8 gap-y-4 border-t border-foreground/12 pt-6 pv-sm:grid-cols-2 pv-lg:grid-cols-3">
              {b.items.map(([t, d]) => (
                <li key={t} className="text-sm leading-relaxed">
                  <span className="block font-medium text-foreground">{fill(t)}</span>
                  <span className="text-muted-foreground">{fill(d)}</span>
                </li>
              ))}
            </ul>
          )}
          {b.draft && <p className="mt-6 text-xs text-muted-foreground">Esempio: le voci definitive le inseriamo insieme.</p>}
        </div>
      </div>
    </section>
  );
  const serviceText = (i: number) => (!ai && sector.details[i]) || SERVICE_TEXT[theme][i % 4]!;
  const blocks: Record<SectionId, ReactNode> = {
    statement: (<>
      <section aria-label="In breve" className="relative mx-auto max-w-5xl px-5 py-20 pv-md:py-36">
        <Eyebrow>{data.c} a {town}</Eyebrow>
        <div className="mt-7"><ScrollStatement text={`${data.n} è il posto dove ${sector.statement}. Qui a ${town}, ogni giorno.`} /></div>
      </section>
    </>),
    story: (<>
      <section id="storia" className="scroll-mt-32 mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 pv-md:grid-cols-[1.05fr_0.95fr] pv-md:gap-20 pv-md:py-32">
        <div>
          <SectionHead eyebrow={ttl("story", 0, "Chi siamo")} title={<>{data.n} a {town}</>} />
          <p className="pv-prose mt-5 text-base leading-[1.65] text-muted-foreground pv-md:text-lg">{ai ? extra.story : summary ?? extra.story}</p>
          <dl className="mt-8 grid gap-6 border-t border-foreground/12 pt-6 pv-sm:grid-cols-2">
            <div>
              <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Dove</dt>
              <dd className="mt-1.5 text-sm font-medium leading-snug">{data.a}</dd>
            </div>
            <div>
              <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Oggi</dt>
              <dd className="mt-1.5 text-sm font-medium leading-snug">{todayHours ?? "Orari su richiesta"}</dd>
            </div>
          </dl>
        </div>
        <figure className="pv-story-figure relative isolate">
          <img src={gallery[1] ?? gallery[0]} alt={`${data.n} a ${town}`} loading="lazy" referrerPolicy="no-referrer" className="pv-story-image aspect-[4/3] w-full rounded-[calc(var(--radius)*1.1)] object-cover pv-md:aspect-[4/5]" />
          <figcaption className="pv-story-caption mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="truncate font-medium text-foreground">{data.n}</span>
            <span className="shrink-0">{data.c} · {town}</span>
          </figcaption>
        </figure>
      </section>
    </>),
    carousel: (<>
      <ParallaxShowcase name={data.n} category={data.c} city={town} images={gallery} mobile={(rootWidth || 390) < 768} />
      {gallery.length > 1 && (
        <section id="studio" className="pv-band scroll-mt-32 overflow-hidden py-20 text-foreground pv-md:py-28">
          <div className="px-5"><SectionHead center eyebrow={ttl("carousel", 0, sector.place)} title={ttl("carousel", 1, "Guarda dove ti aspettiamo")} text="Trascina o usa le frecce: tocca la foto centrale per ingrandirla." /></div>
          <StudioCarousel slides={slides} onOpen={(i) => openLightbox(gallery, i % gallery.length, data.n)} />
          {plan && data.ig && <p className="mt-8 text-center"><Button asChild variant="secondary" className="pv-cta"><a href={data.ig} target="_blank" rel="noreferrer"><Instagram strokeWidth={1.75} />Altre foto su Instagram</a></Button></p>}
          {photos && <p className="mt-6 text-center text-xs text-muted-foreground">Foto salvate dell’attività</p>}
        </section>
      )}
    </>),
    pitch: (<>
      {/* LOST REVENUE PITCH */}
      <section aria-label="Clienti persi senza sito" className="relative bg-muted/60 px-3 py-16 pv-md:px-6 pv-md:py-20">
        <div className="mx-auto max-w-6xl overflow-hidden rounded-2xl border border-destructive/25 bg-card text-foreground">
          <div className="grid gap-0 pv-md:grid-cols-[1.2fr_1fr]">
            <div className="p-6 pv-md:p-8">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-destructive"><span className="h-2 w-2 rounded-full bg-destructive" />Senza un sito web, in questo momento</p>
              <h2 className="mt-3 text-2xl font-semibold leading-tight pv-md:text-4xl">Ogni mese circa <span className="text-destructive">~{loss.lostCustomers} {loss.unit}</span> scelgono un concorrente al posto di {data.n}.</h2>
              <p className="mt-3 text-sm opacity-80 pv-md:text-base">A {town} si fanno circa <b>{loss.searches.toLocaleString("it-IT")}</b> ricerche Google al mese per «{data.c.toLowerCase()}». Chi cerca guarda i risultati vicini, prova i siti che trova e prenota lì: chi non ha un sito semplicemente non viene scelto.</p>
            </div>
            <div className="grid grid-cols-2 gap-px bg-border">
              {[["Ricerche al mese a " + town, loss.searches.toLocaleString("it-IT")], ["Ricerche nella tua zona", `~${loss.reach.toLocaleString("it-IT")}`], [`${loss.unit[0]?.toUpperCase()}${loss.unit.slice(1)} persi al mese`, `~${loss.lostCustomers}`], ["Fatturato perso all'anno", `€${loss.yearly.toLocaleString("it-IT")}`]].map(([k, v], i) => (
                <div key={k} className={`p-5 ${i === 3 ? "bg-destructive/10" : "bg-card"}`}><p className={`font-display text-2xl font-semibold tabular-nums pv-md:text-3xl ${i === 3 ? "text-destructive" : ""}`}>{v}</p><p className="mt-1 text-xs opacity-75">{k}</p></div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-3 border-t border-border px-6 py-4 pv-sm:flex-row pv-sm:items-center pv-sm:justify-between pv-md:px-8">
            <p className="text-xs opacity-60">Stima indicativa: domanda media di settore per abitante a {town}, ~{Math.min(loss.competitors, 20)} concorrenti vicini, 40% delle ricerche va a chi ha un sito, spesa media €{loss.ticket}. Non sono dati reali dell'attività.</p>
            <Button size="sm" className="shrink-0 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => document.getElementById("contatti")?.scrollIntoView({ behavior: "smooth" })}>Voglio recuperarli →</Button>
          </div>
        </div>
      </section>
      {/* END LOST REVENUE PITCH */}
    </>),
    services: (<>
      <section id="servizi" className="scroll-mt-32 px-5 py-20 pv-md:py-32">
        <div className="mx-auto grid max-w-6xl gap-10 pv-md:grid-cols-[0.78fr_1.22fr] pv-md:gap-16">
          <div className="pv-md:sticky pv-md:top-28 pv-md:self-start">
            <SectionHead eyebrow="Servizi" title={sector.head} text="Scegli quello che ti serve e scrivici: ti rispondiamo direttamente." />
          </div>
          <ol className="pv-service-list border-t border-foreground/12">
            {copy.services.map((s, i) => (
              <li key={s} className="pv-service-item pv-list-row grid gap-5 border-b border-foreground/12 py-7 pv-sm:grid-cols-[1fr_auto] pv-sm:items-center">
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-medium tracking-[-0.02em] pv-md:text-2xl">{s}</h3>
                  <p className="pv-prose mt-2 text-sm leading-relaxed text-muted-foreground pv-md:text-base">{serviceText(i)}</p>
                </div>
                {flow === "showcase" && gallery[(i + 1) % gallery.length] && (
                  <img src={gallery[(i + 1) % gallery.length]} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-[4/3] w-full rounded-[calc(var(--radius)*0.9)] object-cover pv-sm:w-40" />
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>),
    horizontal: (<>
      <HorizontalServices embedded={embedded} mobile={(rootWidth || 390) < 768} theme={theme} title={`I servizi di ${data.n}`} items={copy.services.slice(0, 4).map((t, i) => ({ title: t, text: serviceText(i), src: gallery[(i + 1) % gallery.length]! }))} extra={[...perks, ...perks].slice(0, 6).map((t, i) => ({ title: t.title, text: t.text, src: gallery[(i + 3) % gallery.length]! }))} />
    </>),
    steps: (<>
      {ai?.steps && (
        <section aria-label="Come funziona" className="mx-auto max-w-6xl px-5 py-16 pv-md:py-24">
          <div className="grid gap-10 pv-md:grid-cols-[0.78fr_1.22fr] pv-md:gap-16">
            <Eyebrow>Come funziona</Eyebrow>
            <ol className="border-t border-foreground/12">
              {ai.steps.map((s, i) => (
                <li key={s.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 border-b border-foreground/12 py-6">
                  <span className="mt-0.5 text-xs font-medium tabular-nums text-muted-foreground">{i + 1}.</span>
                  <div>
                    <h3 className="font-display text-xl font-medium tracking-[-0.02em]">{s.title}</h3>
                    <p className="pv-prose mt-1.5 text-sm leading-relaxed text-muted-foreground pv-md:text-base">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}
    </>),
    perks: (<>
      <section aria-label="Punti di forza" className="mx-auto max-w-6xl px-5 py-16 pv-md:py-24">
        {plan?.titles?.perks && <div className="mb-8"><SectionHead eyebrow={ttl("perks", 0, "")} title={ttl("perks", 1, "")} /></div>}
        <dl className="grid grid-cols-1 gap-x-10 gap-y-8 border-t border-foreground/12 pt-8 pv-sm:grid-cols-2 pv-lg:grid-cols-4">
          {perks.map((k) => (
            <div key={k.title} className="pv-perk-card">
              <dt className="font-display text-base font-medium tracking-[-0.015em] pv-md:text-lg">{k.title}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{k.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>),
    menu: (<>
      <section id="menu" className={`scroll-mt-32 mx-auto px-5 py-16 pv-md:py-28 ${design.id === "editorial" ? "pv-editorial-menu max-w-6xl" : "max-w-4xl"}`}>
        <Reveal>
          <SectionHead center eyebrow={extra.menuTitle} title={`Scopri ${extra.menuTitle.toLowerCase()} di ${data.n}`} text={ai ? "Prezzi indicativi: li confermiamo insieme." : "Esempio: il listino definitivo lo inseriamo insieme."} />
          {plan?.menuNote && <p className="mt-3 text-center text-xs text-muted-foreground">{plan.menuNote}</p>}
        </Reveal>
        <div className="mt-8 flex justify-start overflow-x-auto px-0.5 pb-1 pv-sm:justify-center [scrollbar-width:none]">
          <div className="pv-tabs inline-flex min-w-max items-center gap-1 rounded-full border border-foreground/10 p-1 shadow-sm">
            {tabs.map((t, i) => (
              <button key={t} onClick={() => setTab(i)} aria-pressed={tab === i}
                className={`pv-menu-tab rounded-full px-5 py-2.5 text-sm font-semibold tracking-tight transition duration-300 ${tab === i ? "bg-foreground text-background shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{t}</button>
            ))}
          </div>
        </div>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Plus className="h-3 w-3" /></span>
          Tocca per aggiungere alla richiesta di prenotazione
        </p>
        <div key={tab} className="mt-7 border-t border-foreground/10">
          {(extra.menu[tabs[tab] ?? ""] ?? []).map((it, i) => {
            const on = picked.includes(it.name);
            return design.id === "editorial" ? (
              <article key={it.name} className="pv-menu-item pv-editorial-row pv-flip grid grid-cols-[5.5rem_1fr_auto] items-center gap-4 border-b border-foreground/10 py-5 pv-sm:grid-cols-[8rem_1fr_auto] pv-sm:gap-6" style={{ animationDelay: `${i * 90}ms` }}>
                <img src={gallery[i % gallery.length]} alt="" loading="lazy" referrerPolicy="no-referrer" className="pv-editorial-row-img aspect-square h-[5.5rem] w-[5.5rem] rounded-[calc(var(--radius)*2)] object-cover pv-sm:h-32 pv-sm:w-32" />
                <div className="min-w-0"><p className="font-display text-lg font-semibold tracking-tight pv-sm:text-xl">{it.name}</p><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{it.desc}</p></div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span className="pv-price font-display text-base font-semibold text-primary pv-sm:text-lg">{it.price}</span>
                  <button type="button" aria-pressed={on} aria-label={on ? `Rimuovi ${it.name} dalla prenotazione` : `Aggiungi ${it.name} alla prenotazione`} onClick={() => togglePick(it.name)} className={`pv-pick-btn ${on ? "pv-pick-btn-on" : ""}`}>{on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}</button>
                </div>
              </article>
            ) : (
              <article key={it.name} className="pv-menu-item pv-flip border-b border-foreground/10 py-5" style={{ animationDelay: `${i * 90}ms` }}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-3">
                      <p className="font-display text-lg font-semibold tracking-tight pv-md:text-xl">{it.name}</p>
                      <span aria-hidden="true" className="pv-dots" />
                      <span className="pv-price shrink-0 font-display text-base font-bold text-primary pv-md:text-lg">{it.price}</span>
                    </div>
                    <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">{it.desc}</p>
                  </div>
                  <button type="button" aria-pressed={on} aria-label={on ? `Rimuovi ${it.name} dalla prenotazione` : `Aggiungi ${it.name} alla prenotazione`} onClick={() => togglePick(it.name)} className={`pv-pick-btn mt-0.5 ${on ? "pv-pick-btn-on" : ""}`}>{on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}</button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </>),
    reviews: (<>
      <section id="recensioni" className="pv-band px-5 py-20 pv-md:py-28">
        <div className="mx-auto max-w-6xl">
          <SectionHead eyebrow={proof.some((r) => r.r) ? "Recensioni" : "Informazioni utili"} title={proof.some((r) => r.r) ? `Cosa dicono di ${data.n}` : `Dati su ${data.n}`} />
          <div className="mt-10 grid gap-x-10 gap-y-8 border-t border-foreground/12 pt-8 pv-md:grid-cols-2">
            {proof.map((r, i) => (
              <figure key={i} className={`pv-review-card flex flex-col border-b border-foreground/10 pb-8 ${i === 0 ? "pv-md:col-span-2" : ""}`}>
                <div className="flex items-center justify-between gap-3">
                  {r.r ? <Stars r={r.r} /> : <span className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Dato pubblico</span>}
                  {r.r && <span className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Recensione</span>}
                </div>
                <blockquote className={`pv-review-quote pv-prose mt-4 whitespace-pre-line leading-[1.6] text-foreground/90 ${i === 0 ? "text-lg pv-md:text-xl" : "text-sm pv-md:text-base"} line-clamp-6`}>{r.text}</blockquote>
                <figcaption className="mt-auto pt-5 text-sm font-medium text-foreground">{r.title}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    </>),
    mosaic: (<>
      <ParallaxShowcase name={data.n} category={data.c} city={town} images={gallery} mobile={(rootWidth || 390) < 768} />
      <section aria-label="Galleria" id={galleryId === "mosaic" ? "studio" : undefined} className="scroll-mt-32 mx-auto max-w-6xl px-5 py-20 pv-md:py-28">
        <div className="mb-10"><SectionHead center eyebrow={ttl("mosaic", 0, "Galleria")} title={ttl("mosaic", 1, "Uno sguardo da vicino")} text="Tocca una foto per ingrandirla." /></div>
        <Mosaic photos={gallery} onOpen={(i) => openLightbox(gallery, i, data.n)} />
      </section>
    </>),
    hours: (<>
      {data.h?.length ? (
        <section id="orari" className="scroll-mt-32 mx-auto max-w-3xl px-5 py-20 pv-md:py-28">
          <SectionHead center eyebrow="Orari" title="Quando trovarci" />
          {week.length > 0 && selectedDay && weekKnown ? (
            <div className="pv-card mt-10 overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-foreground/10 px-4 py-3.5 pv-sm:px-6">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className={`pv-live-dot ${live?.open ? "pv-live-open" : "pv-live-closed"}`} />
                  <span className="min-w-0 text-sm font-medium leading-snug" aria-live="polite">{live ? live.label : "Orari della settimana"}</span>
                </span>
                <span className="hidden shrink-0 items-center gap-1.5 text-[0.68rem] font-medium uppercase tracking-[0.12em] text-muted-foreground pv-sm:inline-flex"><CalendarDays strokeWidth={1.75} className="h-3.5 w-3.5" />Settimana</span>
              </div>
              <div className="grid grid-cols-7 gap-1 px-2 pb-1 pt-3.5 pv-sm:gap-2 pv-sm:px-6" role="tablist" aria-label="Giorni della settimana">
                {week.map((d, i) => (
                  <button key={d.offset} type="button" role="tab" aria-selected={i === hoursSel} aria-label={`${i === 0 ? "Oggi" : d.short} ${d.num} ${d.month}: ${d.hours}`} onClick={() => setHoursSel(i)}
                    className={`pv-day-chip flex min-w-0 flex-col items-center gap-1 rounded-xl border px-0.5 pb-2 pt-2 pv-sm:px-1 pv-sm:pb-2.5 ${i === hoursSel ? "pv-day-chip-on" : ""}`}>
                    <span className="text-[0.58rem] font-semibold uppercase tracking-normal pv-sm:text-[0.6rem] pv-sm:tracking-[0.1em]">{i === 0 ? "Oggi" : d.short}</span>
                    <span className="font-display text-base font-medium leading-none pv-sm:text-lg">{d.num}</span>
                    <span className={`h-1.5 w-1.5 rounded-full ${d.closed ? "bg-muted-foreground/35" : i === hoursSel ? "bg-primary-foreground" : "bg-success"}`} />
                  </button>
                ))}
              </div>
              <div className="px-4 pb-5 pt-4 pv-sm:px-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">{selectedDay.short} {selectedDay.num} {selectedDay.month}</p>
                    <p className={`mt-1 font-display text-xl font-medium tracking-tight pv-sm:text-2xl ${selectedDay.closed ? "text-muted-foreground" : ""}`}>{selectedDay.hours}</p>
                  </div>
                  {selectedDay.offset === 0 && live && !selectedDay.closed && (
                    <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium ${live.open ? "bg-success/15 text-success" : "bg-warning/20 text-foreground"}`}>{live.open ? "Aperto ora" : "Chiuso ora"}</span>
                  )}
                </div>
                <div className="mt-4 flex flex-col gap-2 pv-sm:flex-row">
                  <Button className="pv-cta min-w-0 flex-1" onClick={() => openWizard(picked, hoursBookDay)}><CalendarDays strokeWidth={1.75} />{selectedDay.closed ? "Prenota un altro giorno" : "Prenota per questo giorno"}</Button>
                  {tel ? <Button asChild variant="outline" className="pv-cta shrink-0"><a href={`tel:${tel}`}><Phone strokeWidth={1.75} />Chiama</a></Button> : wa ? <Button asChild variant="secondary" className="pv-cta shrink-0"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle strokeWidth={1.75} />WhatsApp</a></Button> : null}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-10 border-t border-foreground/12">
              {data.h.map((line) => {
                const isToday = !!today && line.toLowerCase().startsWith(today);
                const colonIdx = line.indexOf(":");
                const day = colonIdx >= 0 ? line.slice(0, colonIdx).trim() : line;
                const value = colonIdx >= 0 ? line.slice(colonIdx + 1).trim() : "";
                return (
                  <div key={line} className={`flex items-center justify-between gap-4 border-b border-foreground/12 py-4 ${isToday ? "font-medium text-primary" : ""}`}>
                    <span className="flex items-center gap-2 text-sm capitalize pv-md:text-base">{day}{isToday && <span className="text-[0.65rem] font-semibold uppercase tracking-[0.12em]">(oggi)</span>}</span>
                    {value && <span className="pv-price text-sm tabular-nums pv-md:text-base">{value}</span>}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </>),
    faq: (<>
      <section className="mx-auto max-w-3xl px-5 py-20 pv-md:py-28">
        <SectionHead eyebrow="Domande frequenti" title="Cose utili da sapere" />
        <div className="mt-9 border-t border-foreground/12">
          {faqs.map(([q, a], i) => (
            <div key={q} className="pv-faq-row border-b border-foreground/12">
              <button type="button" onClick={() => setFaq(faq === i ? null : i)} aria-expanded={faq === i} className="w-full py-5 text-left">
                <span className="flex items-start justify-between gap-4">
                  <span className="font-display text-base font-medium leading-snug tracking-[-0.015em] pv-md:text-lg">{q}</span>
                  <ChevronDown strokeWidth={1.75} className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${faq === i ? "rotate-180 text-primary" : ""}`} />
                </span>
                <span className={`grid transition-all duration-200 ${faq === i ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                  <span className="overflow-hidden"><span className="pv-prose block pt-3 text-sm leading-[1.6] text-muted-foreground pv-md:text-[0.95rem]">{a}</span></span>
                </span>
              </button>
            </div>
          ))}
        </div>
      </section>
    </>),
    contacts: (<>
      <section id="contatti" className="pv-band scroll-mt-32 px-5 py-20 pv-md:py-28">
        <div className="mx-auto grid max-w-6xl gap-12 pv-md:grid-cols-[1.05fr_0.95fr] pv-md:gap-16">
          <div>
            <SectionHead eyebrow={ttl("contacts", 0, "Contatti")} title={ttl("contacts", 1, `${sector.callFirst ? "Chiama" : "Vieni da"} {n}`)} />
            <dl className="mt-8 grid gap-5 border-t border-foreground/12 pt-6 pv-sm:grid-cols-2">
              <div>
                <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Indirizzo</dt>
                <dd className="mt-1 text-sm font-medium leading-snug">{data.a}</dd>
              </div>
              {tel && (
                <div>
                  <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Telefono</dt>
                  <dd className="mt-1 text-sm font-medium"><a href={`tel:${tel}`} className="underline decoration-foreground/30 underline-offset-4 hover:text-primary">{data.p}</a></dd>
                </div>
              )}
              {todayHours && (
                <div>
                  <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Oggi</dt>
                  <dd className="mt-1 text-sm font-medium leading-snug">{todayHours}</dd>
                </div>
              )}
              {(data.ig || data.fb) && (
                <div>
                  <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Social</dt>
                  <dd className="mt-1.5 flex gap-3">
                    {data.ig && <a href={data.ig} target="_blank" rel="noreferrer" aria-label="Instagram" className="text-foreground/80 transition hover:text-primary"><Instagram strokeWidth={1.75} className="h-5 w-5" /></a>}
                    {data.fb && <a href={data.fb} target="_blank" rel="noreferrer" aria-label="Facebook" className="text-foreground/80 transition hover:text-primary"><Facebook strokeWidth={1.75} className="h-5 w-5" /></a>}
                  </dd>
                </div>
              )}
            </dl>
            {wa && (
              <form noValidate className="mt-8 grid gap-4 border-t border-foreground/12 pt-8" onSubmit={(e) => {
                e.preventDefault();
                if (reqTrap.trim()) return;
                if (!req.name.trim()) { setReqError("Scrivi il tuo nome per sapere con chi stiamo parlando."); setReqSent(false); return; }
                if (!reqConsent) { setReqError("Spunta la casella privacy prima di aprire WhatsApp."); setReqSent(false); return; }
                setReqError(null);
                setReqSent(true);
                window.open(`${wa}?text=${encodeURIComponent(reqText)}`, "_blank", "noopener");
              }}>
                <div>
                  <p className="font-display text-lg font-medium tracking-tight">Richiesta rapida</p>
                  <p className="mt-1 text-sm text-muted-foreground">Compila due righe: il messaggio si apre direttamente su WhatsApp.</p>
                </div>
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="pv-req-website">Non compilare questo campo</label>
                  <input id="pv-req-website" tabIndex={-1} autoComplete="off" value={reqTrap} onChange={(e) => setReqTrap(e.target.value)} />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="pv-req-name" className="text-xs font-medium text-foreground">Nome e cognome</label>
                  <input id="pv-req-name" value={req.name} onChange={(e) => { setReq({ ...req, name: e.target.value }); if (reqError) setReqError(null); }} placeholder="Es. Marco Bianchi" autoComplete="name" className={fieldClass} />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="pv-req-when" className="text-xs font-medium text-foreground">{theme === "food" ? "Giorno e persone" : "Quando ti fa comodo"}</label>
                  <input id="pv-req-when" value={req.when} onChange={(e) => setReq({ ...req, when: e.target.value })} placeholder={theme === "food" ? "Es. sabato ore 20:30, 4 persone" : "Es. giovedì mattina"} className={fieldClass} />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="pv-req-msg" className="text-xs font-medium text-foreground">Messaggio</label>
                  <textarea id="pv-req-msg" value={req.msg} onChange={(e) => setReq({ ...req, msg: e.target.value })} rows={2} placeholder="Scrivi brevemente di cosa hai bisogno" className={`${fieldClass} h-auto min-h-20 resize-none py-2.5`} />
                </div>
                <label className="flex items-start gap-2.5 text-xs leading-relaxed text-muted-foreground">
                  <input type="checkbox" checked={reqConsent} onChange={(e) => { setReqConsent(e.target.checked); if (reqError) setReqError(null); }} className="mt-0.5 h-4 w-4 shrink-0 rounded border-foreground/25 accent-primary" />
                  <span>Ho letto l’<button type="button" onClick={() => setLegalOpen("privacy")} className="underline underline-offset-2 hover:text-foreground">informativa privacy</button> e acconsento a inviare la richiesta su WhatsApp.</span>
                </label>
                {reqError && <p role="alert" className="text-xs font-medium text-destructive">{reqError}</p>}
                {reqSent && !reqError && <p role="status" className="text-xs font-medium text-success">Richiesta pronta su WhatsApp. Controlla il messaggio e premi Invia nella chat.</p>}
                <Button type="submit" variant="whatsapp" className="pv-cta w-full pv-sm:w-fit"><Send strokeWidth={1.75} />Apri su WhatsApp</Button>
                {plan?.formHint && <p className="text-xs text-muted-foreground">{plan.formHint}</p>}
              </form>
            )}
          </div>
          <div className="flex h-full min-h-[24rem] flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2 text-sm font-medium leading-snug"><MapPin strokeWidth={1.75} className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0">{data.a}</span></p>
              <a href={directions} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-foreground/15 bg-card px-3.5 py-2 text-xs font-medium transition hover:border-primary hover:text-primary"><Navigation strokeWidth={1.75} className="h-3.5 w-3.5" />Indicazioni</a>
            </div>
            <div className="relative min-h-[20rem] flex-1 overflow-hidden rounded-[calc(var(--radius)*1.1)] bg-muted">
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
                <span className="flex flex-col items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground"><MapPin strokeWidth={1.75} className="h-5 w-5 text-primary" />{town}</span>
              </span>
              <iframe title={`Mappa di ${data.n}`} src={mapSrc} className="absolute inset-0 h-full w-full border-0" loading="lazy" />
            </div>
          </div>
        </div>
      </section>
    </>),
  };
  const teamBlock = order.find((item): item is InfoBlock => typeof item !== "string" && item.id === "team");
  const subpageHero = (eyebrow: string, title: string, imageIndex: number) => (
    <section data-pv-hero className="relative isolate flex min-h-[58vh] items-end overflow-hidden px-5 pb-16 pt-36 text-preview-hero pv-md:pb-24">
      <img src={gallery[imageIndex % gallery.length]} alt="" referrerPolicy="no-referrer" className="pv-kenburns absolute inset-0 -z-10 h-full w-full object-cover" />
      <div className="pv-media-overlay absolute inset-0 -z-10" />
      <div className="pv-media-copy mx-auto w-full max-w-5xl">
        <Eyebrow light>{eyebrow}</Eyebrow>
        <h1 className="pv-hero-split-title mt-4 font-display text-5xl font-bold pv-md:text-7xl"><SplitTitle text={title} /></h1>
      </div>
    </section>
  );

  // Mobile-first default avoids a desktop flash on phones; layout effect measures before paint.
  const width = rootWidth || 390;
  const responsiveClasses = [
    width >= 640 ? "pv-sm-up" : "",
    width >= 768 ? "pv-md-up" : "",
    width >= 1024 ? "pv-lg-up" : "",
    width < 768 ? "pv-mobile" : "",
  ].filter(Boolean).join(" ");

  const headerLinks = links.slice(1, 6);
  return (
    <MotionConfig reducedMotion="user">
    <PreviewScrollContainer.Provider value={embedded ? scrollContainer : undefined}>
    <div ref={(node) => { rootRef.current = node; if (embedded) scrollContainer.current = node?.parentElement ?? null; }} className={`pv-glass-bg pv-design-${design.id} pv-font-${design.font} pv-smooth overflow-x-clip bg-background pb-[calc(8.5rem+env(safe-area-inset-bottom))] text-foreground pv-md:pb-0 ${responsiveClasses} ${embedded ? "studio-preview relative min-h-full" : "min-h-screen"}`} style={design.palette as CSSProperties}
>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5">
        <motion.div className="h-full origin-left bg-primary" style={{ scaleX: pageProgress }} />
      </div>
      <header className={`pv-header fixed inset-x-0 top-0 z-40 border-b backdrop-blur-md transition-colors duration-300 ${overHero ? "border-white/10 bg-[#1b241d]/95 text-white" : "border-foreground/10 bg-background/95 text-foreground"}`}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-3 pv-md:px-10 pv-lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] pv-lg:px-14 pv-lg:py-4">
          <button type="button" onClick={() => jump()} className="min-h-11 min-w-0 text-left">
            <span className="block truncate text-[0.72rem] font-semibold uppercase tracking-[0.16em] pv-md:text-xs">{data.n}</span>
          </button>
          <nav aria-label="Navigazione principale" className="hidden items-center gap-7 pv-lg:flex">
            {headerLinks.map(([label, fn]) => (
              <button key={label} type="button" onClick={fn} className="min-h-11 whitespace-nowrap text-[0.68rem] font-medium uppercase tracking-[0.16em] opacity-85 transition-opacity hover:opacity-100">{label}</button>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2 justify-self-end">
            <button type="button" onClick={book} className="inline-flex min-h-11 items-center rounded-[2px] border border-current/40 px-4 text-[0.68rem] font-semibold uppercase tracking-[0.14em] transition-colors hover:border-current">Prenota</button>
            <button type="button" aria-label="Apri menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="pv-nav-icon -mr-2 grid h-11 w-11 place-items-center pv-lg:hidden"><Menu strokeWidth={1.5} className="h-6 w-6" /></button>
          </div>
        </div>
      </header>

      {/* MENU A TRE LINEE */}
      <div role="dialog" aria-label="Menu" aria-hidden={!menuOpen} className={`fixed inset-0 z-[55] transition-[visibility] duration-300 ${menuOpen ? "visible" : "invisible"}`}>
        <div onClick={() => setMenuOpen(false)} className={`absolute inset-0 bg-preview-shade/55 transition-opacity duration-300 ${menuOpen ? "opacity-100" : "opacity-0"}`} />
        <nav className={`absolute inset-y-0 right-0 flex w-[min(22rem,90cqw)] flex-col overflow-hidden bg-background p-5 transition-transform duration-300 ease-out pv-md:p-6 ${menuOpen ? "translate-x-0" : "translate-x-full"}`}>
          <div className="flex items-center justify-between gap-3 border-b border-foreground/10 pb-4">
            <div className="min-w-0"><span className="block truncate font-display text-lg font-medium tracking-tight">{data.n}</span><span className="block truncate text-[0.65rem] font-medium uppercase tracking-[0.12em] text-muted-foreground">{data.c} · {town}</span></div>
            <button type="button" aria-label="Chiudi menu" onClick={() => setMenuOpen(false)} className="pv-nav-icon grid h-11 w-11 shrink-0 place-items-center rounded-full border border-foreground/12 bg-background"><X strokeWidth={1.75} className="h-5 w-5" /></button>
          </div>
          <ul className="mt-4 grid min-h-0 flex-1 content-start gap-1 overflow-y-auto">
            {links.map(([l, fn], i) => (
              <li key={`${i}-${l}`}>
                <button type="button" onClick={fn} className="flex w-full items-center justify-between rounded-lg px-2 py-3 text-left font-display text-xl font-medium tracking-tight transition hover:bg-muted hover:text-primary">
                  <span className="truncate">{l}</span>
                  <ChevronRight strokeWidth={1.75} className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 grid gap-2 border-t border-foreground/10 pt-4">
            {wa && <Button asChild variant="whatsapp" className="pv-cta w-full"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle strokeWidth={1.75} />WhatsApp</a></Button>}
            {tel && <Button asChild variant="secondary" className="pv-cta w-full"><a href={`tel:${tel}`}><Phone strokeWidth={1.75} />{data.p}</a></Button>}
          </div>
        </nav>
      </div>

      {/* TRANSIZIONE TRA PAGINE */}
      <div aria-hidden className={`pointer-events-none fixed inset-0 z-50 grid place-items-center bg-primary text-primary-foreground transition-transform duration-500 ease-[cubic-bezier(.77,0,.18,1)] ${curtain ? "translate-y-0" : "-translate-y-full"}`}>
        <span className={`font-display text-3xl font-bold transition-all duration-500 ${curtain ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}>{data.n}</span>
      </div>


      {page === "storia" ? (
        <div key="storia" className="pv-page-in relative z-10">
          <section data-pv-hero className="relative isolate flex min-h-[76vh] items-end overflow-hidden px-5 pb-20 pt-36 text-preview-hero">
            <img src={gallery[1 % gallery.length]} alt="" referrerPolicy="no-referrer" className="pv-kenburns absolute inset-0 -z-10 h-full w-full object-cover" />
            <div className="pv-media-overlay absolute inset-0 -z-10" />
            <div className="pv-media-copy mx-auto w-full max-w-5xl">
              <Eyebrow light>La nostra storia</Eyebrow>
              <h1 className="pv-hero-split-title mt-4 font-display text-5xl font-bold pv-md:text-7xl"><SplitTitle text={data.n} /></h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed opacity-90">{summary ?? extra.story}</p>
            </div>
          </section>
          <section className="mx-auto max-w-4xl px-6 py-16 pv-md:px-5 pv-md:py-28">
            <div className="relative ml-2 border-l border-primary/25 pl-8">
              {story.map(([title, text], i) => (
                <div key={`${i}-${title}`} className="relative mb-14 last:mb-0">
                  <span className="absolute -left-[42.5px] top-0.5 grid h-5 w-5 place-items-center rounded-full bg-primary shadow-glow ring-4 ring-background"><span className="h-2 w-2 rounded-full bg-primary-foreground" /></span>
                  <Reveal from="up" delay={i * 90}>
                    <p className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.18em] text-primary">Capitolo {i + 1}</p>
                    <h3 className="mt-5 font-display text-2xl font-bold tracking-tight pv-md:text-3xl">{title}</h3>
                    <p className="mt-2 leading-relaxed text-muted-foreground">{text.replace("{city}", data.t || "città")}</p>
                    {gallery[i + 2] && <Tilt max={8} className="mt-5 overflow-hidden rounded-[1.25rem] border border-foreground/5 shadow-card"><img src={gallery[i + 2]} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-56 w-full object-cover pv-md:h-72" /></Tilt>}
                  </Reveal>
                </div>
              ))}
            </div>
            <p className="mt-10 text-center text-xs text-muted-foreground">{ai ? "Testo in bozza: confermiamo insieme ogni dettaglio." : "Testo di esempio: la storia vera la scriviamo insieme a te."}</p>
            <div className="mt-8 text-center"><Button size="lg" className="pv-cta shadow-glow" onClick={() => go("menu")}>{/^(il|la|i|le|gli|lo|l['’])\s+/i.test(extra.menuTitle.trim()) ? `Scopri ${extra.menuTitle.toLowerCase()} →` : `Scopri: ${extra.menuTitle} →`}</Button></div>
          </section>
        </div>
      ) : page === "menu" ? (
        <div key="menu" className="pv-page-in relative z-10">
          <section data-pv-hero className="pv-media-copy relative isolate flex min-h-[62vh] flex-col justify-end overflow-hidden px-5 pb-16 pt-36 text-center text-preview-hero">
            <img src={gallery[2 % gallery.length]} alt="" referrerPolicy="no-referrer" className="pv-kenburns absolute inset-0 -z-10 h-full w-full object-cover" />
            <div className="pv-media-overlay absolute inset-0 -z-10" />
            <Eyebrow light center>{extra.menuTitle}</Eyebrow>
            <h1 className="pv-hero-split-title mt-4 font-display text-5xl font-bold pv-md:text-7xl"><SplitTitle text={extra.menuTitle} /></h1>
            <div className="mt-8 flex flex-wrap justify-center gap-2">{tabs.map((t, ti) => <button key={`${ti}-${t}`} type="button" onClick={() => document.getElementById(`m-${ti}`)?.scrollIntoView({ behavior: "smooth" })} className="pv-menu-tab flex items-center rounded-full border border-white/25 bg-preview-shade/35 px-4 py-1.5 text-sm font-medium text-preview-hero backdrop-blur-md transition hover:border-white/50 hover:bg-preview-shade/55">{t}</button>)}</div>
          </section>
          <div className="mx-auto max-w-4xl px-5 py-16 pv-md:py-24">
            {tabs.map((t, ti) => (
              <section key={`${ti}-${t}`} id={`m-${ti}`} className="mb-16 scroll-mt-32">
                <Reveal from="left"><h2 className="flex items-center gap-4 font-display text-2xl font-bold tracking-tight pv-md:text-4xl">{t}<span className="h-px flex-1 bg-gradient-to-r from-primary to-transparent" /></h2></Reveal>
                <div className="mt-6 grid gap-4 pv-md:grid-cols-2">
                  {(extra.menu[t] ?? []).map((it, i) => {
                    const on = picked.includes(it.name);
                    return (
                      <Reveal key={`${ti}-${i}-${it.name}`} from="zoom" delay={i * 110} className="h-full">
                        <SpotlightCard className="h-full overflow-hidden rounded-[calc(var(--radius)*1.1)]"><div className="pv-card pv-lift group flex h-full gap-4 p-3.5">
                          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-[1.1rem]"><img src={gallery[(ti + i) % gallery.length]} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" /></div>
                          <div className="flex min-w-0 flex-1 flex-col py-0.5">
                            <div className="flex items-start justify-between gap-2"><p className="min-w-0 font-display font-semibold leading-snug">{it.name}</p><span className="pv-price shrink-0 rounded-full bg-primary/10 px-2.5 py-1 font-display text-xs font-bold text-primary">{it.price}</span></div>
                            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{it.desc}</p>
                            <div className="mt-auto pt-3">
                              <button type="button" aria-pressed={on} aria-label={on ? `Rimuovi ${it.name} dalla prenotazione` : `Aggiungi ${it.name} alla prenotazione`} onClick={() => togglePick(it.name)} className={`pv-add-pill ${on ? "pv-add-pill-on" : ""}`}>{on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}{on ? "Aggiunto" : "Aggiungi"}</button>
                            </div>
                          </div>
                        </div></SpotlightCard>
                      </Reveal>
                    );
                  })}
                </div>
              </section>
            ))}
            <p className="text-center text-xs text-muted-foreground">{ai ? "Prezzi indicativi: li confermiamo insieme." : "Voci e prezzi di esempio: il listino vero lo inseriamo insieme."}</p>
          </div>
        </div>
      ) : page === "servizi" ? (
        <div key="servizi" className="pv-page-in relative z-10">
          {subpageHero("Servizi", ttl("services", 0, "Cosa facciamo"), 1)}
          {blocks.services}
          {blocks.perks}
        </div>
      ) : page === "team" ? (
        <div key="team" className="pv-page-in relative z-10">
          {subpageHero("Il team", teamBlock ? fill(teamBlock.title) : `Le persone dietro ${data.n}`, 2)}
          {teamBlock ? info(teamBlock) : (
            <section aria-label="Il team" className="mx-auto max-w-5xl px-5 py-16 pv-md:py-24">
              <p className="mx-auto mb-10 max-w-2xl text-center text-base leading-relaxed text-muted-foreground">Un primo sguardo a chi ti accoglie e si occupa del tuo servizio.</p>
              <div className="grid gap-4 pv-sm:grid-cols-3">
                {STAFF[theme].map(([title, text]) => (
                  <article key={title} className="pv-card p-6">
                    <Users strokeWidth={1.5} className="h-6 w-6 text-primary" />
                    <h2 className="mt-5 font-display text-xl font-semibold tracking-tight">{title}</h2>
                    <p className="pv-prose mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
                  </article>
                ))}
              </div>
              <p className="mt-8 text-center text-xs text-muted-foreground">Nomi e ruoli sono da personalizzare con l’attività.</p>
            </section>
          )}
        </div>
      ) : page === "contatti" ? (
        <div key="contatti" className="pv-page-in relative z-10">
          {subpageHero("Contatti", ttl("contacts", 0, "Come raggiungerci"), 3)}
          {blocks.hours}
          {blocks.contacts}
        </div>
      ) : (<div key="home" className="pv-page-in">
      {/* HERO: video fissato a schermo intero, riprodotto indipendentemente dallo scroll */}
      <CinematicHero name={data.n} label={`${data.c} · ${town}`} place={`${town}${now ? ` · ${now.getFullYear()}` : ""}`} video={heroVideo} poster={heroPoster} theme={theme} embedded={embedded}>
        <div className="pv-drop mt-5 max-w-xl text-base leading-relaxed text-preview-hero/90 pv-md:text-lg">{heroText}</div>
        {heroFacts}{heroActions}
      </CinematicHero>

      <div className="pv-sheet relative z-10 overflow-clip">

      {/* BARRA RAPIDA */}
      <nav aria-label="Azioni rapide" className="border-b border-foreground/5 bg-card/60">
        <div className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-3.5 text-sm [scrollbar-width:none] pv-md:justify-center pv-md:px-5 [&::-webkit-scrollbar]:hidden">
          <button onClick={() => { const el = document.getElementById("menu"); if (el) el.scrollIntoView({ behavior: "smooth" }); else go("menu"); }} className="pv-quick-action inline-flex shrink-0 items-center gap-2 rounded-full border border-foreground/10 bg-background/70 px-4 py-2 font-semibold tracking-tight shadow-sm transition hover:border-primary hover:bg-primary hover:text-primary-foreground">{extra.menuTitle}</button>
          {tel && <a href={`tel:${tel}`} className="pv-quick-action flex shrink-0 items-center gap-2 rounded-full border border-foreground/10 bg-background/70 px-4 py-2 font-semibold tracking-tight shadow-sm transition hover:border-primary hover:bg-primary hover:text-primary-foreground"><Phone className="h-4 w-4" />Chiama</a>}
          <a href={directions} target="_blank" rel="noreferrer" className="pv-quick-action flex shrink-0 items-center gap-2 rounded-full border border-foreground/10 bg-background/70 px-4 py-2 font-semibold tracking-tight shadow-sm transition hover:border-primary hover:bg-primary hover:text-primary-foreground"><Navigation className="h-4 w-4" />Indicazioni</a>
          <button onClick={() => (document.getElementById("orari") ?? document.getElementById("contatti"))?.scrollIntoView({ behavior: "smooth" })} className="pv-quick-action flex shrink-0 items-center gap-2 rounded-full border border-foreground/10 bg-background/70 px-4 py-2 font-semibold tracking-tight shadow-sm transition hover:border-primary hover:bg-primary hover:text-primary-foreground"><Clock className="h-4 w-4" />Orari e contatti</button>
        </div>
      </nav>

      {/* TRUST BAR */}
      <section aria-label="In sintesi" className="border-b border-foreground/10 bg-background">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-6 px-5 py-7 pv-md:grid-cols-4 pv-md:gap-x-10 pv-md:py-9">
          {([
            [data.v > 0 ? `${data.r.toFixed(1)} / 5` : "Nuova pagina", data.v > 0 ? `${data.v} recensioni pubbliche` : "Nessuna recensione caricata"],
            [data.c, `a ${town}`],
            [todayHours ? "Oggi" : "Orari", todayHours ?? "Su richiesta"],
            [tel ? "Telefono" : "Contatti", data.p ?? "Modulo in pagina"],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">{k}</dt>
              <dd className="pv-trust-dd mt-1 font-display text-base font-medium leading-snug tracking-[-0.015em] tabular-nums pv-md:text-lg">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <VideoCarousel slides={videoSlides} />

      {sector.callFirst && tel && (
        <section aria-label="Chiamata rapida" className="border-b border-primary/20 bg-primary text-primary-foreground">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-6 pv-sm:flex-row pv-sm:items-center pv-sm:justify-between">
            <p className="font-display text-lg font-medium tracking-tight pv-md:text-xl">Hai un guasto adesso? Chiamaci e spiegaci il problema.</p>
            <Button asChild size="lg" variant="secondary" className="pv-cta shrink-0"><a href={`tel:${tel}`}><Phone strokeWidth={1.75} />{data.p}</a></Button>
          </div>
        </section>
      )}

      {order.map((k) => typeof k === "string" ? <Fragment key={k}>{blocks[k]}</Fragment> : <Fragment key={k.id}>{info(k)}</Fragment>)}

      </div>
      </div>)}

      {/* CTA */}
      <section className="px-4 pb-8 pt-16 pv-md:px-6 pv-md:pb-12 pv-md:pt-24">
        <div className="pv-cta-panel relative isolate mx-auto max-w-6xl overflow-hidden rounded-[calc(var(--radius)*1.25)] bg-preview-shade text-preview-hero">
          <div aria-hidden="true" className="absolute inset-0 -z-10">
            <AlwaysOnVideo src={MOOD_VIDEOS[theme]} poster={gallery[gallery.length - 1]!} lazy />
            <div className="pv-editorial-overlay absolute inset-0" />
          </div>
          <div className="grid gap-8 p-7 pv-sm:p-10 pv-md:grid-cols-[1.15fr_0.85fr] pv-md:items-end pv-md:p-14">
            <div className="min-w-0">
              <p className="pv-eyebrow text-xs font-medium uppercase tracking-[0.14em] text-white/80">{data.c} · {town}</p>
              <h2 className="mt-4 max-w-xl text-balance font-display text-[2rem] font-medium leading-[1.06] tracking-[-0.025em] text-white pv-md:text-5xl">{copy.cta}</h2>
              <p className="pv-prose mt-4 text-sm leading-relaxed text-white/85 pv-md:text-base">Scrivici o chiamaci per verificare orari, disponibilità e indicazioni.</p>
            </div>
            <div className="flex flex-col gap-3">
              {wa && <Button asChild size="lg" variant="whatsapp" className="pv-cta w-full"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle strokeWidth={1.75} />Scrivici su WhatsApp</a></Button>}
              {tel && <Button asChild size="lg" variant="outline" className="pv-cta pv-hero-ghost w-full"><a href={`tel:${tel}`}><Phone strokeWidth={1.75} />Chiama · {data.p}</a></Button>}
              {!wa && !tel && <Button size="lg" className="pv-cta w-full" onClick={book}><CalendarDays strokeWidth={1.75} />{copy.cta}</Button>}
            </div>
          </div>
          <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/15 px-7 py-4 text-xs font-medium text-white/80 pv-sm:px-10 pv-md:px-14">
            {data.v > 0 && <span className="inline-flex items-center gap-2"><Stars r={data.r} /><span className="font-semibold text-white tabular-nums">{data.r.toFixed(1)}</span> · {data.v} recensioni</span>}
            <span className="inline-flex items-center gap-1.5"><MapPin strokeWidth={1.75} className="h-3.5 w-3.5 shrink-0" />{data.a}</span>
          </div>
        </div>
      </section>
      {/* DEMO ACTIVATION CONTROL */}
      <PreviewActivation name={data.n} />
      {/* END DEMO ACTIVATION CONTROL */}
      <footer className="relative z-10 border-t border-foreground/12 bg-background text-foreground">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 pv-sm:grid-cols-2 pv-md:grid-cols-[1.2fr_1fr_1fr_1fr] pv-md:px-6 pv-md:py-16">
          <div className="min-w-0">
            <p className="font-display text-lg font-medium tracking-tight">{data.n}</p>
            <p className="mt-1 text-sm text-muted-foreground">{data.c} · {town}</p>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">P.IVA e dati fiscali: da inserire al momento della pubblicazione.</p>
          </div>
          <div className="min-w-0 text-sm">
            <p className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Dove siamo</p>
            <p className="mt-3 leading-relaxed">{data.a}</p>
            <a href={directions} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-medium underline underline-offset-4 hover:text-primary">Apri sulla mappa</a>
          </div>
          <div className="min-w-0 text-sm">
            <p className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Orari</p>
            {data.h?.length ? (
              <ul className="mt-3 space-y-1 text-xs leading-relaxed text-muted-foreground">
                {data.h.slice(0, 7).map((line) => <li key={line}>{line}</li>)}
              </ul>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Orari da confermare su contatto diretto.</p>
            )}
          </div>
          <div className="min-w-0 text-sm">
            <p className="text-[0.68rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Contatti</p>
            <ul className="mt-3 space-y-2 text-xs">
              {tel && <li><a href={`tel:${tel}`} className="font-medium underline underline-offset-4 hover:text-primary">{data.p}</a></li>}
              {wa && <li><a href={wa} target="_blank" rel="noreferrer" className="text-muted-foreground underline underline-offset-4 hover:text-primary">WhatsApp</a></li>}
              {data.ig && <li><a href={data.ig} target="_blank" rel="noreferrer" className="text-muted-foreground underline underline-offset-4 hover:text-primary">Instagram</a></li>}
              {data.fb && <li><a href={data.fb} target="_blank" rel="noreferrer" className="text-muted-foreground underline underline-offset-4 hover:text-primary">Facebook</a></li>}
            </ul>
          </div>
        </div>
        <div className="border-t border-foreground/10">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-5 text-xs text-muted-foreground pv-sm:flex-row pv-sm:items-center pv-sm:justify-between pv-md:px-6">
            <p>© {new Date().getFullYear()} {data.n} · {town}</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <button type="button" onClick={() => setLegalOpen("privacy")} className="underline-offset-4 hover:text-foreground hover:underline">Privacy policy</button>
              <button type="button" onClick={() => setLegalOpen("cookie")} className="underline-offset-4 hover:text-foreground hover:underline">Cookie policy</button>
            </div>
          </div>
          {!photos && data.sx && (data.sx.photos.length > 0 || data.sx.video) && (
            <div className="mx-auto max-w-6xl px-5 pb-5 text-[0.7rem] text-muted-foreground pv-md:px-6">
              Foto e video da <a href="https://pixabay.com" target="_blank" rel="noreferrer" className="underline underline-offset-2">Pixabay</a>{" — "}
              {Array.from(new Map([...(data.sx.video ? [data.sx.video] : []), ...data.sx.photos].map((m) => [m.by, m])).values()).slice(0, 6).map((m, i) => (
                <span key={m.by}>{i ? ", " : ""}<a href={m.url} target="_blank" rel="noreferrer" className="hover:underline">{m.by}</a></span>
              ))}
            </div>
          )}
        </div>
      </footer>

      {/* INFORMATIVA PRIVACY / COOKIE */}
      {legalOpen && (
        <div role="dialog" aria-modal="true" aria-label={legalOpen === "privacy" ? "Informativa privacy" : "Cookie policy"} className="pv-fade-in fixed inset-0 z-[90] grid place-items-center bg-preview-shade/60 p-4" onClick={() => setLegalOpen(null)}>
          <div className="relative w-full max-w-lg rounded-2xl border border-foreground/12 bg-background p-6 text-foreground pv-md:p-8" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="Chiudi informativa" onClick={() => setLegalOpen(null)} className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full border border-foreground/12 bg-background hover:bg-muted"><X strokeWidth={1.75} className="h-4 w-4" /></button>
            <h3 className="font-display text-xl font-medium tracking-tight">{legalOpen === "privacy" ? "Informativa privacy" : "Cookie policy"}</h3>
            <p className="pv-prose mt-3 text-sm leading-relaxed text-muted-foreground">
              {legalOpen === "privacy"
                ? `Questa è un’anteprima dimostrativa per ${data.n}. Il modulo rapido non salva i tuoi dati su server esterni: prepara un messaggio che scegli tu di inviare tramite WhatsApp. Prima della pubblicazione definitiva vanno inseriti titolare del trattamento, indirizzo email PEC/contatto e testo legale completo.`
                : "Questa anteprima utilizza solo risorse tecniche necessarie al funzionamento della pagina e non installa cookie pubblicitari o di profilazione. Eventuali mappe esterne OpenStreetMap caricate in pagina seguono le rispettive informative."}
            </p>
            <Button type="button" variant="secondary" className="pv-cta mt-6" onClick={() => setLegalOpen(null)}>Chiudi</Button>
          </div>
        </div>
      )}


      {/* PRENOTAZIONE (Cal.com) */}
      {bookOpen && (
        <div role="dialog" aria-modal="true" aria-label="Prenota" className="pv-fade-in fixed inset-0 z-[60] grid place-items-center bg-preview-shade/60 p-4" onClick={() => setBookOpen(false)}>
          <div className="pv-glass relative w-full max-w-3xl overflow-hidden rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="Chiudi" onClick={() => setBookOpen(false)} className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full border border-foreground/12 bg-background"><X strokeWidth={1.75} className="h-4 w-4" /></button>
            {cal ? <iframe title="Prenotazione" src={cal} className="h-[75vh] w-full border-0 bg-background" /> : (
              <div className="p-8 text-center">
                <CalendarDays strokeWidth={1.75} className="mx-auto h-8 w-8 text-primary" />
                <h3 className="mt-3 font-display text-2xl font-medium">{copy.cta}</h3>
                <p className="mt-2 text-sm text-muted-foreground">Scegli il modo più comodo: ti confermiamo giorno e ora.</p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {wa && <Button asChild variant="whatsapp"><a href={`${wa}?text=${encodeURIComponent(`Ciao, vorrei prenotare da ${data.n}.`)}`} target="_blank" rel="noreferrer"><MessageCircle strokeWidth={1.75} />WhatsApp</a></Button>}
                  {tel && <Button asChild variant="secondary"><a href={`tel:${tel}`}><Phone strokeWidth={1.75} />Chiama</a></Button>}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHAT IA (Typebot) */}
      <div className={`pv-chat-launcher fixed bottom-[5.5rem] right-3 z-40 flex flex-col items-end gap-3 pv-md:bottom-6 pv-md:right-6 ${picked.length > 0 ? "pv-chat-raised" : ""}`}>
        {chatOpen && (
          <div role="dialog" aria-label="Assistente" className="pv-glass pv-chat-panel flex h-[28rem] w-[min(22rem,calc(100cqw_-_1.5rem))] flex-col overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between gap-2 bg-primary px-3.5 py-3 text-primary-foreground">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15"><Bot strokeWidth={1.75} className="h-4 w-4" /></span>
                <span className="min-w-0"><span className="block truncate text-sm font-medium leading-tight">Assistente di {data.n}</span><span className="block text-[0.62rem] font-medium uppercase tracking-[0.12em] opacity-80">Informazioni rapide</span></span>
              </span>
              <button type="button" aria-label="Chiudi chat" onClick={() => setChatOpen(false)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"><X strokeWidth={1.75} className="h-4 w-4" /></button>
            </div>
            {bot ? <iframe title="Chat" src={bot} className="flex-1 border-0 bg-background" /> : (<>
              <div ref={chatScrollRef} className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain bg-background p-3 text-sm">
                <div className="flex items-end gap-2">
                  <p className="max-w-[85%] rounded-2xl rounded-bl-sm border border-foreground/10 bg-card px-3.5 py-2.5 leading-relaxed">Ciao! Chiedimi orari, indirizzo o come prenotare.</p>
                </div>
                {chat.map((m, i) => m.me ? (
                  <p key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 leading-relaxed text-primary-foreground">{m.t}</p>
                ) : (
                  <div key={i} className="flex items-end gap-2">
                    <p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-bl-sm border border-foreground/10 bg-card px-3.5 py-2.5 leading-relaxed">{m.t}</p>
                  </div>
                ))}
                {chatBusy && (
                  <div className="flex items-end gap-2" aria-label="L’assistente sta scrivendo">
                    <span className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-foreground/10 bg-card px-4 py-3.5"><span className="pv-typing-dot" /><span className="pv-typing-dot" /><span className="pv-typing-dot" /></span>
                  </div>
                )}
              </div>
              <div className="flex gap-1.5 overflow-x-auto border-t border-foreground/10 bg-background px-2.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button type="button" onClick={() => openWizard(picked)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground transition hover:opacity-90"><CalendarDays strokeWidth={1.75} className="h-3.5 w-3.5" />Prenota</button>
                {QUICK_CHAT.map((q) => <button key={q} type="button" disabled={chatBusy} onClick={() => send(q)} className="inline-flex h-9 shrink-0 items-center rounded-full border border-foreground/12 bg-card px-3.5 text-xs font-medium transition hover:border-primary hover:text-primary disabled:opacity-50">{q}</button>)}
              </div>
              <form className="flex items-center gap-2 border-t border-foreground/10 bg-background p-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <input aria-label="Messaggio" value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Scrivi una domanda…" className="h-11 min-w-0 flex-1 rounded-full border border-foreground/15 bg-background px-4 text-sm outline-hidden transition placeholder:text-muted-foreground/75 focus:border-primary focus:ring-2 focus:ring-primary/20" />
                <Button type="submit" size="icon" aria-label="Invia" disabled={chatBusy || !ask.trim()} className="h-11 w-11 shrink-0 rounded-full"><Send strokeWidth={1.75} /></Button>
              </form>
            </>)}
          </div>
        )}
        <button type="button" aria-label="Apri chat" aria-expanded={chatOpen} onClick={() => { setChatOpen((o) => !o); setChatSeen(true); }} className="pv-chat-fab relative grid h-12 w-12 place-items-center rounded-full bg-primary text-primary-foreground transition hover:opacity-90 pv-md:h-14 pv-md:w-14">
          {chatOpen ? <X strokeWidth={1.75} className="h-5 w-5" /> : <MessageCircle strokeWidth={1.75} className="h-5 w-5" />}
          {!chatOpen && !chatSeen && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-background bg-accent" />}
        </button>
      </div>

      {/* SELEZIONE MENU */}
      {picked.length > 0 && (
        <div className="pv-tray-wrap fixed inset-x-0 bottom-6 z-30 flex justify-center px-3 pv-md:pr-24">
          <div className="pv-tray pv-tray-in flex w-full max-w-md items-center gap-2.5 rounded-2xl border border-foreground/12 bg-background py-2 pl-2.5 pr-2">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary font-display text-sm font-medium text-primary-foreground" aria-hidden="true">{picked.length}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium leading-tight">{picked.length === 1 ? picked[0] : `${picked.length} voci selezionate`}</p>
              <p className="truncate text-xs text-muted-foreground">{picked.length === 1 ? "Pronta da inviare" : picked.join(" · ")}</p>
            </div>
            <button type="button" aria-label="Svuota selezione" onClick={() => setPicked([])} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"><Trash2 strokeWidth={1.75} className="h-4 w-4" /></button>
            <Button size="sm" className="pv-cta shrink-0 px-4" onClick={() => openWizard(picked)}>Prenota<ArrowRight strokeWidth={1.75} /></Button>
          </div>
        </div>
      )}

      {/* PRENOTAZIONE INTERATTIVA */}
      {wizard && (
        <BookingWizard key="wizard" name={data.n} theme={theme} menu={extra.menu} services={copy.services} wa={wa} tel={tel}
          initialItems={wizard.items} initialDay={wizard.day} closedDays={weekKnown ? week.filter((d) => d.closed).map((d) => d.offset) : []}
          onClose={() => setWizard(null)} />
      )}

      {/* LIGHTBOX FOTO */}
      {lightbox && (
        <Lightbox photos={lightbox.photos} index={Math.max(0, Math.min(lightbox.index, lightbox.photos.length - 1))} label={lightbox.label}
          onIndex={(index) => setLightbox((cur) => (cur ? { ...cur, index } : cur))} onClose={() => setLightbox(null)} />
      )}

      {/* STICKY MOBILE */}
      <motion.div
        className={`pv-sticky-actions fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 gap-2 border-t bg-background p-3 pv-md:hidden ${design.id === "editorial" ? "pv-editorial-actions" : ""}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 30, delay: 0.12 }}
      >
        {design.id === "editorial" ? (
          <>
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} transition={{ type: "spring", stiffness: 400, damping: 25 }}><Button className="w-full" variant="outline" onClick={() => (page === "home" && document.getElementById("menu") ? jump("menu") : go("menu"))}><UtensilsCrossed strokeWidth={1.75} />{extra.menuTitle}</Button></motion.div>
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} transition={{ type: "spring", stiffness: 400, damping: 25 }}><Button className="w-full" onClick={book}><CalendarDays strokeWidth={1.75} />Prenota</Button></motion.div>
          </>
        ) : (
          <>
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} transition={{ type: "spring", stiffness: 400, damping: 25 }}>{tel ? <Button className="w-full" asChild><a href={`tel:${tel}`}><Phone strokeWidth={1.75} />Chiama</a></Button> : <Button className="w-full" asChild variant="outline"><a href={directions}><Navigation strokeWidth={1.75} />Indicazioni</a></Button>}</motion.div>
            <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} transition={{ type: "spring", stiffness: 400, damping: 25 }}>{wa ? <Button className="w-full" asChild variant="whatsapp"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle strokeWidth={1.75} />WhatsApp</a></Button> : <Button className="w-full" asChild variant="secondary"><a href={directions} target="_blank" rel="noreferrer"><Navigation strokeWidth={1.75} />Mappa</a></Button>}</motion.div>
          </>
        )}
      </motion.div>
    </div>
    </PreviewScrollContainer.Provider>
    </MotionConfig>
  );
}
