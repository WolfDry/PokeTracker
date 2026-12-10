"use server";

import { getPokemonCard, type PokemonCard } from "@/features/pokedex/data/pokemon-card";
import { searchSpecies, type SpeciesPick } from "@/features/pokedex/data/search";

// Recherche de l'en-tête : suggestions au fil de la frappe, puis card du Pokémon choisi.
// Données de référence seulement, rien de propre à l'utilisateur.

const SUGGESTIONS = 8;

export async function searchPokemonAction(query: string): Promise<SpeciesPick[]> {
  if (typeof query !== "string") return [];
  return searchSpecies(query.slice(0, 50), SUGGESTIONS);
}

const validId = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : null);

/** `generationId` : génération du jeu en cours, pour ses types et sa table des types ; `null` = la plus récente. */
export async function getPokemonCardAction(pokemonId: number, generationId: number | null): Promise<PokemonCard | null> {
  const id = validId(pokemonId);
  if (id === null) return null;
  return getPokemonCard(id, validId(generationId));
}
