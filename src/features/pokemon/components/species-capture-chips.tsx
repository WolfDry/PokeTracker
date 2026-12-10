"use client";

import { CheckIcon } from "@/shared/ui/icons";
import { chip } from "@/shared/ui/ui";
import { cellKey, useCollectionCells, useCollectionToggle } from "@/features/collection/hooks/use-collection";
import { toggleCaptureAction } from "@/features/living-dex/actions";

type Version = { id: number; slug: string; nameFr: string };

type Props = {
  speciesId: number;
  /** Jeux où l'espèce figure dans un Pokédex, dans l'ordre des générations. */
  versions: Version[];
  /** Ids des jeux où elle est déjà cochée. */
  captured: number[];
};

/** Fiche Pokémon : une chip par jeu, cliquable pour cocher / décocher la capture (optimiste). */
export function SpeciesCaptureChips({ speciesId, versions, captured }: Props) {
  // Lu dans la collection de l'utilisateur : une coche faite dans le living dex apparaît sans rafraîchir, et inversement.
  const cells = useCollectionCells("captures", [speciesId], captured.map((versionId) => ({ versionId, item: speciesId })));
  const { toggle: run, error } = useCollectionToggle();

  const toggle = (versionId: number) => {
    const value = !cells.has(cellKey(versionId, speciesId));
    run("captures", versionId, speciesId, value, () => toggleCaptureAction(versionId, speciesId, value));
  };

  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-2">
        {versions.map((version) => {
          const caught = cells.has(cellKey(version.id, speciesId));
          return (
            <li key={version.id}>
              <button type="button" onClick={() => toggle(version.id)} aria-pressed={caught} className={chip(caught)}>
                {caught && <CheckIcon size={12} />}
                {version.nameFr}
              </button>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="t-small text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
