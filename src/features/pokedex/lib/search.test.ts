import { describe, expect, it } from "vitest";
import { normalize, rank, score } from "./search";

describe("normalize", () => {
  it("retire accents, casse, apostrophes et ponctuation", () => {
    expect(normalize("Létho-Lapin ! (M. Mime)")).toBe("letho lapin m mime");
    expect(normalize("Canarticho d’Alola")).toBe("canarticho dalola");
  });
});

describe("score", () => {
  it("classe exact > préfixe > préfixe d'un mot > mots présents", () => {
    expect(score("Évoli", "evoli")).toBe(100);
    expect(score("Évoli", "evo")).toBe(80);
    expect(score("M. Mime", "mime")).toBe(60);
    expect(score("Rattata d'Alola", "ata dal")).toBe(40);
    expect(score("Évoli", "pika")).toBe(0);
  });

  it("ne cherche un numéro qu'en exact", () => {
    expect(score("25", "25")).toBe(100);
    expect(score("251", "25")).toBe(0);
  });
});

describe("rank", () => {
  const items = [
    { id: 1, fr: "Pikachu", en: "Pikachu" },
    { id: 2, fr: "Pichu", en: "Pichu" },
    { id: 3, fr: "Raichu", en: "Raichu" },
  ];

  it("garde les correspondances, la meilleure d'abord, et compte le total", () => {
    const { results, total } = rank(items, "pi", (i) => [i.fr, i.en], 1);
    expect(total).toBe(2);
    expect(results).toHaveLength(1);
    expect(results[0].score).toBe(80);
  });

  it("préfère le nom français au nom anglais à score égal", () => {
    const { results } = rank([{ fr: "Évoli", en: "Eevee" }], "eevee", (i) => [i.fr, i.en], 5);
    expect(results[0].score).toBe(95);
  });
});
