# PokeTracker — Feuille de route

Compagnon d'aventure Pokémon : Pokédex par jeu, rencontres par jeu × lieu, suivi des captures et des shasses shiny, multi-utilisateur.

## 1. Décisions

| Sujet | Décision | Pourquoi |
| --- | --- | --- |
| Stack | **Next.js (App Router) + TypeScript + Prisma + PostgreSQL + Tailwind** | Un seul projet, SSR pour les pages de référence, API intégrée pour le suivi utilisateur |
| Auth | **Better Auth** (email + mot de passe) | Inscription/connexion par mot de passe prête à l'emploi, s'intègre à Prisma |
| Accès | **Connexion obligatoire** depuis nov. 2026 (`src/proxy.ts`) | L'app est centrée sur la partie de l'utilisateur ; seules `/connexion` et `/inscription` restent publiques |
| Hébergement | En ligne (Vercel + Postgres managé type Neon, ou VPS Docker) | Postgres dès le départ, pas de migration à prévoir |
| Langue | **Français partout** (UI, Pokémon, lieux) — noms EN conservés en base pour la recherche | Couverture FR de PokeAPI : 1025/1025 espèces, 1070/1096 lieux |
| Source de données | **CSV bruts du repo PokeAPI importés dans notre base** — jamais d'appel à l'API en prod | Zéro latence, zéro rate-limit, schéma à notre main |
| Sprites | Repo `PokeAPI/sprites`, icônes embarquées dans `public/` | Pas de dépendance réseau externe à l'affichage |
| Jeux sans rencontres (BDSP, Légendes Arceus, Écarlate/Violet + DLC, Z-A) | **Trou accepté en v1**, schéma multi-source prêt | Aucune source ouverte structurée n'existe ; Pokédex + suivi fonctionnent quand même pour ces jeux |

## 2. Données

### 2.1 Couverture PokeAPI mesurée (sept. 2026)

| Données | État |
| --- | --- |
| Pokédex de tous les jeux (36 dex, Kanto → Paldea/Kitakami/Myrtille, Hisui, Illumis) | ✅ complet |
| Rencontres Gen 1–5 (Rouge → Noir 2/Blanc 2) | ✅ complet |
| Rencontres Épée/Bouclier + Isolarmure + Couronneige | ✅ complet |
| Rencontres Let's Go Pikachu/Évoli | ✅ correct |
| Rencontres X/Y, Soleil/Lune, Ultra-Soleil/Ultra-Lune | ⚠️ partiel |
| Rencontres Rubis Oméga/Saphir Alpha | ⚠️ très partiel |
| Rencontres BDSP, Légendes Arceus, Écarlate/Violet, Z-A | ❌ aucune |

### 2.2 Pipeline d'import (ETL)

`scripts/import/` — script Node/TS exécuté en local ou en CI, jamais sur le serveur web :

1. Télécharge les CSV depuis `https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/`
2. Transforme vers notre schéma (jointures faites une fois pour toutes)
3. Upsert dans Postgres (idempotent → relançable pour mettre à jour)
4. Télécharge les sprites manquants dans `public/sprites/`

CSV utilisés : `versions`, `version_groups`, `version_names`, `generations`, `regions`, `pokedexes`, `pokedex_prose`/`pokedex_names`, `pokemon_dex_numbers`, `pokemon_species`, `pokemon_species_names`, `pokemon`, `pokemon_types`, `types`, `type_names`, `locations`, `location_names`, `location_areas`, `location_area_prose`, `encounters`, `encounter_slots`, `encounter_methods`, `encounter_method_prose`, `encounter_conditions`, `encounter_condition_values`, `encounter_condition_value_prose`, `encounter_condition_value_map`, `location_area_encounter_rates`.

### 2.3 Schéma de référence (lecture seule, rempli par l'ETL)

