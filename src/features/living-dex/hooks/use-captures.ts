"use client";

import { useCallback } from "react";
import { useCollectionSet, useCollectionToggle } from "@/features/collection/hooks/use-collection";
import { toggleCaptureAction, toggleFormCaptureAction } from "@/features/living-dex/actions";
import { toggleShinyAction } from "@/features/shiny/actions";

/**
 * Espèces cochées d'un jeu (`null` : le National, en lecture seule) au living dex (`captures`) ou au shiny dex
 * (`shinies`), lues dans la collection de l'utilisateur et cochées de façon optimiste : la case change tout de
 * suite, partout (fiche Pokémon comprise), et revient en arrière si le serveur refuse.
 */
export function useCaptures(kind: "captures" | "shinies", versionId: number | null, initial: readonly number[]) {
  const captured = useCollectionSet(kind, versionId, initial);
  const { toggle: run, error } = useCollectionToggle();

  const toggle = useCallback(
    /** `pokemonId` : forme affichée, enregistrée par le shiny dex (les captures l'ignorent). */
    (speciesId: number, pokemonId?: number) => {
      if (versionId === null) return;
      const value = !captured.has(speciesId);
      run(kind, versionId, speciesId, value, () =>
        kind === "shinies" ? toggleShinyAction(versionId, speciesId, value, pokemonId) : toggleCaptureAction(versionId, speciesId, value),
      );
    },
    [captured, run, kind, versionId],
  );

  return { captured, toggle, error };
}

/** Formes cochées dans un jeu (« p10091 », « f10086 »), ou dans au moins un jeu au National. */
export function useFormCaptures(versionId: number | null, initial: readonly string[]) {
  const captured = useCollectionSet("forms", versionId, initial);
  const { toggle: run, error } = useCollectionToggle();

  const toggle = useCallback(
    (speciesId: number, form: string) => {
      if (versionId === null) return;
      const value = !captured.has(form);
      run("forms", versionId, form, value, () => toggleFormCaptureAction(versionId, speciesId, form, value));
    },
    [captured, run, versionId],
  );

  return { captured, toggle, error };
}
