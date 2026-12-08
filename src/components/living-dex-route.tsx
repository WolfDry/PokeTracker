"use client";

import Link from "next/link";
import { createContext, type ReactNode, useContext } from "react";
import { CheckIcon } from "@/components/icons";
import {
  type ChecklistEntry,
  formatLevel,
  formatRates,
  pickLabel,
  type RouteLocation,
  type RouteTeam,
  type TeamMark,
  toggleLabel,
  unchosenStarters,
  type Wording,
} from "@/components/living-dex-shared";
import { PokemonSprite } from "@/components/pokemon-sprite";
import { spriteBox } from "@/components/ui";
import type { SpeciesArea, SpeciesLocation } from "@/lib/data/encounters";

type Props = {
  /** Pokémon du Pokédex, déjà filtrés par la recherche. */
  entries: ChecklistEntry[];
  captured: Set<number>;
  route: RouteLocation[];
  /** Lieux où tout est attrapé réduits à leur nom. */
  hideDone: boolean;
  /** Méthodes de rencontre retenues (slugs) ; vide = toutes. */
  methods: Set<string>;
  /** Groupes de starters du jeu : un starter attrapé grise les autres de son groupe. */
  starters: number[][];
  /** Équipe suivie : ses membres et leurs pré-évolutions, repérés par un badge (`teamMarks`). */
  team: Map<number, TeamMark>;
  /** Filtre « Mon équipe » : seulement les membres de l'équipe et leurs pré-évolutions. */
  teamOnly: boolean;
  /** Coche un membre de l'équipe depuis la carte d'une de ses pré-évolutions (Pichu attrapé → Pikachu coché). */
  onCatchFor: (member: RouteTeam["members"][number]) => void;
  coverageNote: string | null;
  selectedId: number | undefined;
  /** « Coche rapide » : un clic coche le Pokémon au lieu de l'afficher dans le panneau. */
  quick: boolean;
  wording: Wording;
  onPick: (entry: ChecklistEntry) => void;
  /** Le rond d'une carte à attraper la coche directement, quel que soit le mode. */
  onToggle: (entry: ChecklistEntry) => void;
};

type Encounter = { entry: ChecklistEntry; location: SpeciesLocation };
/** Sous-zone d'un arrêt, avec les Pokémon du Pokédex qu'on y rencontre. */
type Zone = { area: SpeciesArea; encounters: { entry: ChecklistEntry; area: SpeciesArea }[] };
type Stop = { location: SpeciesLocation; region: string; encounters: Encounter[]; zones: Zone[] };

const collator = new Intl.Collator("fr", { numeric: true });

/** Lieux où l'on rencontre au moins un Pokémon du Pokédex, dans l'ordre du jeu ; ceux hors de la liste à la fin. */
function buildStops(entries: ChecklistEntry[], route: RouteLocation[]): Stop[] {
  const byLocation = new Map<number, Encounter[]>();
  for (const entry of entries) {
    for (const location of entry.locations) byLocation.set(location.id, [...(byLocation.get(location.id) ?? []), { entry, location }]);
  }
  const regions = new Map(route.map((location) => [location.id, location.region]));
  const ordered = route.filter((location) => byLocation.has(location.id)).map((location) => byLocation.get(location.id)!);
  const others = [...byLocation.entries()]
    .filter(([id]) => !regions.has(id))
    .map(([, encounters]) => encounters)
    .sort((a, b) => collator.compare(a[0].location.nameFr, b[0].location.nameFr));
  return [...ordered, ...others].map((encounters) => {
    const { location } = encounters[0];
    return { location, region: regions.get(location.id) ?? "Autres lieux", encounters, zones: buildZones(encounters) };
  });
}

/**
 * Ne garde que les rencontres par les méthodes retenues : taux des autres méthodes retirés, puis sous-zones, lieux
 * et Pokémon qui n'ont plus rien.
 */
function filterByMethods(entries: ChecklistEntry[], methods: Set<string>): ChecklistEntry[] {
  return entries.flatMap((entry) => {
    const locations = entry.locations.flatMap((location) => {
      const areas = location.areas.flatMap((area) => {
        const rates = area.rates.filter((rate) => methods.has(rate.methodSlug));
        return rates.length > 0 ? [{ ...area, rates }] : [];
      });
      return areas.length > 0 ? [{ ...location, areas }] : [];
    });
    return locations.length > 0 ? [{ ...entry, locations }] : [];
  });
}

