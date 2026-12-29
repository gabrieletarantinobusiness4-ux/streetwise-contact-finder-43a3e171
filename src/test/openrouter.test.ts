import { afterEach, describe, expect, it, vi } from "vitest";
import { hasOpenRouterKey, openRouterImageEdit, openRouterText } from "@/lib/openrouter.server";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("OpenRouter server adapter", () => {
  it("uses a server key and forwards structured-output requests", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "server-test-key");
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer server-test-key");
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe("openai/gpt-4.1-mini");
      expect(body.max_tokens).toBe(1200);
      expect(body.response_format.json_schema.name).toBe("copy");
      return Response.json({ choices: [{ message: { content: '{"ok":true}' } }] });
    });
    vi.stubGlobal("fetch", fetcher);

    expect(hasOpenRouterKey()).toBe(true);
    await expect(
      openRouterText({
        model: "openai/gpt-4.1-mini",
        maxTokens: 1200,
        messages: [{ role: "user", content: "Scrivi i testi" }],
        jsonSchema: { name: "copy", schema: { type: "object" } },
      }),
    ).resolves.toBe('{"ok":true}');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("returns generated image data for the photo editor", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "server-test-key");
    const image = "data:image/webp;base64,d2VicA==";
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) =>
      Response.json({
        choices: [{ message: { content: "", images: [{ image_url: { url: image } }] } }],
      }),
    );
    vi.stubGlobal("fetch", fetcher);

    await expect(
      openRouterImageEdit({
        model: "google/gemini-2.5-flash-image",
        prompt: "Migliora la foto senza cambiare il soggetto.",
        image: {
          type: "image/jpeg",
          arrayBuffer: async () => new TextEncoder().encode("input").buffer,
        } as Blob,
      }),
    ).resolves.toBe(image);
    const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(body.modalities).toEqual(["image", "text"]);
    expect(body.max_tokens).toBe(2048);
    expect(body.messages[0].content[1].image_url.url).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("enforces a hard output-token ceiling even if a caller requests more", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "server-test-key");
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.max_tokens).toBe(2400);
      return Response.json({ choices: [{ message: { content: "ok" } }] });
    });
    vi.stubGlobal("fetch", fetcher);

    await openRouterText({
      model: "openai/gpt-4.1-mini",
      maxTokens: 100_000,
      messages: [{ role: "user", content: "Test" }],
    });
  });

  it("rejects missing credentials rather than silently switching providers", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    expect(hasOpenRouterKey()).toBe(false);
    await expect(
      openRouterText({
        model: "openai/gpt-4.1-mini",
        messages: [{ role: "user", content: "Test" }],
      }),
    ).rejects.toThrow("OPENROUTER_API_KEY non configurata");
  });
});
