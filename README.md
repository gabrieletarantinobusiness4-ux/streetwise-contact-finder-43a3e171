# LeadHunter

App web per trovare attività locali italiane senza sito web, generare e verificare anteprime sito personalizzate, gestire la pipeline CRM e approvare email di outreach via Discord.

## Stack principale

- **Frontend**: React 19, TanStack Start / Router / Query, TypeScript, Tailwind CSS 4, Radix UI
- **Backend / Dati**: Supabase (Auth, Postgres, RLS, Storage), server functions TanStack Start
- **Mappe e ricerca gratuita**: PagineGialle (elenco pubblico), OpenStreetMap (Nominatim / Overpass) e ricerca opzionale Apify
- **Export e anteprime**: Vite + React standalone esportabile in ZIP, pubblicazione opzionale Vercel
- **Test**: Vitest

## Avvio locale

Il progetto usa **Bun** (`bun.lock`):

```sh
bun install
bun run dev
```

Comandi utili:

```sh
bun test          # esegue i test automatici (Vitest)
bun run lint      # controllo ESLint
bun run build     # build di produzione
```

## Flusso agenti (3 pulsanti affiancati nel Lead Finder)

1. **Trova leads**: scansiona la città/provincia inserita usando PagineGialle e OpenStreetMap (capoluogo per primo, fallback automatico se l'elenco comuni Overpass non risponde, rispetto delle categorie selezionate). Salva fino a **20** nuovi lead senza sito nel CRM e avvia la ricerca email gratuita.
2. **Correggi le anteprime**: prende fino a **20** lead del CRM non ancora verificati, genera i testi mancanti con AI, li revisiona contro i fatti reali del lead, controlla l'impaginazione su telefono (`390px`) e desktop (`1280px`) e salva l'esito (`previewCheck`) su ogni lead.
3. **Scrivi le email e invia su Discord**: prepara fino a **20** bozze per i lead che hanno email pubblica, nessun sito e anteprima verificata, poi le invia al canale Discord configurato. **Nessuna email parte ai clienti senza approvazione individuale.**

## Variabili ambiente server (principali)

Configura solo lato server (mai nel codice browser):

- `GROQ_API_KEY`: chiave Groq per riscrivere bozze su richiesta *(supportata anche la chiave legacy precedente finché non viene rinominata)*
- `BREVO_API_KEY` / `GOOGLE_MAIL_API_KEY` / `LOVABLE_API_KEY`: invio email tramite connettori
- `DISCORD_API_KEY`: integrazione bot Discord (endpoint interazioni: `https://<app-host>/api/public/discord/interactions`)
- Provider gratuiti opzionali per la ricerca email: `TAVILY_API_KEY`, `EXA_API_KEY`, `SERPER_API_KEY`, `SERPAPI_API_KEY`, `HUNTER_API_KEY`, `SCRAPERAPI_KEY`, `FIRECRAWL_API_KEY`
- `APIFY_API_KEY`: ricerca Google Maps opzionale (tetto 100 attività per ricerca)
- `PIXABAY_API_KEY`: media stock di settore
- `VERCEL_API_TOKEN`: pubblicazione opzionale dei siti esportati

### Ridurre i crediti AI Lovable (chiave personale)

Impostando `OPENROUTER_API_KEY` come **secret server** (mai con prefisso `VITE_`), generazione e revisione testi, chat Studio, coach vendite e miglioramento foto passano a OpenRouter e non consumano crediti AI Lovable. Ogni richiesta OpenRouter imposta un tetto al numero di token generati: 2.200 per nuovi testi, 2.400 per revisioni e chat, 800 per il coach e 2.048 per immagini; il limite assoluto è 2.400 token per richiesta. Senza la chiave, resta attivo il provider Lovable già configurato. Le risposte AI valide e le foto migliorate vengono salvate e riutilizzate; l’agente salta anche la revisione dei testi se non sono cambiati.

Modelli predefiniti economici, modificabili con i rispettivi secret server:

- `OPENROUTER_PREVIEW_MODEL`: `openai/gpt-4.1-mini` per testi e revisione
- `OPENROUTER_STUDIO_MODEL`: opzionale, per la chat con immagini nello Studio
- `OPENROUTER_COACH_MODEL`: `anthropic/claude-3.5-haiku` per il coach vendite
- `OPENROUTER_IMAGE_MODEL`: `google/gemini-2.5-flash-image` per migliorare le foto

OpenRouter richiede una propria chiave e un saldo/budget separato; controlla disponibilità e prezzo dei modelli nel tuo account. In caso di errore del provider selezionato l’app mostra il fallback previsto, senza passare silenziosamente a un modello a pagamento diverso.

## Regole di sicurezza e qualità

- I link pubblici `/p/<token>` usano token casuali da 128 bit e vengono revocati automaticamente alla rimozione del lead dal CRM.
- Le email partono solo dopo clic/approvazione esplicita e sono protette da allowlist e limite giornaliero lato server (`300/giorno`).
- Nessuna testimonianza o recensione inventata nelle anteprime.
