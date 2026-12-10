"use client";

import { useCallback, useState, useTransition } from "react";
import { type CaptureActionResult, toggleCaptureAction, toggleFormCaptureAction } from "@/features/living-dex/actions";

/** Server Action qui enregistre une coche : captures (par défaut) ou shiny dex. */
export type ToggleAction = (versionId: number, speciesId: number, value: boolean, pokemonId?: number) => Promise<CaptureActionResult>;

/**
 * Ensemble d'éléments cochés côté client (jeux, espèces, formes), modifiable de façon optimiste.
 *
 * Une page déjà visitée reste montée (Activity) et un `useState` ne relit pas ses props : sans resynchronisation,
 * une coche faite ailleurs (living dex → fiche Pokémon) n'apparaîtrait qu'après un rafraîchissement. On repart donc
 * des données du serveur dès qu'elles changent (`scope` : ce qu'elles décrivent, un jeu par exemple).
 */
export function useOptimisticSet<T extends string | number>(source: readonly T[], scope: string | number = "") {
  const sourceKey = `${scope}:${[...source].sort().join(",")}`;
  const [state, setState] = useState(() => ({ key: sourceKey, items: new Set(source) }));
  let items = state.items;
  if (state.key !== sourceKey) {
    items = new Set(source);
    setState({ key: sourceKey, items });
  }

  const set = useCallback((item: T, value: boolean) => {
    setState((current) => {
      const next = new Set(current.items);
      if (value) next.add(item);
      else next.delete(item);
      return { key: current.key, items: next };
    });
  }, []);

  return { items, set };
}

/**
 * État « attrapé » d'un jeu côté client, mis à jour de façon optimiste :
 * la case change tout de suite, et revient en arrière si le serveur refuse.
 */
export function useCaptures(versionId: number, initial: number[], action: ToggleAction = toggleCaptureAction) {
  const { items: captured, set } = useOptimisticSet(initial, versionId);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = useCallback(
    /** `pokemonId` : forme affichée, enregistrée par le shiny dex (les captures l'ignorent). */
    (speciesId: number, pokemonId?: number) => {
      const value = !captured.has(speciesId);
      set(speciesId, value);
      setError(null);
      startTransition(async () => {
        const result = await action(versionId, speciesId, value, pokemonId);
        if (!result.ok) {
          set(speciesId, !value);
          setError(result.error);
        }
      });
    },
    [captured, set, versionId, action],
  );

  return { captured, toggle, error, pending };
}

/** Formes cochées dans un jeu (« p10091 », « f10086 »), mises à jour de façon optimiste comme `useCaptures`. */
export function useFormCaptures(versionId: number, initial: string[]) {
  const { items: captured, set } = useOptimisticSet(initial, versionId);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const toggle = useCallback(
    (speciesId: number, form: string) => {
      const value = !captured.has(form);
      set(form, value);
      setError(null);
      startTransition(async () => {
        const result = await toggleFormCaptureAction(versionId, speciesId, form, value);
        if (!result.ok) {
          set(form, !value);
          setError(result.error);
        }
      });
    },
    [captured, set, versionId],
  );

  return { captured, toggle, error };
}
