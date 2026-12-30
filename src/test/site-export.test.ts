import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { buildSiteZip, standalonePage } from "@/lib/site-export";
import { decodePreview, encodePreview } from "@/lib/site-preview";

describe("site export", () => {
  it("removes the app router from the exported page", () => {
    const out = standalonePage(readFileSync("src/routes/anteprima.tsx", "utf8"));
    expect(out).not.toContain("@tanstack/react-router");
    expect(out).not.toContain("createFileRoute");
    expect(out).toContain("usePreviewRoute()");
    expect(out).toContain("export default PreviewPage;");
  });

  it("keeps every preview page available in exported hash navigation", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode("image").buffer })));
    const { blob } = await buildSiteZip("Studio Rossi", "encoded-data");
    const zip = await JSZip.loadAsync(blob);
    const router = await zip.file("src/router.tsx")!.async("string");
    expect(router).toContain('"servizi"');
    expect(router).toContain('"team"');
    expect(router).toContain('"contatti"');
    expect(router).toContain('"/" + o.search.pg');
    vi.unstubAllGlobals();
  });

  it("keeps the lost-revenue pitch out of the client site", () => {
    const out = standalonePage(readFileSync("src/routes/anteprima.tsx", "utf8"));
    expect(out).not.toContain("Clienti persi senza sito");
    expect(out).not.toContain("Voglio recuperarli");
    expect(out).toContain('id="servizi"');
  });

  it("includes the customization schema in the standalone project", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode("image").buffer })));
    const { blob } = await buildSiteZip("Nonna Marì", "encoded-data");
    const zip = await JSZip.loadAsync(blob);
    expect(zip.file("src/lib/preview-custom.ts")).not.toBeNull();
    const sectors = zip.file("src/lib/sectors.ts");
    expect(sectors).not.toBeNull();
    expect(await sectors!.async("string")).toContain("export const FLOWS");
    vi.unstubAllGlobals();
  });

  it("bundles the static restaurant opening video in the standalone project", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode("video").buffer })));
    const { blob } = await buildSiteZip("Studio Rossi", "encoded-data");
    const zip = await JSZip.loadAsync(blob);
    expect(zip.file("public/videos/restaurant.mp4")).not.toBeNull();
    vi.unstubAllGlobals();
  });

  it("bundles a Pixabay dental video into the standalone site", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode("video").buffer })));
    const encoded = encodePreview({
      n: "Studio Dentistico",
      c: "Dentisti",
      a: "",
      t: "Roma",
      r: 0,
      v: 0,
      lat: 0,
      lng: 0,
      sx: {
        q: "dentist clinic",
        photos: [],
        video: { src: "https://media.example/dentist.mp4", poster: "https://media.example/dentist.jpg", by: "Pixabay", url: "https://pixabay.com" },
      },
    });
    const { blob } = await buildSiteZip("Studio Dentistico", encoded);
    const zip = await JSZip.loadAsync(blob);
    expect(zip.file("public/stock/hero.mp4")).not.toBeNull();
    const dataSource = await zip.file("src/data.ts")!.async("string");
    const encodedData = dataSource.match(/PREVIEW_DATA = "([^"]+)"/)?.[1];
    expect(decodePreview(encodedData ?? "")?.sx?.video?.src).toBe("/stock/hero.mp4");
    vi.unstubAllGlobals();
  });

  it("includes the AI content schema and its dependency in the standalone project", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode("image").buffer })));
    const { blob } = await buildSiteZip("Nonna Marì", "encoded-data");
    const zip = await JSZip.loadAsync(blob);
    expect(zip.file("src/lib/ai-content.ts")).not.toBeNull();
    const file = zip.file("package.json");
    if (!file) throw new Error("package.json missing");
    const pkg = JSON.parse(await file.async("string"));
    expect(pkg.dependencies.zod).toBe("^3.25.76");
    vi.unstubAllGlobals();
  });
});
