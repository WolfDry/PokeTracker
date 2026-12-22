// Catégorie d'une forme de Pokémon : partagée entre l'import (scripts/import) et l'appli (features/pokedex/data/forms.ts).

/** Catégories de formes, dans l'ordre où la fiche et le panneau du living dex les rangent. */
export const FORM_CATEGORIES = [
  /** Forme par défaut de l'espèce (Pikachu, Vivaldaim Printemps). */
  "DEFAULT",
  /** Forme régionale (Rattata d'Alola, Tauros de Paldea Race Combative). */
  "REGIONAL",
  /** Autre forme à stats ou types propres (Motisma Lavage, Deoxys Attaque, Pikachu Casquette). */
  "ALTERNATE",
  /** Variante d'apparence, stats de sa forme parente (Vivaldaim Hiver, Zarbi B, Prismillon Blizzard). */
  "COSMETIC",
  /** Pokémon partenaire de Let's Go Pikachu / Évoli : stats à part, une case dans Let's Go seulement. */
  "PARTNER",
  /** Méga-Évolution et Primo-Résurgence (Méga-Dracaufeu X, Primo-Groudon). */
  "MEGA",
  /** Forme Gigamax (Dracaufeu Gigamax, Pondralugon Gigamax). */
  "GIGAMAX",
  /** Autre forme qui n'existe qu'en combat ou ne se capture pas (Darumacho Zen, noyaux de Météno, Éthernatos Infinimax). */
  "BATTLE",
  /** Pokémon Dominant d'Alola. */
  "TOTEM",
] as const;

export type FormCategory = (typeof FORM_CATEGORIES)[number];

/** Ce que PokeAPI dit d'une forme : slug de `pokemon` ou de `pokemon_forms`, et ses drapeaux. */
export type FormFacts = {
  /** « rattata-alola », « vivillon-icy-snow ». */
  slug: string;
  /** Forme par défaut de son espèce (`pokemon.is_default`). */
  isDefault: boolean;
  /** Variante d'apparence (`pokemon_forms` non par défaut d'un `pokemon`) plutôt qu'un `pokemon` à part. */
  isCosmetic?: boolean;
  /** `pokemon_forms.is_battle_only`. */
  isBattleOnly: boolean;
  /** `pokemon_forms.is_mega` quand on l'a (import) ; sinon le slug suffit. */
  isMega?: boolean;
};

const TOTEM = /-totem(-|$)/;
const MEGA = /-(mega(-[xyz])?|primal)$/;
const GIGAMAX = /-gmax$/;
const PARTNER = /^(pikachu|eevee)-starter$/;
/** Casquettes de Pikachu : « pikachu-alola-cap » n'est pas une forme régionale. */
const PIKACHU_CAP = /^pikachu-.*-cap$/;
const REGIONAL = /-(alola|galar|hisui|paldea)(-|$)/;
/**
 * Formes que PokeAPI ne marque pas « combat » mais qui ne se capturent pas : Éthernatos Infinimax, noyaux de Météno
 * (le Pokémon se capture en forme Météore) et modes de déplacement de Koraidon / Miraidon.
 */
const NOT_CAPTURABLE = [/^eternatus-eternamax$/, /^minior-(red|orange|yellow|green|blue|indigo|violet)$/, /^(koraidon|miraidon)-/];

/** Catégorie d'une forme, d'après ses drapeaux PokeAPI puis son slug (l'ordre des tests compte). */
export function formCategory(form: FormFacts): FormCategory {
  if (form.isDefault && !form.isCosmetic) return "DEFAULT";
  const { slug } = form;
  if (TOTEM.test(slug)) return "TOTEM";
  if (form.isMega || MEGA.test(slug)) return "MEGA";
  if (GIGAMAX.test(slug)) return "GIGAMAX";
  if (form.isBattleOnly || NOT_CAPTURABLE.some((pattern) => pattern.test(slug))) return "BATTLE";
  if (form.isCosmetic) return "COSMETIC";
  if (PARTNER.test(slug)) return "PARTNER";
  if (PIKACHU_CAP.test(slug)) return "ALTERNATE";
  if (REGIONAL.test(slug)) return "REGIONAL";
  return "ALTERNATE";
}

/**
 * Catégories qu'on coche dans le living dex. Les formes qu'on change sur un même individu (Motisma, Deoxys, Arceus…)
 * comptent, comme dans un « form dex » complet ; Méga, Gigamax et formes de combat ne s'affichent que sur la fiche.
 */
const CAPTURABLE: ReadonlySet<FormCategory> = new Set(["DEFAULT", "REGIONAL", "ALTERNATE", "COSMETIC", "PARTNER"]);

export function isCapturableCategory(category: FormCategory): boolean {
  return CAPTURABLE.has(category);
}
