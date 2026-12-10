import { create } from "zustand";

/**
 * Forme affichée dans l'en-tête de la fiche Pokémon (Rattata ou Rattata d'Alola), pour que « Lancer une shasse »
 * et « Ajouter un shiny » préremplissent la même. Pas mémorisée : elle ne vaut que pour la fiche ouverte.
 */
type SpeciesFormStore = {
  speciesId: number | null;
  pokemonId: number | null;
  setForm: (speciesId: number, pokemonId: number) => void;
};

export const useSpeciesFormStore = create<SpeciesFormStore>()((set) => ({
  speciesId: null,
  pokemonId: null,
  setForm: (speciesId, pokemonId) => set({ speciesId, pokemonId }),
}));
