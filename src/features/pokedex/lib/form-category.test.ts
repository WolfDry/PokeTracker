import { describe, expect, it } from "vitest";
import { type FormFacts, formCategory, isCapturableCategory } from "./form-category";

const pokemon = (slug: string, flags: Partial<FormFacts> = {}): FormFacts => ({ slug, isDefault: false, isBattleOnly: false, ...flags });
const cosmetic = (slug: string, flags: Partial<FormFacts> = {}): FormFacts => pokemon(slug, { isCosmetic: true, ...flags });

describe("formCategory", () => {
  it("range la forme par défaut à part, quel que soit son slug", () => {
    expect(formCategory(pokemon("pikachu", { isDefault: true }))).toBe("DEFAULT");
    expect(formCategory(pokemon("darmanitan-standard", { isDefault: true }))).toBe("DEFAULT");
  });

  it("reconnaît les formes régionales, y compris les races de Tauros", () => {
    expect(formCategory(pokemon("rattata-alola"))).toBe("REGIONAL");
    expect(formCategory(pokemon("meowth-galar"))).toBe("REGIONAL");
    expect(formCategory(pokemon("tauros-paldea-aqua-breed"))).toBe("REGIONAL");
    expect(formCategory(pokemon("darmanitan-galar-standard"))).toBe("REGIONAL");
  });

  it("ne prend pas une casquette de Pikachu pour une forme régionale", () => {
    expect(formCategory(pokemon("pikachu-alola-cap"))).toBe("ALTERNATE");
  });

  it("passe Dominant, Méga et Gigamax avant la région", () => {
    expect(formCategory(pokemon("raticate-totem-alola"))).toBe("TOTEM");
    expect(formCategory(pokemon("charizard-mega-x", { isBattleOnly: true, isMega: true }))).toBe("MEGA");
    expect(formCategory(pokemon("garchomp-mega-z", { isBattleOnly: true }))).toBe("MEGA");
    expect(formCategory(pokemon("groudon-primal", { isBattleOnly: true }))).toBe("MEGA");
    expect(formCategory(pokemon("toxtricity-low-key-gmax", { isBattleOnly: true }))).toBe("GIGAMAX");
  });

  it("classe en combat les formes marquées par PokeAPI et celles qui ne se capturent pas", () => {
    expect(formCategory(pokemon("darmanitan-galar-zen", { isBattleOnly: true }))).toBe("BATTLE");
    expect(formCategory(pokemon("minior-red"))).toBe("BATTLE");
    expect(formCategory(pokemon("eternatus-eternamax"))).toBe("BATTLE");
    expect(formCategory(pokemon("koraidon-sprinting-build"))).toBe("BATTLE");
    expect(formCategory(cosmetic("cherrim-sunshine", { isBattleOnly: true }))).toBe("BATTLE");
  });

  it("reconnaît les partenaires de Let's Go", () => {
    expect(formCategory(pokemon("pikachu-starter"))).toBe("PARTNER");
    expect(formCategory(pokemon("eevee-starter"))).toBe("PARTNER");
  });

  it("garde les autres formes à stats en alternatives et les variantes en apparence", () => {
    expect(formCategory(pokemon("rotom-wash"))).toBe("ALTERNATE");
    expect(formCategory(pokemon("minior-blue-meteor"))).toBe("ALTERNATE");
    expect(formCategory(cosmetic("deerling-winter"))).toBe("COSMETIC");
    expect(formCategory(cosmetic("vivillon-icy-snow"))).toBe("COSMETIC");
  });
});

describe("isCapturableCategory", () => {
  it("coche les formes du living dex, pas celles de combat", () => {
    for (const category of ["DEFAULT", "REGIONAL", "ALTERNATE", "COSMETIC", "PARTNER"] as const) {
      expect(isCapturableCategory(category)).toBe(true);
    }
    for (const category of ["MEGA", "GIGAMAX", "BATTLE", "TOTEM"] as const) {
      expect(isCapturableCategory(category)).toBe(false);
    }
  });
});