- `Generation`, `Region`
- `VersionGroup` → `Version` (Rouge, Bleu, … ; nom FR)
- `Pokedex` (par région/jeu) → `PokedexEntry` (espèce, numéro dans ce dex)
- `Species` (n° national, nom FR/EN, types, sprite) — la forme par défaut suffit en v1
- `Location` (nom FR/EN, région) → `LocationArea` (sous-zone : « 1F », « rive nord »…)
- `EncounterMethod` (herbe, surf, canne…, libellé FR)
- `Encounter` : version × zone × espèce × méthode × niveau min/max × taux (%) × **source** (`pokeapi` | autre plus tard)
- `EncounterCondition` : heure, saison, essaim, Poké Radar… rattachées à une `Encounter`
- Table `VersionCoverage` : indique par jeu si des rencontres existent (pour afficher un message honnête plutôt qu'une page vide)

### 2.4 Schéma utilisateur

- `User` (géré par Better Auth)
- `Capture` : (user, species, version) **unique** → un Pokémon capturé dans plusieurs jeux = plusieurs lignes ; `caughtAt`
- `ShinyHunt` : (user, species, version) + `pokemonId` (forme chassée, ex. Rattata d'Alola ; null = forme par défaut), `count`, `method` (optionnel : Masuda, chaîne, full-odds…), `status` (`active` | `completed` | `abandoned`), `startedAt`, `completedAt`
- `ShinyCapture` : shiny obtenu (user, species, version, `pokemonId` facultatif, `huntId` optionnel, date, nombre de rencontres final)
- `Team` : équipe nommée (user, version, `name`, `slots`) ; plusieurs par jeu. `slots` reprend le format de l'URL de la page Équipe (« 6.53.394-0-25 » : forme.capacités par emplacement, 0 = vide)

## 3. Phases

Chaque phase se termine par une vérification concrète avant de passer à la suivante.

### Phase 0 — Squelette ✅ (13 sept. 2026)

- Init Next.js + TypeScript + Tailwind + Prisma + Postgres (Docker Compose en local ou Neon)
- Layout de base, navigation, thème
- ✔ L'app démarre, la base répond

### Phase 1 — Fondations données ✅ (13 sept. 2026)

- Schéma Prisma de référence (§2.3)
- Script ETL complet + import des sprites
- ✔ Route 101 dans Rubis affiche Zigzaton 2-3 / 45 %, Chenipotte, Medhyèna, comme le site de référence ; Pokédex de Paldea = 400 entrées
- Résultat : 1 025 espèces, 1 351 formes, 1 104 lieux, 117 127 rencontres, 2 684 sprites ; import complet en ~15 s
- Libellés FR courts des méthodes de rencontre et noms des versions japonaises maintenus dans `scripts/import/labels.ts`

### Phase 2 — Pokédex par jeu ✅ (13 sept. 2026)

- Liste des jeux (par génération) → Pokédex du jeu (grille avec sprites, numéro régional, types)
- Fiche Pokémon : types, jeux où il est disponible, lieux de rencontre
- ✔ Tous les dex `is_main_series` navigables
- Routes : `/jeux`, `/jeux/[version]`, `/jeux/[version]/[dex]`, `/pokemon/[id]` ; versions japonaises masquées, Colosseum/XD affichent le dex national
- Cache Components activé (`cacheComponents: true`) : les fonctions de `src/lib/data/*` sont en `use cache` + `cacheTag("reference")`, à invalider après un import (voir phase 8)

### Phase 3 — Recherche ✅ (13 sept. 2026)

- Barre de recherche unifiée : Pokémon (FR/EN), jeu, lieu
- Index en mémoire (≈ 2 200 libellés) chargé par une fonction `use cache`, normalisation accents/casse/apostrophes et classement en JS (`src/lib/search.ts`) — pas d'extension Postgres nécessaire
- ✔ « salam » trouve Salamèche, « route 1 » liste les Route 1 de chaque région
- Bonus : page lieu `/lieux/[slug]` (jeux où le lieu a des rencontres, nombre d'espèces) ; barre de recherche dans l'en-tête

### Phase 4 — Rencontres jeu × lieu (feature clé) ✅ (13 sept. 2026)

- `/rencontres` (jeu) → `/rencontres/[jeu]` (lieux par région, filtre texte, nombre d'espèces) → `/rencontres/[jeu]/[lieu]` : tableau par sous-zone Pokémon | Méthode | Niveaux | Taux par version | Conditions
- Taux = somme des slots d'un même Pokémon (Chenipotte 20 + 10 + 10 + 5 = 45 %) ; versions jumelles côte à côte (Rubis | Saphir), niveaux détaillés par version s'ils diffèrent ; fréquence globale de la zone (`LocationAreaEncounterRate`) affichée par méthode
- Conditions fusionnées côté serveur (`collapseConditionRows`) : « matin + journée + nuit » à taux égal → sans condition, sinon « Le matin / La nuit » ; libellés français maintenus à la main pour les ~200 valeurs que PokeAPI ne traduit pas (météo, raids, échanges…)
- Filtres client instantanés : versions du groupe / ce jeu seulement, méthodes, masquer les cannes ; sous-zones repliables (au-delà de 200 lignes, seule la principale est ouverte — Terres Sauvages)
- Une ligne par espèce : si elle se trouve de plusieurs façons (méthodes, formes, conditions), ligne résumé (méthodes, plage de niveaux et de taux) dépliable en sous-lignes ; les noms de forme des formes par défaut (Bargantua « Motif Rouge ») n'apparaissent que dans ces sous-lignes
- Jeux sans données : carte inactive sur `/rencontres`, message sur les pages ; lieux fictifs PokeAPI (`unknown-all-*`) masqués partout
- `POST /api/revalidate` (prévu en phase 8) livré dès maintenant : indispensable après un import, y compris en dev
- ✔ Route 101 / Route 119 identiques au site de référence ; Épée/Bouclier (Prairie Entre-Ponts, antres Dynamax) et HGSS (heure, radio, essaims) OK

### Phase 5 — Authentification ✅ (13 sept. 2026)

- Better Auth (e-mail + mot de passe) piloté par des Server Actions (`src/lib/auth-actions.ts`) : `/inscription`, `/connexion?next=`, déconnexion depuis l'en-tête, `/compte` (e-mail, date d'inscription, modification du pseudo, compteurs captures / shasses / shinies)
- Validation Zod et messages d'erreur en français (codes Better Auth traduits) ; les formulaires fonctionnent sans JavaScript
- `src/lib/session.ts` : `getCurrentUser()` (dédupliqué par requête, cookies posés pendant une action pris en compte) et `requireUser(next)` qui redirige vers la connexion ; `/captures` et `/shiny` protégées, toutes les données de référence restent publiques
- Cache Components : la session se lit dans un `<Suspense>` (menu de l'en-tête, pages protégées), toutes les pages restent en pré-rendu partiel
- ✔ Deux comptes ne voient pas les données l'un de l'autre (capture ajoutée à l'un, compteur à 0 chez l'autre) ; mauvais mot de passe, e-mail déjà pris et mots de passe différents affichent l'erreur sans perdre la saisie

### Phase 6 — Suivi des captures ✅ (13 sept. 2026)

- Pokédex d'un jeu (`/jeux/[jeu]`) : case « attrapé » sur chaque carte (Server Action `toggleCaptureAction`, UI optimiste avec retour arrière si le serveur refuse), barre d'avancement, filtres Tous / Attrapés / Manquants ; sans compte, invitation à se connecter. La grille est streamée dans un `<Suspense>` (elle dépend de la session), le reste de la page reste statique
- `/captures` (« Mes jeux ») : un bloc par jeu commencé avec l'avancement de chaque Pokédex (Épée : Galar, Isolarmure, Couronneige), puis les autres jeux à commencer
- `/captures/[jeu]?dex=` : liste des manquants avec où les trouver (3 premiers lieux, méthodes, niveaux, lien vers le tableau des rencontres), cochable sur place ; onglet Attrapés ; message honnête pour les jeux sans rencontres
- Fiche Pokémon : puces « Mes captures » (un jeu par puce, cochable)
- Les versions DLC de PokeAPI (Isolarmure, Couronneige, Masque Turquoise, Disque Indigo, Méga-Dimension — `DLC_BASE_VERSION`) sont rattachées à leur jeu de base : elles n'apparaissent pas comme des jeux à cocher, mais leurs lieux alimentent la liste des manquants du jeu de base
- Données utilisateur dans `src/lib/data/captures.ts`, lues à la requête (jamais `use cache`) ; index « espèce → lieux » par jeu en cache (`getVersionSpeciesLocations`)
- ✔ Pikachu coché dans Rouge (grille) et dans Jaune (fiche) apparaît dans les deux blocs de `/captures` ; Carapuce coché depuis la liste des manquants disparaît de la liste et le compteur passe à 4 / 151 ; persistance vérifiée en base

### Phase 7 — Shiny ✅ (14 sept. 2026)

- `/shiny` : shasses en cours regroupées par jeu (carte avec +1 rapide), shasses en pause (Reprendre / Supprimer), aperçu des derniers shinies
- `/shiny/nouvelle` (`?espece=&jeu=` pour présélectionner depuis une fiche) : Pokémon (recherche avec suggestions, `searchSpeciesAction`), jeu, méthode libre (suggestions), rencontres déjà faites
- `/shiny/shasse/[id]` : compteur −1 / +1, saisie directe, clavier (+ / Espace / ↑ et − / ↓), pause, suppression ; « Shiny trouvé ! » → formulaire (surnom, date, note) qui clôture la shasse en `ShinyCapture` avec le compte affiché
- Sauvegarde du compteur : valeur absolue envoyée après 600 ms sans clic (`setHuntCountAction`, une requête à la fois) ; si l'onglet passe en arrière-plan avant, `navigator.sendBeacon` vers `POST /api/shiny/count` (même origine, session vérifiée). En cas d'échec le compte local est conservé et on propose de réessayer
- `/shiny/galerie` : shinies par jeu (surnom, méthode, rencontres, date, note), suppression avec confirmation ; `/shiny/ajouter` pour un shiny obtenu sans shasse
- Fiche Pokémon : section « Shiny » (shasses en cours, shinies obtenus, liens Lancer une shasse / Ajouter un shiny)
- Données utilisateur dans `src/lib/data/shiny.ts` (sans cache, chaque écriture filtrée sur `userId`)
- ✔ Deux shasses Pikachu en parallèle (Rouge 251, Jaune 40) listées sous leur jeu avec des compteurs indépendants ; 5 clics rapides = 1 requête ; beacon vérifié en base ; clôture à 254 rencontres (le +1 fait juste avant l'envoi est pris en compte) → galerie

### Phase 8 — Finitions & déploiement ✅ (14 sept. 2026, mise en ligne à faire par toi)

- Responsive mobile : en-tête compact (navigation sur une seconde ligne défilable, section courante en évidence, recherche réduite à un bouton vers `/recherche`, déconnexion depuis « Mon compte ») ; tableau des rencontres sans colonne Méthode sur petit écran (la méthode passe sous le nom), première colonne figée au défilement horizontal ; cases « attrapé » plus grandes au doigt ; raccourcis clavier du compteur masqués sur mobile
- `usePathname` dans l'en-tête suspend au pré-rendu des routes à paramètre inconnu → `NavLinks` sous `<Suspense>` avec une version sans section active en repli
- Déploiement Vercel + Neon documenté dans le README : `vercel-build` (`prisma migrate deploy && next build`), variables d'env, base à migrer et remplir avant le premier build (les Pokédex sont pré-rendus), `BETTER_AUTH_URL` avec repli sur `VERCEL_URL` pour les prévisualisations
- GitHub Actions : `ci.yml` (lint + types à chaque push) et `import-data.yml` (import PokeAPI sur la base de prod à la demande, puis `POST /api/revalidate` avec `REVALIDATE_SECRET`)
- ✔ URL publique : à valider après la mise en ligne (comptes Vercel/Neon et secrets à créer de ton côté)

### Phase 9 — Hub par jeu ✅ (7 déc. 2026, PR #1)

L'app s'organise autour du jeu choisi sur l'accueil : `/jeu/[slug]` donne un résumé et trois onglets.

- Connexion obligatoire : `src/proxy.ts` renvoie vers `/connexion?next=` sans cookie de session (contrôle optimiste) ; la vérification sûre reste dans `requireUser` / `getCurrentUser`. Bouton « afficher le mot de passe », déconnexion dans l'en-tête
- Layout `/jeu/[slug]` : en-tête à la teinte et à la mascotte du jeu (comme l'accueil), onglets Résumé · Living dex · Shiny dex · Équipe (rangée sous l'en-tête dès la tablette, barre fixe en bas sur mobile) ; pas d'équipe pour le National
- Résumé : une carte par fonctionnalité avec son avancement (barres par Pokédex, shasses en cours, dernière équipe)
- Living dex (`/jeu/[slug]/captures?dex=`) : trois vues au choix, mémorisé dans le navigateur (store `living-dex-store.ts`) — **Mosaïque** (par défaut : tout le Pokédex en sprites, manquants estompés, panneau de détail collant), **Boîtes** (boîtes de 30 en silhouettes, carte des boîtes, ouvertes sur la boîte du Pokémon sélectionné) et **Itinéraire** (lieux dans l'ordre du jeu, « Prochain arrêt », groupe « Hors des hautes herbes ») ; recherche, filtres et « Coche rapide » communs ; sur mobile, le panneau s'ouvre en tiroir. Au National, lecture seule (« attrapé dans : … », une espèce compte dès qu'elle l'est dans un jeu), sans itinéraire
- Shiny dex (`/jeu/[slug]/shiny?dex=`) : shasses en cours du jeu, puis le Pokédex en chromatique avec les vues du living dex sauf l'itinéraire (Mosaïque, Boîtes ; vue mémorisée à part ; étoile sur les shasses en cours, « Shasser » dans le panneau) (cocher = shiny sans détails ; décocher supprime les shinies du jeu et leurs shasses, confirmation s'ils ont des détails ; « Shasser » prérempli avec la forme affichée). Mode spoiler (store `spoiler-store.ts`, masqué par défaut) : un shiny pas encore obtenu s'affiche en sprite normal partout (`SpoilerSprite`)
- Formes : shasses et shinies enregistrent la forme (`pokemonId`) ; les sélecteurs de Pokémon proposent les formes jouables (hors Méga / Gigamax)
- Équipes (`/jeu/[slug]/equipe`, `/nouvelle`, `/[id]`) : plusieurs équipes nommées par jeu, builder de la page Équipe réutilisé, sauvegarde explicite (jamais automatique), modifications en cours conservées dans l'URL, copie et suppression ; le lien copié ouvre une nouvelle équipe préremplie
- Shasses dans le jeu : `/jeu/[slug]/shiny/nouvelle?espece=&forme=` (jeu fixé ; choix du jeu au National) et `/jeu/[slug]/shiny/shasse/[id]` (redirige vers le jeu de la shasse) ; création → la shasse, clôture et suppression → shiny dex du jeu. Liens centralisés dans `huntHref` / `newHuntHref` (`src/lib/shiny.ts`) ; la fiche Pokémon lance la shasse dans le jeu en cours
- Ajout d'un shiny sans shasse : `/jeu/[slug]/shiny/ajouter?espece=` (jeu fixé ; choix au National), ouvert depuis le shiny dex ou la fiche Pokémon (jeu en cours) ; retour au shiny dex du jeu du shiny. Shasses en pause listées dans le shiny dex (Reprendre / Supprimer). Suppression d'un shiny précis depuis la fiche Pokémon
- `/compte` (pseudo, déconnexion) : bouton dans la coque de l'en-tête
- Anciennes routes supprimées (`/captures`, `/shiny`, `/equipe`, `/pokedex`, `/recherche`, `/jeux`) : 404, sans redirection. Restent hors hub : fiche Pokémon, `/rencontres` et `/lieux`
- `/shiny/galerie` non reprise : le shiny dex montre ce qui est obtenu, la fiche Pokémon le détail de chaque shiny (date, rencontres, surnom, suppression). La méthode et la note d'un shiny sans shasse sont enregistrées mais plus affichées nulle part
- ✔ Vérifié connecté le 7 déc. 2026 (compte de test `test-claude@example.test`, conservé pour les tests) : coches living dex / shiny dex, mode spoiler, shasse d'une forme régionale, cycle de vie d'une équipe (création, sauvegarde, rechargement avec modifications, copie, suppression)

### Phase 10 — Compagnon de partie (itinéraire) ✅ (9 déc. 2026)

But : pouvoir garder l'appli ouverte à côté de sa partie. La vue **Itinéraire** du living dex (`/jeu/[slug]/captures`) devient l'outil qui suit le parcours du joueur dans le jeu et remplace `/rencontres`.

- **Zones découpées** : chaque lieu est divisé en ses sous-zones (`LocationArea` : « 1F », « rive nord »…), comme sur `/rencontres/[jeu]/[lieu]` ; une sous-zone sans Pokémon du Pokédex filtré n'apparaît pas
- **Taux de rencontre** : pourcentage de chance de tomber sur le Pokémon dans la zone, par méthode (somme des slots, comme en phase 4 : Chenipotte 20 + 10 + 10 + 5 = 45 %) ; conditions (heure, saison…) affichées quand le taux en dépend
- **Filtres par méthode** : hautes herbes, surf, canne, super canne, méga canne, éclate-roc… ; puces cochables, choix mémorisé avec la vue (`living-dex-store.ts`)
- **Starters** : une fois un starter coché, les deux autres ne sont plus proposés à la capture dans le jeu (grisés, avec « starter non choisi »). PokeAPI ne marque pas les starters : liste par jeu tenue à la main (comme les mascottes de l'accueil). Les Pokémon cadeaux (œuf, PNJ) restent dans « Hors des hautes herbes »
- **Lien avec l'équipe** (`/jeu/[slug]/equipe`) :
  - l'itinéraire signale les lieux où capturer un membre de l'équipe **ou une de ses pré-évolutions** (badge sur la zone et sur le sprite, filtre « Mon équipe »)
  - capturer une pré-évolution coche le stade le plus évolué **sans dépasser celui de l'équipe** : Pichu capturé, Pikachu dans l'équipe → Pikachu est coché (pas Raichu) ; Raichu dans l'équipe → Raichu est coché
  - la pré-évolution elle-même reste à cocher à part pour le living dex
- **Panneau du living dex** (`living-dex-panel.tsx`) : le lien « + N autres lieux · voir la fiche » devient un bouton qui déplie les lieux masqués sur place ; les lieux du panneau mènent à la zone dans l'itinéraire au lieu de `/rencontres`
- **« Ajouter un shiny » avec la forme** : le lien de la fiche Pokémon (`AddShinyLink`, `addShinyHref`) ne transmet que l'espèce ; il doit passer la forme (`&forme=`) comme « Shasser », pour qu'un Rattata d'Alola ne soit pas prérempli en Rattata de Kanto
- **Suppression de `/rencontres`** (et `/rencontres/[jeu]/[lieu]`) une fois l'itinéraire au même niveau : 404 sans redirection, comme les anciennes routes de la phase 9. Liens à reprendre : fiche Pokémon, `/lieux/[slug]`, sélecteur de lieu, panneau
- ✔ Vérifié sur Lune (9 déc. 2026) : Route 1 découpée avec les bons taux, filtre « canne » seul, starter choisi qui grise les deux autres, Pichu capturé qui coche Pikachu de l'équipe

À trancher avant de commencer :
- Quelle équipe suivre quand il y en a plusieurs dans le jeu (la dernière modifiée, ou une équipe « active » à choisir) ?
- Que devient `/lieux/[slug]` sans `/rencontres` (supprimée aussi, ou réduite à la liste des jeux qui renvoie vers l'itinéraire) ?
- Les jeux où les starters d'autres régions s'obtiennent plus tard (X/Y, Soleil/Lune…) : seuls les starters du choix initial s'excluent

### Phase 11 — Optimisation & performances 📋

Mesurer d'abord, optimiser ensuite : chaque chantier part d'un chiffre avant / après.

- **État des lieux** : Lighthouse (mobile) sur l'accueil, le living dex, le shiny dex et l'équipe ; taille des bundles JS (`next build`, analyse des chunks) ; temps des requêtes Prisma les plus lourdes ; nombre de requêtes par page
- **Pistes à vérifier** (non mesurées pour l'instant) :
  - données envoyées au client par le living dex (tout le Pokédex avec les lieux de chaque espèce, ×2 avec le shiny dex) : à alléger ou charger à la demande
  - rendu des grandes grilles (400+ sprites en Mosaïque, National 1 025) : virtualisation ou rendu progressif, `loading="lazy"`, sprites en planche ou en AVIF/WebP
  - cache : vérifier que les données de référence restent en `use cache` et que seules les données utilisateur partent à la requête ; pré-rendu partiel préservé sur les pages du hub
  - requêtes Prisma : `select` au plus juste, index manquants, requêtes en double dans une même page
  - interactions : temps de réponse des coches (UI optimiste), re-rendus du panneau et des filtres
- **Bugs de la fiche Pokémon** (`/pokemon/[id]`) :
  - **Forme d'une évolution choisie dans l'arbre** : sur la fiche d'un stade inférieur, cliquer une forme d'un stade supérieur (`SpeciesFamily`) ne met à jour que l'en-tête ; « Dans les Pokédex », « Mes captures », « Shiny » et « Où le trouver » restent ceux de l'espèce de la page. Ces sections sont rendues côté serveur pour l'`id` de l'URL, alors que la sélection n'est qu'un état client (`selectedKey`). Piste : que la sélection d'un autre stade change l'URL (`/pokemon/[id]?forme=`), ou que toutes les sections suivent la sélection
  - **Captures périmées après le living dex** : une capture cochée ou décochée sur `/jeu/[slug]/captures` n'apparaît pas sur la fiche du Pokémon tant qu'on ne rafraîchit pas la page. À vérifier : la fiche est resservie depuis le cache du routeur client (ou un cache serveur) sans être invalidée par l'action de capture (`refresh()` / `revalidatePath` / tag manquant)
- **Réflexion : où vivent les données côté client** (ouverte par le bug précédent) : aujourd'hui chaque page relit les données utilisateur côté serveur, et les stores Zustand ne gardent que des préférences (jeu, vue, spoiler). Étudier un **store utilisateur** (captures, shinies, shasses, équipes) partagé entre les pages et mis à jour par les actions, à côté d'un **store des données de jeu** (Pokédex, formes, lieux du jeu choisi) chargé une fois. À comparer avec l'invalidation propre du cache Next (tags par utilisateur) : fraîcheur des données entre onglets, poids envoyé au client, compatibilité avec le pré-rendu partiel et `use cache`
- ✔ Objectifs à fixer après l'état des lieux (ex. LCP mobile < 2,5 s, JS du living dex divisé par deux)

### Phase 12 — Retravail des formes de Pokémon 📋

- Retravailler la gestion des formes de Pokémon (détail à définir)

## 4. Plus tard (hors v1)

- Deuxième source de rencontres pour BDSP / PLA / ÉV / Z-A (PKHeX MIT pour lieux+niveaux, ou CSV maison contributif)
- Formes alternatives (régionales, Méga…) dans le Pokédex (déjà gérées pour les shasses et shinies)
- Shiny-lock : PokeAPI n'a pas la donnée, liste à tenir à la main (comme les mascottes de l'accueil)
- Odds shiny affichés selon la méthode et le jeu
- Mise en ligne Vercel + Neon (prête depuis la phase 8, comptes et secrets à créer)
- Export/import des données utilisateur
- Bilingue FR/EN

## 5. Risques identifiés

- **Mises à jour PokeAPI** : le format CSV est stable depuis des années, mais l'ETL doit être tolérant (colonnes ajoutées) et versionné.
- **Rencontres partielles Gen 6–7** : afficher ce qui existe, sans prétendre à l'exhaustivité (badge « données partielles » par jeu).
- **Volume** : ~117 k rencontres + ~112 k conditions → trivial pour Postgres, mais l'import doit être batché.
