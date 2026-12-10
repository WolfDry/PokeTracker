// Formes à attraper : partagé entre les données (features/pokedex/data/forms.ts) et la Server Action qui les coche.

/** Forme non par défaut qu'on peut attraper et cocher, en plus de l'espèce. */
export type CapturableForm = {
  /** « p10091 » : une forme `Pokemon` (Rattata d'Alola) ; « f10086 » : une variante `CosmeticForm` (Prismillon Blizzard). */
  key: string;
  speciesId: number;
  /** Forme `Pokemon` (celle de rattachement pour une variante) : sprite de repli. */
  pokemonId: number;
  /** Variante d'apparence : nom de son image. */
  spriteForm: string | null;
  /** « Rattata d'Alola », « Prismillon Blizzard ». */
  nameFr: string;
  /** Rang du groupe de versions où la forme apparaît (0 = depuis toujours) : comparé à `GameFormScope.order`. */
  introducedOrder: number;
  /**
   * Groupes de versions dont les données contiennent la forme (elle y a des capacités chez PokeAPI) : Pikachu Cosplay
   * n'est que dans Rubis Oméga / Saphir Alpha. `null` si PokeAPI n'en dit rien : seule `introducedOrder` compte.
   */
  groupIds: number[] | null;
};

/**
 * Ce qu'un jeu sait des formes (`getVersionFormScopes`) : le rang de son groupe de versions (extensions comprises),
 * ses groupes, et s'il a des capacités chez PokeAPI (sinon on ne peut pas savoir quelles formes il contient).
 */
export type GameFormScope = { order: number; groupIds: number[]; hasMoveData: boolean };

/** Forme présente dans un jeu : sortie à cette date, et dans les données du jeu quand PokeAPI les a. */
export function isFormInGame(form: Pick<CapturableForm, "introducedOrder" | "groupIds">, scope: GameFormScope | undefined): boolean {
  if (!scope || form.introducedOrder > scope.order) return false;
  if (form.groupIds === null || !scope.hasMoveData) return true;
  return form.groupIds.some((id) => scope.groupIds.includes(id));
}

/**
 * Formes qui ne se capturent pas, à part celles de combat (Méga, Gigamax, Primo…, `isBattleOnly` chez PokeAPI) :
 * Pokémon Dominants, Éthernatos Infinimax, noyaux de Météno (le Pokémon se capture en forme Météore), et modes de
 * déplacement de Koraidon / Miraidon. Les formes qu'on change sur un même individu (Motisma, Deoxys, Arceus…)
 * comptent : choix de l'utilisateur, comme un « form dex » complet.
 */
const NOT_CAPTURABLE = [/-totem(-|$)/, /^eternatus-eternamax$/, /^minior-(red|orange|yellow|green|blue|indigo|violet)$/, /^(koraidon|miraidon)-/];

export function isCapturableForm(slug: string, isBattleOnly: boolean) {
  return !isBattleOnly && !NOT_CAPTURABLE.some((pattern) => pattern.test(slug));
}

/** Formes d'une espèce présentes dans un jeu (`isFormInGame`). */
export function formsInGame(forms: CapturableForm[] | undefined, scope: GameFormScope | undefined): CapturableForm[] {
  if (!forms || !scope) return [];
  return forms.filter((form) => isFormInGame(form, scope));
}

/** Forme par défaut d'une espèce à formes : la case « Forme de base » de la grille (Pikachu), ou son nom (« Motif Rouge »). */
export type BaseForm = { pokemonId: number; nameFr: string; introducedOrder: number; groupIds: number[] | null };
