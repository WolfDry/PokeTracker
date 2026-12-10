import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon, ArrowRightIcon, StarIcon } from "@/shared/ui/icons";
import { SectionHeader } from "@/shared/ui/page-header";
import { SpeciesCaptureChips } from "@/features/pokemon/components/species-capture-chips";
import { SpeciesCaptureTable } from "@/features/pokemon/components/species-capture-table";
import { SpeciesFamily } from "@/features/pokemon/components/species-family";
import { StatusBadge } from "@/shared/ui/status-badge";
import { ConfirmButton } from "@/shared/ui/confirm-button";
import { card, dangerButton, dexNumber, ghostButton, secondaryButton, smallButton, textLink } from "@/shared/ui/ui";
import { getSpeciesCaptures, getSpeciesFormCaptures } from "@/features/living-dex/data/captures";
import { getCapturableForms, getVersionFormScopes } from "@/features/pokedex/data/forms";
import { isDlcVersion, livingDexHref } from "@/features/games/data/filters";
import { isFormInGame } from "@/features/pokedex/lib/forms";
import { getShinies, getSpeciesHunts } from "@/features/shiny/data/shiny";
import { AddShinyLink, NewHuntLink } from "@/features/shiny/components/new-hunt-link";
import { huntHref } from "@/features/shiny/lib/shiny";
import { deleteShinyAction } from "@/features/shiny/actions";
import { getEvolutionFamily, getSpeciesById, getSpeciesEncounters } from "@/features/pokedex/data/species";
import { getCurrentUser } from "@/server/session";

function parseId(raw: string) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function generateMetadata({ params }: PageProps<"/pokemon/[id]">): Promise<Metadata> {
  const { id } = await params;
  const speciesId = parseId(id);
  const species = speciesId ? await getSpeciesById(speciesId) : null;
  return { title: species ? `${species.nameFr} · N° ${dexNumber(species.id, 4)}` : "Pokémon introuvable" };
}

function formatLevel(min: number, max: number) {
  return min === max ? `Niv. ${min}` : `Niv. ${min}-${max}`;
}

type MyCapturesProps = {
  speciesId: number;
  speciesName: string;
  base: { pokemonId: number; nameFr: string | null };
  versions: { id: number; slug: string; nameFr: string }[];
};

async function MyCaptures({ speciesId, speciesName, base, versions }: MyCapturesProps) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <p className="t-small text-ink-2">
        <Link href={`/connexion?next=${encodeURIComponent(`/pokemon/${speciesId}`)}`} className={textLink}>
          Connecte-toi
        </Link>{" "}
        pour noter dans quels jeux tu l&apos;as attrapé.
      </p>
    );
  }
  // Un jeu peut apparaître via plusieurs Pokédex (Épée : Galar + Isolarmure + Couronneige) : on dédoublonne,
  // et les extensions sont suivies avec leur jeu de base.
  const unique = [...new Map(versions.filter((v) => !isDlcVersion(v.slug)).map((v) => [v.id, v])).values()];
  if (unique.length === 0) return <p className="t-small text-ink-2">Ce Pokémon n&apos;est dans aucun Pokédex régional.</p>;
  const [captures, allForms, scopes, formCaptures] = await Promise.all([
    getSpeciesCaptures(user.id, speciesId),
    getCapturableForms(),
    getVersionFormScopes(),
    getSpeciesFormCaptures(user.id, speciesId),
  ]);
  // Formes présentes dans au moins un de ces jeux : une ligne par forme, une colonne par jeu.
  const forms = (allForms[speciesId] ?? []).filter((form) => unique.some((v) => isFormInGame(form, scopes[v.id])));
  if (forms.length === 0) return <SpeciesCaptureChips speciesId={speciesId} versions={unique} captured={captures.map((c) => c.id)} />;
  return (
    <SpeciesCaptureTable
      speciesId={speciesId}
      speciesName={speciesName}
      base={base}
      versions={unique}
      forms={forms}
      scopes={scopes}
      captured={captures.map((c) => c.id)}
      capturedForms={formCaptures}
    />
  );
}