/** Sous-zones d'un lieu où l'on rencontre au moins un Pokémon du Pokédex : la zone principale d'abord, puis par id. */
function buildZones(encounters: Encounter[]): Zone[] {
  const byArea = new Map<number, Zone>();
  for (const { entry, location } of encounters) {
    for (const area of location.areas) {
      const zone = byArea.get(area.id) ?? { area, encounters: [] };
      zone.encounters.push({ entry, area });
      byArea.set(area.id, zone);
    }
  }
  return [...byArea.values()].sort((a, b) => Number(a.area.label !== null) - Number(b.area.label !== null) || a.area.id - b.area.id);
}

/**
 * Le living dex lieu par lieu, dans l'ordre du jeu : ce qu'il reste à attraper à chaque arrêt. Un clic montre le
 * Pokémon dans le panneau, ou le coche sur place en « Coche rapide » ; le rond d'une carte la coche toujours.
 */
export function LivingDexRoute(props: Props) {
  const { captured, team, onCatchFor } = props;
  return (
    <TeamContext value={{ marks: team, captured, onCatchFor }}>
      <RouteStops {...props} entries={props.teamOnly ? props.entries.filter((entry) => team.has(entry.species.id)) : props.entries} />
    </TeamContext>
  );
}

/** Équipe suivie, lue par les cartes sans passer par chaque niveau de l'itinéraire. */
const TeamContext = createContext<{ marks: Map<number, TeamMark>; captured: Set<number>; onCatchFor: Props["onCatchFor"] }>({
  marks: new Map(),
  captured: new Set(),
  onCatchFor: () => {},
});

/** Badge « Équipe » d'un lieu ou d'une sous-zone qui a un membre de l'équipe (ou une pré-évolution) à attraper. */
function TeamBadge({ speciesIds }: { speciesIds: number[] }) {
  const { marks } = useContext(TeamContext);
  if (!speciesIds.some((id) => marks.has(id))) return null;
  return (
    <span className="inline-flex h-6 items-center self-center rounded-full border border-game px-2.5 text-xs font-bold text-game" title="Un membre de ton équipe, ou une de ses pré-évolutions, s'attrape ici">
      Équipe
    </span>
  );
}

