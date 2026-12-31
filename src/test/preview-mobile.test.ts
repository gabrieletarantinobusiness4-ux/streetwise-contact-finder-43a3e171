import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { buildSiteZip, standalonePage } from "@/lib/site-export";

const page = readFileSync("src/routes/anteprima.tsx", "utf8");
const css = readFileSync("src/styles.css", "utf8");
const root = readFileSync("src/routes/__root.tsx", "utf8");

describe("Preview mobile optimization", () => {
  it("measures the preview container instead of using browser viewport breakpoints", () => {
    expect(page).toContain("new ResizeObserver(measure)");
    expect(page).toContain('width >= 640 ? "pv-sm-up"');
    expect(page).toContain('width >= 768 ? "pv-md-up"');
    expect(page).toContain('width >= 1024 ? "pv-lg-up"');
    expect(page).toContain('width < 768 ? "pv-mobile"');
    expect(page).toContain("pv-md:hidden");
    expect(page).not.toMatch(/(?<![\w-])(sm|md|lg):/);
    expect(page).not.toMatch(/(?<![\w\d.-])\d+(?:\.\d+)?vw\b/);
    expect(page).toContain("}cqw");
    expect(page).toContain("78cqw");
  });

  it("keeps the hero video looping and non-interactive, independently of scroll progress", () => {
    expect(page).toContain("autoPlay muted loop playsInline");
    expect(page).toContain("<AlwaysOnVideo src={video} poster={poster} />");
    expect(page).toContain("controls={false}");
    expect(page).toContain("disablePictureInPicture disableRemotePlayback");
    expect(page).toContain("pointer-events-none");
    expect(page).toContain("if (!v.error && v.paused) void v.play()");
    expect(page).not.toContain("SCRUB_SECONDS");
    expect(page).not.toContain("progress={scrollYProgress}");
  });

  it("shows an interactive video carousel on every preview and stops inactive videos", () => {
    expect(page).toContain("function VideoCarousel(");
    expect(page).toContain("<VideoCarousel slides={videoSlides} />");
    expect(page).toContain("function CarouselVideo(");
    expect(page).toContain("if (active && !reduceMotion)");
    expect(page).toContain("else video.pause()");
    expect(page).toContain('aria-label="Video d\'atmosfera"');
    expect(page).toContain('aria-label="Video successivo"');
  });

  it("adds parallax to both supported gallery layouts without overriding preview scrolling", () => {
    expect(page).toContain("function ParallaxShowcase(");
    expect(page.match(/<ParallaxShowcase /g)).toHaveLength(2);
    expect(page).toContain("usePreviewScroll({ target: ref");
    expect(page).toContain("const active = !mobile && !reduceMotion;");
    expect(page).toContain("style={{ y: backgroundY }}");
  });

  it("adds a decorative, sector-specific 3D hero accent with reduced-motion support", () => {
    expect(page).toContain("const HERO_MARKS: Record<PreviewTheme, LucideIcon>");
    expect(page).toContain("pv-hero-art-caption");
    expect(page).toContain("theme={theme}");
    expect(css).toContain(".pv-hero-art-orb");
    expect(css).toContain(".pv-hero-art-orbit-one");
    expect(css).toContain(".pv-mobile .pv-hero-art");
    expect(css).toContain(".pv-hero-art, .pv-hero-art-satellite { animation: none; }");
  });

  it("lifts exposure and softens the dark overlay for craft hero footage", () => {
    expect(page).toContain("pv-hero-theme-${theme}");
    expect(css).toContain(".pv-hero-theme-craft .pv-always-video { filter: brightness(1.16)");
    expect(css).toContain(".pv-hero-theme-craft .pv-cine-overlay");
    expect(css).toContain("var(--preview-shade) 70%, transparent");
  });

  it("gives the preview body richer service, story, menu, review and FAQ treatments", () => {
    for (const hook of [
      "pv-story-figure",
      "pv-service-item",
      "pv-perk-card",
      "pv-menu-item",
      "pv-review-card",
      "pv-faq-row",
    ]) {
      expect(page).toContain(hook);
      expect(css).toContain(`.${hook}`);
    }
    expect(css).toContain(".pv-mobile .pv-service-item");
    expect(css).not.toContain("@media (max-width: 640px)");
  });

  it("styles compact previews for touch and safe-area insets", () => {
    expect(css).toContain("@custom-variant pv-sm (&:where(.pv-sm-up, .pv-sm-up *))");
    expect(css).toContain("@custom-variant pv-md (&:where(.pv-md-up, .pv-md-up *))");
    expect(css).toContain("@custom-variant pv-lg (&:where(.pv-lg-up, .pv-lg-up *))");
    expect(css).toContain(".studio-preview { isolation: isolate; container-type: inline-size; }");
    expect(css).toContain(".pv-mobile .pv-tilt { transform: none !important; will-change: auto; }");
    expect(css).toContain("min-height: 2.75rem");
    expect(css).toContain("env(safe-area-inset-bottom)");
    expect(css).not.toContain("@media (max-width: 767px)");
    expect(css).not.toMatch(/clamp\([^)]*\d+(?:\.\d+)?vw/);
  });

  it("optimizes text length, wrapping and type scale for phone screens", () => {
    expect(css).toContain(
      ".pv-mobile.pv-glass-bg :is(h1, h2, h3, p, li, dd, dt, blockquote, figcaption) { overflow-wrap: break-word; hyphens: auto; }",
    );
    expect(css).toContain(
      ".pv-mobile.pv-glass-bg .pv-hero-split-title { font-size: clamp(2.2rem, 9.5cqw, 2.9rem)",
    );
    expect(css).toContain(".pv-mobile.pv-glass-bg h2 { font-size: clamp(1.45rem, 6.5cqw, 1.9rem)");
    expect(css).toContain(
      ".pv-mobile .pv-eyebrow { font-size: 0.7rem; letter-spacing: 0.14em; line-height: 1.4; }",
    );
    expect(css).toContain(".pv-mobile .pv-scroll-statement p");
    expect(css).toContain(".pv-mobile .pv-trust-dd");
    expect(css).toContain(".pv-mobile .pv-editorial-row");
    expect(page).toContain("function shortSummary(");
    expect(page).toContain("const summary = shortSummary(data.s);");
    expect(page).toContain("pv-eyebrow");
    expect(page).toContain("pv-scroll-statement");
    expect(page).toContain("pv-trust-dd");
    expect(page).toContain("pv-review-quote");
    expect(page).toContain("pv-editorial-row");
  });

  it("keeps mobile layout hooks in standalone exports and sets safe-area viewport", async () => {
    const out = standalonePage(page);
    expect(out).toContain("pv-mobile");
    expect(out).toContain("pv-md:hidden");
    expect(root).toContain("viewport-fit=cover");
    expect(root).toContain("const isPreview = useRouterState");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new TextEncoder().encode("image").buffer,
      })),
    );
    const { blob } = await buildSiteZip("Nonna Marì", "encoded-data");
    const zip = await JSZip.loadAsync(blob);
    expect(await zip.file("index.html")!.async("string")).toContain("viewport-fit=cover");
    expect(zip.file("src/styles.css")).not.toBeNull();
    expect(await zip.file("src/PreviewPage.tsx")!.async("string")).toContain("pv-mobile");
    vi.unstubAllGlobals();
  });
});
