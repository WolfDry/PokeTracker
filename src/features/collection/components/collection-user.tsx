"use client";

import { useEffect } from "react";
import { setCollectionUser } from "@/features/collection/store";

/** Donne au store de collection l'utilisateur connecté (rendu par l'en-tête) : un changement de compte le vide. */
export function CollectionUser({ userId }: { userId: string | null }) {
  useEffect(() => setCollectionUser(userId), [userId]);
  return null;
}