function RouteStops({ entries, captured, route, hideDone, methods, starters, coverageNote, selectedId, quick, wording, onPick, onToggle }: Props) {
  const stops = buildStops(methods.size === 0 ? entries : filterByMethods(entries, methods), route);
  // Les Pokémon sans lieu (œuf, cadeau, évolution) n'ont pas de méthode : masqués dès qu'on filtre par méthode.
  const offRoute = methods.size > 0 ? [] : entries.filter((entry) => entry.locations.length === 0 && !captured.has(entry.species.id));
  // Starters non choisis : grisés en fin de liste, ils ne comptent plus dans ce qu'il reste à attraper.
  const unchosen = unchosenStarters(starters, captured);
  const toCatch = (entry: ChecklistEntry) => !captured.has(entry.species.id) && !unchosen.has(entry.species.id);
  // Dans un lieu, un starter non choisi ne sort de la liste que si on ne l'y obtient qu'en cadeau.
  const toCatchAt = (entry: ChecklistEntry, location: SpeciesLocation) =>
    !captured.has(entry.species.id) && !(unchosen.has(entry.species.id) && location.areas.every((area) => isGiftOnly(area)));
  const offRouteToCatch = offRoute.filter(toCatch);
  const offRouteUnchosen = offRoute.filter((entry) => unchosen.has(entry.species.id));
  const starterIds = new Set(starters.flat());
  // Starters grisés tant qu'il reste à attraper dans le groupe, comme les « Déjà attrapés » d'un lieu.
  const offRouteShown = offRouteToCatch.length === 0 && hideDone ? [] : [...offRouteToCatch, ...offRouteUnchosen];
  const offRouteDetail = (entry: ChecklistEntry) => {
    if (unchosen.has(entry.species.id)) return "Starter non choisi";
    if (starterIds.has(entry.species.id)) return "Starter au choix";
    if (coverageNote) return "Lieu inconnu pour ce jeu";
    return entry.species.evolvesFromNameFr ? `Évolution de ${entry.species.evolvesFromNameFr}` : "Œuf, cadeau, échange ou événement";
  };
  if (stops.length === 0 && offRoute.length === 0) return <p className="text-ink-2">Aucun Pokémon ne correspond.</p>;

  // Prochain arrêt : le premier lieu où il reste à attraper ; la région s'affiche quand elle change.
  const views = stops.map((stop) => {
    const missing = stop.encounters.filter(({ entry, location }) => toCatchAt(entry, location));
    const caughtHere = stop.encounters.filter(({ entry }) => captured.has(entry.species.id));
    return { ...stop, missing, caughtHere, done: missing.length === 0 };
  });
  const nextId = views.find((stop) => !stop.done)?.location.id;

  return (
    <ol className="flex flex-col">
      {views.map(({ location, region, zones, missing, caughtHere, done }, i) => {
        const isNext = location.id === nextId;
        const regionLabel = i === 0 || views[i - 1].region !== region ? region : null;

        return [
          regionLabel && (
            <li key={`region-${location.id}`} className="flex gap-4">
              <RouteRail />
              <p className="pb-3 t-caption font-bold text-ink-3">{regionLabel}</p>
            </li>
          ),
          <li key={location.id} id={`lieu-${location.id}`} className="flex scroll-mt-24 gap-4">
            <RouteRail
              dot={
                <span
                  className={`mt-1.5 size-3.5 shrink-0 rounded-full ${isNext ? "bg-game ring-4 ring-game-soft" : done ? "border-2 border-line-strong bg-surface" : "bg-ink"}`}
                />
              }
            />
            <div className="flex min-w-0 flex-1 flex-col gap-3 pb-5">
              <div className="-mt-[3px] flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className={`font-display font-bold ${done ? "text-base text-ink-2" : "text-xl"}`}>
                  <Link href={`/rencontres/${location.versionSlug}/${location.slug}`} className="hover:underline">
                    {location.nameFr}
                  </Link>
                </h3>
                {isNext && (
                  <span className="inline-flex h-6 items-center self-center rounded-full bg-game px-2.5 text-xs font-bold text-on-game">Prochain arrêt</span>
                )}
                <TeamBadge speciesIds={missing.map(({ entry }) => entry.species.id)} />
                <span className="text-[13px] text-ink-2">
                  {done
                    ? "Tout est attrapé"
                    : `${missing.length} à attraper${caughtHere.length > 0 ? ` · ${caughtHere.length} déjà attrapé${caughtHere.length > 1 ? "s" : ""}` : ""}`}
                </span>
              </div>
              {/* Un lieu en une seule zone s'affiche d'un bloc ; sinon une section par sous-zone (« 1er ét. », « Zone 1 »…). */}
              {zones.length === 1 ? (
                <ZoneBody
                  zone={zones[0]}
                  captured={captured}
                  unchosen={unchosen}
                  starterIds={starterIds}
                  hideDone={hideDone}
                  selectedId={selectedId}
                  quick={quick}
                  wording={wording}
                  onPick={onPick}
                  onToggle={onToggle}
                />
              ) : (
                !(done && hideDone) &&
                // « Replier les lieux terminés » masque aussi les sous-zones terminées d'un lieu en cours.
                zones
                  .filter((zone) => !hideDone || zone.encounters.some(({ entry, area }) => isToCatch(entry, area, captured, unchosen)))
                  .map((zone) => (
                    <section key={zone.area.id} aria-label={zone.area.label ?? "Zone principale"} className="flex flex-col gap-2 border-l-2 border-line pl-3">
                      <ZoneHeader zone={zone} captured={captured} unchosen={unchosen} />
                      <ZoneBody
                        zone={zone}
                        captured={captured}
                        unchosen={unchosen}
                        starterIds={starterIds}
                        hideDone={hideDone}
                        selectedId={selectedId}
                        quick={quick}
                        wording={wording}
                        onPick={onPick}
                        onToggle={onToggle}
                      />
                    </section>
                  ))
              )}
            </div>
          </li>,
        ];
      })}

      {offRouteShown.length > 0 && (
        <li className="flex gap-4">
          <RouteRail dot={<span className="mt-1.5 size-3.5 shrink-0 rounded-[4px] border-2 border-dashed border-line-strong" />} last />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="-mt-[3px] flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="font-display text-xl font-bold">{coverageNote ? "Sans lieu connu" : "Hors des hautes herbes"}</h3>
              <span className="text-[13px] text-ink-2">
                {coverageNote
                  ? `${offRouteToCatch.length} à attraper`
                  : `${offRouteToCatch.length} par évolution, œuf, cadeau, échange ou starter`}
              </span>
            </div>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2">
              {offRouteShown.map((entry) => (
                <li key={entry.species.id}>
                  <MissingCard
                    entry={entry}
                    muted={unchosen.has(entry.species.id)}
                    detail={offRouteDetail(entry)}
                    selected={entry.species.id === selectedId}
                    quick={quick}
                    wording={wording}
                    onPick={() => onPick(entry)}
                    onToggle={() => onToggle(entry)}
                  />
                </li>
              ))}
            </ul>
          </div>
        </li>
      )}
    </ol>
  );
}

