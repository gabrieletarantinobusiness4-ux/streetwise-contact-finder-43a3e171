import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { stockQuery } from "./stock-query";

/** Free Pixabay photos + background video for a business sector; called only from an explicit preview click. */
export const fetchStockMedia = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ category: z.string().trim().min(2).max(100) }).parse(input))
  .handler(async ({ data }) => {
    const key = process.env["PIXABAY_API_KEY"];
    if (!key) return { media: null, error: "PIXABAY_API_KEY non configurata nei Secrets del server." };
    const { stockFor } = await import("./stock.server");
    try { return { media: await stockFor(stockQuery(data.category), key), error: null }; }
    catch (e) { console.error("Pixabay failed", e); return { media: null, error: "Foto Pixabay non disponibili ora: uso le foto standard." }; }
  });
