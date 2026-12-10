"use client";

import Link from "next/link";
import { useEffect, useId } from "react";
import { ChevronRightIcon, MinusIcon, PlusIcon, StarIcon } from "@/shared/ui/icons";
import { CompleteHuntForm } from "@/features/shiny/components/shiny-forms";
import { SpoilerSprite } from "@/features/shiny/components/spoiler-sprite";
import { card, cardLink, input, secondaryButton, spriteBox, textLink } from "@/shared/ui/ui";
import { useHuntCounter, type SaveStatus } from "@/features/shiny/hooks/use-hunt-counter";
import type { Hunt } from "@/features/shiny/data/shiny";
import { huntHref } from "@/features/shiny/lib/shiny";

const numberFr = new Intl.NumberFormat("fr-FR");

const STATUS_LABEL: Record<SaveStatus, string> = {
  saved: "Enregistré",
  pending: "Modifié…",
  saving: "Enregistrement…",
  error: "Non enregistré",
};

function StatusLine({ status, error, retry }: { status: SaveStatus; error: string | null; retry: () => void }) {
  return (
    <p role="status" className={`t-small ${status === "error" ? "text-danger" : "text-ink-3"}`}>
      {status === "error" ? (
        <>
          {error ?? STATUS_LABEL.error}{" "}
          <button type="button" onClick={retry} className={textLink}>
            Réessayer
          </button>
        </>
      ) : (
        STATUS_LABEL[status]
      )}
    </p>
  );
}

const kbd = "inline-block min-w-[22px] rounded-[6px] border border-b-2 border-line-strong bg-surface px-1.5 text-center text-xs leading-5 text-ink-2";

/**
 * Compteur principal d'une shasse : gros chiffre, −1 / +1, saisie directe, raccourcis clavier,
 * et le formulaire de clôture (« Shiny trouvé ! ») qui envoie le compte affiché.
 */
