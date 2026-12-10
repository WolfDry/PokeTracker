import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { ChecklistEntry, RouteTeam } from "@/features/living-dex/lib/shared";
import { LivingDex } from "@/features/living-dex/components/living-dex";
import { PageSkeleton } from "@/shared/ui/page-skeleton";
import { getCapturedForms, getCapturedSpeciesIds, getNationalCaptures, getNationalFormCaptures } from "@/features/living-dex/data/captures";
import { getBaseForms, getCapturableForms, getVersionFormScopes } from "@/features/pokedex/data/forms";
import { getGame } from "@/features/games/data/games";
import { getPokedexBySlug, getTeamLineages } from "@/features/pokedex/data/pokedex";
import { getStarterChoices } from "@/features/games/data/starters";
import { type BaseForm, type CapturableForm, formsInGame, isFormInGame } from "@/features/pokedex/lib/forms";
import { getTeams } from "@/features/team/data/teams";
import { requireUser } from "@/server/session";
import { teamPokemonIds } from "@/features/team/lib/team";
import { DexChips, loadGameDex, loadGameRoute } from "../game-dex";

export async function generateMetadata({ params }: PageProps<"/jeu/[slug]/captures">): Promise<Metadata> {
  const { slug } = await params;
  const game = await getGame(slug);
  return { title: game ? `Living dex — ${game.nameFr}` : "Jeu introuvable" };
}

export default async function Page({ params, searchParams }: PageProps<"/jeu/[slug]/captures">) {
  const { slug } = await params;
  const game = await getGame(slug);
  if (!game) notFound();

  // Session et `?dex=` se lisent à la requête : derrière un <Suspense>.
  return (
    <Suspense fallback={<PageSkeleton />}>
      {game.kind === "national" ? <NationalDex slug={slug} /> : <VersionDex slug={slug} searchParams={searchParams} />}
    </Suspense>
  );
}

/** Living dex d'un jeu : un Pokédex du jeu à la fois, en mosaïque, en boîtes ou lieu par lieu, cochable. */
async function VersionDex({ slug, searchParams }: { slug: string; searchParams: PageProps<"/jeu/[slug]/captures">["searchParams"] }) {
  const user = await requireUser(`/jeu/${slug}/captures`);
  const { version, pokedexes, current, title, entries, coverageNote } = await loadGameDex(slug, searchParams);
  // Lien « Où le trouver » de la fiche Pokémon : `?pokemon=25&lieu=123`.
  const { pokemon, lieu } = await searchParams;
  const focus = typeof pokemon === "string" && typeof lieu === "string" ? { speciesId: Number(pokemon), locationId: Number(lieu) } : undefined;
  const [captured, route, allForms, allBases, scopes, capturedForms, starters, savedTeams] = await Promise.all([
    getCapturedSpeciesIds(user.id, version.id),
    loadGameRoute(slug),
    getCapturableForms(),
    getBaseForms(),
    getVersionFormScopes(),
    getCapturedForms(user.id, version.id),
    getStarterChoices(version.versionGroupId),
    getTeams(user.id, version.id),
  ]);
  // Équipes du jeu pour l'itinéraire : chaque membre avec son espèce et ses pré-évolutions.
  const teamIds = savedTeams.map((team) => teamPokemonIds(team.slots).filter((id) => id !== null));
  const allTeamIds = [...new Set(teamIds.flat())].sort((a, b) => a - b);
  const lineages = new Map((allTeamIds.length > 0 ? await getTeamLineages(allTeamIds) : []).map((l) => [l.pokemonId, l]));
  const teams: RouteTeam[] = savedTeams.map((team, i) => ({
    id: team.id,
    name: team.name,
    members: teamIds[i].flatMap((id) => lineages.get(id) ?? []),
  }));
  // Formes des espèces de ce Pokédex présentes dans le jeu (pas de Prismillon Blizzard avant X et Y, pas de Pikachu
  // Cosplay hors Rubis Oméga / Saphir Alpha), et leur forme de base si le jeu l'a (pas de Caninos de Kanto dans Arceus).
  const scope = scopes[version.id];
  const bySpecies: Record<number, CapturableForm[]> = {};
  const bases: Record<number, BaseForm> = {};
  for (const entry of entries) {
    const forms = formsInGame(allForms[entry.species.id], scope);
    if (forms.length === 0) continue;
    bySpecies[entry.species.id] = forms;
    const base = allBases[entry.species.id];
    if (base && isFormInGame(base, scope)) bases[entry.species.id] = base;
  }

  // `key` : changer de Pokédex repart d'une sélection et de boîtes neuves (la page reste montée entre deux visites).
  return (
    <div className="space-y-5">
      <DexChips pokedexes={pokedexes} current={current} href={(dex) => `/jeu/${slug}/captures?dex=${dex}`} />
      <LivingDex
        key={current.slug}
        versionId={version.id}
        title={title}
        entries={entries}
        captured={captured}
        coverageNote={coverageNote}
        route={route}
        starters={starters}
        teams={teams}
        focus={focus}
        forms={{ bySpecies, bases, captured: capturedForms }}
      />
    </div>
  );
}

/** Living dex National : toutes les espèces, attrapées dès qu'elles le sont dans un jeu. Lecture seule. */
async function NationalDex({ slug }: { slug: string }) {
  const user = await requireUser(`/jeu/${slug}/captures`);
  const [pokedex, { speciesIds, caughtIn }, allForms, bases, capturedForms] = await Promise.all([
    getPokedexBySlug("national"),
    getNationalCaptures(user.id),
    getCapturableForms(),
    getBaseForms(),
    getNationalFormCaptures(user.id),
  ]);
  if (!pokedex) notFound();

  const entries: ChecklistEntry[] = pokedex.entries.map((entry) => ({ ...entry, locations: [] }));

  return (
    <LivingDex
      versionId={null}
      title="Pokédex National"
      entries={entries}
      captured={speciesIds}
      caughtIn={caughtIn}
      route={[]}
      forms={{ bySpecies: allForms, bases, captured: capturedForms }}
      coverageNote="Le National cumule tes jeux : une espèce compte dès qu'elle est attrapée dans l'un d'eux. Coche tes captures depuis le living dex de chaque jeu."
    />
  );
}