/** Zone où l'espèce ne s'obtient qu'en cadeau (starter remis par le professeur, Pokémon offert…). */
const isGiftOnly = (area: SpeciesArea) => area.rates.every((rate) => rate.methodSlug === "gift");

/**
 * Pokémon à attraper dans une zone : pas encore attrapé, et pas un starter non choisi qu'on ne peut y obtenir qu'en cadeau
 * (un starter qu'on croise aussi à l'état sauvage reste à attraper là où on le croise).
 */
const isToCatch = (entry: ChecklistEntry, area: SpeciesArea, captured: Set<number>, unchosen: Set<number>) =>
  !captured.has(entry.species.id) && !(unchosen.has(entry.species.id) && isGiftOnly(area));

type ZoneProps = {
  zone: Zone;
  captured: Set<number>;
  /** Starters non choisis : grisés après les Pokémon à attraper. */
  unchosen: Set<number>;
  /** Tous les starters du jeu : « Starter au choix » tant qu'aucun n'est pris. */
  starterIds: Set<number>;
  hideDone: boolean;
  selectedId: number | undefined;
  quick: boolean;
  wording: Wording;
  onPick: (entry: ChecklistEntry) => void;
  onToggle: (entry: ChecklistEntry) => void;
};

/** Titre d'une sous-zone : son nom et ce qu'il reste à y attraper. */
function ZoneHeader({ zone, captured, unchosen }: Pick<ZoneProps, "zone" | "captured" | "unchosen">) {
  const missing = zone.encounters.filter(({ entry, area }) => isToCatch(entry, area, captured, unchosen)).length;
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <h4 className="text-sm font-bold">{zone.area.label ?? "Zone principale"}</h4>
      <span className="text-xs text-ink-2">{missing === 0 ? "Tout est attrapé" : `${missing} à attraper`}</span>
      <TeamBadge
        speciesIds={zone.encounters.filter(({ entry, area }) => isToCatch(entry, area, captured, unchosen)).map(({ entry }) => entry.species.id)}
      />
    </div>
  );
}

