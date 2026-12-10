import "server-only";

import { cache } from "react";
import { getVersionPokedexes } from "@/features/pokedex/data/pokedex";
import { prisma } from "@/server/db";

// Captures d'un utilisateur : données personnelles, lues à la requête — jamais en `use cache`
// (contrairement aux données de référence des dossiers data/). Toujours appelé avec l'id de l'utilisateur connecté.

export type DexProgress = { id: number; slug: string; nameFr: string; total: number; caught: number };

export const getCapturedSpeciesIds = cache(async function getCapturedSpeciesIds(userId: string, versionId: number): Promise<number[]> {
  const rows = await prisma.capture.findMany({ where: { userId, versionId }, select: { speciesId: true } });
  return rows.map((r) => r.speciesId);
});

/** Living dex National : espèces attrapées dans au moins un jeu, et les jeux où chacune l'est (dans l'ordre des jeux). */
export const getNationalCaptures = cache(async function getNationalCaptures(userId: string): Promise<{ speciesIds: number[]; caughtIn: Record<number, string[]> }> {
  const rows = await prisma.capture.findMany({
    where: { userId },
    orderBy: { versionId: "asc" },
    select: { speciesId: true, version: { select: { nameFr: true } } },
  });
  const caughtIn: Record<number, string[]> = {};
  for (const row of rows) (caughtIn[row.speciesId] ??= []).push(row.version.nameFr);
  return { speciesIds: Object.keys(caughtIn).map(Number), caughtIn };
});

export type RecentCapture = { speciesId: number; nameFr: string; pokemonId: number };

/** Dernières espèces cochées dans un jeu (`null` : tous jeux confondus, chaque espèce une fois), la plus récente en premier. */
export const getRecentCaptures = cache(async function getRecentCaptures(userId: string, versionId: number | null, take: number): Promise<RecentCapture[]> {
  const rows = await prisma.capture.findMany({
    where: versionId === null ? { userId } : { userId, versionId },
    orderBy: [{ caughtAt: "desc" }, { id: "desc" }],
    distinct: ["speciesId"],
    take,
    select: { species: { select: { id: true, nameFr: true, pokemons: { where: { isDefault: true }, select: { id: true }, take: 1 } } } },
  });
  return rows.map(({ species }) => ({ speciesId: species.id, nameFr: species.nameFr, pokemonId: species.pokemons[0]?.id ?? species.id }));
});

/** Avancement des Pokédex d'un jeu pour l'utilisateur. */
export const getDexProgress = cache(async function getDexProgress(userId: string, versionId: number): Promise<DexProgress[]> {
  const [captured, pokedexes] = await Promise.all([getCapturedSpeciesIds(userId, versionId), getVersionPokedexes(versionId)]);
  const set = new Set(captured);
  return pokedexes.map((dex) => ({
    id: dex.id,
    slug: dex.slug,
    nameFr: dex.nameFr,
    total: dex.speciesIds.length,
    caught: dex.speciesIds.filter((id) => set.has(id)).length,
  }));
});

/** Jeux où une espèce est cochée, pour la fiche Pokémon. */
export const getSpeciesCaptures = cache(async function getSpeciesCaptures(userId: string, speciesId: number) {
  const rows = await prisma.capture.findMany({
    where: { userId, speciesId },
    orderBy: { caughtAt: "desc" },
    select: { caughtAt: true, version: { select: { id: true, slug: true, nameFr: true } } },
  });
  return rows.map((r) => ({ ...r.version, caughtAt: r.caughtAt }));
});

/** Coche ou décoche une espèce dans un jeu (idempotent). */
export async function setCapture(userId: string, versionId: number, speciesId: number, captured: boolean) {
  if (captured) {
    await prisma.capture.upsert({
      where: { userId_speciesId_versionId: { userId, speciesId, versionId } },
      create: { userId, speciesId, versionId },
      update: {},
    });
  } else {
    await prisma.capture.deleteMany({ where: { userId, speciesId, versionId } });
  }
}

// Formes attrapées (Rattata d'Alola, Prismillon Blizzard) : en complément de l'espèce, une ligne par forme et par jeu.

/** Clés des formes cochées dans un jeu (« p10091 », « f10086 »). */
export const getCapturedForms = cache(async function getCapturedForms(userId: string, versionId: number): Promise<string[]> {
  const rows = await prisma.formCapture.findMany({ where: { userId, versionId }, select: { form: true } });
  return rows.map((r) => r.form);
});

/** National : formes cochées dans au moins un jeu. */
export const getNationalFormCaptures = cache(async function getNationalFormCaptures(userId: string): Promise<string[]> {
  const rows = await prisma.formCapture.findMany({ where: { userId }, distinct: ["form"], select: { form: true } });
  return rows.map((r) => r.form);
});

/** Fiche Pokémon : formes de l'espèce cochées, jeu par jeu. */
export const getSpeciesFormCaptures = cache(async function getSpeciesFormCaptures(userId: string, speciesId: number): Promise<{ versionId: number; form: string }[]> {
  return prisma.formCapture.findMany({ where: { userId, speciesId }, select: { versionId: true, form: true } });
});

/** Coche ou décoche une forme dans un jeu (idempotent). */
export async function setFormCapture(userId: string, versionId: number, speciesId: number, form: string, captured: boolean) {
  if (captured) {
    await prisma.formCapture.upsert({
      where: { userId_versionId_form: { userId, versionId, form } },
      create: { userId, versionId, speciesId, form },
      update: {},
    });
  } else {
    await prisma.formCapture.deleteMany({ where: { userId, versionId, form } });
  }
}
