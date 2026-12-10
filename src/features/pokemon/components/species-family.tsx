"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { EvolutionTree, FamilyCard } from "@/features/pokemon/components/evolution-tree";
import { StarIcon } from "@/shared/ui/icons";
import { SectionHeader } from "@/shared/ui/page-header";
import { PokemonSprite } from "@/shared/ui/pokemon-sprite";
import { StatsRadar, statsMax, statsTotal } from "@/features/pokemon/components/stats-radar";
import { StatusBadge } from "@/shared/ui/status-badge";
import { TypeBadge } from "@/shared/ui/type-badge";
import { ghostButton, smallButton, spriteBox } from "@/shared/ui/ui";
import type { FamilyNode } from "@/features/pokedex/data/species";
import { useSpeciesFormStore } from "@/features/pokemon/store";

type Props = {
  /** Racine de l'arbre d'évolution (premier stade). */
  root: FamilyNode;
  /** Espèce de la fiche : c'est elle qui est sélectionnée à l'ouverture. */
  speciesId: number;
};

const numberFr = new Intl.NumberFormat("fr-FR");

function flatten(node: FamilyNode): FamilyNode[] {
  return [node, ...node.forms, ...node.children.flatMap(flatten)];
}

/**
 * En-tête « famille » de la fiche Pokémon : l'espèce de la fiche, ou la forme alternative cliquée dans la ligne
 * des formes (sprite, identité, mesures, radar de stats), puis l'arbre d'évolution et les formes de la famille.
 * Les autres stades mènent à leur propre fiche.
 */
export function SpeciesFamily({ root, speciesId }: Props) {
  const nodes = useMemo(() => flatten(root), [root]);
  // Une ligne par espèce qui a des formes alternatives, dans l'ordre de l'arbre.
  const withForms = nodes.filter((n) => n.forms.length > 0);
  const initial = nodes.find((n) => n.kind === "species" && n.speciesId === speciesId) ?? root;
  const [selectedKey, setSelectedKey] = useState(initial.key);
  const [shiny, setShiny] = useState(false);
  const node = nodes.find((n) => n.key === selectedKey) ?? initial;
  const max = useMemo(() => statsMax(nodes.map((n) => n.stats).filter((s) => s !== null)), [nodes]);
  // Les liens shiny de la fiche suivent la forme affichée : celle de l'espèce de la fiche, ou sa forme par défaut.
  const setShownForm = useSpeciesFormStore((state) => state.setForm);
  const shownForm = node.speciesId === speciesId ? node.id : initial.id;
  useEffect(() => setShownForm(speciesId, shownForm), [setShownForm, speciesId, shownForm]);

  const facts = [
    node.height !== null && { label: "Taille", value: `${(node.height / 10).toLocaleString("fr-FR")} m` },
    node.weight !== null && { label: "Poids", value: `${(node.weight / 10).toLocaleString("fr-FR")} kg` },
    node.captureRate !== null && { label: "Taux de capture", value: String(node.captureRate) },
  ].filter((f): f is { label: string; value: string } => Boolean(f));

  return (
    <>
      {/* `?forme=` (forme choisie depuis la fiche d'un autre stade) : lu dans le navigateur, la fiche reste pré-rendue. */}
      <Suspense fallback={null}>
        <FormFromUrl nodes={nodes} onForm={setSelectedKey} />
      </Suspense>
      <header className="grid gap-6 sm:grid-cols-[224px_minmax(0,1fr)] sm:gap-x-10 lg:grid-cols-[224px_minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-3">
          <span className={`${spriteBox} relative h-56 w-full rounded-lg sm:size-56`}>
            <PokemonSprite key={node.key} pokemonId={node.id} form={node.spriteForm} fallbackId={node.spriteFallbackId} alt={shiny ? `${node.nameFr} chromatique` : node.nameFr} size={192} shiny={shiny} />
            {shiny && <StarIcon size={16} className="absolute top-3 right-3 text-shiny" />}
          </span>
          <button type="button" onClick={() => setShiny((s) => !s)} aria-pressed={shiny} className={`${ghostButton} ${smallButton} self-start text-shiny hover:text-shiny`}>
            <StarIcon size={14} /> {shiny ? "Voir la version normale" : "Voir la version chromatique"}
          </button>
        </div>

        <div className="min-w-0 space-y-3">
          <p className="t-caption">
            N° {String(node.speciesId).padStart(4, "0")} · {node.generation.nameFr}
          </p>
          <h1 className="t-display">{node.nameFr}</h1>
          <p className="text-ink-2">
            {node.nameEn}
            {node.genusFr && ` · ${node.genusFr}`}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {node.types.map((type) => (
              <TypeBadge key={type.slug} type={type} size="md" />
            ))}
            {node.flags.map((flag) => (
              <StatusBadge key={flag}>{flag}</StatusBadge>
            ))}
          </div>
          {facts.length > 0 && (
            <dl className="flex flex-wrap gap-x-8 gap-y-2 pt-1">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="t-caption">{fact.label}</dt>
                  <dd className="font-semibold">{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {node.stats && (
          <div className="flex flex-col items-center gap-1 rounded-lg border border-line bg-surface px-2 pt-4 pb-3 sm:col-span-2 sm:justify-self-center lg:col-span-1 lg:border-0 lg:bg-transparent lg:p-0">
            <StatsRadar stats={node.stats} max={max} size={240} className="mx-12" />
            <p className="t-caption">Base · total {numberFr.format(statsTotal(node.stats))}</p>
          </div>
        )}
      </header>

      {root.children.length > 0 && (
        <section className="space-y-4">
          <SectionHeader title="Ligne évolutive" />
          <EvolutionTree root={root} selectedKey={node.key} currentSpeciesId={speciesId} onSelect={(n) => setSelectedKey(n.key)} />
        </section>
      )}

      {withForms.length > 0 && (
        <section className="space-y-4">
          <SectionHeader title="Formes" />
          <div className="space-y-5">
            {withForms.map((species) => (
              // La forme de base ouvre la ligne : on y revient d'un clic après avoir regardé une forme.
              <ul key={species.key} aria-label={`Formes de ${species.nameFr}`} className="grid gap-3 sm:flex sm:flex-wrap">
                {[species, ...species.forms].map((member) => (
                  <li key={member.key} className="min-w-0 sm:w-50">
                    <p className="mb-0.5 h-4 truncate pl-2 t-caption text-ink-3">
                      {member.kind === "species" ? ["Forme de base", member.formNameFr].filter(Boolean).join(" · ") : member.condition}
                    </p>
                    <FamilyCard
                      node={member}
                      selected={member.key === node.key}
                      current={member.kind === "species" && member.speciesId === speciesId}
                      pageSpeciesId={speciesId}
                      onSelect={(n) => setSelectedKey(n.key)}
                    />
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/** Sélectionne la forme demandée par `?forme=p10100` si elle appartient à cette famille. */
function FormFromUrl({ nodes, onForm }: { nodes: FamilyNode[]; onForm: (key: string) => void }) {
  const key = useSearchParams().get("forme");
  useEffect(() => {
    if (key && nodes.some((n) => n.key === key)) onForm(key);
  }, [key, nodes, onForm]);
  return null;
}