/** Pokémon d'une sous-zone : cartes de ceux à attraper, puis les ronds de ceux déjà attrapés. */
function ZoneBody({ zone, captured, unchosen, starterIds, hideDone, selectedId, quick, wording, onPick, onToggle }: ZoneProps) {
  const missing = zone.encounters.filter(({ entry, area }) => isToCatch(entry, area, captured, unchosen));
  const muted = zone.encounters.filter(({ entry, area }) => !captured.has(entry.species.id) && !isToCatch(entry, area, captured, unchosen));
  const caughtHere = zone.encounters.filter(({ entry }) => captured.has(entry.species.id));
  const done = missing.length === 0;
  return (
    <>
      {(!done || (muted.length > 0 && !hideDone)) && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2">
          {[...missing, ...(done && hideDone ? [] : muted)].map(({ entry, area }) => (
            <li key={entry.species.id}>
              <MissingCard
                entry={entry}
                muted={!isToCatch(entry, area, captured, unchosen)}
                detail={
                  !isToCatch(entry, area, captured, unchosen)
                    ? "Starter non choisi"
                    : `${starterIds.has(entry.species.id) && isGiftOnly(area) ? "Starter au choix · " : ""}${formatRates(area.rates)} · ${formatLevel(area.minLevel, area.maxLevel)}`
                }
                selected={entry.species.id === selectedId}
                quick={quick}
                wording={wording}
                onPick={() => onPick(entry)}
                onToggle={() => onToggle(entry)}
              />
            </li>
          ))}
        </ul>
      )}
      {caughtHere.length > 0 && !(done && hideDone) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-ink-3">Déjà attrapés ici</span>
          {caughtHere.map(({ entry }) => (
            <button
              key={entry.species.id}
              type="button"
              onClick={() => onPick(entry)}
              aria-pressed={quick ? true : entry.species.id === selectedId}
              aria-label={pickLabel(entry.species.nameFr, true, quick, wording)}
              title={entry.species.nameFr}
              className={`grid size-9 place-items-center rounded-full bg-surface-2 transition-colors hover:bg-line ${
                entry.species.id === selectedId ? "outline-2 outline-offset-2 outline-game" : ""
              }`}
            >
              <PokemonSprite pokemonId={entry.species.pokemonId} fallbackId={entry.species.id} alt="" size={32} className="size-[30px] object-contain" />
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** Colonne de gauche : le point de l'arrêt puis le trait jusqu'au suivant. */
function RouteRail({ dot, last = false }: { dot?: ReactNode; last?: boolean }) {
  return (
    <div aria-hidden className="flex w-6 shrink-0 flex-col items-center">
      {dot}
      {!last && <span className="w-0.5 flex-1 bg-line" />}
    </div>
  );
}

/**
 * Pokémon à attraper : un clic sur la carte l'affiche dans le panneau (ou le coche en « Coche rapide ») ; le rond,
 * bouton à part, le coche toujours.
 */
function MissingCard({
  entry,
  detail,
  muted = false,
  selected,
  quick,
  wording,
  onPick,
  onToggle,
}: {
  entry: ChecklistEntry;
  detail: string;
  /** Starter non choisi : grisé, toujours cochable (échange, seconde partie…). */
  muted?: boolean;
  selected: boolean;
  quick: boolean;
  wording: Wording;
  onPick: () => void;
  onToggle: () => void;
}) {
  const { marks, captured, onCatchFor } = useContext(TeamContext);
  const mark = marks.get(entry.species.id);
  return (
    <div
      className={`flex w-full min-w-0 flex-wrap items-center rounded-2xl border bg-surface pr-1 transition-colors ${muted ? "opacity-50" : ""} ${
        selected ? "border-game ring-1 ring-game ring-inset" : "border-line hover:border-line-strong"
      }`}
    >
      <button
        type="button"
        onClick={onPick}
        aria-pressed={quick ? false : selected}
        aria-label={pickLabel(entry.species.nameFr, false, quick, wording)}
        className="flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-l-2xl py-2 pl-2 text-left"
      >
        <span className={`${spriteBox} relative size-12 rounded-[14px]`}>
          <PokemonSprite pokemonId={entry.species.pokemonId} fallbackId={entry.species.id} alt="" size={48} className="size-[42px] object-contain" />
          {mark && <span aria-hidden className="absolute -top-1 -right-1 size-3 rounded-full bg-game ring-2 ring-surface" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm leading-5 font-bold">
            {entry.species.nameFr}
            {mark?.member && <span className="ml-1.5 text-xs font-semibold text-game">Équipe</span>}
          </span>
          {/* Deux lignes au plus : les taux qui dépendent de l'heure ou de la saison sont longs ; le texte entier au survol. */}
          <span className="line-clamp-2 text-xs text-ink-2" title={detail}>
            {detail}
          </span>
        </span>
      </button>
      {/* 44 px de cible autour du rond de 22 px. */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={toggleLabel(entry.species.nameFr, false, wording)}
        title={wording.markButton}
        className="group grid size-11 shrink-0 place-items-center rounded-full"
      >
        <span
          aria-hidden
          className="grid size-[22px] place-items-center rounded-full border-[1.5px] border-line-strong text-ink transition-colors group-hover:border-ink"
        >
          <CheckIcon size={12} strokeWidth={3} className="opacity-0 transition-opacity group-hover:opacity-100" />
        </span>
      </button>
      {/* Pré-évolution d'un membre : l'attraper pour l'équipe coche le membre (Pichu → Pikachu), pas elle-même. */}
      {mark && mark.targets.length > 0 && (
        <div className="flex w-full flex-wrap gap-1.5 px-2 pb-2">
          {mark.targets.map((member) =>
            captured.has(member.speciesId) ? (
              <span key={member.speciesId} className="inline-flex h-7 items-center gap-1 rounded-full bg-surface-2 px-2.5 text-xs text-ink-2">
                <CheckIcon size={12} strokeWidth={3} /> {member.nameFr} de l&apos;équipe attrapé
              </span>
            ) : (
              <button
                key={member.speciesId}
                type="button"
                onClick={() => onCatchFor(member)}
                title={`Attrapé pour l'équipe : coche ${member.nameFr} (${entry.species.nameFr} reste à cocher pour le living dex)`}
                className="inline-flex h-7 items-center rounded-full border border-game px-2.5 text-xs font-bold text-game transition-colors hover:bg-game hover:text-on-game"
              >
                Pour l&apos;équipe : cocher {member.nameFr}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
