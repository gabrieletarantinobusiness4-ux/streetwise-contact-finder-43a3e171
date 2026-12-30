import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { buildSiteZip, standalonePage } from "@/lib/site-export";

describe("site export", () => {
  it("removes the app router from the exported page", () => {
    const out = standalonePage(readFileSync("src/routes/anteprima.tsx", "utf8"));
    expect(out).not.toContain("@tanstack/react-router");
    expect(out).not.toContain("createFileRoute");
    expect(out).toContain("usePreviewRoute()");
    expect(out).toContain("export default PreviewPage;");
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

  it("bundles both dedicated opening videos in the standalone project", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode("video").buffer })));
    const { blob } = await buildSiteZip("Studio Rossi", "encoded-data");
    const zip = await JSZip.loadAsync(blob);
    expect(zip.file("public/videos/dental.mp4")).not.toBeNull();
    expect(zip.file("public/videos/restaurant.mp4")).not.toBeNull();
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
