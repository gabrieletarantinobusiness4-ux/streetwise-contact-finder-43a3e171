import { describe, expect, it } from "vitest";
import { dedicatedFilm, displayPreview, decodePreview, encodePreview, isPreviewSubpage, themeFor } from "@/lib/site-preview";

describe("site preview link", () => {
  it("round-trips business data including accents", () => {
    const d = { n: "Pizzeria Già Bella", c: "Ristoranti & Pizzerie", a: "Via Roma 1", t: "Roma", r: 4.5, v: 120, lat: 41.9, lng: 12.5, p: "333 1234567" };
    expect(decodePreview(encodePreview(d))).toEqual(d);
  });
  it("rejects garbage links", () => {
    expect(decodePreview("not-valid")).toBeNull();
  });
  it("recognizes all supported preview pages", () => {
    expect(["storia", "menu", "servizi", "team", "contatti"].every(isPreviewSubpage)).toBe(true);
    expect(isPreviewSubpage("unknown")).toBe(false);
  });
  it("picks a food template for restaurants", () => {
    expect(themeFor("Bar")).toBe("food");
    expect(themeFor("Ristoranti & Pizzerie")).toBe("food");
    expect(themeFor("Pizzeria")).toBe("food");
    expect(themeFor("Parrucchieri & Barbieri")).toBe("beauty");
    expect(themeFor("Idraulici")).toBe("craft");
  });
});


describe("video di apertura", () => {
  it.each([["Dentisti", "dental"], ["Ristoranti & Pizzerie", "restaurant"], ["Pizzeria", "restaurant"], ["Ristorante", "restaurant"]])("%s mantiene il video stock nei link di anteprima", (category, film) => {
    expect(dedicatedFilm(category!)).toBe(film);
    const photos = [{ src: "foto.jpg", by: "autore", url: "foto" }];
    const encoded = encodePreview({ n: "Studio", c: category!, a: "", t: "Roma", r: 0, v: 0, lat: 0, lng: 0, sx: { photos, q: "", video: { src: "old.mp4", poster: "old.jpg", by: "autore", url: "video" } } });
    expect(displayPreview(encoded)?.sx).toEqual({
      photos,
      q: "",
      video: { src: "old.mp4", poster: "old.jpg", by: "autore", url: "video" },
    });
  });
  it.each(["Bar", "Palestre", "Nutrizionisti", "Centri Estetici", "Parrucchieri & Barbieri", "Idraulici", "Meccanici & Carrozzerie"])("%s mantiene il proprio video", category => {
    expect(dedicatedFilm(category)).toBeUndefined();
  });
});
