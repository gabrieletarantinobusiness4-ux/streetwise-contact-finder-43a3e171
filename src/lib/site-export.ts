import JSZip from "jszip";
import pageSrc from "@/routes/anteprima.tsx?raw";
import previewSrc from "@/lib/site-preview.ts?raw";
import aiContentSrc from "@/lib/ai-content.ts?raw";
import previewCustomSrc from "@/lib/preview-custom.ts?raw";
import engineSrc from "@/lib/site-engine.ts?raw";
import sectorsSrc from "@/lib/sectors.ts?raw";
import buttonSrc from "@/components/ui/button.tsx?raw";
import utilsSrc from "@/lib/utils.ts?raw";
import stylesSrc from "@/styles.css?raw";
import { encodePreview, displayPreview } from "@/lib/site-preview";
import food from "@/assets/preview-food.jpg?url";
import beauty from "@/assets/preview-beauty.jpg?url";
import health from "@/assets/preview-health.jpg?url";
import craft from "@/assets/preview-craft.jpg?url";
import food2 from "@/assets/preview-food-2.jpg?url";
import beauty2 from "@/assets/preview-beauty-2.jpg?url";
import health2 from "@/assets/preview-health-2.jpg?url";
import craft2 from "@/assets/preview-craft-2.jpg?url";
import craft3 from "@/assets/preview-craft-3.jpg?url";
import food3 from "@/assets/preview-food-3.jpg?url";
import foodVideo from "@/assets/preview-food.mp4.asset.json";
import beautyVideo from "@/assets/preview-beauty.mp4.asset.json";
import healthVideo from "@/assets/preview-health.mp4.asset.json";
import craftVideo from "@/assets/preview-craft.mp4.asset.json";

const VIDEO_URLS = { food: foodVideo.url, beauty: beautyVideo.url, health: healthVideo.url, craft: craftVideo.url };
const DEDICATED_VIDEO_URLS = { restaurant: "/videos/restaurant.mp4" };

/** Turns the in-app preview route into a standalone page component (no TanStack Router). */
export function standalonePage(src: string): string {
  return src
    .replace(/\r\n/g, "\n")
    .replace(/import \{ ExportZipButton \} from "@\/components\/ExportZipButton";\n/, "")
    .replace(/import \{ MockupButton \} from "@\/components\/MockupButton";\n/, "")
    .replace(/import \{ PreviewActivation \} from "@\/components\/PreviewActivation";\n/, "")
    .replace(/import \{ useSearchAuth \} from "@\/components\/AuthProvider";\n/, "")
    .replace(/\s*\{\/\* DEMO ACTIVATION CONTROL \*\/\}[\s\S]*?\{\/\* END DEMO ACTIVATION CONTROL \*\/\}/, "")
    .replace(/\s*\{\/\* LOST REVENUE PITCH \*\/\}[\s\S]*?\{\/\* END LOST REVENUE PITCH \*\/\}/, "")
    .replace(/\s*\{\/\* APP EXPORT CONTROL \*\/\}[\s\S]*?\{\/\* END APP EXPORT CONTROL \*\/\}/, "")
    .replace(/import \{ createFileRoute, useNavigate \} from "@tanstack\/react-router";/, 'import { usePreviewRoute, useNavigate } from "./router";')
    .replace(/export const Route = createFileRoute\("\/anteprima"\)\(\{[\s\S]*?\n\}\);\n/, "")
    .replace(/function PrivatePreview\(\) \{[\s\S]*?\n\}\n/, "")
    .replace(/export function PreviewPage\(\{ encoded: d, pg, publicId, embedded = false \}: \{[^\n]*\}\) \{/, 'function PreviewPage() {\n  const { d, pg } = usePreviewRoute();\n  const publicId = undefined;\n  const embedded = false;')
    .concat("\nexport default PreviewPage;\n");
}

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sito";

/** Builds a self-contained Vite + React project for one lead's preview, ready to import into Lovable. */
export async function buildSiteZip(name: string, encoded: string): Promise<{ blob: Blob; filename: string }> {
  const zip = await buildSiteArchive(name, encoded);
  return { blob: await zip.generateAsync({ type: "blob" }), filename: `${slug(name)}-sito.zip` };
}

/** The server uses the same independent site files, never client-supplied code. */
/** Copies Pixabay stock files into public/stock so the exported site never hotlinks them. */
async function bundleStock(zip: JSZip, encoded: string): Promise<string> {
  const d = displayPreview(encoded);
  if (!d?.sx) return encoded;
  const get = async (url: string, file: string) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error("Una foto o un video del sito non è disponibile. Riprova.");
    zip.file(`public/stock/${file}`, await r.arrayBuffer());
    return `/stock/${file}`;
  };
  const photos = await Promise.all(d.sx.photos.map(async (p, i) => ({ ...p, src: await get(p.src, `p${i}.jpg`) })));
  const video = d.sx.video ? { ...d.sx.video, src: await get(d.sx.video.src, "hero.mp4"), poster: d.sx.video.poster ? await get(d.sx.video.poster, "hero.jpg") : "" } : undefined;
  return encodePreview({ ...d, sx: { ...d.sx, photos, ...(video ? { video } : {}) } });
}

