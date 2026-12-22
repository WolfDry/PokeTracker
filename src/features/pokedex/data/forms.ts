"use cache";

import { cacheLife, cacheTag } from "next/cache";
import { DLC_BASE_VERSION, humanizeSlug } from "@/features/games/data/filters";
import { formCategory, isCapturableCategory } from "@/features/pokedex/lib/form-category";
import type { BaseForm, CapturableForm, GameFormScope } from "@/features/pokedex/lib/forms";
import { prisma } from "@/server/db";

/**
 * Formes à attraper de chaque espèce, hors forme par défaut : formes `Pokemon` (régionales, Motisma Lavage…)
 * puis leurs variantes d'apparence (motifs de Prismillon), dans l'ordre de la fiche Pokémon.
 */
export async function getCapturableForms(): Promise<Record<number, CapturableForm[]>> {
  cacheLife("max");
  cacheTag("reference");

  const [groups, pokemons] = await Promise.all([
    prisma.versionGroup.findMany({ select: { id: true, order: true } }),
    prisma.pokemon.findMany({
      where: { OR: [{ isDefault: false }, { cosmeticForms: { some: {} } }] },
      orderBy: { id: "asc" },
      select: {
        id: true,
        slug: true,
        speciesId: true,
        isDefault: true,
        isBattleOnly: true,
        introducedVersionGroupId: true,
        nameFr: true,
        formNameFr: true,
        species: { select: { nameFr: true } },
        cosmeticForms: {
          orderBy: { order: "asc" },
          select: { id: true, slug: true, nameFr: true, formNameFr: true, isBattleOnly: true, introducedVersionGroupId: true },
        },
      },
    }),
  ]);
  const groupOrder = new Map(groups.map((g) => [g.id, g.order]));
  const order = (groupId: number | null) => (groupId === null ? 0 : (groupOrder.get(groupId) ?? Infinity));
  const groupsOf = await formGroups(pokemons.map((p) => p.id));

  const bySpecies: Record<number, CapturableForm[]> = {};
  for (const p of pokemons) {
    const forms: CapturableForm[] = [];
    const pokemonOk =
      p.isDefault || isCapturableCategory(formCategory({ slug: p.slug, isDefault: false, isBattleOnly: p.isBattleOnly }));
    if (!p.isDefault && pokemonOk) {
      forms.push({
        key: `p${p.id}`,
        speciesId: p.speciesId,
        pokemonId: p.id,
        spriteForm: null,
        nameFr: p.nameFr ?? `${p.species.nameFr} (${p.formNameFr ?? humanizeSlug(p.slug)})`,
        introducedOrder: order(p.introducedVersionGroupId),
        groupIds: groupsOf.get(p.id) ?? null,
      });
    }
    // Variantes d'une forme attrapable seulement (pas de motif sur une forme de combat).
    if (pokemonOk) {
      for (const v of p.cosmeticForms) {
        if (!isCapturableCategory(formCategory({ slug: v.slug, isDefault: false, isCosmetic: true, isBattleOnly: v.isBattleOnly }))) continue;
        forms.push({
          key: `f${v.id}`,
          speciesId: p.speciesId,
          pokemonId: p.id,
          spriteForm: v.slug,
          nameFr: v.nameFr ?? `${p.nameFr ?? p.species.nameFr} (${v.formNameFr ?? humanizeSlug(v.slug)})`,
          introducedOrder: Math.max(order(v.introducedVersionGroupId), order(p.introducedVersionGroupId)),
          // Une variante d'apparence suit sa forme de rattachement (les motifs de Prismillon, ceux de Prismillon).
          groupIds: groupsOf.get(p.id) ?? null,
        });
      }
    }
    if (forms.length > 0) bySpecies[p.speciesId] = [...(bySpecies[p.speciesId] ?? []), ...forms];
  }
  return bySpecies;
}

/** Groupes de versions où chaque forme a des capacités chez PokeAPI : ceux dont les données du jeu la contiennent. */
async function formGroups(pokemonIds: number[]): Promise<Map<number, number[]>> {
  const rows = await prisma.pokemonMove.groupBy({ by: ["pokemonId", "versionGroupId"], where: { pokemonId: { in: pokemonIds } } });
  const groups = new Map<number, number[]>();
  for (const { pokemonId, versionGroupId } of rows) groups.set(pokemonId, [...(groups.get(pokemonId) ?? []), versionGroupId]);
  return groups;
}

/**
 * Forme par défaut des espèces qui ont d'autres formes à attraper : la case « Forme de base » de la grille des formes,
 * nommée quand la forme par défaut a un nom (Bargantua « Motif Rouge »).
 */
export async function getBaseForms(): Promise<Record<number, BaseForm>> {
  cacheLife("max");
  cacheTag("reference");

  const [forms, groups] = await Promise.all([
    getCapturableForms(),
    prisma.versionGroup.findMany({ select: { id: true, order: true } }),
  ]);
  const speciesIds = Object.keys(forms).map(Number);
  const defaults = await prisma.pokemon.findMany({
    where: { speciesId: { in: speciesIds }, isDefault: true },
    select: { id: true, speciesId: true, formNameFr: true, introducedVersionGroupId: true },
  });
  const groupsOf = await formGroups(defaults.map((p) => p.id));
  const groupOrder = new Map(groups.map((g) => [g.id, g.order]));
  const bases: Record<number, BaseForm> = {};
  for (const p of defaults) {
    bases[p.speciesId] = {
      pokemonId: p.id,
      nameFr: p.formNameFr ?? "Forme de base",
      introducedOrder: p.introducedVersionGroupId === null ? 0 : (groupOrder.get(p.introducedVersionGroupId) ?? 0),
      groupIds: groupsOf.get(p.id) ?? null,
    };
  }
  return bases;
}

/**
 * Formes connues de chaque jeu : rang de groupe de versions jusqu'où elles sont sorties (celui du jeu, ou celui de
 * ses extensions : Ramoloss de Galar arrive avec Isolarmure, suivi avec Épée), groupes du jeu et de ses extensions,
 * et présence de capacités chez PokeAPI pour ces groupes (sans elles, seul le rang compte).
 */
export async function getVersionFormScopes(): Promise<Record<number, GameFormScope>> {
  cacheLife("max");
  cacheTag("reference");

  const [versions, withMoves] = await Promise.all([
    prisma.version.findMany({ select: { id: true, slug: true, versionGroup: { select: { id: true, order: true } } } }),
    prisma.pokemonMove.groupBy({ by: ["versionGroupId"] }),
  ]);
  const groupBySlug = new Map(versions.map((v) => [v.slug, v.versionGroup]));
  const hasMoves = new Set(withMoves.map((row) => row.versionGroupId));
  const scopes: Record<number, GameFormScope> = {};
  for (const v of versions) {
    const dlcGroups = Object.entries(DLC_BASE_VERSION)
      .filter(([, base]) => base === v.slug)
      .flatMap(([dlc]) => groupBySlug.get(dlc) ?? []);
    const groups = [v.versionGroup, ...dlcGroups];
    scopes[v.id] = {
      order: Math.max(...groups.map((g) => g.order)),
      groupIds: [...new Set(groups.map((g) => g.id))],
      hasMoveData: groups.some((g) => hasMoves.has(g.id)),
    };
  }
  return scopes;
}
