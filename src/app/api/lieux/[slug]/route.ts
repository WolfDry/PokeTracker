import { getGameOptions, getVersionBySlug } from "@/features/games/data/games";
import { getVersionSpeciesLocations } from "@/features/living-dex/data/encounters";

/**
 * Lieux de rencontre de chaque espèce d'un jeu (`/api/lieux/moon`), chargés à la demande par le panneau et
 * l'itinéraire du living dex. Données de référence : générées au build pour chaque jeu, puis servies comme un
 * fichier statique (CDN) ; `revalidateTag("reference")` les régénère après un import.
 */
export async function generateStaticParams() {
  const generations = await getGameOptions();
  return generations.flatMap((g) => g.versions.map((v) => ({ slug: v.slug })));
}

export async function GET(_request: Request, { params }: RouteContext<"/api/lieux/[slug]">) {
  const { slug } = await params;
  const version = await getVersionBySlug(slug);
  if (!version) return Response.json({ error: "Jeu inconnu" }, { status: 404 });
  const locations = version.coverage?.status === "NONE" ? {} : await getVersionSpeciesLocations(version.id);
  return Response.json(locations);
}
