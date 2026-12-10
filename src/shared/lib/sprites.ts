/** Taille d'affichage (px CSS) jusqu'à laquelle la vignette 128 px suffit, même sur un écran 2×. */
export const MINI_SPRITE_MAX = 64;

/**
 * Chemin de l'image 256×256 d'une forme (rendu Pokémon HOME ou illustration officielle, téléchargée par
 * `npm run import:data`). Avec `form`, celle d'une variante d'apparence (« vivillon-icy-snow »). `mini` : sa vignette 128×128
 * (`npm run sprites:mini`), pour les grilles.
 */
export function spriteUrl(pokemonId: number, { shiny = false, form, mini = false }: { shiny?: boolean; form?: string | null; mini?: boolean } = {}) {
  const root = mini ? "/sprites/mini/pokemon" : "/sprites/pokemon";
  const dir = form ? `${root}/forms` : root;
  return `${dir}${shiny ? "/shiny" : ""}/${form ?? pokemonId}.webp`;
}
