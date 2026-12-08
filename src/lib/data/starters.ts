"use cache";

import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";

/**
 * Starters au choix d'un groupe de versions, par choix (`VersionGroupStarter`, rempli par l'import) : en prendre un
 * écarte les autres du même groupe. Vide si le starter est imposé (Jaune, Let's Go) ou le jeu pas encore renseigné.
 */
export async function getStarterChoices(versionGroupId: number): Promise<number[][]> {
  cacheLife("max");
  cacheTag("reference");

  const rows = await prisma.versionGroupStarter.findMany({
    where: { versionGroupId },
    orderBy: [{ choice: "asc" }, { speciesId: "asc" }],
    select: { speciesId: true, choice: true },
  });
  const byChoice = new Map<number, number[]>();
  for (const { speciesId, choice } of rows) byChoice.set(choice, [...(byChoice.get(choice) ?? []), speciesId]);
  return [...byChoice.values()];
}
