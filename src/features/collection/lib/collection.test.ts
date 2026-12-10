import { describe, expect, it } from "vitest";
import { caughtInOf, groupByVersion, mergeLoaded, toSets, unionOf, withItem } from "./collection";

const sets = toSets({ 1: [25, 26], 2: [25], 3: [] as number[] });

describe("collection", () => {
  it("regroupe les lignes par jeu", () => {
    expect(groupByVersion([{ versionId: 1, item: 25 }, { versionId: 2, item: 4 }, { versionId: 1, item: 26 }])).toEqual({ 1: [25, 26], 2: [4] });
  });

  it("ajoute ou retire sans toucher à l'ensemble d'origine", () => {
    const original = new Set([1]);
    expect([...withItem(original, 2, true)]).toEqual([1, 2]);
    expect([...withItem(original, 1, false)]).toEqual([]);
    expect([...withItem(undefined, 3, true)]).toEqual([3]);
    expect([...original]).toEqual([1]);
  });

  it("cumule les jeux pour le National", () => {
    expect([...unionOf(sets)].sort()).toEqual([25, 26]);
  });

  it("liste les jeux d'une espèce dans l'ordre, sans doublon de nom", () => {
    const versions = [
      { id: 1, nameFr: "Rouge" },
      { id: 2, nameFr: "Bleu" },
      { id: 4, nameFr: "Rouge" },
    ];
    expect(caughtInOf({ ...sets, 4: new Set([25]) }, versions)).toEqual({ 25: ["Rouge", "Bleu"], 26: ["Rouge"] });
  });

  it("garde les coches locales plus récentes que la lecture du serveur", () => {
    const merged = mergeLoaded(sets, [
      { versionId: 1, item: 26, value: false },
      { versionId: 5, item: 151, value: true },
    ]);
    expect([...merged[1]]).toEqual([25]);
    expect([...merged[5]]).toEqual([151]);
    expect([...sets[1]]).toEqual([25, 26]);
  });
});
