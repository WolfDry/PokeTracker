import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { ChecklistEntry } from "@/features/living-dex/lib/shared";
import { ConfirmButton } from "@/shared/ui/confirm-button";
import { HuntCard } from "@/features/shiny/components/hunt-counter";
import { PlusIcon } from "@/shared/ui/icons";
import { LivingDex } from "@/features/living-dex/components/living-dex";
import { SectionHeader } from "@/shared/ui/page-header";
import { PageSkeleton } from "@/shared/ui/page-skeleton";
import { SpoilerSprite } from "@/features/shiny/components/spoiler-sprite";
import { card, dangerButton, ghostButton, notice, secondaryButton, smallButton, spriteBox, textLink } from "@/shared/ui/ui";
import { getGame } from "@/features/games/data/games";
import { getPokedexBySlug } from "@/features/pokedex/data/pokedex";
import { getGameHunts, getHunts, getNationalShinies, getShinyDex, type Hunt } from "@/features/shiny/data/shiny";
import { requireUser } from "@/server/session";
import { addShinyHref, huntHref, newHuntHref } from "@/features/shiny/lib/shiny";
import { deleteHuntAction, resumeHuntAction } from "@/features/shiny/actions";
import { DexChips, loadGameDex, loadGameRoute } from "../game-dex";

export async function generateMetadata({ params }: PageProps<"/jeu/[slug]/shiny">): Promise<Metadata> {
  const { slug } = await params;
  const game = await getGame(slug);
  return { title: game ? `Shiny dex — ${game.nameFr}` : "Jeu introuvable" };
}

export default async function Page({ params, searchParams }: PageProps<"/jeu/[slug]/shiny">) {
  const { slug } = await params;
  const game = await getGame(slug);
  if (!game) notFound();

  // Session et `?dex=` se lisent à la requête : derrière un <Suspense>.
  return (
    <Suspense fallback={<PageSkeleton />}>
      {game.kind === "national" ? <NationalShinyDex slug={slug} /> : <VersionShinyDex slug={slug} searchParams={searchParams} />}
    </Suspense>
  );
}

/** Shiny dex d'un jeu : ses shasses en cours, puis un Pokédex du jeu en chromatique, en mosaïque ou en boîtes. */
async function VersionShinyDex({ slug, searchParams }: { slug: string; searchParams: PageProps<"/jeu/[slug]/shiny">["searchParams"] }) {
  const user = await requireUser(`/jeu/${slug}/shiny`);
  const { version, pokedexes, current, title, entries, coverageNote } = await loadGameDex(slug, searchParams);
  const [hunts, paused, { speciesIds, meta }, route] = await Promise.all([
    getGameHunts(user.id, version.id),
    getGameHunts(user.id, version.id, "ABANDONED"),
    getShinyDex(user.id, version.id),
    loadGameRoute(slug),
  ]);

  return (
    <div className="space-y-10">
      <Hunts hunts={hunts} slug={slug} />
      <PausedHunts hunts={paused} />
      <section className="space-y-5">
        <DexChips pokedexes={pokedexes} current={current} href={(dex) => `/jeu/${slug}/shiny?dex=${dex}`} />
        {/* `key` : changer de Pokédex repart d'une sélection et de boîtes neuves. `route` ne sert qu'à l'ordre des lieux du panneau. */}
        <LivingDex
          key={current.slug}
          versionId={version.id}
          title={title}
          entries={entries}
          captured={speciesIds}
          coverageNote={coverageNote}
          route={route}
          shiny={{ gameSlug: slug, meta }}
        />
      </section>
    </div>
  );
}

/** Shiny dex National : toutes les shasses en cours, et les espèces obtenues dans au moins un jeu. Lecture seule. */
async function NationalShinyDex({ slug }: { slug: string }) {
  const user = await requireUser(`/jeu/${slug}/shiny`);
  const [pokedex, hunts, paused, { speciesIds, caughtIn }] = await Promise.all([
    getPokedexBySlug("national"),
    getHunts(user.id, "ACTIVE"),
    getHunts(user.id, "ABANDONED"),
    getNationalShinies(user.id),
  ]);
  if (!pokedex) notFound();

  const entries: ChecklistEntry[] = pokedex.entries.map((entry) => ({ ...entry, locations: [] }));

  return (
    <div className="space-y-10">
      <Hunts hunts={hunts} slug={slug} showGame />
      <PausedHunts hunts={paused} />
      <section className="space-y-5">
        <LivingDex
          versionId={null}
          title="Pokédex National"
          entries={entries}
          captured={speciesIds}
          caughtIn={caughtIn}
          route={[]}
          shiny={{ gameSlug: slug, meta: {} }}
          coverageNote="Le National cumule tes jeux : une espèce compte dès qu'elle est obtenue en shiny dans l'un d'eux. Coche tes shinies depuis le shiny dex de chaque jeu."
        />
      </section>
    </div>
  );
}

