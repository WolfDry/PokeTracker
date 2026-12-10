import "server-only";

import { groupByVersion, type CollectionSnapshot } from "@/features/collection/lib/collection";
import { getVersionNames } from "@/features/games/data/games";
import { prisma } from "@/server/db";

// Données personnelles, lues à la requête (jamais en `use cache`), toujours pour l'utilisateur connecté.

/** Toute la collection de l'utilisateur, tous jeux confondus : trois lectures légères (deux colonnes chacune). */
export async function getCollection(userId: string): Promise<CollectionSnapshot> {
  const [captures, forms, shinies, versions] = await Promise.all([
    prisma.capture.findMany({ where: { userId }, select: { versionId: true, speciesId: true } }),
    prisma.formCapture.findMany({ where: { userId }, select: { versionId: true, form: true } }),
    prisma.shinyCapture.findMany({ where: { userId }, distinct: ["versionId", "speciesId"], select: { versionId: true, speciesId: true } }),
    getVersionNames(),
  ]);
  return {
    userId,
    versions,
    captures: groupByVersion(captures.map((row) => ({ versionId: row.versionId, item: row.speciesId }))),
    forms: groupByVersion(forms.map((row) => ({ versionId: row.versionId, item: row.form }))),
    shinies: groupByVersion(shinies.map((row) => ({ versionId: row.versionId, item: row.speciesId }))),
  };
}
