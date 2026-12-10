// Taux de rencontre et libellés de zones, partagés entre les requêtes (features/living-dex/data/encounters.ts) et l'itinéraire.

/** Valeur d'une condition de rencontre (« Matin », « Radio éteinte »…) attachée à un slot. */
export type SlotCondition = { id: number; conditionId: number; conditionSlug: string; nameFr: string; isDefault: boolean };

/** Conditions que le jeu fait varier seul (pas le joueur) : on montre leur effet même sur leur valeur par défaut. */
const NATURAL_CONDITIONS = new Set(["time"]);

/** Slots cumulés d'une espèce dans une zone, pour une méthode et une combinaison de conditions. */
export type AreaSlot = { methodSlug: string; method: string; order: number; values: SlotCondition[]; rate: number };

/**
 * Taux d'une méthode dans une zone. `when` liste les conditions dont le taux dépend (« Matin / Jour ») ;
 * `null` quand le taux est le même dans tous les cas.
 */
export type MethodRate = { methodSlug: string; method: string; order: number; rate: number; when: string | null };

/**
 * Résume les slots d'une espèce dans une zone, méthode par méthode. PokeAPI attache des conditions à certains slots
 * seulement (heure, radio, essaim…) : pour chaque état possible du jeu (combinaison des valeurs rencontrées dans la
 * zone pour cette méthode, `present`), le taux est la somme des slots dont toutes les conditions sont remplies.
 * Seules les conditions qui changent le taux de l'espèce s'affichent : « 55 % (Le matin / La journée) »,
 * « 10 % (La nuit), 5 % (Le matin / La journée) ». Un état où l'espèce n'apparaît pas (0 %) n'est pas listé.
 * Les conditions que le joueur déclenche (essaim, Poké Radar, cartouche GBA, radio…) restent sur leur valeur par
 * défaut, sauf celles qui font apparaître l'espèce : un Pokémon d'essaim affiche « Pendant un essaim », mais l'essaim
 * ne détaille pas les taux de tous les autres.
 */
export function summarizeRates(slots: AreaSlot[], present: Map<string, SlotCondition[]>): MethodRate[] {
  const byMethod = new Map<string, AreaSlot[]>();
  for (const slot of slots) byMethod.set(slot.methodSlug, [...(byMethod.get(slot.methodSlug) ?? []), slot]);

  return [...byMethod.values()]
    .sort((a, b) => a[0].order - b[0].order)
    .flatMap((variants): MethodRate[] => {
      const { methodSlug, method, order } = variants[0];
      const base = { methodSlug, method, order };

      // Valeurs possibles de chaque condition : celles de la zone, plus celles des slots de l'espèce par sécurité.
      const values = new Map<number, SlotCondition>();
      for (const value of [...(present.get(methodSlug) ?? []), ...variants.flatMap((v) => v.values)]) values.set(value.id, value);
      const own = new Set(variants.flatMap((v) => v.values.map((value) => value.id)));
      const conditions = new Map<number, SlotCondition[]>();
      for (const value of [...values.values()].sort((a, b) => a.id - b.id)) {
        conditions.set(value.conditionId, [...(conditions.get(value.conditionId) ?? []), value]);
      }
      // Conditions du joueur fixées à leur valeur par défaut ; ouvertes à celles de l'espèce si elle n'apparaît pas sans.
      const playerConditions = [...conditions.entries()].filter(
        ([, list]) => !NATURAL_CONDITIONS.has(list[0].conditionSlug) && list.some((v) => v.isDefault),
      );
      const appearsByDefault = variants.some((v) =>
        v.values.every((value) => value.isDefault || !playerConditions.some(([id]) => id === value.conditionId)),
      );
      for (const [id, list] of playerConditions) {
        conditions.set(id, list.filter((v) => v.isDefault || (!appearsByDefault && own.has(v.id))));
      }
      const conditionIds = [...conditions.keys()].sort((a, b) => a - b);
      if (conditionIds.length === 0) return [{ ...base, rate: variants.reduce((sum, v) => sum + v.rate, 0), when: null }];

      // Tous les états du jeu (une valeur par condition) et le taux de l'espèce dans chacun.
      let states: SlotCondition[][] = [[]];
      for (const id of conditionIds) states = states.flatMap((state) => conditions.get(id)!.map((value) => [...state, value]));
      const rateOf = (state: SlotCondition[]) =>
        variants.filter((v) => v.values.every((value) => state.some((s) => s.id === value.id))).reduce((sum, v) => sum + v.rate, 0);
      const rated = states.map((state) => ({ state, rate: rateOf(state) }));

      // Une condition compte si changer sa seule valeur change le taux.
      const influential = conditionIds.filter((id, i) => {
        const byRest = new Map<string, Set<number>>();
        for (const { state, rate } of rated) {
          const key = state.filter((_, j) => j !== i).map((v) => v.id).join(".");
          byRest.set(key, (byRest.get(key) ?? new Set()).add(rate));
        }
        return [...byRest.values()].some((rates) => rates.size > 1);
      });
      if (influential.length === 0) return [{ ...base, rate: rated[0].rate, when: null }];

      // États réduits aux conditions qui comptent, regroupés par taux (du plus fréquent au plus rare).
      const keep = influential.map((id) => conditionIds.indexOf(id));
      const byRate = new Map<number, Map<string, SlotCondition[]>>();
      for (const { state, rate } of rated) {
        if (rate === 0) continue;
        const reduced = keep.map((i) => state[i]);
        const group = byRate.get(rate) ?? new Map<string, SlotCondition[]>();
        group.set(reduced.map((v) => v.id).join("."), reduced);
        byRate.set(rate, group);
      }
      return [...byRate.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([rate, group]) => ({ ...base, rate, when: describeStates([...group.values()], keep.length, conditions, influential) }));
    });
}

/**
 * Libellé d'un groupe d'états au même taux. Quand le groupe couvre toutes les combinaisons de ses valeurs, une
 * condition à la fois : « Le matin / La journée, En écoutant Radio Hoenn / En écoutant Radio Sinnoh » ; une condition
 * à toutes ses valeurs disparaît, et l'état par défaut seul (radio éteinte, pas d'essaim) aussi. Sinon, état par état.
 */
function describeStates(states: SlotCondition[][], size: number, conditions: Map<number, SlotCondition[]>, ids: number[]): string | null {
  const perCondition = Array.from({ length: size }, (_, i) => {
    const seen = new Map<number, SlotCondition>();
    for (const state of states) seen.set(state[i].id, state[i]);
    return [...seen.values()].sort((a, b) => a.id - b.id);
  });
  const isProduct = perCondition.reduce((product, values) => product * values.length, 1) === states.length;
  if (!isProduct) return states.map((state) => state.map((v) => v.nameFr).join(", ")).join(" / ");
  const parts = perCondition
    .filter((values, i) => values.length < conditions.get(ids[i])!.length && !(values.length === 1 && values[0].isDefault))
    .map((values) => values.map((v) => v.nameFr).join(" / "));
  return parts.length > 0 ? parts.join(", ") : null;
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
