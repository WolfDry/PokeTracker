// Commun aux vues du living dex (mosaïque, boîtes, itinéraire) et à son panneau de détail.

import type { SpeciesLocation } from "@/features/living-dex/data/encounters";
import type { MethodRate } from "@/features/living-dex/lib/encounters";
import type { PokedexGridEntry } from "@/features/pokedex/data/pokedex";

/** Espèce du Pokédex affiché, avec ses lieux de rencontre dans le jeu. */
export type ChecklistEntry = PokedexGridEntry & { locations: SpeciesLocation[] };

/** Lieu du jeu dans l'ordre de progression, avec sa région : un arrêt possible de l'itinéraire. */
export type RouteLocation = { id: number; region: string };

/**
 * Starters écartés : dans chaque groupe de starters du jeu (`starterChoices`), dès qu'un est attrapé, les autres
 * non attrapés ne sont plus proposés (« starter non choisi »).
 */
export function unchosenStarters(groups: number[][], captured: ReadonlySet<number>): Set<number> {
  const unchosen = new Set<number>();
  for (const group of groups) {
    if (!group.some((id) => captured.has(id))) continue;
    for (const id of group) if (!captured.has(id)) unchosen.add(id);
  }
  return unchosen;
}

/** Équipe du jeu que l'itinéraire peut suivre : ses membres avec leurs pré-évolutions (`getTeamLineages`). */
export type RouteTeam = {
  id: string;
  name: string;
  members: { pokemonId: number; speciesId: number; nameFr: string; preEvolutions: number[] }[];
};

/** Lien d'une espèce avec l'équipe suivie : membre lui-même, et/ou pré-évolution des membres `targets`. */
export type TeamMark = { member: boolean; targets: RouteTeam["members"] };

/** Espèces de l'équipe et leurs pré-évolutions (Pichu → Pikachu), pour les repérer dans l'itinéraire. */
export function teamMarks(team: RouteTeam | undefined): Map<number, TeamMark> {
  const marks = new Map<number, TeamMark>();
  const mark = (id: number) => marks.get(id) ?? marks.set(id, { member: false, targets: [] }).get(id)!;
  for (const member of team?.members ?? []) {
    mark(member.speciesId).member = true;
    for (const id of member.preEvolutions) {
      const targets = mark(id).targets;
      if (!targets.some((t) => t.speciesId === member.speciesId)) targets.push(member);
    }
  }
  return marks;
}

/** Pokémon par boîte, comme dans le PC des jeux. */
export const BOX_SIZE = 30;

/** Vocabulaire du living dex (« attrapé ») et du shiny dex (« obtenu »). */
export const WORDING = {
  captures: {
    caught: "Attrapé",
    caughtPlural: "Attrapés",
    mark: "comme attrapé",
    unmark: "des captures",
    markButton: "Marquer comme attrapé",
    unmarkButton: "Retirer des captures",
    caughtIn: "Attrapé dans",
    notYet: "Pas encore attrapé dans un jeu.",
  },
  shiny: {
    caught: "Obtenu",
    caughtPlural: "Obtenus",
    mark: "comme obtenu en shiny",
    unmark: "des shinies",
    markButton: "Marquer comme obtenu",
    unmarkButton: "Retirer des shinies",
    caughtIn: "Obtenu dans",
    notYet: "Pas encore obtenu en shiny.",
  },
};
export type Wording = (typeof WORDING)["captures"];

export const formatLevel = (min: number, max: number) => (min === max ? `Niv. ${min}` : `Niv. ${min}–${max}`);

/**
 * Taux d'une zone, méthode par méthode : « Hautes herbes 45 % », « Hautes herbes 20 % (Matin / Jour), 10 % (Nuit) ».
 * Un taux de 100 % sans condition n'apporte rien pour une rencontre unique (cadeau, Pokémon fixe) : seule la méthode
 * s'affiche. Pour une rencontre sauvage (herbes mouvantes : que des Nanméouïe), le 100 % reste utile.
 */
/** Rencontres uniques, où un taux n'a pas de sens : cadeau, œuf, échange, Pokémon fixe, Pokéflûte, Carapuce à O. */
const ONE_OFF_METHODS = new Set(["gift", "gift-egg", "npc-trade", "static", "only-one", "pokeflute", "squirt-bottle"]);

export function formatRates(rates: MethodRate[]): string {
  const byMethod = new Map<string, MethodRate[]>();
  for (const rate of rates) byMethod.set(rate.method, [...(byMethod.get(rate.method) ?? []), rate]);
  return [...byMethod.entries()]
    .map(([method, list]) => {
      if (list.length === 1 && list[0].when === null) return list[0].rate === 100 && ONE_OFF_METHODS.has(list[0].methodSlug) ? method : `${method} ${list[0].rate} %`;
      return `${method} ${list.map(({ rate, when }) => `${rate} %${when ? ` (${when})` : ""}`).join(", ")}`;
    })
    .join(" · ");
}

/** Case qui coche : « Marquer Germignon comme attrapé », « Retirer Germignon des shinies ». */
export const toggleLabel = (name: string, caught: boolean, wording: Wording = WORDING.captures) =>
  `${caught ? "Retirer" : "Marquer"} ${name} ${caught ? wording.unmark : wording.mark}`;

/** Case de la mosaïque ou d'une boîte : elle montre le Pokémon, ou le coche en mode « Coche rapide ». */
export const pickLabel = (
  name: string,
  caught: boolean,
  quick: boolean,
  wording: Wording,
  hunting = false,
  forms: { caught: number; total: number } | null = null,
) =>
  (quick ? toggleLabel(name, caught, wording) : `Voir ${name} (${caught ? wording.caught.toLowerCase() : "manquant"})`) +
  (hunting ? ", shasse en cours" : "") +
  (forms ? `, formes ${forms.caught} sur ${forms.total}` : "");

/** Bouton rond (précédent, suivant, fermer) : 44 px, bordure forte. */
export const roundButton =
  "grid size-11 shrink-0 place-items-center rounded-full border border-line-strong bg-surface text-ink transition-colors hover:border-ink disabled:pointer-events-none disabled:opacity-40";
