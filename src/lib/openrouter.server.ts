type JsonSchemaFormat = {
  name: string;
  schema: Record<string, unknown>;
  strict?: boolean;
};

type UserContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail?: "auto" | "low" | "high" } };

type OpenRouterMessage = {
  role: "system" | "user";
  content: string | UserContentPart[];
};

type OpenRouterOptions = {
  model: string;
  messages: OpenRouterMessage[];
  jsonSchema?: JsonSchemaFormat;
  maxTokens?: number;
  modalities?: ("text" | "image")[];
};

type OpenRouterResponse = {
  choices?: {
    message?: {
      content?: string | null;
      images?: { image_url?: { url?: string } }[];
    };
  }[];
  error?: { message?: string };
};

type OpenRouterChatMessage = NonNullable<
  NonNullable<OpenRouterResponse["choices"]>[number]["message"]
>;

export const OPENROUTER_MAX_OUTPUT_TOKENS = 2400;

export function hasOpenRouterKey(): boolean {
  return !!process.env["OPENROUTER_API_KEY"]?.trim();
}

async function complete(options: OpenRouterOptions): Promise<OpenRouterChatMessage> {
  const key = process.env["OPENROUTER_API_KEY"]?.trim();
  if (!key) throw new Error("OPENROUTER_API_KEY non configurata.");
  const maxTokens = Math.max(
    1,
    Math.min(
      OPENROUTER_MAX_OUTPUT_TOKENS,
      Math.floor(options.maxTokens ?? OPENROUTER_MAX_OUTPUT_TOKENS),
    ),
  );

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "X-Title": "Streetwise Contact Finder",
    },
    body: JSON.stringify({
      model: options.model,
      messages: options.messages,
      max_tokens: maxTokens,
      ...(options.jsonSchema
        ? {
            response_format: {
              type: "json_schema",
              json_schema: { ...options.jsonSchema, strict: options.jsonSchema.strict ?? true },
            },
          }
        : {}),
      ...(options.modalities ? { modalities: options.modalities } : {}),
    }),
    signal: AbortSignal.timeout(90_000),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`OpenRouter ha risposto ${response.status}: ${detail}`);
  }

  const result = (await response.json()) as OpenRouterResponse;
  const message = result.choices?.[0]?.message;
  if (!message)
    throw new Error(result.error?.message ?? "OpenRouter non ha restituito una risposta.");
  return message;
}

export async function openRouterText(options: OpenRouterOptions): Promise<string> {
  const message = await complete(options);
  if (typeof message.content !== "string" || !message.content.trim()) {
    throw new Error("OpenRouter ha restituito una risposta testuale vuota.");
  }
  return message.content;
}

export async function openRouterImageEdit(input: {
  model: string;
  prompt: string;
  image: Blob;
}): Promise<string> {
  const imageData = Buffer.from(await input.image.arrayBuffer()).toString("base64");
  const message = await complete({
    model: input.model,
    maxTokens: 2048,
    modalities: ["image", "text"],
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: input.prompt },
          {
            type: "image_url",
            image_url: { url: `data:${input.image.type || "image/jpeg"};base64,${imageData}` },
          },
        ],
      },
    ],
  });
  const imageUrl = message.images?.[0]?.image_url?.url;
  if (!imageUrl?.startsWith("data:image/")) {
    throw new Error("OpenRouter non ha restituito un’immagine modificata.");
  }
  return imageUrl;
}