export function HuntCounter({ hunt }: { hunt: Hunt }) {
  const counter = useHuntCounter(hunt.id, hunt.count);
  const inputId = useId();
  const { add } = counter;

  // Clavier : + / Espace / ↑ / → = +1, − / ↓ / ← = −1, sauf dans un champ ou sur un bouton (qui gèrent Espace/Entrée eux-mêmes).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      if (event.key === " " && (tag === "BUTTON" || tag === "A" || tag === "SUMMARY")) return;
      if (["+", "=", " ", "ArrowUp", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        add(1);
      } else if (["-", "ArrowDown", "ArrowLeft"].includes(event.key)) {
        event.preventDefault();
        add(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [add]);

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-col items-center gap-6 px-5 pt-8 pb-6 sm:px-8`}>
        <div className="flex flex-col items-center gap-1">
          <output aria-live="off" className="t-counter block text-center">
            {numberFr.format(counter.count)}
          </output>
          <p className="t-small text-ink-2">rencontre{counter.count > 1 ? "s" : ""}</p>
        </div>

        {/* Le +1 est la cible principale : large, pleine encre ; le −1 reste rond et discret. */}
        <div className="flex w-full items-center gap-4">
          <button
            type="button"
            onClick={() => add(-1)}
            disabled={counter.count === 0}
            aria-label="Retirer une rencontre"
            className={`${secondaryButton} size-16 shrink-0 rounded-full px-0`}
          >
            <MinusIcon size={22} />
          </button>
          <button
            type="button"
            onClick={() => add(1)}
            aria-label="Ajouter une rencontre"
            className="inline-flex h-20 flex-1 items-center justify-center gap-2 rounded-xl bg-ink text-lg font-semibold text-on-ink transition-opacity hover:opacity-90 active:opacity-80 sm:h-[88px]"
          >
            <PlusIcon size={22} /> Ajouter
          </button>
        </div>

        <div className="flex w-full flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <label htmlFor={inputId} className="flex items-center gap-2 t-small text-ink-2">
            Saisir directement
            <input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={counter.count}
              onChange={(event) => counter.set(event.target.valueAsNumber || 0)}
              onFocus={(event) => event.target.select()}
              className={`${input} h-9 w-28 text-right`}
            />
          </label>
          <StatusLine status={counter.status} error={counter.error} retry={counter.retry} />
        </div>
        <p className="hidden text-center t-small text-ink-3 sm:block">
          Clavier : <kbd className={kbd}>+</kbd>, <kbd className={kbd}>Espace</kbd> ou <kbd className={kbd}>↑</kbd> pour +1 · <kbd className={kbd}>−</kbd> ou{" "}
          <kbd className={kbd}>↓</kbd> pour −1
        </p>
      </div>

      <details className={`${card} group overflow-hidden`}>
        <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
          <span className="grid size-8 place-items-center rounded-full border border-shiny/60 text-shiny">
            <StarIcon />
          </span>
          Shiny trouvé !
          <ChevronRightIcon className="ml-auto text-ink-3 transition-transform group-open:rotate-90" />
        </summary>
        <div className="border-t border-line px-5 py-5">
          <CompleteHuntForm huntId={hunt.id} count={counter.count} />
        </div>
      </details>
    </div>
  );
}

/** Carte compacte d'une shasse en cours (page Shiny) : +1 rapide et lien vers le compteur. */
export function HuntCard({ hunt }: { hunt: Hunt }) {
  const counter = useHuntCounter(hunt.id, hunt.count);
  return (
    <li className={`${cardLink} flex items-center gap-3 p-3`}>
      <Link href={huntHref(hunt.version.slug, hunt.id)} className={`${spriteBox} size-14`}>
        <SpoilerSprite pokemonId={hunt.species.pokemonId} alt="" size={56} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link href={huntHref(hunt.version.slug, hunt.id)} className="block truncate font-semibold hover:underline">
          {hunt.species.nameFr}
        </Link>
        <p className="truncate t-small text-ink-2">{hunt.method ?? "Méthode non précisée"}</p>
        <StatusLine status={counter.status} error={counter.error} retry={counter.retry} />
      </div>
      <output className="t-h1">{numberFr.format(counter.count)}</output>
      <button
        type="button"
        onClick={() => counter.add(1)}
        aria-label={`+1 pour ${hunt.species.nameFr}`}
        className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-on-ink transition-opacity hover:opacity-90"
      >
        <PlusIcon size={20} />
      </button>
    </li>
  );
}

/**
 * Shasse dans le résumé d'un jeu (dans un `.game-tint`) : le sprite dans un écran du Pokédex, sans nom
 * (il reste dans le lien), le compteur en afficheur et +1. L'état d'enregistrement n'apparaît qu'en cas d'échec.
 */
export function HuntSummaryRow({ hunt }: { hunt: Hunt }) {
  const counter = useHuntCounter(hunt.id, hunt.count);
  return (
    <li className="space-y-1">
      <div className="flex items-center gap-3.5">
        <Link
          href={huntHref(hunt.version.slug, hunt.id)}
          aria-label={`Shasse : ${hunt.species.nameFr}`}
          className="grid size-[84px] shrink-0 place-items-center rounded-[10px_10px_10px_22px] pokedex-screen"
        >
          <SpoilerSprite pokemonId={hunt.species.pokemonId} alt="" size={96} className="size-[76px] object-contain" />
        </Link>
        <output className="min-w-0 flex-1 truncate font-mono text-[26px] leading-8 font-bold tracking-[-0.04em]">{numberFr.format(counter.count)}</output>
        <button
          type="button"
          onClick={() => counter.add(1)}
          aria-label={`+1 pour ${hunt.species.nameFr}`}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-game font-mono text-sm font-bold text-on-game transition-opacity hover:opacity-90"
        >
          +1
        </button>
      </div>
      {counter.status === "error" && <StatusLine status={counter.status} error={counter.error} retry={counter.retry} />}
    </li>
  );
}
