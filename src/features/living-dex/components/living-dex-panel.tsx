"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "@/shared/ui/icons";
import { BOX_SIZE, type ChecklistEntry, formatLevel, formatRates, roundButton, type Wording } from "@/features/living-dex/lib/shared";
import { DexSprite } from "@/features/living-dex/components/living-dex-sprite";
import { PokemonSprite } from "@/shared/ui/pokemon-sprite";
import { TypeBadge } from "@/shared/ui/type-badge";
import { dexNumber, gameButton, pillButton, textLink } from "@/shared/ui/ui";
import type { ShinyDexMeta } from "@/features/shiny/data/shiny";
import type { BaseForm, CapturableForm } from "@/features/pokedex/lib/forms";
import { huntHref, newHuntHref } from "@/features/shiny/lib/shiny";

const MAX_LOCATIONS = 3;

const numberFr = new Intl.NumberFormat("fr-FR");

type Props = {
  entry: ChecklistEntry;
  /** Place dans le Pokédex (0 = premier) : « Boîte 2 · case 7 ». */
  index: number;
  caught: boolean;
  /** National : pas de coche, les jeux où l'espèce est attrapée à la place des lieux. */
  readOnly: boolean;
  caughtIn?: string[];
  coverageNote: string | null;
  /** Lieux du jeu encore en téléchargement. */
  locationsPending?: boolean;
  /** Rang de chaque lieu dans la progression du jeu : les lieux s'affichent dans l'ordre où on les atteint. */
  ranks: Map<number, number>;
  wording: Wording;
  /** Shiny dex : sprite chromatique (mode spoiler), nombre de shinies obtenus, shasse en cours ou à lancer. */
  shiny?: { gameSlug: string; meta: ShinyDexMeta | undefined };
  /** Living dex : formes de l'espèce à attraper dans ce jeu, et les formes cochées. */
  forms?: CapturableForm[];
  /** Forme par défaut, en tête de la grille des formes : cochée avec l'espèce. Absente si le jeu ne l'a pas. */
  baseForm?: BaseForm | null;
  capturedForms?: ReadonlySet<string>;
  onToggleForm?: (form: string) => void;
  onToggle: () => void;
  onStep: (delta: number) => void;
  /** Living dex : un lieu du panneau mène à son arrêt dans l'itinéraire ; sans, les lieux ne sont pas cliquables (shiny dex). */
  onGoToLocation?: (locationId: number) => void;
  /** Mobile : tiroir ouvert au choix d'un Pokémon. Dès `lg`, le panneau est toujours là, collé à droite. */
  open: boolean;
  onClose: () => void;
};

