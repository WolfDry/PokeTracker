import Link from "next/link";
import { ConfirmButton } from "@/shared/ui/confirm-button";
import { HuntCounter } from "@/features/shiny/components/hunt-counter";
import { StarIcon } from "@/shared/ui/icons";
import { PokemonSprite } from "@/shared/ui/pokemon-sprite";
import { SpoilerSprite } from "@/features/shiny/components/spoiler-sprite";
import { card, dangerButton, secondaryButton, smallButton, spriteBox } from "@/shared/ui/ui";
import type { Hunt } from "@/features/shiny/data/shiny";
import { deleteHuntAction, pauseHuntAction, resumeHuntAction } from "@/features/shiny/actions";

const numberFr = new Intl.NumberFormat("fr-FR");
const dateFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

/** Une shasse : compteur si elle est en cours, reprise si elle est en pause, bilan si elle est terminée ; pause et suppression. */
export function HuntDetail({ hunt }: { hunt: Hunt }) {
  const encounters = `${numberFr.format(hunt.count)} rencontre${hunt.count > 1 ? "s" : ""}`;

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="flex items-center gap-5">
        <span className={`${spriteBox} size-[88px] rounded-lg`}>
          {/* Tant que la shasse n'est pas terminée, le shiny reste soumis au mode spoiler. */}
          {hunt.status === "COMPLETED" ? (
            <PokemonSprite pokemonId={hunt.species.pokemonId} alt={`${hunt.species.nameFr} chromatique`} size={88} shiny />
          ) : (
            <SpoilerSprite pokemonId={hunt.species.pokemonId} alt={hunt.species.nameFr} size={88} />
          )}
        </span>
        <div className="min-w-0 space-y-1">
          <p className="t-caption">{hunt.version.nameFr}</p>
          <h2 className="t-h1">
            <Link href={`/pokemon/${hunt.species.id}`} className="hover:underline">
              {hunt.species.nameFr}
            </Link>
          </h2>
          <p className="t-small text-ink-2">
            {hunt.method ?? "Méthode non précisée"} · commencée le {dateFr.format(hunt.startedAt)}
          </p>
        </div>
      </header>

      {hunt.status === "ACTIVE" && <HuntCounter hunt={hunt} />}

      {hunt.status === "ABANDONED" && (
        <div className={`${card} flex flex-wrap items-center justify-between gap-4 p-6`}>
          <p>
            Shasse en pause à <b className="font-bold">{encounters}</b>.
          </p>
          <form action={resumeHuntAction.bind(null, hunt.id)}>
            <button type="submit" className={secondaryButton}>
              Reprendre la shasse
            </button>
          </form>
        </div>
      )}

      {hunt.status === "COMPLETED" && (
        <div className={`${card} flex flex-wrap items-center gap-4 p-6`}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-shiny/60 text-shiny">
            <StarIcon />
          </span>
          <p className="min-w-0 flex-1">
            Shiny trouvé{hunt.completedAt && ` le ${dateFr.format(hunt.completedAt)}`} après <b className="font-bold">{encounters}</b>
            {hunt.capture?.nickname && (
              <>
                {" "}
                — surnommé <span className="font-semibold">« {hunt.capture.nickname} »</span>
              </>
            )}
            .
          </p>
          <Link href={`/jeu/${hunt.version.slug}/shiny`} className={secondaryButton}>
            Voir le shiny dex
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {hunt.status === "ACTIVE" && (
          <form action={pauseHuntAction.bind(null, hunt.id)}>
            <button type="submit" className={`${secondaryButton} ${smallButton}`}>
              Mettre en pause
            </button>
          </form>
        )}
        <form action={deleteHuntAction.bind(null, hunt.id)} className="ml-auto">
          <ConfirmButton
            message={
              hunt.status === "COMPLETED"
                ? `Supprimer cette shasse et le shiny ${hunt.species.nameFr} qui en est issu ?`
                : `Supprimer la shasse de ${hunt.species.nameFr} dans ${hunt.version.nameFr} (${encounters}) ?`
            }
            className={`${dangerButton} ${smallButton}`}
          >
            Supprimer la shasse
          </ConfirmButton>
        </form>
      </div>
    </div>
  );
}
