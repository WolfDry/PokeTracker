// Types et helpers partagés (serveur + client) du tableau des rencontres.
// Les requêtes sont dans src/lib/data/encounters.ts.

/** Méthodes « canne » : un filtre dédié permet de les masquer d'un coup. */
export const ROD_METHOD_SLUGS = new Set(["old-rod", "good-rod", "super-rod", "super-rod-spots", "feebas-tile-fishing"]);

export type EncounterVersion = { id: number; slug: string; nameFr: string };
export type EncounterMethodRef = { id: number; slug: string; nameFr: string; order: number };
export type EncounterConditionRef = { id: number; conditionId: number; nameFr: string; isDefault: boolean };
/** `formNameFr` est `null` pour la forme par défaut, sauf si elle a un vrai nom (Bargantua « Motif Rouge ») : `isDefault` dit alors de ne pas l'afficher seul. */
export type EncounterPokemon = { speciesId: number; nameFr: string; formNameFr: string | null; isDefault: boolean };

/** Taux cumulé (%) et niveaux d'une ligne dans une version. Tuple pour alléger le transfert vers le client. */
export type LevelRate = [rate: number, minLevel: number, maxLevel: number];

export type EncounterRow = {
  pokemonId: number;
  methodId: number;
  /** Ids de `conditions` de la table (toutes requises). */
  conditionIds: number[];
  /** Groupes de valeurs alternatives d'une même condition (« Le matin / La nuit »). */
  alternatives: number[][];
  /** Aligné sur `versions` ; `null` si le Pokémon n'apparaît pas dans cette version. */
  byVersion: (LevelRate | null)[];
};

export type EncounterArea = {
  id: number;
  nameFr: string;
  /** Fréquence globale d'une méthode dans la zone, par version (ex. herbes hautes : 20). */
  rates: { methodId: number; versionId: number; rate: number }[];
  rows: EncounterRow[];
};

export type LocationEncounterTable = {
  versions: EncounterVersion[];
  methods: EncounterMethodRef[];
  conditions: Record<number, EncounterConditionRef>;
  pokemons: Record<number, EncounterPokemon>;
  areas: EncounterArea[];
};

/** "2–3", ou "5" quand min = max. */
export function formatLevels(minLevel: number, maxLevel: number) {
  return minLevel === maxLevel ? String(minLevel) : `${minLevel}–${maxLevel}`;
}

export type ConditionMeta = {
  /** valeur → condition (time-morning → time). */
  conditionOf: Map<number, number>;
  /** Valeurs « par défaut » (radio éteinte, pas d'essaim…), qui décrivent l'état normal du jeu. */
  defaults: Set<number>;
  /** Valeurs de chaque condition rencontrées dans ce lieu. */
  presentValues: Map<number, Set<number>>;
};

/**
 * Fusionne les lignes qui ne diffèrent que par les valeurs d'une même condition, à taux et niveaux égaux.
 * PokeAPI encode par exemple « Chétiflor 20 % le matin », « … la journée », « … la nuit (radio éteinte) » :
 * si toutes les valeurs de la condition présentes dans le lieu sont couvertes, la condition disparaît
 * (Chétiflor 20 %, sans condition) ; sinon elles sont regroupées en alternative (« Le matin / La nuit »).
 * Les valeurs par défaut des autres conditions n'empêchent pas la fusion.
 */
export function collapseConditionRows(rows: EncounterRow[], meta: ConditionMeta): EncounterRow[] {
  const signature = (row: EncounterRow) => `${row.pokemonId}|${row.methodId}|${JSON.stringify(row.byVersion)}`;
  const groups = new Map<string, EncounterRow[]>();
  for (const row of rows) groups.set(signature(row), [...(groups.get(signature(row)) ?? []), row]);

  const result: EncounterRow[] = [];
  for (let group of groups.values()) {
    const conditionIds = new Set(group.flatMap((row) => row.conditionIds.map((id) => meta.conditionOf.get(id)!)));
    for (const conditionId of [...conditionIds].sort((a, b) => a - b)) {
      const partitions = new Map<string, EncounterRow[]>();
      for (const row of group) {
        const rest = row.conditionIds.filter((id) => meta.conditionOf.get(id) !== conditionId);
        const key = `${rest.filter((id) => !meta.defaults.has(id)).join(".")}|${JSON.stringify(row.alternatives)}`;
        partitions.set(key, [...(partitions.get(key) ?? []), row]);
      }
      group = [...partitions.values()].map((partition) => {
        if (partition.length === 1) return partition[0];
        const values = new Set(partition.flatMap((row) => row.conditionIds.filter((id) => meta.conditionOf.get(id) === conditionId)));
        const covered = [...(meta.presentValues.get(conditionId) ?? [])].every((id) => values.has(id));
        // Conditions communes à toutes les lignes fusionnées (hors la condition en cours).
        const common = partition[0].conditionIds.filter(
          (id) => meta.conditionOf.get(id) !== conditionId && partition.every((row) => row.conditionIds.includes(id)),
        );
        const alternatives = covered ? partition[0].alternatives : [...partition[0].alternatives, [...values].sort((a, b) => a - b)];
        return { ...partition[0], conditionIds: common, alternatives };
      });
    }
    result.push(...group);
  }
  return result;
}

/** Slots cumulés d'une espèce dans une zone, pour une méthode et une combinaison de conditions. */
export type AreaSlot = { methodSlug: string; method: string; order: number; values: { id: number; nameFr: string }[]; rate: number };