/** Shasses en cours, avec leur compteur ; au National, regroupées par jeu. Raccourcis vers une nouvelle shasse ou un shiny obtenu sans shasse. */
function Hunts({ hunts, slug, showGame = false }: { hunts: Hunt[]; slug: string; showGame?: boolean }) {
  const newHunt = newHuntHref(slug);
  const groups = showGame ? groupByGame(hunts) : [{ version: null, hunts }];
  return (
    <section className="space-y-4">
      <SectionHeader
        title="Shasses en cours"
        aside={
          <div className="flex flex-wrap gap-2">
            <Link href={addShinyHref(slug)} className={`${ghostButton} ${smallButton}`}>
              Ajouter un shiny
            </Link>
            <Link href={newHunt} className={`${secondaryButton} ${smallButton}`}>
              <PlusIcon size={16} /> Nouvelle shasse
            </Link>
          </div>
        }
      />
      {hunts.length === 0 ? (
        <p className={notice}>
          Aucune shasse en cours.{" "}
          <Link href={newHunt} className={textLink}>
            Lance une shasse
          </Link>{" "}
          ou choisis « Shasser » sur un Pokémon manquant ci-dessous.
        </p>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <div key={group.version?.id ?? "jeu"} className="space-y-2">
              {group.version && <h3 className="t-caption">{group.version.nameFr}</h3>}
              <ul className="grid gap-3 md:grid-cols-2">
                {group.hunts.map((hunt) => (
                  <HuntCard key={hunt.id} hunt={hunt} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Shasses en pause : liste compacte, à reprendre ou supprimer. Rien tant qu'il n'y en a pas. */
function PausedHunts({ hunts }: { hunts: Hunt[] }) {
  if (hunts.length === 0) return null;
  return (
    <section className="space-y-4">
      <SectionHeader title="Shasses en pause" aside={`${hunts.length}`} />
      <ul className={`${card} divide-y divide-line`}>
        {hunts.map((hunt) => (
          <li key={hunt.id} className="flex flex-wrap items-center gap-3 px-4 py-3 t-small">
            <span className={`${spriteBox} size-10 rounded-sm`}>
              <SpoilerSprite pokemonId={hunt.species.pokemonId} alt="" size={40} />
            </span>
            <Link href={huntHref(hunt.version.slug, hunt.id)} className="font-semibold text-ink hover:underline">
              {hunt.species.nameFr}
            </Link>
            <span className="text-ink-2">
              {hunt.version.nameFr} · {numberFr.format(hunt.count)} rencontres
              {hunt.method && ` · ${hunt.method}`}
            </span>
            <div className="ml-auto flex gap-2">
              <form action={resumeHuntAction.bind(null, hunt.id)}>
                <button type="submit" className={`${secondaryButton} ${smallButton}`}>
                  Reprendre
                </button>
              </form>
              <form action={deleteHuntAction.bind(null, hunt.id)}>
                <ConfirmButton message={`Supprimer la shasse de ${hunt.species.nameFr} dans ${hunt.version.nameFr} ?`} className={`${dangerButton} ${smallButton} border-0`}>
                  Supprimer
                </ConfirmButton>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const numberFr = new Intl.NumberFormat("fr-FR");

/** Par jeu, le jeu de la shasse la plus récente en premier. */
function groupByGame(hunts: Hunt[]) {
  const byGame = new Map<number, { version: Hunt["version"]; hunts: Hunt[] }>();
  for (const hunt of hunts) {
    const group = byGame.get(hunt.version.id) ?? { version: hunt.version, hunts: [] };
    group.hunts.push(hunt);
    byGame.set(hunt.version.id, group);
  }
  return [...byGame.values()];
}
