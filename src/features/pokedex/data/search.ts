"use cache";

import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/server/db";
import { normalize, rank } from "@/features/pokedex/lib/search";

type SpeciesHit = { id: number; nameFr: string; nameEn: string; pokemonId: number };

/** Espèces et formes jouables cherchables, chargées une fois et mises en cache (exportée pour être une entrée `use cache` à part, partagée par toutes les recherches). */
export async function getSearchIndex() {
  cacheLife("max");
  cacheTag("reference");

  const [species, forms] = await Promise.all([
    prisma.species.findMany({
      orderBy: { id: "asc" },
      select: { id: true, nameFr: true, nameEn: true, pokemons: { where: { isDefault: true }, select: { id: true } } },
    }),
    // Formes jouables (régionales, etc.) pour les champs de sélection : pas les formes de combat (Méga, Gigamax).
    prisma.pokemon.findMany({
      where: { isDefault: false, isBattleOnly: false, nameFr: { not: null } },
      orderBy: { id: "asc" },
      select: { id: true, speciesId: true, nameFr: true, species: { select: { nameEn: true } } },
    }),
  ]);

  return {
    species: species.map<SpeciesHit>((s) => ({ id: s.id, nameFr: s.nameFr, nameEn: s.nameEn, pokemonId: s.pokemons[0].id })),
    forms: forms.map<SpeciesHit>((f) => ({ id: f.speciesId, nameFr: f.nameFr!, nameEn: f.species.nameEn, pokemonId: f.id })),
  };
}

function normalizeQuery(rawQuery: string) {
  const query = normalize(rawQuery);
  // "025" doit trouver le n° 25.
  return /^\d+$/.test(query) ? String(Number(query)) : query;
}

/** Pokémon choisi dans un formulaire : `id` = espèce, `pokemonId` = forme (Rattata d'Alola), `nameFr` = nom de la forme. */
export type SpeciesPick = { id: number; nameFr: string; pokemonId: number };

/** Espèces et leurs formes jouables, pour les champs de sélection d'un Pokémon (nouvelle shasse, ajout d'un shiny). */
export async function searchSpecies(rawQuery: string, limit = 8): Promise<SpeciesPick[]> {
  cacheLife("days");
  cacheTag("reference");

  const query = normalizeQuery(rawQuery);
  if (query.length === 0) return [];
  const index = await getSearchIndex();
  // Espèces d'abord, à score égal : « Rattata » avant « Rattata d'Alola ».
  const picks = [...index.species, ...index.forms];
  return rank(picks, query, (s) => [s.nameFr, s.nameEn, String(s.id)], limit).results.map((s) => ({
    id: s.id,
    nameFr: s.nameFr,
    pokemonId: s.pokemonId,
  }));
}
