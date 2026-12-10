"use client";

import { useEffect, useState } from "react";
import type { SpeciesLocation } from "@/features/living-dex/data/encounters";

/** Lieux de rencontre de chaque espèce d'un jeu, par id d'espèce. */
export type GameLocations = Record<number, SpeciesLocation[]>;

// Un téléchargement par jeu et par visite du site : le living dex et le shiny dex du même jeu le partagent.
const requests = new Map<string, Promise<GameLocations>>();
const loaded = new Map<string, GameLocations>();

function fetchLocations(slug: string): Promise<GameLocations> {
  let request = requests.get(slug);
  if (!request) {
    request = fetch(`/api/lieux/${encodeURIComponent(slug)}`).then((response) => {
      if (!response.ok) throw new Error(`Lieux de ${slug} : ${response.status}`);
      return response.json() as Promise<GameLocations>;
    });
    request.then(
      (locations) => loaded.set(slug, locations),
      () => requests.delete(slug), // Échec : on réessaiera à la prochaine visite.
    );
    requests.set(slug, request);
  }
  return request;
}

/**
 * Lieux de rencontre d'un jeu (`slug`), téléchargés après l'affichage de la page plutôt qu'envoyés avec elle :
 * la mosaïque n'en a pas besoin, et ils pèsent lourd (2,9 Mo pour Épée). `null` tant qu'ils arrivent ;
 * `error` si le téléchargement a échoué. Sans `slug` (National, jeu sans données) : vide.
 */
export function useGameLocations(slug: string | null): { locations: GameLocations | null; error: boolean } {
  // Les données vivent dans `loaded` (partagé entre les pages) : l'état ne sert qu'à redessiner à leur arrivée.
  const [, setArrivals] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (slug === null || loaded.has(slug)) return;
    let alive = true;
    fetchLocations(slug).then(
      () => alive && setArrivals((n) => n + 1),
      (error: unknown) => {
        console.error("[lieux]", error);
        if (alive) setFailed(slug);
      },
    );
    return () => {
      alive = false;
    };
  }, [slug]);
  if (slug === null) return { locations: EMPTY, error: false };
  const error = failed === slug;
  return { locations: loaded.get(slug) ?? (error ? EMPTY : null), error };
}

const EMPTY: GameLocations = {};
