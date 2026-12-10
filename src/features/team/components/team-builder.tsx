"use client";

import { type ReactNode, useMemo, useRef, useState } from "react";
import { CheckIcon, CloseIcon, LinkIcon, PlusIcon } from "@/shared/ui/icons";
import { PokemonSprite } from "@/shared/ui/pokemon-sprite";
import { TeamAnalysis } from "@/features/team/components/team-analysis";
import { TeamMovePicker } from "@/features/team/components/team-move-picker";
import { TeamPicker } from "@/features/team/components/team-picker";
import { TeamSuggestions } from "@/features/team/components/team-suggestions";
import { TypeBadge } from "@/shared/ui/type-badge";
import { cardLink, ghostButton, notice, smallButton } from "@/shared/ui/ui";
import type { TeamBuilderData } from "@/features/team/data/team";
import { MAX_MOVES, type TeamMove } from "@/features/team/lib/moves";
import { encodeTeam, TEAM_SIZE, type TeamMember } from "@/features/team/lib/team";

/** Un emplacement : la forme et ses capacités choisies, ou `null` s'il est vide. */
export type TeamSlot = { pokemonId: number; moves: TeamMove[] } | null;

type Props = {
  data: TeamBuilderData;
  /** Formes et capacités par emplacement, lues dans l'URL (`?equipe=6.53.394-0-25`) ou dans l'équipe sauvegardée. */
  initialTeam: TeamSlot[];
  /** Adresses sans le paramètre `equipe` : `current` suit l'équipe dans la barre d'adresse, `share` sert au lien copié. */
  paths: { current: string; share: string };
  /** Appelé à chaque modification de l'équipe (sauvegarde explicite dans l'onglet d'un jeu). */
  onTeamChange?: (team: TeamSlot[]) => void;
  /** Barre affichée au-dessus des emplacements (nom de l'équipe, sauvegarde). */
  toolbar?: ReactNode;
};

/** `base` + l'équipe en paramètre `equipe`, omis si elle est vide. */
const teamHref = (base: string, team: TeamSlot[]) => {
  const encoded = encodeTeam(team.map((slot) => slot && { pokemonId: slot.pokemonId, moveIds: slot.moves.map((m) => m.id) }));
  return encoded ? `${base}${base.includes("?") ? "&" : "?"}equipe=${encoded}` : base;
};

