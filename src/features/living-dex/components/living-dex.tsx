"use client";

import { type ComponentType, memo, useEffect, useMemo, useRef, useState } from "react";
import { useStableCallback } from "@/shared/lib/use-stable-callback";
import { BoxesIcon, CheckIcon, EyeIcon, EyeOffIcon, MosaicIcon, RouteIcon, SearchIcon, StarIcon } from "@/shared/ui/icons";
import { LivingDexBoxes } from "@/features/living-dex/components/living-dex-boxes";
import { LivingDexPanel } from "@/features/living-dex/components/living-dex-panel";
import { LivingDexRoute } from "@/features/living-dex/components/living-dex-route";
import {
  BOX_SIZE,
  type ChecklistEntry,
  pickLabel,
  type RouteLocation,
  type RouteTeam,
  teamMarks,
  WORDING,
  type Wording,
} from "@/features/living-dex/lib/shared";
import { DexSprite, FormsBadge } from "@/features/living-dex/components/living-dex-sprite";
import { chip, chipCount, dexNumber } from "@/shared/ui/ui";
import { useCaptures, useFormCaptures } from "@/features/living-dex/hooks/use-captures";
import type { BaseForm, CapturableForm } from "@/features/pokedex/lib/forms";
import type { ShinyDexMeta } from "@/features/shiny/data/shiny";
import { useCaughtIn } from "@/features/collection/hooks/use-collection";
import { useGameLocations } from "@/features/living-dex/hooks/use-game-locations";
import type { PokedexGridEntry } from "@/features/pokedex/data/pokedex";
import { type LivingDexView, useLivingDexStore } from "@/features/living-dex/store";
import { useSpoilerStore } from "@/features/shiny/store";

type Props = {
  /** Jeu où cocher ; `null` = dex National, en lecture seule (on coche dans chaque jeu). */
  versionId: number | null;
  /** « Pokédex de Johto », au-dessus du compteur. */
  title: string;
  entries: PokedexGridEntry[];
  captured: number[];
  /** Jeu dont on télécharge les lieux de rencontre après l'affichage (`/api/lieux/<slug>`) ; `null` : aucun (National, jeu sans données). */
  encounters: string | null;
  /** Message si PokeAPI n'a pas (toutes) les rencontres de ce jeu. */
  coverageNote: string | null;
  /** National : jeux où chaque espèce est attrapée, à la place des lieux. */
  caughtIn?: Record<number, string[]>;
  /** Lieux du jeu dans l'ordre de progression : ordre des lieux du panneau, et vue Itinéraire (sauf au shiny dex). */
  route: RouteLocation[];
  /** Shiny dex : sprites chromatiques, coches enregistrées comme shinies, shasses ; pas d'itinéraire. */
  shiny?: { gameSlug: string; meta: Record<number, ShinyDexMeta> };
  /** Groupes de starters du jeu (`starterChoices`) : l'itinéraire grise les starters non choisis. */
  starters?: number[][];
  /** Équipes du jeu, la dernière modifiée en premier : l'itinéraire en suit une (choix mémorisé par jeu). */
  teams?: RouteTeam[];
  /** Formes à attraper par espèce, forme de base des espèces à formes quand le jeu l'a (cochée avec l'espèce), formes cochées. */
  forms?: { bySpecies: Record<number, CapturableForm[]>; bases?: Record<number, BaseForm>; captured: string[] };
  /** Arrivée par un lieu de la fiche Pokémon (`?pokemon=&lieu=`) : ce Pokémon dans le panneau, ce lieu dans l'itinéraire. */
  focus?: { speciesId: number; locationId: number };
};

/** Formes attrapées d'une espèce : `null` si elle n'en a pas. */
export type FormsProgress = { caught: number; total: number } | null;

type Filter = "all" | "missing" | "caught";

const NO_FORMS: string[] = [];
const NO_LOCATIONS: ChecklistEntry["locations"] = [];

