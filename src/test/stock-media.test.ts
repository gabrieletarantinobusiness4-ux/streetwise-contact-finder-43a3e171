import { describe, expect, it } from "vitest";
import { stockQuery } from "@/lib/stock-query";
import { previewFromLead } from "@/lib/site-preview";

describe("stock media", () => {
  it("maps Italian sectors to English searches", () => {
    expect(stockQuery("Pizzeria")).toBe("pizza oven");
    expect(stockQuery("Parrucchiere")).toBe("hair salon");
  });
  it.each([
    ["Bar", "coffee shop barista"],
    ["Ristoranti & Pizzerie", "pizza oven"],
    ["Ristorante", "italian restaurant food"],
    ["Barbiere", "barber shop"],
    ["Parrucchieri & Barbieri", "hair salon"],
    ["Centri Estetici", "beauty spa treatment"],
    ["Dentisti", "dentist clinic"],
    ["Nutrizionisti", "healthy nutrition food"],
    ["Medici e Studi Medici", "medical clinic"],
    ["Palestre", "gym workout"],
    ["Studi professionali", "professional office"],
    ["Urgenze", "emergency home repair"],
    ["Auto", "car mechanic garage"],
    ["Idraulici", "plumber"],
    ["Meccanici & Carrozzerie", "car mechanic garage"],
    ["Hotel e B&B", "boutique hotel"],
    ["Negozi", "local retail shop"],
    ["Edilizia", "construction worker"],
  ])("gets a specific stock query for %s", (category, query) => {
    expect(stockQuery(category)).toBe(query);
  });
  it("embeds stock media in the preview only when present", () => {
    const base = {
      id: "x",
      name: "Da Mario",
      category: "Pizzeria",
      address: "",
      city: "Roma",
      rating: 0,
      reviews: 0,
      lat: 0,
      lng: 0,
    } as never;
    expect(previewFromLead(base).sx).toBeUndefined();
    const sx = {
      q: "pizza oven",
      photos: [
        {
          src: "https://images.pixabay.com/a.jpg",
          by: "Ana",
          url: "https://www.pixabay.com/photo/1",
        },
      ],
    };
    expect(previewFromLead({ ...(base as object), stock: sx } as never).sx).toEqual(sx);
  });
});