/** Six emplacements à remplir avec les Pokémon du jeu et leurs attaques, puis l'analyse des types de l'équipe. L'équipe vit dans l'URL. */
export function TeamBuilder({ data, initialTeam, paths, onTeamChange, toolbar }: Props) {
  const { current: currentPath, share: sharePath } = paths;
  const [team, setTeam] = useState(initialTeam);
  const [picking, setPicking] = useState<number | null>(null);
  const [editingMoves, setEditingMoves] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const byId = useMemo(() => new Map(data.options.map((o) => [o.pokemonId, o])), [data.options]);
  const members = team.map((slot): TeamMember | null => {
    const option = slot && byId.get(slot.pokemonId);
    return option ? { ...option, moves: slot.moves } : null;
  });
  const count = members.filter(Boolean).length;

  // L'URL suit l'équipe (lien partageable, retour arrière conservé) sans recharger la page.
  const update = (next: TeamSlot[]) => {
    setTeam(next);
    window.history.replaceState(null, "", teamHref(currentPath, next));
    onTeamChange?.(next);
  };
  // Changer de Pokémon vide ses attaques : elles dépendent de ce qu'il peut apprendre.
  const setSlot = (slot: number, pokemonId: number | null) =>
    update(team.map((current, i) => (i !== slot ? current : pokemonId === null ? null : { pokemonId, moves: current?.pokemonId === pokemonId ? current.moves : [] })));
  const setMoves = (slot: number, moves: TeamMove[]) => update(team.map((current, i) => (i === slot && current ? { ...current, moves } : current)));

  const copyLink = async () => {
    try {
      // L'URL de l'équipe affichée : celle de la barre d'adresse peut encore citer des Pokémon absents du jeu.
      await navigator.clipboard.writeText(new URL(teamHref(sharePath, team), window.location.origin).href);
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Presse-papiers refusé (contexte non sécurisé) : l'URL de la barre d'adresse reste utilisable.
    }
  };

  return (
    <div className="space-y-8">
      {toolbar}

      <section className="space-y-3" aria-labelledby="team-slots">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="team-slots" className="t-caption">
            {count}/{TEAM_SIZE} Pokémon
          </h2>
          <div className="flex items-center gap-1">
            <button type="button" onClick={copyLink} disabled={count === 0} className={`${ghostButton} ${smallButton}`}>
              {copied ? <CheckIcon /> : <LinkIcon size={14} />}
              {copied ? "Lien copié" : "Copier le lien"}
            </button>
            <button type="button" onClick={() => update(team.map(() => null))} disabled={count === 0} className={`${ghostButton} ${smallButton}`}>
              Vider l&apos;équipe
            </button>
          </div>
        </div>
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {members.map((member, slot) =>
            member ? (
              <li key={slot} className={`${cardLink} relative flex flex-col`}>
                <span aria-hidden className="absolute top-2.5 left-3.5 t-caption text-ink-3">
                  {slot + 1}
                </span>
                <button
                  type="button"
                  onClick={() => setPicking(slot)}
                  aria-label={`Emplacement ${slot + 1} : ${member.nameFr}, changer`}
                  className="flex w-full flex-col items-center gap-2 rounded-t-lg px-3 pt-5 pb-3"
                >
                  <PokemonSprite pokemonId={member.pokemonId} fallbackId={member.speciesId} alt="" size={96} className="size-24" />
                  <span className="text-center text-[15px] leading-5 font-bold tracking-[-0.01em] text-balance">{member.nameFr}</span>
                  <span className="flex flex-wrap justify-center gap-1">
                    {member.types.map((t) => (
                      <TypeBadge key={t.slug} type={t} />
                    ))}
                  </span>
                </button>
                {/* Attaques choisies (quatre au plus) et accès à la fenêtre de choix. */}
                <div className="mt-auto border-t border-line p-2">
                  {member.moves && member.moves.length > 0 && (
                    <ul aria-label={`Attaques de ${member.nameFr}`} className="mb-1 space-y-0.5 px-1.5 pt-0.5">
                      {member.moves.map((move) => (
                        <li key={move.id} className="flex items-center gap-1.5 text-[13px] leading-5" title={`${move.nameFr} · ${move.type.nameFr}`}>
                          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: `var(--type-${move.type.slug}, var(--type-unknown))` }} />
                          <span className="truncate">{move.nameFr}</span>
                          <span className="sr-only">({move.type.nameFr})</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingMoves(slot)}
                    aria-label={`Choisir les attaques de ${member.nameFr}`}
                    className={`${ghostButton} ${smallButton} w-full`}
                  >
                    {member.moves && member.moves.length > 0 ? (
                      `Attaques ${member.moves.length}/${MAX_MOVES}`
                    ) : (
                      <>
                        <PlusIcon size={14} /> Attaques
                      </>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSlot(slot, null)}
                  aria-label={`Retirer ${member.nameFr} de l'équipe`}
                  title="Retirer"
                  className="absolute top-0.5 right-0.5 grid size-11 place-items-center rounded-md text-ink-3 hover:text-ink"
                >
                  <CloseIcon />
                </button>
              </li>
            ) : (
              <li key={slot}>
                <button
                  type="button"
                  onClick={() => setPicking(slot)}
                  aria-label={`Emplacement ${slot + 1} : vide, ajouter un Pokémon`}
                  className="flex h-full min-h-48 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-ink-2 transition-colors hover:border-ink hover:text-ink"
                >
                  <span className="grid size-12 place-items-center rounded-full bg-surface-2">
                    <PlusIcon />
                  </span>
                  <span className="t-small font-semibold">Ajouter</span>
                </button>
              </li>
            ),
          )}
        </ol>
        <TeamSuggestions
          data={data}
          team={members}
          onAdd={(pokemonId) => {
            const slot = team.indexOf(null);
            if (slot >= 0) setSlot(slot, pokemonId);
          }}
        />
      </section>

      {count === 0 ? (
        <p className={notice}>Ajoute un premier Pokémon pour voir les faiblesses et les avantages de ton équipe.</p>
      ) : (
        <>
          <div className="space-y-3">
            <TeamAnalysis data={data} team={members} />
            <p className="t-small text-ink-3">
              Table des types et attaques telles qu&apos;elles sont dans {data.game.nameFr}. Les avantages viennent des attaques choisies, ou à défaut des
              types de chaque Pokémon ; les talents (Lévitation, Absorb Eau…) ne sont pas pris en compte.
            </p>
          </div>
        </>
      )}

      {picking !== null && (
        <TeamPicker
          slot={picking}
          gameName={data.game.nameFr}
          options={data.options}
          types={data.types}
          inTeam={new Set(team.flatMap((slot) => (slot ? [slot.pokemonId] : [])))}
          onPick={(pokemonId) => {
            setSlot(picking, pokemonId);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}

      {editingMoves !== null && members[editingMoves] && (
        <TeamMovePicker
          key={editingMoves}
          slot={editingMoves}
          gameSlug={data.game.slug}
          gameName={data.game.nameFr}
          pokemon={members[editingMoves]}
          selected={members[editingMoves].moves ?? []}
          onChange={(moves) => setMoves(editingMoves, moves)}
          onClose={() => setEditingMoves(null)}
        />
      )}
    </div>
  );
}
