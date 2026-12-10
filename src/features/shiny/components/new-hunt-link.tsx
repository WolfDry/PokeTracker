"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { NATIONAL_SLUG } from "@/features/games/lib/game";
import { addShinyHref, newHuntHref } from "@/features/shiny/lib/shiny";
import { useGameStore } from "@/features/games/store";
import { useSpeciesFormStore } from "@/features/pokemon/store";

type Props = { speciesId: number; className?: string; children: ReactNode };

/** Jeu des liens shiny d'une page qui ne dépend pas d'un jeu (fiche Pokémon) : le jeu en cours, ou le National (choix du jeu dans le formulaire). */
function useGameSlug() {
  return useGameStore((state) => state.game)?.slug ?? NATIONAL_SLUG;
}

/** Forme affichée dans l'en-tête de la fiche, si c'est bien celle de cette espèce (sinon la forme par défaut). */
function useShownForm(speciesId: number) {
  return useSpeciesFormStore((state) => (state.speciesId === speciesId ? (state.pokemonId ?? undefined) : undefined));
}

/** « Lancer une shasse » depuis la fiche Pokémon, avec la forme affichée. */
export function NewHuntLink({ speciesId, className, children }: Props) {
  return (
    <Link href={newHuntHref(useGameSlug(), { speciesId, pokemonId: useShownForm(speciesId) })} className={className}>
      {children}
    </Link>
  );
}

/** « Ajouter un shiny » (obtenu sans shasse) depuis la fiche Pokémon, avec la forme affichée (Rattata d'Alola). */
export function AddShinyLink({ speciesId, className, children }: Props) {
  return (
    <Link href={addShinyHref(useGameSlug(), { speciesId, pokemonId: useShownForm(speciesId) })} className={className}>
      {children}
    </Link>
  );
}