const VIEWS: { id: LivingDexView; label: string; icon: ComponentType<{ size?: number; className?: string }> }[] = [
  { id: "mosaique", label: "Mosaïque", icon: MosaicIcon },
  { id: "boites", label: "Boîtes", icon: BoxesIcon },
  { id: "itineraire", label: "Itinéraire", icon: RouteIcon },
];

/** Recherche insensible aux accents et à la casse : « evoli » trouve Évoli. */
const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/**
 * Living dex (ou shiny dex) d'un jeu en plusieurs vues, au choix mémorisé dans le navigateur pour chaque page :
 * la mosaïque de tout le Pokédex (par défaut), les boîtes de 30 du PC, et l'itinéraire lieu par lieu (living dex
 * seulement). La recherche, les coches, la coche rapide, le Pokémon sélectionné et son panneau de détail sont
 * communs aux trois vues.
 */
export function LivingDex({ versionId, title, entries: dexEntries, captured, encounters, coverageNote, caughtIn, route, shiny, forms, starters = [], teams = [], focus }: Props) {
  const readOnly = versionId === null;
  const { locations, error: locationsError } = useGameLocations(encounters);
  const entries: ChecklistEntry[] = useMemo(
    () => dexEntries.map((entry) => ({ ...entry, locations: locations?.[entry.species.id] ?? NO_LOCATIONS })),
    [dexEntries, locations],
  );
  const wording: Wording = shiny ? WORDING.shiny : WORDING.captures;
  const captures = useCaptures(shiny ? "shinies" : "captures", versionId, captured);
  const formCaptures = useFormCaptures(versionId, forms?.captured ?? NO_FORMS);
  // National : jeux de chaque espèce, recalculés depuis la collection (une coche faite ailleurs s'y voit tout de suite).
  const gamesOf = useCaughtIn(shiny ? "shinies" : "captures", caughtIn);
  const spoilers = useSpoilerStore();
  const page = shiny ? "shiny" : "captures";
  const storedView = useLivingDexStore((state) => state.views[page]);
  const storeView = useLivingDexStore((state) => state.setView);
  const storedMethods = useLivingDexStore((state) => state.routeMethods);
  const setRouteMethods = useLivingDexStore((state) => state.setRouteMethods);
  const followedTeamId = useLivingDexStore((state) => (versionId === null ? undefined : state.followedTeams[versionId]));
  const setFollowedTeam = useLivingDexStore((state) => state.setFollowedTeam);
  // Équipe suivie : celle choisie pour ce jeu si elle existe encore, sinon la dernière modifiée.
  const followedTeam = teams.find((team) => team.id === followedTeamId) ?? teams[0];
  const marks = useMemo(() => teamMarks(followedTeam), [followedTeam]);
  const [teamOnly, setTeamOnly] = useState(false);
  // Pas d'itinéraire au shiny dex ni sans lieux de rencontre (National, jeux sans données) : on retombe sur la mosaïque.
  // Tant que les lieux arrivent, on garde l'itinéraire (pas de bascule de vue) ; ensuite, seulement s'il a des lieux.
  const hasRoute = !readOnly && !shiny && encounters !== null && (locations === null || entries.some((entry) => entry.locations.length > 0));
  const view: LivingDexView = storedView === "itineraire" && !hasRoute ? "mosaique" : storedView;
  const views = hasRoute ? VIEWS : VIEWS.filter((v) => v.id !== "itineraire");

  const boxCount = Math.ceil(entries.length / BOX_SIZE);
  const clampBox = (box: number) => Math.max(0, Math.min(box, boxCount - 2));

  // Pokémon du panneau : le premier manquant au départ ; les boîtes s'ouvrent sur la sienne.
  const [initial] = useState(() => Math.max(0, entries.findIndex((entry) => !captured.includes(entry.species.id))));
  const [selectedId, setSelectedId] = useState(entries[initial]?.species.id);
  const [boxStart, setBoxStart] = useState(() => clampBox(Math.floor(initial / BOX_SIZE)));
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [quick, setQuick] = useState(false);
  const [hideDone, setHideDone] = useState(true);
  // Mobile : le panneau s'ouvre en tiroir quand on choisit un Pokémon.
  const [sheetOpen, setSheetOpen] = useState(false);

  const ranks = useMemo(() => new Map(route.map((location, i) => [location.id, i])), [route]);
  const selectedIndex = Math.max(0, entries.findIndex((entry) => entry.species.id === selectedId));
  const selected = entries[selectedIndex];

  const isCaught = (entry: ChecklistEntry) => captures.captured.has(entry.species.id);
  const formsOf = (entry: ChecklistEntry) => forms?.bySpecies[entry.species.id] ?? [];
  // Case « Forme de base » : seulement pour une espèce à formes, et si le jeu a sa forme par défaut.
  const baseOf = (entry: ChecklistEntry) => (formsOf(entry).length > 0 ? (forms?.bases?.[entry.species.id] ?? null) : null);
  const formsProgress = (entry: ChecklistEntry): FormsProgress => {
    const list = formsOf(entry);
    if (list.length === 0) return null;
    const base = baseOf(entry) ? 1 : 0;
    const baseCaught = base && isCaught(entry) ? 1 : 0;
    return { caught: list.filter((f) => formCaptures.captured.has(f.key)).length + baseCaught, total: list.length + base };
  };
  // Shasse en cours sur un shiny manquant : repérée dans la mosaïque et les boîtes.
  const isHunting = (entry: ChecklistEntry) => Boolean(shiny?.meta[entry.species.id]?.hunt) && !isCaught(entry);
  const caughtCount = entries.filter(isCaught).length;
  const total = entries.length;
  const percent = total > 0 ? Math.round((caughtCount / total) * 1000) / 10 : 0;

  const q = normalize(query.trim());
  const matchesQuery = (entry: ChecklistEntry) => q === "" || normalize(entry.species.nameFr).includes(q) || dexNumber(entry.number).includes(q);
  const matches = (entry: ChecklistEntry) => matchesQuery(entry) && (filter === "all" || isCaught(entry) === (filter === "caught"));

  const toggle = (entry: ChecklistEntry) => {
    if (readOnly) return;
    const meta = shiny?.meta[entry.species.id];
    // Décocher un shiny supprime ses fiches (et la shasse dont il vient) : on confirme s'il y a de quoi perdre.
    if (shiny && isCaught(entry) && meta?.detailed) {
      const many = meta.count > 1;
      const message = `Supprimer ${many ? `les ${meta.count} shinies` : "le shiny"} de ${entry.species.nameFr} de ce jeu, avec ${many ? "leurs shasses et leurs détails" : "sa shasse et ses détails"} ?`;
      if (!window.confirm(message)) return;
    }
    captures.toggle(entry.species.id, entry.species.pokemonId);
  };
  const pick = (entry: ChecklistEntry) => {
    setSelectedId(entry.species.id);
    if (quick && !readOnly) toggle(entry);
    else setSheetOpen(true);
  };
  // Même fonction à chaque rendu : les cases mémoïsées de la mosaïque ne se redessinent pas pour rien.
  const onPick = useStableCallback(pick);
  const changeView = (next: LivingDexView) => {
    storeView(page, next);
    setSheetOpen(false);
    if (next === "boites") setBoxStart(clampBox(Math.floor(selectedIndex / BOX_SIZE)));
  };
  const step = (delta: number) => setSelectedId(entries[(selectedIndex + delta + total) % total].species.id);

  // Méthodes de rencontre du Pokédex dans ce jeu, avec le nombre de Pokémon manquants qu'on trouve par chacune.
  const routeMethods = useMemo(() => {
    const bySlug = new Map<string, { slug: string; name: string; order: number; species: Set<number> }>();
    for (const entry of entries)
      for (const location of entry.locations)
        for (const area of location.areas)
          for (const rate of area.rates) {
            const method = bySlug.get(rate.methodSlug) ?? { slug: rate.methodSlug, name: rate.method, order: rate.order, species: new Set() };
            method.species.add(entry.species.id);
            bySlug.set(rate.methodSlug, method);
          }
    return [...bySlug.values()].sort((a, b) => a.order - b.order);
  }, [entries]);
  // Choix mémorisé pour tous les jeux : on ne garde que les méthodes présentes ici ; aucune = toutes.
  const activeMethods = new Set(storedMethods.filter((slug) => routeMethods.some((method) => method.slug === slug)));
  const toggleMethod = (slug: string) =>
    setRouteMethods(activeMethods.has(slug) ? [...activeMethods].filter((s) => s !== slug) : [...activeMethods, slug]);

  // Lieu du panneau → son arrêt dans l'itinéraire : on retire ce qui pourrait le masquer, puis on y défile au rendu.
  const scrollTarget = useRef<number | null>(null);
  const scrollToTarget = () => {
    const element = scrollTarget.current === null ? null : document.getElementById(`lieu-${scrollTarget.current}`);
    if (!element) return;
    element.scrollIntoView({ behavior: "smooth", block: "start" });
    scrollTarget.current = null;
  };
  const revealLocation = (location: ChecklistEntry["locations"][number] | undefined, locationId: number) => {
    setQuery("");
    setTeamOnly(false);
    // Méthodes lues dans le store : à l'arrivée par un lien, il vient d'être chargé et ce rendu ne les a pas encore.
    const methods = useLivingDexStore.getState().routeMethods.filter((slug) => routeMethods.some((method) => method.slug === slug));
    if (methods.length > 0 && !location?.areas.some((area) => area.rates.some((rate) => methods.includes(rate.methodSlug)))) setRouteMethods([]);
    storeView(page, "itineraire");
    setSheetOpen(false);
    scrollTarget.current = locationId;
    // Déjà dans l'itinéraire sans filtre à retirer, rien ne change : pas de nouveau rendu, on défile tout de suite.
    requestAnimationFrame(scrollToTarget);
  };
  const goToLocation = (locationId: number) => revealLocation(selected?.locations.find((l) => l.id === locationId), locationId);
  // Lien de la fiche Pokémon : une seule fois, après le chargement des préférences du navigateur (vue, méthodes)
  // et des lieux du jeu.
  const focusDone = useRef(false);
  const locationsReady = locations !== null;
  useEffect(() => {
    if (!focus || !hasRoute || !locationsReady || focusDone.current) return;
    focusDone.current = true;
    const entry = entries.find((e) => e.species.id === focus.speciesId);
    const reveal = () => {
      if (entry) setSelectedId(entry.species.id);
      revealLocation(entry?.locations.find((l) => l.id === focus.locationId), focus.locationId);
    };
    if (!useLivingDexStore.persist.hasHydrated()) return useLivingDexStore.persist.onFinishHydration(reveal);
    const frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à l'arrivée sur la page seulement, lieux compris
  }, [locationsReady]);
  // Après un rendu (vue ou filtres changés) : le lieu demandé est maintenant affiché.
  useEffect(scrollToTarget);

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "Tous", count: total },
    { id: "missing", label: "Manquants", count: total - caughtCount },
    { id: "caught", label: wording.caughtPlural, count: caughtCount },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 flex-[1_1_320px] items-center gap-5">
          <div className="shrink-0">
            <p className="t-caption font-bold">{title}</p>
            <p className="font-mono text-[32px] leading-10 font-bold whitespace-nowrap">
              {String(caughtCount).padStart(String(total).length, "0")}
              <span className="text-lg text-ink-3"> / {total}</span>
            </p>
          </div>
          <div
            role="progressbar"
            aria-label={title}
            aria-valuenow={caughtCount}
            aria-valuemin={0}
            aria-valuemax={total}
            className="mt-4 h-1.5 max-w-[280px] flex-1 overflow-hidden rounded-full bg-surface-2"
          >
            <div className={`h-full rounded-full transition-[width] ${caughtCount === total ? "bg-success" : "bg-game"}`} style={{ width: `${percent}%` }} />
          </div>
        </div>
        <div role="group" aria-label="Vue" className="flex w-full gap-0.5 rounded-full border border-line bg-surface p-1 sm:w-auto">
          {views.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => changeView(id)}
              className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full px-3 text-sm font-bold whitespace-nowrap transition-colors sm:flex-none sm:px-4 ${view === id ? "bg-ink text-on-ink" : "text-ink-2 hover:text-ink"
                }`}
            >
              <Icon size={18} className="hidden sm:block" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-[20px] border border-line bg-surface p-3">
          <label className="relative min-w-0 flex-[1_1_200px] sm:max-w-[280px]">
            <span className="sr-only">Rechercher un Pokémon</span>
            <SearchIcon className="pointer-events-none absolute top-[11px] left-3 text-ink-3" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nom ou numéro"
              className="h-10 w-full rounded-full border border-line-strong bg-surface pr-3 pl-[38px] text-sm text-ink placeholder:text-ink-3 field-focus"
            />
          </label>
          {view !== "itineraire" && (
            <div role="group" aria-label="Afficher" className="flex flex-wrap gap-2">
              {filters.map((f) => (
                <button key={f.id} type="button" className={chip(filter === f.id)} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.label} <span className={chipCount(filter === f.id)}>{f.count}</span>
                </button>
              ))}
            </div>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            {view === "itineraire" && (
              <button type="button" className={chip(hideDone)} aria-pressed={hideDone} onClick={() => setHideDone(!hideDone)}>
                Replier les lieux terminés
              </button>
            )}
            {shiny && (
              <button
                type="button"
                className={chip(spoilers.shinyRevealed)}
                aria-pressed={spoilers.shinyRevealed}
                onClick={spoilers.toggleShinyRevealed}
                title={spoilers.shinyRevealed ? "Afficher les manquants en couleurs normales" : "Afficher les manquants en shiny"}
              >
                {spoilers.shinyRevealed ? <EyeIcon size={16} /> : <EyeOffIcon size={16} />}
                Spoilers
              </button>
            )}
            {!readOnly && (
              <button
                type="button"
                className={chip(quick)}
                aria-pressed={quick}
                onClick={() => setQuick(!quick)}
                title="Un clic sur un Pokémon le coche au lieu de l'afficher"
              >
                <CheckIcon size={16} strokeWidth={2} />
                Coche rapide
              </button>
            )}
          </div>
        </div>
        {view === "itineraire" && followedTeam && (
          <div role="group" aria-label="Équipe suivie" className="flex flex-wrap items-center gap-2">
            {teams.length > 1 ? (
              <label className="flex items-center gap-2 text-sm text-ink-2">
                Équipe suivie
                <select
                  value={followedTeam.id}
                  onChange={(event) => versionId !== null && setFollowedTeam(versionId, event.target.value)}
                  className="h-10 rounded-full border border-line-strong bg-surface px-3 text-sm font-semibold text-ink field-focus"
                >
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className="text-sm text-ink-2">
                Équipe suivie : <b className="font-semibold text-ink">{followedTeam.name}</b>
              </span>
            )}
            <button
              type="button"
              className={chip(teamOnly)}
              aria-pressed={teamOnly}
              onClick={() => setTeamOnly(!teamOnly)}
              title="Seulement les membres de l'équipe et leurs pré-évolutions"
            >
              Mon équipe <span className={chipCount(teamOnly)}>{entries.filter((entry) => marks.has(entry.species.id) && !captures.captured.has(entry.species.id)).length}</span>
            </button>
          </div>
        )}
        {view === "itineraire" && routeMethods.length > 1 && (
          <div role="group" aria-label="Méthodes de rencontre" className="flex flex-wrap gap-2">
            <button type="button" className={chip(activeMethods.size === 0)} aria-pressed={activeMethods.size === 0} onClick={() => setRouteMethods([])}>
              Toutes les méthodes
            </button>
            {routeMethods.map((method) => {
              const missing = [...method.species].filter((id) => !captures.captured.has(id)).length;
              const active = activeMethods.has(method.slug);
              return (
                <button
                  key={method.slug}
                  type="button"
                  className={chip(active)}
                  aria-pressed={active}
                  onClick={() => toggleMethod(method.slug)}
                  title={`${missing} Pokémon à attraper par cette méthode`}
                >
                  {method.name} <span className={chipCount(active)}>{missing}</span>
                </button>
              );
            })}
          </div>
        )}
        {(captures.error ?? formCaptures.error) && (
          <p role="alert" className="t-small text-danger">
            {captures.error ?? formCaptures.error}
          </p>
        )}
        {locationsError && (
          <p role="alert" className="t-small text-danger">
            Impossible de charger les lieux de rencontre pour le moment.
          </p>
        )}
        {coverageNote && <p className="t-small text-ink-2">{coverageNote}</p>}
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-4">
          {view === "mosaique" && (
            <Mosaic
              entries={entries.filter(matches)}
              isCaught={isCaught}
              isHunting={isHunting}
              formsProgress={formsProgress}
              selectedId={selected?.species.id}
              quick={quick && !readOnly}
              shiny={Boolean(shiny)}
              revealed={Boolean(shiny) && spoilers.shinyRevealed}
              wording={wording}
              onPick={onPick}
            />
          )}
          {view === "boites" && (
            <LivingDexBoxes
              entries={entries}
              captured={captures.captured}
              matches={matches}
              isHunting={isHunting}
              formsProgress={formsProgress}
              selectedId={selected?.species.id}
              quick={quick && !readOnly}
              shiny={Boolean(shiny)}
              wording={wording}
              start={boxStart}
              onStart={(box) => setBoxStart(clampBox(box))}
              onPick={pick}
            />
          )}
          {view === "itineraire" && locations === null && <p className="text-ink-2">Chargement des lieux…</p>}
          {view === "itineraire" && locations !== null && (
            <LivingDexRoute
              entries={entries.filter(matchesQuery)}
              captured={captures.captured}
              route={route}
              hideDone={hideDone}
              methods={activeMethods}
              starters={starters}
              team={marks}
              teamOnly={teamOnly && Boolean(followedTeam)}
              onCatchFor={(member) => {
                if (!readOnly && !captures.captured.has(member.speciesId)) captures.toggle(member.speciesId, member.pokemonId);
              }}
              coverageNote={coverageNote}
              selectedId={selected?.species.id}
              quick={quick && !readOnly}
              wording={wording}
              onPick={pick}
              onToggle={toggle}
            />
          )}
        </div>
        {selected && (
          <LivingDexPanel
            entry={selected}
            index={selectedIndex}
            caught={isCaught(selected)}
            readOnly={readOnly}
            caughtIn={gamesOf?.[selected.species.id]}
            coverageNote={coverageNote}
            locationsPending={locations === null}
            ranks={ranks}
            wording={wording}
            shiny={shiny && { gameSlug: shiny.gameSlug, meta: shiny.meta[selected.species.id] }}
            forms={formsOf(selected)}
            baseForm={baseOf(selected)}
            capturedForms={formCaptures.captured}
            onToggleForm={(form) => {
              if (!readOnly) formCaptures.toggle(selected.species.id, form);
            }}
            onToggle={() => toggle(selected)}
            onStep={step}
            onGoToLocation={hasRoute ? goToLocation : undefined}
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
          />
        )}
      </div>
    </div>
  );
}

/** Tout le Pokédex d'un coup d'œil : attrapés en couleurs, manquants estompés ; étoile sur une shasse en cours. */
function Mosaic({
  entries,
  isCaught,
  isHunting,
  formsProgress,
  selectedId,
  quick,
  shiny,
  revealed,
  wording,
  onPick,
}: {
  entries: ChecklistEntry[];
  isCaught: (entry: ChecklistEntry) => boolean;
  isHunting: (entry: ChecklistEntry) => boolean;
  formsProgress: (entry: ChecklistEntry) => FormsProgress;
  selectedId: number | undefined;
  quick: boolean;
  shiny: boolean;
  /** Shiny dex, spoilers révélés : les manquants gardent leurs couleurs chromatiques, simplement estompés. */
  revealed: boolean;
  wording: Wording;
  /** Fonction stable (`useStableCallback`) : les cases sont mémoïsées. */
  onPick: (entry: ChecklistEntry) => void;
}) {
  if (entries.length === 0) return <p className="text-ink-2">Aucun Pokémon ne correspond.</p>;
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2 sm:grid-cols-[repeat(auto-fill,minmax(84px,1fr))]">
      {entries.map((entry) => {
        const progress = formsProgress(entry);
        return (
          <MosaicTile
            key={entry.species.id}
            entry={entry}
            caught={isCaught(entry)}
            hunting={isHunting(entry)}
            selected={entry.species.id === selectedId}
            formsCaught={progress?.caught ?? null}
            formsTotal={progress?.total ?? null}
            quick={quick}
            shiny={shiny}
            revealed={revealed}
            wording={wording}
            onPick={onPick}
          />
        );
      })}
    </ul>
  );
}

/**
 * Une case de la mosaïque. Mémoïsée, avec seulement des valeurs simples en props : cocher un Pokémon ne redessine
 * que sa case (et celle qui perd la sélection), pas les centaines d'autres. Hors de l'écran, le navigateur saute
 * son rendu (`content-visibility`) jusqu'à ce qu'on y fasse défiler.
 */
const MosaicTile = memo(function MosaicTile({
  entry,
  caught,
  hunting,
  selected,
  formsCaught,
  formsTotal,
  quick,
  shiny,
  revealed,
  wording,
  onPick,
}: {
  entry: ChecklistEntry;
  caught: boolean;
  hunting: boolean;
  selected: boolean;
  formsCaught: number | null;
  formsTotal: number | null;
  quick: boolean;
  shiny: boolean;
  revealed: boolean;
  wording: Wording;
  onPick: (entry: ChecklistEntry) => void;
}) {
  const progress = formsCaught === null || formsTotal === null ? null : { caught: formsCaught, total: formsTotal };
  return (
    <li className="[contain-intrinsic-size:auto_84px] [content-visibility:auto]">
      <button
        type="button"
        onClick={() => onPick(entry)}
        aria-pressed={quick ? caught : selected}
        aria-label={pickLabel(entry.species.nameFr, caught, quick, wording, hunting, progress)}
        title={entry.species.nameFr}
        className={`relative flex aspect-square w-full flex-col items-center justify-center rounded-2xl border bg-surface px-1 pt-1.5 pb-1 transition-colors ${selected ? "border-game ring-1 ring-game ring-inset" : "border-line hover:border-line-strong"
          }`}
      >
        {caught && (
          <span aria-hidden className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-game text-on-game">
            <CheckIcon size={10} strokeWidth={3} />
          </span>
        )}
        {hunting && <StarIcon size={14} className="absolute top-1.5 left-1.5 fill-shiny text-shiny" />}
        {progress && <FormsBadge {...progress} className="top-1.5 left-1.5" />}
        {/* Affiché vers 55 à 60 px : la vignette 128 px suffit. */}
        <DexSprite
          entry={entry}
          caught={caught}
          shiny={shiny}
          size={64}
          className={`size-[72%] object-contain transition ${caught ? "" : revealed ? "opacity-40" : "opacity-30 grayscale"}`}
        />
        <span className="font-mono text-[10px] leading-3 text-ink-3">{dexNumber(entry.number)}</span>
      </button>
    </li>
  );
});