/** Pokémon sélectionné dans la mosaïque ou les boîtes : son écran, de quoi le cocher et où le trouver. */
export function LivingDexPanel({
  entry,
  index,
  caught,
  readOnly,
  caughtIn,
  coverageNote,
  locationsPending = false,
  ranks,
  wording,
  shiny,
  forms = [],
  baseForm = null,
  capturedForms,
  onToggleForm,
  onToggle,
  onStep,
  onGoToLocation,
  open,
  onClose,
}: Props) {
  const { species } = entry;
  const rank = (id: number) => ranks.get(id) ?? ranks.size;
  const locations = [...entry.locations].sort((a, b) => rank(a.id) - rank(b.id));
  // « + N autres lieux » déplie la liste sur place, pour ce Pokémon seulement.
  const [expandedFor, setExpandedFor] = useState<number | null>(null);
  const expanded = expandedFor === species.id;
  const extra = locations.length - MAX_LOCATIONS;
  const count = shiny?.meta?.count ?? 0;
  const hunt = shiny?.meta?.hunt ?? null;

  // Tiroir mobile : Échap le referme.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      {open && <div aria-hidden className="fixed inset-0 z-30 bg-scrim lg:hidden" onClick={onClose} />}
      <aside
        aria-label="Pokémon sélectionné"
        className={`flex-col gap-3.5 rounded-3xl border border-line bg-surface p-5 lg:sticky lg:top-24 lg:flex lg:max-h-[calc(100dvh-7rem)] lg:min-w-0 lg:flex-[1_1_320px] lg:overflow-y-auto ${open
          ? "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:mx-auto max-lg:flex max-lg:max-h-[85dvh] max-lg:max-w-xl max-lg:overflow-y-auto max-lg:rounded-b-none max-lg:pb-[max(env(safe-area-inset-bottom),20px)]"
          : "hidden"
          }`}
      >
        <div className="relative grid h-[200px] shrink-0 place-items-center rounded-[16px_16px_16px_40px] pokedex-screen">
          <span className="absolute top-2.5 left-3.5 font-mono text-sm font-bold text-game-text">N° {dexNumber(entry.number)}</span>
          <span
            className={`absolute top-2.5 right-3 inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold ${caught ? "bg-game text-on-game" : "border border-line-strong bg-surface text-ink-2"
              }`}
          >
            {caught ? `${wording.caught}${count > 1 ? ` ×${count}` : ""}` : "Manquant"}
          </span>
          <DexSprite key={species.pokemonId} entry={entry} caught={caught} shiny={Boolean(shiny)} alt={species.nameFr} size={160} className="size-[156px] object-contain" />
        </div>

        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 font-display text-[28px] leading-8 font-bold tracking-[-0.015em]">
            <Link href={`/pokemon/${species.id}`} className="hover:underline">
              {species.nameFr}
            </Link>
          </h2>
          <div className="flex gap-1.5">
            <button type="button" aria-label="Pokémon précédent" onClick={() => onStep(-1)} className={roundButton}>
              <ChevronLeftIcon size={20} />
            </button>
            <button type="button" aria-label="Pokémon suivant" onClick={() => onStep(1)} className={roundButton}>
              <ChevronRightIcon size={20} />
            </button>
            <button type="button" aria-label="Fermer" onClick={onClose} className={`${roundButton} lg:hidden`}>
              <CloseIcon size={20} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {species.types.map((type) => (
            <TypeBadge key={type.slug} type={type} size="md" />
          ))}
          <span className="ml-auto text-xs text-ink-3">
            Boîte {Math.floor(index / BOX_SIZE) + 1} · case {(index % BOX_SIZE) + 1}
          </span>
        </div>

        {!readOnly && (
          <div className="flex flex-col gap-2">
            <button type="button" onClick={onToggle} className={`${caught ? pillButton : gameButton} w-full`}>
              {caught ? wording.unmarkButton : wording.markButton}
            </button>
            {/* Shiny manquant : sa shasse en cours, ou de quoi en lancer une, jeu et forme préremplis. */}
            {shiny && !caught && (
              <Link
                href={hunt ? huntHref(shiny.gameSlug, hunt.id) : newHuntHref(shiny.gameSlug, { speciesId: species.id, pokemonId: species.pokemonId })}
                className={`${pillButton} w-full`}
              >
                {hunt ? `Shasse en cours · ${numberFr.format(hunt.count)}` : "Shasser"}
              </Link>
            )}
          </div>
        )}

        {forms.length > 0 && (
          <FormsGrid
            speciesName={species.nameFr}
            base={baseForm && { form: baseForm, caught, onToggle }}
            forms={forms}
            captured={capturedForms ?? new Set()}
            readOnly={readOnly}
            onToggle={onToggleForm}
          />
        )}

        {/* Dès `lg`, le panneau tient dans l'écran : seule la liste des lieux défile (le reste garde sa taille). */}
        <div className="flex flex-col border-t border-line pt-3.5 lg:min-h-40">
          <p className="mb-1.5 t-caption font-bold">{readOnly ? wording.caughtIn : "Où le trouver"}</p>
          {readOnly ? (
            <p className="t-small text-ink-2">{caught ? (caughtIn?.join(", ") ?? "—") : wording.notYet}</p>
          ) : locationsPending ? (
            <p className="t-small text-ink-2">Chargement des lieux…</p>
          ) : locations.length === 0 ? (
            <p className="t-small text-ink-2">
              {coverageNote
                ? "Lieux inconnus pour ce jeu."
                : species.evolvesFromNameFr
                  ? `Pas de rencontre sauvage : évolution de ${species.evolvesFromNameFr}.`
                  : "Pas de rencontre sauvage : œuf, cadeau, échange ou événement."}
            </p>
          ) : (
            <>
              <ul className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
                {(expanded ? locations : locations.slice(0, MAX_LOCATIONS)).map((location) => (
                  <li key={location.id}>
                    <LocationRow
                      onClick={onGoToLocation && (() => onGoToLocation(location.id))}
                      label={`Voir ${location.nameFr} dans l'itinéraire`}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm leading-5 font-semibold group-hover:underline">{location.nameFr}</span>
                        {/* Un lieu en une zone : ses taux sur une ligne ; sinon une ligne par sous-zone, avec ses niveaux. */}
                        {location.areas.length === 1 ? (
                          <span className="text-xs text-ink-2">{formatRates(location.areas[0].rates)}</span>
                        ) : (
                          location.areas.map((area) => (
                            <span key={area.id} className="flex items-baseline gap-3 text-xs text-ink-2">
                              <span className="min-w-0 flex-1">
                                <span className="font-semibold text-ink">{area.label ?? "Zone principale"}</span> · {formatRates(area.rates)}
                              </span>
                              <span className="font-mono whitespace-nowrap">{formatLevel(area.minLevel, area.maxLevel)}</span>
                            </span>
                          ))
                        )}
                      </span>
                      {location.areas.length === 1 && (
                        <span className="self-start pt-0.5 font-mono text-xs whitespace-nowrap text-ink-2">
                          {formatLevel(location.minLevel, location.maxLevel)}
                        </span>
                      )}
                    </LocationRow>
                  </li>
                ))}
              </ul>
              {extra > 0 && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpandedFor(expanded ? null : species.id)}
                  className={`${textLink} mt-1 inline-block t-small text-ink-2`}
                >
                  {expanded ? "Moins de lieux" : `+ ${extra} autre${extra > 1 ? "s" : ""} lieu${extra > 1 ? "x" : ""}`}
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}

/** « Prismillon Blizzard » → « Blizzard », « Rattata d'Alola » → « d'Alola » : le nom de l'espèce est déjà au-dessus. */
function shortName(name: string, speciesName: string) {
  return name.startsWith(`${speciesName} `) ? name.slice(speciesName.length + 1) : name;
}

/**
 * Formes de l'espèce, une case chacune : cochée en couleurs, manquante estompée. Au National, en lecture seule.
 * La forme de base vient en tête : c'est l'espèce elle-même, cochée avec le bouton du panneau.
 */
function FormsGrid({
  speciesName,
  base,
  forms,
  captured,
  readOnly,
  onToggle,
}: {
  speciesName: string;
  base: { form: BaseForm; caught: boolean; onToggle: () => void } | null;
  forms: CapturableForm[];
  captured: ReadonlySet<string>;
  readOnly: boolean;
  onToggle?: (form: string) => void;
}) {
  const tiles = [
    ...(base
      ? [{ key: "base", pokemonId: base.form.pokemonId, spriteForm: null, nameFr: base.form.nameFr, caught: base.caught, toggle: base.onToggle }]
      : []),
    ...forms.map((form) => ({ ...form, caught: captured.has(form.key), toggle: () => onToggle?.(form.key) })),
  ];
  const count = tiles.filter((tile) => tile.caught).length;
  return (
    <div className="border-t border-line pt-3.5">
      <p className="mb-2 flex items-baseline justify-between t-caption font-bold">
        Formes
        <span className="font-mono font-medium text-ink-2">
          {count} / {tiles.length}
        </span>
      </p>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5">
        {tiles.map((form) => {
          const caught = form.caught;
          const content = (
            <>
              {caught && (
                <span aria-hidden className="absolute top-1 right-1 grid size-3.5 place-items-center rounded-full bg-game text-on-game">
                  <CheckIcon size={9} strokeWidth={3} />
                </span>
              )}
              <PokemonSprite
                pokemonId={form.pokemonId}
                form={form.spriteForm}
                alt=""
                size={48}
                className={`size-11 object-contain transition ${caught ? "" : "opacity-30 grayscale"}`}
              />
              <span className="w-full truncate text-center text-[10px] leading-3 text-ink-2">{shortName(form.nameFr, speciesName)}</span>
            </>
          );
          const classes = "relative flex w-full flex-col items-center gap-0.5 rounded-xl border border-line bg-surface px-1 pt-1 pb-1.5";
          return (
            <li key={form.key}>
              {readOnly ? (
                <div className={classes} title={form.nameFr}>
                  <span className="sr-only">
                    {form.nameFr} : {caught ? "attrapé" : "manquant"}
                  </span>
                  {content}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={form.toggle}
                  aria-pressed={caught}
                  aria-label={`${caught ? "Retirer" : "Marquer"} ${form.nameFr} ${caught ? "des captures" : "comme attrapé"}`}
                  title={form.nameFr}
                  className={`${classes} transition-colors hover:border-line-strong`}
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Ligne d'un lieu : un bouton vers son arrêt dans l'itinéraire, ou un simple bloc s'il n'y a pas d'itinéraire. */
function LocationRow({ onClick, label, children }: { onClick?: () => void; label: string; children: ReactNode }) {
  const className = "flex w-full items-center gap-3 py-1.5 text-left";
  if (!onClick) return <div className={className}>{children}</div>;
  return (
    <button type="button" onClick={onClick} title={label} className={`group ${className}`}>
      {children}
    </button>
  );
}
