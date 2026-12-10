@AGENTS.md

# Règles du projet

## Git
- Interdit de `git commit`, `git stash` (et toute variante : `--amend`, `stash pop`, etc.). C'est l'utilisateur qui commit et stash.
- À la fin de chaque action qui doit être commitée, proposer un nom de commit suivant la convention :
  `<type>[optional scope]: <description>`
  (types : feat, fix, chore, docs, refactor, style, test, perf, build, ci).

## Fichier `.env`
- Interdit toute action sur `.env` : lecture, modification, déplacement, renommage, suppression, copie, affichage (cat, grep, etc.) ou tout autre accès direct ou indirect.
- Pour connaître les variables d'environnement : consulter `.env.example` ou demander à l'utilisateur.

## Organisation du code
- `src/app/` ne contient que les routes : une page charge ses données puis assemble des composants de features. Pas de logique métier ni de gros JSX dans une page.
- `src/features/<domaine>/` (auth, collection, games, living-dex, pokedex, pokemon, shiny, team) regroupe tout un domaine :
  `components/` (React), `hooks/` (hooks client), `data/` (lectures base, `server-only`), `lib/` (logique pure partagée serveur + client, testée), `actions.ts` (Server Actions), `store.ts` (Zustand).
- `src/shared/ui/` : briques d'interface sans domaine (classes `ui.ts`, icônes, sprite, badges). `src/shared/lib/` : utilitaires sans domaine.
- `src/server/` : client Prisma (`db.ts`), Better Auth (`auth.ts`), session (`session.ts`).
- Données de référence (PokeAPI) : `use cache` + `cacheTag("reference")`, jamais de données utilisateur dedans. Une donnée de référence lourde qui ne sert pas au premier affichage (lieux de rencontre) ne part pas avec la page : route `src/app/api/…/route.ts` générée au build (`generateStaticParams`), téléchargée ensuite par le client. Données utilisateur : lues à la requête, enveloppées dans `cache()` de React pour ne pas relire deux fois la même chose dans une page.
- Côté client, les coches (captures, formes, shinies) se lisent et s'écrivent dans le store `features/collection` (`useCollectionSet`, `useCollectionCells`, `useCollectionToggle`), jamais dans un état local : toutes les pages voient la même chose. Les données du serveur ne servent qu'au premier affichage.
- Un nouveau fichier va dans la feature de son domaine ; s'il sert à plusieurs domaines sans en être un, dans `shared/`.
- Toute logique pure ajoutée dans un `lib/` vient avec ses tests (`*.test.ts` à côté, `npm test`).
