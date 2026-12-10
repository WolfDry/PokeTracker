"use client";

import { useEffect } from "react";
import { useGameStore } from "@/features/games/store";
import { useLivingDexStore } from "@/features/living-dex/store";
import { useSpoilerStore } from "@/features/shiny/store";

/** Relit les stores mémorisés dans le navigateur (jeu, spoilers, vue du living dex), une fois la page hydratée. À monter une seule fois, dans le layout. */
export function GameStoreHydration() {
  useEffect(() => {
    void useGameStore.persist.rehydrate();
    void useSpoilerStore.persist.rehydrate();
    void useLivingDexStore.persist.rehydrate();
  }, []);
  return null;
}
