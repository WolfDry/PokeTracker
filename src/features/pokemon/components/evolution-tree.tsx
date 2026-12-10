"use client";

import Link from "next/link";
import { PokemonSprite } from "@/shared/ui/pokemon-sprite";
import { TypeBadge } from "@/shared/ui/type-badge";
import { spriteBox } from "@/shared/ui/ui";
import type { FamilyNode } from "@/features/pokedex/data/species";

type Props = {
  root: FamilyNode;
  /** Clé du nœud affiché dans l'en-tête (forme sélectionnée ou espèce de la fiche). */
  selectedKey: string;
  /** Espèce de la fiche : sa carte revient à elle dans l'en-tête au lieu de recharger la même page. */
  currentSpeciesId: number;
  onSelect: (node: FamilyNode) => void;
};

/**
 * Arbre d'évolution : chaque espèce est une carte reliée à son stade précédent par un trait fin portant la
 * condition, et mène à sa fiche. Les formes alternatives n'y figurent pas (voir la ligne « Formes »).
 * Vertical sur mobile, horizontal dès `sm` (voir `.evo-elbow` dans globals.css).
 */
export function EvolutionTree({ root, selectedKey, currentSpeciesId, onSelect }: Props) {
  return (
    <div className="overflow-x-auto">
      <TreeNode node={root} selectedKey={selectedKey} currentSpeciesId={currentSpeciesId} onSelect={onSelect} />
    </div>
  );
}

function TreeNode({ node, selectedKey, currentSpeciesId, onSelect }: { node: FamilyNode } & Omit<Props, "root">) {
  const fork = node.children.length > 1;
  return (
    <div className="flex flex-col sm:flex-row sm:items-center">
      <FamilyCard
        node={node}
        selected={node.key === selectedKey}
        current={node.speciesId === currentSpeciesId}
        pageSpeciesId={currentSpeciesId}
        onSelect={onSelect}
        className="evo-card"
      />
      {node.children.length > 0 && (
        <>
          {/* Tronc entre la carte et la fourche (desktop seulement : sur mobile la colonne part sous la carte). */}
          {fork && <span aria-hidden className="hidden h-px w-6 shrink-0 bg-line-strong sm:block" />}
          {/* Dès `sm`, une grille à deux colonnes : les traits d'une même colonne partagent la largeur du plus long libellé. */}
          <ul className="ml-10 flex flex-col sm:ml-0 sm:grid sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-y-4">
            {node.children.map((child, index) => (
              <li key={child.key} className="flex sm:contents">
                <span
                  aria-hidden
                  className="evo-elbow"
                  data-first={index === 0 ? "" : undefined}
                  data-last={index === node.children.length - 1 ? "" : undefined}
                  data-single={fork ? undefined : ""}
                >
                  {child.condition && (
                    <span className="hidden max-w-[104px] px-1 pb-1.5 t-caption text-center text-ink-3 sm:block" style={{ textWrap: "balance" }}>
                      {child.condition}
                    </span>
                  )}
                </span>
                <div className="min-w-0 flex-1 pt-4 sm:pt-0">
                  {/* Sur mobile la condition se lit au-dessus de la carte. */}
                  <p className="mb-0.5 h-4 truncate pl-2 t-caption text-ink-3 sm:hidden">{child.condition}</p>
                  <TreeNode node={child} selectedKey={selectedKey} currentSpeciesId={currentSpeciesId} onSelect={onSelect} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const nodeCard = (selected: boolean) =>
  `flex w-full shrink-0 items-center gap-2 rounded-lg border bg-surface p-1.5 text-left transition-colors sm:w-50 ${
    selected ? "border-ink ring-1 ring-ink ring-inset" : "border-line hover:border-line-strong"
  }`;

type FamilyCardProps = {
  node: FamilyNode;
  selected: boolean;
  /** Espèce de la fiche affichée. */
  current: boolean;
  /** Id de l'espèce de la fiche : la forme d'une autre espèce (Raichu d'Alola vu depuis Pichu) mène à la fiche de celle-ci. */
  pageSpeciesId: number;
  onSelect: (node: FamilyNode) => void;
  className?: string;
};

/**
 * Carte d'un membre de la famille (arbre d'évolution et ligne des formes). Une autre espèce, ou une forme d'une
 * autre espèce, mène à la fiche de cette espèce (`?forme=` pour la forme) : toutes les sections de la fiche la
 * suivent. Une forme de l'espèce de la fiche, ou l'espèce elle-même, remplit l'en-tête au clic.
 */
export function FamilyCard({ node, selected, current, pageSpeciesId, onSelect, className = "" }: FamilyCardProps) {
  const content = (
    <>
      <span className={`${spriteBox} size-12 rounded-sm`}>
        <PokemonSprite pokemonId={node.id} form={node.spriteForm} fallbackId={node.spriteFallbackId} alt="" size={40} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="t-caption leading-4">{node.caption}</span>
        <span className="leading-5 font-bold" style={{ textWrap: "balance" }}>
          {node.nameFr}
        </span>
        <span className="flex flex-wrap gap-1">
          {node.types.map((type) => (
            <TypeBadge key={type.slug} type={type} />
          ))}
        </span>
      </span>
    </>
  );
  const classes = `${nodeCard(selected)} ${className}`;
  if (node.kind === "form" && node.speciesId !== pageSpeciesId) {
    return (
      <Link href={`/pokemon/${node.speciesId}?forme=${node.key}`} className={classes}>
        {content}
      </Link>
    );
  }
  if (node.kind === "form") {
    return (
      <button type="button" onClick={() => onSelect(node)} aria-pressed={selected} className={classes}>
        {content}
      </button>
    );
  }
  // L'espèce de la fiche : un lien vers la même URL ne remettrait pas l'en-tête à zéro après le clic sur une forme.
  if (current) {
    return (
      <button type="button" onClick={() => onSelect(node)} aria-current="page" aria-pressed={selected} className={classes}>
        {content}
      </button>
    );
  }
  return (
    <Link href={`/pokemon/${node.speciesId}`} className={classes}>
      {content}
    </Link>
  );
}
