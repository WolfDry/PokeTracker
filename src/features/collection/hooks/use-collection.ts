"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { caughtInOf, type CollectionKind, type ItemOf, unionOf } from "@/features/collection/lib/collection";
import {
  type CollectionActionResult,
  ensureCollection,
  seedCollection,
  toggleCollection,
  useCollectionStore,
} from "@/features/collection/store";

const EMPTY_SET: ReadonlySet<never> = new Set();

/** Clé stable d'une liste reçue en props (un nouveau tableau à chaque rendu ne doit pas relancer les effets). */
const listKey = (items: readonly (string | number)[]) => [...items].sort().join(",");

/**
 * Éléments cochés dans un jeu (`versionId`), ou dans au moins un jeu (`null`, le National). `fallback` : ce que la
 * page a reçu du serveur, affiché tant que la collection n'est pas chargée (et au rendu serveur).
 */
export function useCollectionSet<K extends CollectionKind>(kind: K, versionId: number | null, fallback: readonly ItemOf<K>[]): ReadonlySet<ItemOf<K>> {
  const sets = useCollectionStore((state) => state[kind]) as Readonly<Record<number, ReadonlySet<ItemOf<K>>>>;
  const ready = useCollectionStore((state) => state.status === "ready");
  const key = listKey(fallback);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` résume `fallback`
  const fallbackSet = useMemo(() => new Set(fallback), [key]);
  useEffect(() => {
    if (versionId !== null) seedCollection(kind, versionId, fallback);
    ensureCollection();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` résume `fallback`
  }, [kind, versionId, key]);
  const union = useMemo(() => (versionId === null && ready ? unionOf(sets) : null), [versionId, ready, sets]);
  if (versionId === null) return union ?? fallbackSet;
  return sets[versionId] ?? (ready ? EMPTY_SET : fallbackSet);
}

/** National : jeux où chaque espèce est cochée, recalculés depuis la collection une fois chargée. Sans `fallback` (page d'un jeu) : rien. */
export function useCaughtIn(kind: "captures" | "shinies", fallback: Record<number, string[]> | undefined) {
  const sets = useCollectionStore((state) => state[kind]);
  const versions = useCollectionStore((state) => state.versions);
  const ready = useCollectionStore((state) => state.status === "ready");
  return useMemo(() => (ready && fallback ? caughtInOf(sets, versions) : fallback), [ready, sets, versions, fallback]);
}

/** Case « jeu × élément » de la fiche Pokémon. */
export const cellKey = (versionId: number, item: string | number) => `${versionId}:${item}`;

/**
 * Fiche Pokémon : cases cochées (`cellKey`) pour quelques éléments (l'espèce, ses formes), dans tous les jeux.
 * `fallback` : celles reçues du serveur, affichées tant que la collection n'est pas chargée.
 */
export function useCollectionCells<K extends CollectionKind>(
  kind: K,
  items: readonly ItemOf<K>[],
  fallback: readonly { versionId: number; item: ItemOf<K> }[],
): ReadonlySet<string> {
  const sets = useCollectionStore((state) => state[kind]) as Readonly<Record<number, ReadonlySet<ItemOf<K>>>>;
  const ready = useCollectionStore((state) => state.status === "ready");
  const overrides = useCollectionStore((state) => state.overrides);
  const itemsKey = listKey(items);
  const key = listKey(fallback.map((cell) => cellKey(cell.versionId, cell.item)));
  useEffect(ensureCollection, []);
  return useMemo(() => {
    const cells = new Set<string>();
    if (!ready) for (const cell of fallback) cells.add(cellKey(cell.versionId, cell.item));
    // Jeux connus du store (tous une fois chargée ; avant, ceux amorcés par une page visitée) : ils font foi.
    for (const [versionId, set] of Object.entries(sets)) {
      for (const item of items) {
        if (set.has(item)) cells.add(cellKey(Number(versionId), item));
        else cells.delete(cellKey(Number(versionId), item));
      }
    }
    // Coches faites avant le chargement sur un jeu pas encore amorcé.
    for (const [change, value] of Object.entries(overrides)) {
      const [changeKind, versionId, item] = change.split(":");
      if (changeKind !== kind || !items.some((i) => String(i) === item)) continue;
      if (value) cells.add(`${versionId}:${item}`);
      else cells.delete(`${versionId}:${item}`);
    }
    return cells;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `itemsKey` et `key` résument `items` et `fallback`
  }, [ready, sets, overrides, kind, itemsKey, key]);
}

/** Coche / décoche dans la collection, de façon optimiste, avec le message d'erreur du serveur s'il refuse. */
export function useCollectionToggle() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toggle = useCallback(
    <K extends CollectionKind>(kind: K, versionId: number, item: ItemOf<K>, value: boolean, save: () => Promise<CollectionActionResult>) => {
      setError(null);
      startTransition(async () => {
        const result = await toggleCollection(kind, versionId, item, value, save);
        if (!result.ok) setError(result.error);
      });
    },
    [],
  );
  return { toggle, error, pending };
}
