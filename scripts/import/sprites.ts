import { access, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const POKEAPI_SPRITES = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/";
/** Sources par ordre de préférence : rendu Pokémon HOME, sinon illustration officielle. */
const SOURCES = ["home", "official-artwork"] as const;
/** Taille de sortie : les images sont affichées au plus en 96 px, 256 px couvre les écrans 2×. */
export const SPRITE_SIZE = 256;
export const SPRITE_DIR = path.resolve("public/sprites/pokemon");
/** Variantes d'apparence (motifs de Prismillon…), nommées d'après le slug de la forme. */
export const FORM_SPRITE_DIR = path.join(SPRITE_DIR, "forms");
/** Vignettes des grilles (cases de 30 à 64 px, nettes sur un écran 2×) : même arborescence sous public/sprites/mini. */
export const THUMB_SIZE = 128;
export const THUMB_DIR = path.resolve("public/sprites/mini/pokemon");

/** `remote` : chemin chez PokeAPI sans extension (« 25 », « 666-icy-snow », « female/668 »). */
type Target = { remote: string; shiny: boolean; file: string };

async function exists(file: string) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

/** Récupère la première source disponible pour une forme ; `null` si aucune n'existe chez PokeAPI. */
async function fetchImage(remote: string, shiny: boolean) {
  for (const source of SOURCES) {
    const url = `${POKEAPI_SPRITES}${source}/${shiny ? "shiny/" : ""}${remote}.png`;
    const response = await fetch(url);
    if (response.status === 404) continue;
    if (!response.ok) throw new Error(`Image ${url} : HTTP ${response.status}`);
    return { source, buffer: Buffer.from(await response.arrayBuffer()) };
  }
  return null;
}

/**
 * Télécharge l'image de face (normal + shiny) de chaque Pokémon dans public/, en préférant
 * le rendu Pokémon HOME et en repliant sur l'illustration officielle. Les images sont
 * converties en WebP 256×256 (fond transparent) pour rester légères. Les fichiers déjà
 * présents sont ignorés ; les formes sans image (404 partout) sont listées.
 */
export async function downloadSprites(pokemonIds: number[], concurrency = 12) {
  await download(
    SPRITE_DIR,
    pokemonIds.map((id) => ({ remote: String(id), name: String(id) })),
    concurrency,
  );
}

/**
 * Images des variantes d'apparence dans public/sprites/pokemon/forms/<slug>.webp. Celles qui manquent chez
 * PokeAPI retombent côté site sur l'image de la forme (voir `PokemonSprite`).
 */
export async function downloadFormSprites(forms: { slug: string; remote: string }[], concurrency = 12) {
  await download(
    FORM_SPRITE_DIR,
    forms.map((f) => ({ remote: f.remote, name: f.slug })),
    concurrency,
  );
}

async function download(dir: string, images: { remote: string; name: string }[], concurrency: number) {
  await mkdir(path.join(dir, "shiny"), { recursive: true });

  const targets: Target[] = [];
  for (const { remote, name } of images) {
    targets.push(
      { remote, shiny: false, file: path.join(dir, `${name}.webp`) },
      { remote, shiny: true, file: path.join(dir, "shiny", `${name}.webp`) },
    );
  }

  const pending: Target[] = [];
  for (const target of targets) {
    if (!(await exists(target.file))) pending.push(target);
  }
  console.log(`Images : ${targets.length - pending.length} déjà présentes, ${pending.length} à télécharger`);

  let downloaded = 0;
  let fromArtwork = 0;
  const missing: string[] = [];
  let cursor = 0;

  async function worker() {
    while (cursor < pending.length) {
      const target = pending[cursor++];
      const image = await fetchImage(target.remote, target.shiny);
      if (!image) {
        missing.push(path.relative(dir, target.file));
        continue;
      }
      if (image.source === "official-artwork") fromArtwork++;
      const webp = await sharp(image.buffer)
        .resize(SPRITE_SIZE, SPRITE_SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .webp({ quality: 85 })
        .toBuffer();
      await writeFile(target.file, webp);
      downloaded++;
      if (downloaded % 200 === 0) console.log(`  … ${downloaded}/${pending.length}`);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  console.log(
    `Images : ${downloaded} téléchargées (${fromArtwork} via l'illustration officielle), ${missing.length} absentes chez PokeAPI`,
  );
  if (missing.length > 0) console.log(`  absentes : ${missing.join(", ")}`);
}

/** Fichiers .webp d'un dossier et de ses sous-dossiers, en chemins relatifs. */
async function listWebp(dir: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(path.join(dir, prefix), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...(await listWebp(dir, relative)));
    else if (entry.name.endsWith(".webp")) files.push(relative);
  }
  return files;
}

/**
 * Vignettes 128×128 de toutes les images de public/sprites/pokemon, dans public/sprites/mini/pokemon : les grilles
 * (mosaïque, boîtes, itinéraire) chargent 4 fois moins de pixels. Seules les vignettes absentes ou plus anciennes
 * que leur image sont refaites.
 */
export async function generateThumbnails(concurrency = 8) {
  const files = await listWebp(SPRITE_DIR);
  const pending: string[] = [];
  for (const file of files) {
    const target = path.join(THUMB_DIR, file);
    const [source, thumb] = await Promise.all([stat(path.join(SPRITE_DIR, file)), stat(target).catch(() => null)]);
    if (!thumb || thumb.mtimeMs < source.mtimeMs) pending.push(file);
  }
  console.log(`Vignettes : ${files.length - pending.length} à jour, ${pending.length} à générer`);

  let cursor = 0;
  async function worker() {
    while (cursor < pending.length) {
      const file = pending[cursor++];
      const target = path.join(THUMB_DIR, file);
      await mkdir(path.dirname(target), { recursive: true });
      const webp = await sharp(path.join(SPRITE_DIR, file)).resize(THUMB_SIZE, THUMB_SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 80 }).toBuffer();
      await writeFile(target, webp);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  if (pending.length > 0) console.log(`Vignettes : ${pending.length} générées`);
}
