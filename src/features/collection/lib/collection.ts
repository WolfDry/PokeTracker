// Collection de l'utilisateur (captures, formes, shinies), jeu par jeu : logique pure partagée par le store et ses tests.

/** Ce que le store suit : espèces attrapées, formes attrapées (« p10091 », « f10086 »), espèces obtenues en shiny. */
export type CollectionKind = "captures" | "forms" | "shinies";

/** Élément coché selon le type : une espèce, ou la clé d'une forme. */
export type ItemOf<K extends CollectionKind> = K extends "forms" ? string : number;

/** Éléments cochés, par id de jeu. */
export type VersionSets<T> = Readonly<Record<number, ReadonlySet<T>>>;

/** Collection telle que le serveur l'envoie (listes, sérialisables). */
export type CollectionSnapshot = {
  userId: string;
  /** Tous les jeux, dans l'ordre des ids : noms du « Attrapé dans » du National. */
  versions: { id: number; nameFr: string }[];
  captures: Record<number, number[]>;
  forms: Record<number, string[]>;
  shinies: Record<number, number[]>;
};

/** Regroupe des lignes `(jeu, élément)` par jeu. */
export function groupByVersion<T>(rows: readonly { versionId: number; item: T }[]): Record<number, T[]> {
  const byVersion: Record<number, T[]> = {};
  for (const { versionId, item } of rows) (byVersion[versionId] ??= []).push(item);
  return byVersion;
}

/** Listes → ensembles. */
export function toSets<T>(lists: Readonly<Record<number, readonly T[]>>): Record<number, ReadonlySet<T>> {
  const sets: Record<number, ReadonlySet<T>> = {};
  for (const [versionId, items] of Object.entries(lists)) sets[Number(versionId)] = new Set(items);
  return sets;
}

/** Copie de l'ensemble avec l'élément ajouté ou retiré (le store ne modifie jamais un ensemble en place). */
export function withItem<T>(set: ReadonlySet<T> | undefined, item: T, value: boolean): ReadonlySet<T> {
  const next = new Set(set);
  if (value) next.add(item);
  else next.delete(item);
  return next;
}

/** National : éléments cochés dans au moins un jeu. */
export function unionOf<T>(sets: VersionSets<T>): ReadonlySet<T> {
  const union = new Set<T>();
  for (const set of Object.values(sets)) for (const item of set) union.add(item);
  return union;
}

/** National : jeux où chaque espèce est cochée, dans l'ordre des jeux, sans doublon de nom. */
export function caughtInOf(sets: VersionSets<number>, versions: readonly { id: number; nameFr: string }[]): Record<number, string[]> {
  const caughtIn: Record<number, string[]> = {};
  for (const version of versions) {
    for (const speciesId of sets[version.id] ?? []) {
      const games = (caughtIn[speciesId] ??= []);
      if (!games.includes(version.nameFr)) games.push(version.nameFr);
    }
  }
  return caughtIn;
}

/** Coche faite dans le navigateur, que le serveur n'avait peut-être pas encore quand il a lu la collection. */
export type LocalChange<T> = { versionId: number; item: T; value: boolean };

/** Collection relue du serveur, avec les coches locales plus récentes que la lecture par-dessus. */
export function mergeLoaded<T>(loaded: VersionSets<T>, changes: readonly LocalChange<T>[]): VersionSets<T> {
  const merged: Record<number, ReadonlySet<T>> = { ...loaded };
  for (const { versionId, item, value } of changes) merged[versionId] = withItem(merged[versionId], item, value);
  return merged;
}
