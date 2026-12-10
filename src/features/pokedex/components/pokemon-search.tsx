"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { CloseIcon, SearchIcon } from "@/shared/ui/icons";
import { PokemonCardView } from "@/features/pokedex/components/pokemon-card";
import { PokemonSprite } from "@/shared/ui/pokemon-sprite";
import { dexNumber, ghostButton, input } from "@/shared/ui/ui";
import { GAME_EXTRAS, gameTintStyle, NATIONAL_TINT } from "@/features/games/data/game-catalog";
import type { PokemonCard } from "@/features/pokedex/data/pokemon-card";
import type { SpeciesPick } from "@/features/pokedex/data/search";
import { getPokemonCardAction, searchPokemonAction } from "@/features/pokedex/actions";
import { useGameStore } from "@/features/games/store";

const SEARCH_DELAY = 150;

/** Saisie en cours dans un champ : le raccourci « / » ne doit pas la détourner. */
const isEditable = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/**
 * Loupe de l'en-tête : ouvre la recherche de Pokémon (aussi avec Ctrl+K ou « / »).
 * La fenêtre est montée à l'ouverture et démontée à la fermeture : elle repart de zéro à chaque fois.
 */
export function PokemonSearch({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = (event.key === "k" && (event.ctrlKey || event.metaKey)) || (event.key === "/" && !isEditable(event.target));
      if (!shortcut || event.altKey) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Rechercher un Pokémon" title="Rechercher un Pokémon (Ctrl+K)" className={className}>
        <SearchIcon />
      </button>
      {open && <SearchDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const game = useGameStore((state) => state.game);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SpeciesPick[]>([]);
  const [active, setActive] = useState(0);
  const [card, setCard] = useState<PokemonCard | null>(null);
  const [error, setError] = useState(false);
  const [searching, startSearch] = useTransition();
  const [loading, startLoading] = useTransition();
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    dialog.current?.showModal();
    return () => clearTimeout(timer.current);
  }, []);

  // Teinte du jeu en cours sur l'écran du sprite et les barres de stats ; rouge du National sinon.
  const tint = game?.kind === "version" ? (GAME_EXTRAS[game.slug] ?? null) : NATIONAL_TINT;
  const generationId = game?.kind === "version" ? game.generation.id : null;

  // Recherche après un court délai de frappe ; les réponses dépassées sont ignorées.
  const onChange = (value: string) => {
    setQuery(value);
    clearTimeout(timer.current);
    const current = ++request.current;
    if (value.trim() === "") {
      setHits([]);
      return;
    }
    timer.current = setTimeout(() => {
      startSearch(async () => {
        const results = await searchPokemonAction(value);
        if (request.current === current) {
          setHits(results);
          setActive(0);
        }
      });
    }, SEARCH_DELAY);
  };

  const choose = (pick: SpeciesPick) => {
    clearTimeout(timer.current);
    request.current++;
    setQuery("");
    setHits([]);
    setError(false);
    startLoading(async () => {
      const result = await getPokemonCardAction(pick.pokemonId, generationId);
      setCard(result);
      setError(result === null);
    });
    field.current?.blur();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (hits.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (i + 1) % hits.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (i - 1 + hits.length) % hits.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(hits[active]);
    }
  };

  const typing = query.trim() !== "";
  const listId = `${id}-list`;

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      // Un clic sur le voile (hors de la boîte) ferme la fenêtre.
      onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      aria-label="Rechercher un Pokémon"
      style={gameTintStyle(tint)}
      className="game-tint mx-auto mt-[max(16px,8dvh)] max-h-[min(84dvh,760px)] w-[calc(100%-24px)] max-w-xl flex-col overflow-hidden rounded-lg border border-line bg-surface p-0 text-ink shadow-float backdrop:bg-scrim open:flex"
    >
      <div className="flex items-center gap-2 border-b border-line p-3 sm:px-4">
        <div className="relative min-w-0 flex-1">
          <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input
            ref={field}
            // Pas de `type="search"` : sa croix d'effacement ferait doublon avec celle de la fenêtre.
            type="text"
            enterKeyHint="search"
            value={query}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Nom ou numéro (Pikachu, 25…)"
            aria-label="Nom ou numéro du Pokémon"
            autoComplete="off"
            autoFocus
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={hits.length > 0 ? `${id}-${active}` : undefined}
            className={`${input} h-11 rounded-full border-line pl-9`}
          />
        </div>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Fermer" className={`${ghostButton} size-10 shrink-0 px-0`}>
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-5" aria-busy={loading || searching}>
        {typing ? (
          hits.length > 0 ? (
            <ul id={listId} role="listbox" aria-label="Suggestions" className="-m-2 space-y-0.5">
              {hits.map((pick, index) => (
                <li key={pick.pokemonId} id={`${id}-${index}`} role="option" aria-selected={index === active}>
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(pick)}
                    onMouseEnter={() => setActive(index)}
                    className={`flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left ${index === active ? "bg-surface-2" : ""}`}
                  >
                    <PokemonSprite pokemonId={pick.pokemonId} fallbackId={pick.id} alt="" size={40} className="size-10" />
                    <span className="w-10 t-small text-ink-3">{dexNumber(pick.id, 4)}</span>
                    <span className="font-medium">{pick.nameFr}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-small text-ink-2">{searching ? "Recherche…" : "Aucun Pokémon ne correspond."}</p>
          )
        ) : loading ? (
          <CardSkeleton />
        ) : card ? (
          <PokemonCardView card={card} onNavigate={() => dialog.current?.close()} />
        ) : (
          <p className="t-small text-ink-2">
            {error
              ? "Impossible de charger ce Pokémon pour le moment."
              : "Cherche un Pokémon par son nom français ou anglais, ou son numéro de Pokédex national. Les accents et la casse sont ignorés."}
          </p>
        )}
      </div>
    </dialog>
  );
}

function CardSkeleton() {
  return (
    <div aria-hidden className="animate-pulse space-y-5">
      <div className="flex items-center gap-4">
        <div className="size-24 rounded-[12px_12px_12px_22px] bg-surface-2 sm:size-28" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-20 rounded-full bg-surface-2" />
          <div className="h-6 w-40 rounded-full bg-surface-2" />
          <div className="h-5 w-28 rounded-full bg-surface-2" />
        </div>
      </div>
      <div className="space-y-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-3 rounded-full bg-surface-2" />
        ))}
      </div>
    </div>
  );
}
