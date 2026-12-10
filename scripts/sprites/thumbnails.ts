/**
 * Génère (ou met à jour) les vignettes 128 px des sprites, sans relancer l'import :
 *
 *   npm run sprites:mini
 *
 * L'import (`npm run import:data`) le fait aussi après avoir téléchargé les images.
 */
import { generateThumbnails } from "../import/sprites";

generateThumbnails().catch((error) => {
  console.error("Échec des vignettes :", error);
  process.exit(1);
});