/**
 * Taux d'une méthode dans une zone. `when` liste les conditions dont le taux dépend (« Matin / Jour ») ;
 * `null` quand le taux est le même dans tous les cas.
 */
export type MethodRate = { methodSlug: string; method: string; order: number; rate: number; when: string | null };

/**
 * Résume les slots d'une espèce dans une zone : un taux par méthode s'il ne dépend d'aucune condition, sinon un taux
 * par groupe de conditions (« 20 % Matin / Jour, 10 % Nuit »). Les conditions communes à tous les cas d'une méthode
 * (radio éteinte partout…) ne s'affichent pas.
 */
export function summarizeRates(slots: AreaSlot[]): MethodRate[] {
  const byMethod = new Map<string, AreaSlot[]>();
  for (const slot of slots) byMethod.set(slot.method, [...(byMethod.get(slot.method) ?? []), slot]);

  return [...byMethod.values()]
    .sort((a, b) => a[0].order - b[0].order)
    .flatMap((variants): MethodRate[] => {
      const { methodSlug, method, order } = variants[0];
      const rates = new Set(variants.map((v) => v.rate));
      if (rates.size === 1) return [{ methodSlug, method, order, rate: variants[0].rate, when: null }];
      // Seules les valeurs qui distinguent les cas entre eux décrivent quand le taux change.
      const common = variants[0].values.filter((value) => variants.every((v) => v.values.some((other) => other.id === value.id)));
      const label = (variant: AreaSlot) =>
        variant.values
          .filter((value) => !common.some((c) => c.id === value.id))
          .map((value) => value.nameFr)
          .join(", ") || "Autres cas";
      return [...rates]
        .sort((a, b) => b - a)
        .map((rate) => ({
          methodSlug,
          method,
          order,
          rate,
          when: [...new Set(variants.filter((v) => v.rate === rate).map(label))].join(" / "),
        }));
    });
}

/**
 * Sous-zones sans nom dans PokeAPI (surtout Alola) : libellé tiré de leur identifiant. Traductions faites à la main,
 * à reprendre si un nom officiel diffère.
 */
const AREA_SLUG_LABELS_FR: Record<string, string> = {
  "abandoned-site": "Site abandonné",
  "aether-house": "Maison Æther",
  "all-areas": "Toutes les zones",
  base: "Pied",
  beachfront: "Front de mer",
  cave: "Grotte",
  center: "Centre",
  cliff: "Falaise",
  crag: "Zone rocheuse",
  "dyes-house": "Maison de Dye",
  east: "Est",
  "east-cave": "Grotte est",
  "elite-four-defeated": "Après la Ligue",
  "farthest-hollow": "Cavité du fond",
  "fossil-restoration-center": "Centre de restauration des fossiles",
  "hauoli-outskirts": "Faubourgs d'Ekaeka",
  "huntail-boat": "Bateau Serpang",
  inside: "Intérieur",
  "low-tide": "Marée basse",
  north: "Nord",
  "north-oras": "Nord",
  northeast: "Nord-est",
  northwest: "Nord-ouest",
  "outer-cape": "Cap",
  outside: "Extérieur",
  "police-station": "Poste de police",
  "poni-island-reached": "Après l'arrivée à Poni",
  "rumination-field": "Champ de rumination",
  "shopping-district": "Quartier commerçant",
  south: "Sud",
  "south-oras": "Sud",
  "surf-association": "Association de surf",
  "throne-room": "Salle du trône",
  "totems-den": "Repaire du Totem",
  "trainers-school": "École des Dresseurs",
  "trial-site": "Lieu de l'épreuve",
  "ulaula-island-reached": "Après l'arrivée à Ula-Ula",
  "ultra-crater": "Ultra-Cratère",
  "ultra-deep-sea": "Ultra-Abysses",
  "ultra-desert": "Ultra-Désert",
  "ultra-forest": "Ultra-Forêt",
  "ultra-jungle": "Ultra-Jungle",
  "ultra-plant": "Ultra-Centrale",
  "ultra-ruin": "Ultra-Ruines",
  waterfall: "Cascade",
  west: "Ouest",
};

/** « 1f » → « RdC », « 3f » → « 2e ét. », « b1f » → « 1er s-sol », comme les noms français de PokeAPI. */
function floorLabel(slug: string): string | null {
  const match = /^(b?)(\d+)f$/.exec(slug);
  if (!match) return null;
  const level = Number(match[2]) - (match[1] ? 0 : 1);
  if (level === 0) return "RdC";
  return `${level}${level === 1 ? "er" : "e"} ${match[1] ? "s-sol" : "ét."}`;
}

/**
 * Nom court d'une sous-zone, sans le nom du lieu : « Mont Couronné (1er ét.) » → « 1er ét. »,
 * « Grand Marais Zone 1 » → « Zone 1 » ; sans nom, tiré de l'identifiant (« east » → « Est »).
 * `null` pour la zone principale (sans nom, au nom du lieu, ou « main »).
 */
export function areaLabel(area: { nameFr: string | null; slug: string | null }, locationNameFr: string): string | null {
  if (!area.nameFr) return area.slug ? (AREA_SLUG_LABELS_FR[area.slug] ?? floorLabel(area.slug)) : null;
  const rest = area.nameFr.startsWith(locationNameFr) ? area.nameFr.slice(locationNameFr.length) : area.nameFr;
  const label = rest
    .trim()
    .replace(/^[-–—,:]\s*/, "")
    .replace(/^\((.*)\)$/, "$1")
    .trim();
  return label || null;
}
