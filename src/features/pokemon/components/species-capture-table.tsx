"use client";

import { CheckIcon } from "@/shared/ui/icons";
import { PokemonSprite } from "@/shared/ui/pokemon-sprite";
import { card } from "@/shared/ui/ui";
import { cellKey, useCollectionCells, useCollectionToggle } from "@/features/collection/hooks/use-collection";
import { toggleCaptureAction, toggleFormCaptureAction } from "@/features/living-dex/actions";
import { type CapturableForm, type GameFormScope, isFormInGame } from "@/features/pokedex/lib/forms";

type Version = { id: number; slug: string; nameFr: string };

type Props = {
  speciesId: number;
  speciesName: string;
  /** Forme par défaut : sprite et nom (« Motif Floraison »), à défaut « Forme de base ». */
  base: { pokemonId: number; nameFr: string | null };
  /** Jeux où l'espèce figure, dans l'ordre des générations. */
  versions: Version[];
  forms: CapturableForm[];
  /** Formes connues de chaque jeu : une forme absente du jeu (pas encore sortie, ou pas dans ses données) n'y est pas cochable. */
  scopes: Record<number, GameFormScope>;
  /** Jeux où l'espèce est cochée. */
  captured: number[];
  /** Formes cochées, jeu par jeu. */
  capturedForms: { versionId: number; form: string }[];
};

/**
 * Fiche Pokémon d'une espèce à formes (Prismillon, Zarbi…) : une ligne par forme, une colonne par jeu, chaque case
 * cochable. La première ligne est l'espèce elle-même, comptée dans le living dex.
 */
export function SpeciesCaptureTable({ speciesId, speciesName, base, versions, forms, scopes, captured, capturedForms }: Props) {
  // Lus dans la collection de l'utilisateur : une coche faite dans le living dex apparaît sans rafraîchir, et inversement.
  const species = useCollectionCells("captures", [speciesId], captured.map((versionId) => ({ versionId, item: speciesId })));
  const cells = useCollectionCells(
    "forms",
    forms.map((form) => form.key),
    capturedForms.map((c) => ({ versionId: c.versionId, item: c.form })),
  );
  const { toggle: run, error } = useCollectionToggle();

  const toggleSpecies = (versionId: number) => {
    const value = !species.has(cellKey(versionId, speciesId));
    run("captures", versionId, speciesId, value, () => toggleCaptureAction(versionId, speciesId, value));
  };

  const toggleForm = (versionId: number, form: string) => {
    const value = !cells.has(cellKey(versionId, form));
    run("forms", versionId, form, value, () => toggleFormCaptureAction(versionId, speciesId, form, value));
  };

  const rows = [
    { key: "base", pokemonId: base.pokemonId, spriteForm: null, nameFr: base.nameFr ?? "Forme de base", introducedOrder: 0, groupIds: null },
    ...forms.map((f) => ({ ...f, nameFr: f.nameFr.startsWith(`${speciesName} `) ? f.nameFr.slice(speciesName.length + 1) : f.nameFr })),
  ];

  return (
    <div className="space-y-2">
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs font-semibold text-ink-3">
            <tr>
              <th className="sticky left-0 bg-surface px-3 py-2.5 tracking-[0.06em] uppercase">Forme</th>
              {versions.map((version) => (
                <th key={version.id} className="min-w-16 px-1.5 py-2.5 text-center leading-4 font-semibold">
                  {version.nameFr}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-t border-line">
                <th scope="row" className="sticky left-0 bg-surface px-3 py-1 text-left font-medium">
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    <PokemonSprite pokemonId={row.pokemonId} form={row.spriteForm} alt="" size={32} className="size-8 shrink-0 object-contain" />
                    {row.nameFr}
                  </span>
                </th>
                {versions.map((version) => {
                  // La ligne de base est l'espèce du living dex : toujours cochable.
                  const available = row.key === "base" || isFormInGame(row, scopes[version.id]);
                  if (!available) {
                    return (
                      <td key={version.id} className="px-1.5 py-1 text-center text-ink-3" title={`Pas dans ${version.nameFr}`}>
                        —
                      </td>
                    );
                  }
                  const caught = row.key === "base" ? species.has(cellKey(version.id, speciesId)) : cells.has(cellKey(version.id, row.key));
                  return (
                    <td key={version.id} className="px-1.5 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => (row.key === "base" ? toggleSpecies(version.id) : toggleForm(version.id, row.key))}
                        aria-pressed={caught}
                        aria-label={`${row.nameFr} dans ${version.nameFr}`}
                        className={`inline-grid size-7 place-items-center rounded-full border transition-colors ${
                          caught ? "border-ink bg-ink text-on-ink" : "border-line-strong bg-surface hover:border-ink"
                        }`}
                      >
                        {caught && <CheckIcon size={14} strokeWidth={2.5} />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && (
        <p role="alert" className="t-small text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
