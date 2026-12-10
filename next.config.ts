import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Modèle "Cache Components" : les données de référence (Pokédex, rencontres) sont
  // mises en cache avec `use cache`, les données utilisateur restent dynamiques.
  cacheComponents: true,

  async headers() {
    return [
      {
        // Sprites de `public/sprites` : ils ne changent qu'avec un nouvel import. Sans cet en-tête, Vercel les sert
        // en `max-age=0` et le navigateur redemande chaque image à chaque visite. 30 jours, puis revalidation en
        // arrière-plan : un sprite remplacé finit par se mettre à jour sans bloquer l'affichage.
        source: "/sprites/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;
