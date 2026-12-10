"use cache";

import { cacheLife, cacheTag } from "next/cache";
import type { BaseStats } from "@/features/pokedex/data/species";
import { prisma } from "@/server/db";

type TypeRef = { slug: string; nameFr: string };

/** Types d'attaque regroupés par multiplicateur de dégâts reçus (×4, ×2, ½, ¼, 0). */
export type DefenseGroup = { factor: number; types: TypeRef[] };

/** L'essentiel d'un Pokémon (une forme), pour la card de la recherche. */
export type PokemonCard = {
  pokemonId: number;
  speciesId: number;
  /** Nom de la forme (« Rattata d'Alola ») ou de l'espèce. */
  nameFr: string;
  genusFr: string | null;
  /** Légendaire, Fabuleux, Bébé. */
  flags: string[];
  /** Types dans la génération retenue (Mélofée est Normal avant la 6e). */
  types: TypeRef[];
  stats: BaseStats | null;
  /** En mètres et kilogrammes. */
  height: number | null;
  weight: number | null;
  /** Génération dont viennent les types et la table des types. */
  generation: { id: number; nameFr: string };
  defense: DefenseGroup[];
};

const typeSelect = { select: { id: true, slug: true, nameFr: true } } as const;

/** Les groupes de la card, du pire au meilleur ; les dégâts normaux (×1) ne sont pas listés. */
const FACTORS = [4, 2, 0.5, 0.25, 0];

/**
 * Card d'un Pokémon : identité, stats de base, et faiblesses et résistances selon la table des types
 * de la génération demandée (la plus récente par défaut, ou si la forme n'existait pas encore).
 */
export async function getPokemonCard(pokemonId: number, generationId: number | null): Promise<PokemonCard | null> {
  cacheLife("max");
  cacheTag("reference");

  const [pokemon, latest] = await Promise.all([
    prisma.pokemon.findUnique({
      where: { id: pokemonId },
      select: {
        id: true,
        speciesId: true,
        nameFr: true,
        height: true,
        weight: true,
        hp: true,
        attack: true,
        defense: true,
        specialAttack: true,
        specialDefense: true,
        speed: true,
        type1: typeSelect,
        type2: typeSelect,
        pastTypes: { orderBy: { generationId: "asc" }, select: { generationId: true, type1: typeSelect, type2: typeSelect } },
        species: { select: { nameFr: true, genusFr: true, isLegendary: true, isMythical: true, isBaby: true, generationId: true } },
      },
    }),
    prisma.typeEfficacy.aggregate({ _max: { generationId: true } }),
  ]);
  if (!pokemon) return null;

  const newest = latest._max.generationId ?? generationId ?? 1;
  // Un Pokémon plus récent que le jeu choisi (Pikachu de Paldea dans Rouge) : table la plus récente.
  const generation = generationId === null || generationId < pokemon.species.generationId || generationId > newest ? newest : generationId;

  // Types en vigueur dans la génération : les plus anciens types encore valables, sinon les actuels.
  const past = pokemon.pastTypes.find((t) => t.generationId >= generation);
  const types = [past?.type1 ?? pokemon.type1, past ? past.type2 : pokemon.type2].filter((t) => t !== null);

  const [efficacy, generationRow] = await Promise.all([
    prisma.typeEfficacy.findMany({
      where: { generationId: generation },
      orderBy: { attackTypeId: "asc" },
      select: { factor: true, defenseTypeId: true, attackType: { select: { id: true, slug: true, nameFr: true } } },
    }),
    prisma.generation.findUnique({ where: { id: generation }, select: { id: true, nameFr: true } }),
  ]);

  // Multiplicateur de chaque type d'attaque sur ce Pokémon : produit sur ses deux types.
  const received = new Map<number, { type: TypeRef; factor: number }>();
  for (const e of efficacy) {
    const entry = received.get(e.attackType.id) ?? { type: { slug: e.attackType.slug, nameFr: e.attackType.nameFr }, factor: 1 };
    if (types.some((t) => t.id === e.defenseTypeId)) entry.factor *= e.factor / 100;
    received.set(e.attackType.id, entry);
  }
  const defense = FACTORS.map((factor) => ({
    factor,
    types: [...received.values()].filter((r) => r.factor === factor).map((r) => r.type),
  })).filter((group) => group.types.length > 0);

  const { hp, attack, defense: def, specialAttack, specialDefense, speed } = pokemon;
  const stats =
    hp === null || attack === null || def === null || specialAttack === null || specialDefense === null || speed === null
      ? null
      : { hp, attack, defense: def, specialAttack, specialDefense, speed };

  return {
    pokemonId: pokemon.id,
    speciesId: pokemon.speciesId,
    nameFr: pokemon.nameFr ?? pokemon.species.nameFr,
    genusFr: pokemon.species.genusFr,
    flags: [pokemon.species.isLegendary && "Légendaire", pokemon.species.isMythical && "Fabuleux", pokemon.species.isBaby && "Bébé"].filter(
      (flag): flag is string => Boolean(flag),
    ),
    types: types.map(({ slug, nameFr }) => ({ slug, nameFr })),
    stats,
    // PokeAPI : décimètres et hectogrammes.
    height: pokemon.height === null ? null : pokemon.height / 10,
    weight: pokemon.weight === null ? null : pokemon.weight / 10,
    generation: generationRow ?? { id: generation, nameFr: `Génération ${generation}` },
    defense,
  };
}
