"use server";

import { getCollection } from "@/features/collection/data/collection";
import type { CollectionSnapshot } from "@/features/collection/lib/collection";
import { getCurrentUser } from "@/server/session";

/** Collection de l'utilisateur connecté pour le store client ; `null` sans session. */
export async function loadCollectionAction(): Promise<CollectionSnapshot | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  return getCollection(user.id);
}
