import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/features/auth/components/auth-page";
import { AddShinyForm } from "@/features/shiny/components/shiny-forms";
import { card } from "@/shared/ui/ui";
import { getGame } from "@/features/games/data/games";
import { loadShinyFormProps } from "@/features/shiny/data/shiny-form";
import { requireUser } from "@/server/session";
import { BackToShinyDex } from "../back-link";

export async function generateMetadata({ params }: PageProps<"/jeu/[slug]/shiny/ajouter">): Promise<Metadata> {
  const { slug } = await params;
  const game = await getGame(slug);
  return { title: game ? `Ajouter un shiny — ${game.nameFr}` : "Jeu introuvable" };
}

/** Shiny obtenu sans shasse comptée : dans un jeu, le jeu est fixé ; au National, on le choisit. `?espece=` présélectionne le Pokémon. */
export default async function Page({ params, searchParams }: PageProps<"/jeu/[slug]/shiny/ajouter">) {
  const { slug } = await params;
  const game = await getGame(slug);
  if (!game) notFound();
  const fixedVersionId = game.kind === "version" ? game.id : undefined;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <BackToShinyDex slug={slug} />
      <header className="space-y-2">
        <h2 className="t-h1">Ajouter un shiny</h2>
        <p className="text-ink-2">Un shiny obtenu sans shasse comptée : full odds, œuf, échange, événement…</p>
      </header>
      <div className={`${card} p-6 sm:p-8`}>
        <Suspense fallback={<AuthFormSkeleton fields={fixedVersionId ? 5 : 6} />}>
          <Form slug={slug} fixedVersionId={fixedVersionId} searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Form({ slug, fixedVersionId, searchParams }: { slug: string; fixedVersionId?: number; searchParams: PageProps<"/jeu/[slug]/shiny/ajouter">["searchParams"] }) {
  await requireUser(`/jeu/${slug}/shiny/ajouter`);
  const { games, initial } = await loadShinyFormProps(searchParams, fixedVersionId ? slug : undefined);
  // La page déjà visitée reste montée : la `key` repart de l'espèce passée dans l'URL.
  return <AddShinyForm key={`${initial.species?.pokemonId ?? ""}`} games={games} initial={initial} fixedVersionId={fixedVersionId} />;
}