export async function buildSiteArchive(name: string, encoded: string, assetOrigin?: string): Promise<JSZip> {
  const zip = new JSZip();
  const s = slug(name);
  zip.file("package.json", JSON.stringify({
    name: s, private: true, version: "1.0.0", type: "module",
    scripts: { dev: "vite", build: "vite build", preview: "vite preview" },
    dependencies: { "@radix-ui/react-slot": "^1.2.4", "class-variance-authority": "^0.7.1", "embla-carousel-react": "^8.6.0", "framer-motion": "^12.0.0", clsx: "^2.1.1", "lucide-react": "^0.575.0", react: "^19.2.0", "react-dom": "^19.2.0", "tailwind-merge": "^3.5.0", zod: "^3.25.76" },
    devDependencies: { "@tailwindcss/vite": "^4.2.1", "@vitejs/plugin-react": "^5.2.0", tailwindcss: "^4.2.1", "tw-animate-css": "^1.3.4", typescript: "^5.8.3", vite: "^7.1.0", "@types/react": "^19.2.0", "@types/react-dom": "^19.2.0" },
  }, null, 2));
  zip.file("vite.config.ts", `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\nimport tailwindcss from "@tailwindcss/vite";\nimport path from "node:path";\n\nexport default defineConfig({\n  plugins: [react(), tailwindcss()],\n  resolve: { alias: { "@": path.resolve(__dirname, "src") } },\n  server: { host: "::", port: 8080 },\n});\n`);
  zip.file("tsconfig.json", JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx", strict: false, skipLibCheck: true, baseUrl: ".", paths: { "@/*": ["src/*"] }, types: ["vite/client"] }, include: ["src"] }, null, 2));
  zip.file("index.html", `<!doctype html>\n<html lang="it">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />\n    <title>${name.replace(/</g, "")}</title>\n    <meta name="description" content="Informazioni, orari, indirizzo e contatti di ${name.replace(/[<"]/g, "")}." />\n    <meta property="og:title" content="${name.replace(/[<"]/g, "")}" />\n    <meta property="og:description" content="Informazioni, orari, indirizzo e contatti di ${name.replace(/[<"]/g, "")}." />\n    <meta property="og:type" content="website" />\n    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%231c1917'/%3E%3Ctext x='50%25' y='56%25' dominant-baseline='middle' text-anchor='middle' fill='%23fafaf9' font-family='Georgia,serif' font-size='34'%3E${encodeURIComponent(name.trim().charAt(0).toUpperCase() || "S")}%3C/text%3E%3C/svg%3E" />\n    <link rel="preconnect" href="https://fonts.googleapis.com" />\n    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..500&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=DM+Sans:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Manrope:wght@400;500;600;700&family=Sora:wght@500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" />\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.tsx"></script>\n  </body>\n</html>\n`);
  zip.file("README.md", `# ${name}\n\nSito vetrina esportato da LeadHunter.\n\nI dati dell'attività sono in \`src/data.ts\`. Menu, prezzi, storia e FAQ sono contenuti di esempio da sostituire con quelli reali.\n\nPrenotazioni Cal.com e chat Typebot: imposta \`calLink\` e \`typebotId\` in \`src/lib/site-engine.ts\`. Build statico (\`npm run build\` → \`dist/\`) pronto per Netlify o Cloudflare Pages.\n\n\`\`\`\nnpm install\nnpm run dev\n\`\`\`\n`);
   zip.file("src/main.tsx", `import { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport "./styles.css";\nimport PreviewPage from "./PreviewPage";\n\nconst root = document.getElementById("root");\nif (root) createRoot(root).render(<StrictMode><PreviewPage /></StrictMode>);\n`);
  encoded = await bundleStock(zip, encoded);
  zip.file("src/data.ts", `/** Dati codificati dell'attività (decodificati da decodePreview). */\nexport const PREVIEW_DATA = ${JSON.stringify(encoded)};\n`);
  zip.file("src/router.tsx", `import { useEffect, useState } from "react";\nimport { PREVIEW_DATA } from "./data";\n\ntype Pg = "storia" | "menu" | "servizi" | "team" | "contatti" | undefined;\nconst PAGES: Exclude<Pg, undefined>[] = ["storia", "menu", "servizi", "team", "contatti"];\nconst read = (): Pg => { const h = window.location.hash.replace("#/", ""); return PAGES.includes(h as Exclude<Pg, undefined>) ? h as Exclude<Pg, undefined> : undefined; };\n\n/** Pagine via hash (#/servizi, #/team, #/contatti, #/storia, #/menu): funziona su qualsiasi hosting statico. */\nexport function usePreviewRoute() {\n  const [pg, setPg] = useState<Pg>(read);\n  useEffect(() => { const on = () => setPg(read()); window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on); }, []);\n  return { d: PREVIEW_DATA, pg };\n}\n\nexport function useNavigate() {\n  return (o: { search: { pg?: Pg } }) => { window.location.hash = o.search.pg ? "/" + o.search.pg : "/"; return new Promise<void>((r) => setTimeout(r, 30)); };\n}\n`);
  zip.file("src/PreviewPage.tsx", standalonePage(pageSrc));
  zip.file("src/lib/site-preview.ts", previewSrc.replace('import type { Lead } from "./leads-data";', "// eslint-disable-next-line @typescript-eslint/no-explicit-any\ntype Lead = any;"));
  zip.file("src/lib/ai-content.ts", aiContentSrc);
  zip.file("src/lib/preview-custom.ts", previewCustomSrc);
  zip.file("src/lib/site-engine.ts", engineSrc);
  zip.file("src/lib/sectors.ts", sectorsSrc);
  zip.file("src/lib/utils.ts", utilsSrc);
  zip.file("src/components/ui/button.tsx", buttonSrc);
  zip.file("src/styles.css", stylesSrc);
  const imgs: [string, string][] = [["preview-food.jpg", food], ["preview-beauty.jpg", beauty], ["preview-health.jpg", health], ["preview-craft.jpg", craft], ["preview-food-2.jpg", food2], ["preview-beauty-2.jpg", beauty2], ["preview-health-2.jpg", health2], ["preview-craft-2.jpg", craft2], ["preview-craft-3.jpg", craft3], ["preview-food-3.jpg", food3]];
  const asset = async (url: string) => {
    const response = await fetch(assetOrigin ? new URL(url, assetOrigin).href : url);
    if (!response.ok) throw new Error("Una foto o un video del sito non è disponibile. Riprova.");
    return response.arrayBuffer();
  };
  await Promise.all(imgs.map(async ([f, url]) => zip.file(`src/assets/${f}`, await asset(url))));
  // Background videos: bundled as static files, with pointer JSON matching the app's imports.
  await Promise.all(Object.entries(VIDEO_URLS).map(async ([t, url]) => {
    zip.file(`public/videos/${t}.mp4`, await asset(url));
    zip.file(`src/assets/preview-${t}.mp4.asset.json`, JSON.stringify({ url: `/videos/${t}.mp4` }));
  }));
  await Promise.all(Object.entries(DEDICATED_VIDEO_URLS).map(async ([t, url]) => {
    zip.file(`public/videos/${t}.mp4`, await asset(url));
  }));
  return zip;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
