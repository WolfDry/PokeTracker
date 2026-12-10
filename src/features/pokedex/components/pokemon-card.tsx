import Link from "next/link";
import { ArrowRightIcon } from "@/shared/ui/icons";
import { PokemonSprite } from "@/shared/ui/pokemon-sprite";
import { statsTotal } from "@/features/pokemon/components/stats-radar";
import { TypeBadge } from "@/shared/ui/type-badge";
import { dexNumber, textLink } from "@/shared/ui/ui";
import type { PokemonCard } from "@/features/pokedex/data/pokemon-card";
import type { BaseStats } from "@/features/pokedex/data/species";

const STATS: { key: keyof BaseStats; label: string }[] = [
  { key: "hp", label: "PV" },
  { key: "attack", label: "Attaque" },
  { key: "defense", label: "Défense" },
  { key: "specialAttack", label: "Atq. Spé." },
  { key: "specialDefense", label: "Déf. Spé." },
  { key: "speed", label: "Vitesse" },
];
/** Haut de l'échelle des barres : au-delà (Leuphorie, 255 PV), la barre est pleine. */
const STAT_SCALE = 200;

const FACTOR_LABELS: Record<number, { factor: string; label: string; tone: string }> = {
  4: { factor: "×4", label: "Très faible", tone: "text-danger" },
  2: { factor: "×2", label: "Faible", tone: "text-danger" },
  0.5: { factor: "×½", label: "Résiste", tone: "text-success" },
  0.25: { factor: "×¼", label: "Résiste bien", tone: "text-success" },
  0: { factor: "×0", label: "Immunisé", tone: "text-success" },
};

const formatMeasure = (value: number, unit: string) => `${value.toLocaleString("fr-FR")} ${unit}`;

/** Card de la recherche : identité, stats de base, faiblesses et résistances. À rendre dans un `.game-tint`. */
export function PokemonCardView({ card, onNavigate }: { card: PokemonCard; onNavigate?: () => void }) {
  const measures = [card.height !== null && formatMeasure(card.height, "m"), card.weight !== null && formatMeasure(card.weight, "kg")].filter(Boolean);
  return (
    <article aria-labelledby="pokemon-card-name" className="space-y-5">
      <header className="flex items-center gap-4">
        <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-[12px_12px_12px_22px] pokedex-screen sm:size-28">
          <PokemonSprite pokemonId={card.pokemonId} fallbackId={card.speciesId} alt="" size={96} className="size-20 object-contain sm:size-24" />
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className="flex flex-wrap items-center gap-x-2 t-caption font-bold">
            <span className="t-lcd font-normal text-game-text">N° {dexNumber(card.speciesId, 4)}</span>
            {card.flags.map((flag) => (
              <span key={flag}>{flag}</span>
            ))}
          </p>
          <h2 id="pokemon-card-name" className="font-display text-[26px] leading-8 font-bold tracking-[-0.015em] text-balance">
            {card.nameFr}
          </h2>
          {(card.genusFr || measures.length > 0) && (
            <p className="t-small text-ink-2">{[card.genusFr, ...measures].filter(Boolean).join(" · ")}</p>
          )}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {card.types.map((type) => (
              <TypeBadge key={type.slug} type={type} size="md" />
            ))}
          </div>
        </div>
      </header>

      {card.stats && (
        <section aria-labelledby="pokemon-card-stats" className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="pokemon-card-stats" className="t-caption">
              Stats de base
            </h3>
            <span className="t-small text-ink-2">
              Total <span className="font-bold text-ink">{statsTotal(card.stats)}</span>
            </span>
          </div>
          <dl className="space-y-1.5">
            {STATS.map(({ key, label }) => {
              const value = card.stats![key];
              return (
                <div key={key} className="grid grid-cols-[76px_32px_1fr] items-center gap-2">
                  <dt className="t-small text-ink-2">{label}</dt>
                  <dd className="text-right t-small font-bold tabular-nums">{value}</dd>
                  <dd aria-hidden className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <span className="block h-full rounded-full bg-game" style={{ width: `${Math.min(100, (value / STAT_SCALE) * 100)}%` }} />
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      )}

      <section aria-labelledby="pokemon-card-defense" className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 id="pokemon-card-defense" className="t-caption">
            Faiblesses et résistances
          </h3>
          <span className="t-small text-ink-3">{card.generation.nameFr}</span>
        </div>
        <dl className="space-y-2">
          {card.defense.map((group) => {
            const { factor, label, tone } = FACTOR_LABELS[group.factor];
            return (
              <div key={group.factor} className="grid grid-cols-[112px_1fr] items-start gap-2">
                <dt className="flex items-baseline gap-1.5 pt-0.5 t-small">
                  <span className={`w-6 font-extrabold ${tone}`}>{factor}</span>
                  <span className="text-ink-2">{label}</span>
                </dt>
                <dd className="flex flex-wrap gap-1">
                  {group.types.map((type) => (
                    <TypeBadge key={type.slug} type={type} />
                  ))}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      <footer className="border-t border-line pt-4">
        <Link href={`/pokemon/${card.speciesId}`} onClick={onNavigate} className={`${textLink} inline-flex items-center gap-1.5 t-small font-semibold`}>
          Voir la fiche complète
          <ArrowRightIcon size={14} />
        </Link>
      </footer>
    </article>
  );
}