const numberFr = new Intl.NumberFormat("fr-FR");
const dateFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

/** Shasses en cours et shinies obtenus pour cette espèce, avec les raccourcis vers les formulaires. */
async function MyShinies({ speciesId }: { speciesId: number }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const [hunts, shinies] = await Promise.all([getSpeciesHunts(user.id, speciesId), getShinies(user.id, speciesId)]);
  return (
    <section className="space-y-4">
      <SectionHeader title="Shiny" />
      {(hunts.length > 0 || shinies.length > 0) && (
        <ul className={`${card} divide-y divide-line`}>
          {hunts.map((hunt) => (
            <li key={hunt.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 t-small">
              <span>
                Shasse en cours dans {hunt.version.nameFr} : <b className="font-bold text-ink">{numberFr.format(hunt.count)}</b> rencontres
                {hunt.method && <span className="text-ink-2"> · {hunt.method}</span>}
              </span>
              <Link href={huntHref(hunt.version.slug, hunt.id)} className={`${secondaryButton} ${smallButton} ml-auto`}>
                Ouvrir le compteur
              </Link>
            </li>
          ))}
          {shinies.map((shiny) => (
            <li key={shiny.id} className="flex flex-wrap items-center gap-3 px-4 py-3 t-small">
              <StatusBadge tone="shiny">
                <StarIcon size={12} /> Shiny
              </StatusBadge>
              <span>
                Attrapé dans {shiny.version.nameFr} le {dateFr.format(shiny.caughtAt)}
                {shiny.encounters !== null && ` après ${numberFr.format(shiny.encounters)} rencontres`}
                {shiny.nickname && <span className="text-ink-2"> — « {shiny.nickname} »</span>}
              </span>
              {/* Supprimer un shiny précis ; décocher l'espèce dans le shiny dex retire tous ceux du jeu. */}
              <form action={deleteShinyAction.bind(null, shiny.id)} className="ml-auto">
                <ConfirmButton
                  message={`Supprimer ce shiny (${shiny.version.nameFr})${shiny.huntId ? " et la shasse dont il est issu" : ""} ?`}
                  className={`${dangerButton} ${smallButton} border-0 px-2`}
                >
                  Supprimer
                </ConfirmButton>
              </form>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <NewHuntLink speciesId={speciesId} className={`${secondaryButton} ${smallButton}`}>
          Lancer une shasse shiny
        </NewHuntLink>
        <AddShinyLink speciesId={speciesId} className={`${ghostButton} ${smallButton}`}>
          Ajouter un shiny
        </AddShinyLink>
      </div>
    </section>
  );
}

export default async function SpeciesPage({ params }: PageProps<"/pokemon/[id]">) {
  const { id } = await params;
  const speciesId = parseId(id);
  if (!speciesId) notFound();

  const [species, family, encounters] = await Promise.all([getSpeciesById(speciesId), getEvolutionFamily(speciesId), getSpeciesEncounters(speciesId)]);
  if (!species || !family) notFound();

  // Jeux où l'espèce se rencontre sans figurer dans leur Pokédex régional (Celebi dans Rubis via le disque bonus
  // de Colosseum…) : elle y est au Pokédex national. On les liste sous cette entrée pour rester cohérent avec
  // « Où le trouver », et on les rend cochables dans « Mes captures ».
  const dexVersionIds = new Set(species.pokedexes.flatMap((p) => p.versions.map((v) => v.id)));
  const nationalOnlyVersions = encounters.map((e) => e.version).filter((v) => !dexVersionIds.has(v.id) && !isDlcVersion(v.slug));
  const pokedexRows = [
    ...species.pokedexes,
    ...(nationalOnlyVersions.length > 0 ? [{ id: 0, slug: "national", nameFr: "National", number: species.id, versions: nationalOnlyVersions }] : []),
  ];

  return (
    <div className="space-y-10">
      <nav className="flex justify-between gap-3" aria-label="Pokémon voisins">
        {species.id > 1 ? (
          <Link href={`/pokemon/${species.id - 1}`} className={`${ghostButton} ${smallButton} -ml-3`}>
            <ArrowLeftIcon /> {dexNumber(species.id - 1, 4)}
          </Link>
        ) : (
          <span />
        )}
        <Link href={`/pokemon/${species.id + 1}`} className={`${ghostButton} ${smallButton} -mr-3`}>
          {dexNumber(species.id + 1, 4)} <ArrowRightIcon />
        </Link>
      </nav>

      {/* En-tête et arbre d'évolution : le stade ou la forme cliqué remplit l'en-tête. */}
      <SpeciesFamily root={family} speciesId={species.id} />

      <section className="space-y-4">
        <SectionHeader title="Mes captures" />
        {/* Dépend de la session : streamé, le reste de la fiche reste en cache. */}
        <Suspense fallback={<div aria-busy className="h-8 w-64 animate-pulse rounded-full bg-surface-2" />}>
          <MyCaptures
            speciesId={species.id}
            speciesName={species.nameFr}
            base={{ pokemonId: species.defaultPokemon.id, nameFr: species.defaultPokemon.formNameFr }}
            versions={pokedexRows.flatMap((p) => p.versions)}
          />
        </Suspense>
      </section>

      {/* Shasses shiny et shinies de l'espèce : rien à afficher sans compte. */}
      <Suspense fallback={null}>
        <MyShinies speciesId={species.id} />
      </Suspense>

      <section className="space-y-4">
        <SectionHeader title="Dans les Pokédex" />
        {pokedexRows.length === 0 ? (
          <p className="t-small text-ink-2">Présent uniquement dans le Pokédex national.</p>
        ) : (
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full text-sm">
              <thead className="text-left text-xs font-semibold tracking-[0.06em] text-ink-3 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Pokédex</th>
                  <th className="px-4 py-2.5">N°</th>
                  <th className="px-4 py-2.5">Jeux</th>
                </tr>
              </thead>
              <tbody>
                {pokedexRows.map((pokedex) => (
                  <tr key={pokedex.id} className="border-t border-line">
                    <td className="px-4 py-2.5 font-medium">{pokedex.nameFr}</td>
                    <td className="px-4 py-2.5 text-ink-2">{dexNumber(pokedex.number, pokedex.slug === "national" ? 4 : 3)}</td>
                    <td className="px-4 py-2.5">
                      {pokedex.versions.map((version, index) => (
                        <span key={version.id}>
                          {index > 0 && ", "}
                          <Link href={livingDexHref(version.slug)} className={textLink}>
                            {version.nameFr}
                          </Link>
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <SectionHeader title="Où le trouver" />
        {encounters.length === 0 ? (
          <p className="t-small text-ink-2">
            Aucune rencontre sauvage connue (Pokémon obtenu par évolution, échange ou événement, ou données absentes de PokeAPI).
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {encounters.map((entry) => (
              <div key={entry.version.id} className={`${card} space-y-2 p-4`}>
                <h3 className="font-semibold">
                  <Link href={livingDexHref(entry.version.slug)} className="hover:underline">
                    {entry.version.nameFr}
                  </Link>
                </h3>
                <ul className="space-y-1 t-small">
                  {entry.locations.map((location) => (
                    <li key={location.id} className="flex flex-wrap items-baseline gap-x-2">
                      <Link href={`${livingDexHref(entry.version.slug)}?pokemon=${speciesId}&lieu=${location.id}`} className={textLink}>
                        {location.nameFr}
                      </Link>
                      <span className="text-ink-2">
                        {location.methods.join(", ")} · {formatLevel(location.minLevel, location.maxLevel)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
