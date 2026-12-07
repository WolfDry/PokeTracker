"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { NATIONAL_SLUG } from "@/lib/game";
import { addShinyHref, newHuntHref } from "@/lib/shiny";
import { useGameStore } from "@/store/game-store";

type Props = { speciesId: number; className?: string; children: ReactNode };

/** Jeu des liens shiny d'une page qui ne dépend pas d'un jeu (fiche Pokémon) : le jeu en cours, ou le National (choix du jeu dans le formulaire). */
function useGameSlug() {
  return useGameStore((state) => state.game)?.slug ?? NATIONAL_SLUG;
}

/** « Lancer une shasse » depuis la fiche Pokémon. */
export function NewHuntLink({ speciesId, className, children }: Props) {
  return (
    <Link href={newHuntHref(useGameSlug(), { speciesId })} className={className}>
      {children}
    </Link>
  );
}

/** « Ajouter un shiny » (obtenu sans shasse) depuis la fiche Pokémon. */
export function AddShinyLink({ speciesId, className, children }: Props) {
  return (
    <Link href={addShinyHref(useGameSlug(), { speciesId })} className={className}>
      {children}
    </Link>
  );
}
