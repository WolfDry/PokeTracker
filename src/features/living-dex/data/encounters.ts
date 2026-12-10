"use cache";

import { cacheLife, cacheTag } from "next/cache";
import { dlcVersionSlugs, HIDDEN_LOCATION_PREFIX } from "@/features/games/data/filters";
import { getVersionBySlug } from "@/features/games/data/games";
import { locationRanks } from "@/features/living-dex/data/location-order";
import {
  type AreaSlot,
  areaLabel,
  type MethodRate,
  type SlotCondition,
  summarizeRates,
} from "@/features/living-dex/lib/encounters";
import { prisma } from "@/server/db";

// Rencontres jeu × lieu. Tout est en `use cache` : les données ne changent qu'à l'import
// (après un import, relancer `next dev` ou appeler /api/revalidate en prod).

export type VersionLocation = {
  id: number;
  slug: string;
  nameFr: string;
  areaCount: number;
  speciesCount: number;
};

export type VersionLocationGroup = { region: string; locations: VersionLocation[] };

/** Lieux d'un jeu où l'on rencontre des Pokémon, regroupés par région, dans l'ordre où on les découvre dans le jeu. */
export async function getVersionLocations(versionSlug: string) {
  cacheLife("max");
  cacheTag("reference");

  const version = await getVersionBySlug(versionSlug);
  if (!version) return null;

  const rows = await prisma.$queryRaw<(VersionLocation & { region: string | null })[]>`
    SELECT l.id, l.slug, l."nameFr", r."nameFr" AS region,
      COUNT(DISTINCT la.id)::int AS "areaCount",
      COUNT(DISTINCT p."speciesId")::int AS "speciesCount"
    FROM "Encounter" e
    JOIN "LocationArea" la ON la.id = e."locationAreaId"
    JOIN "Location" l ON l.id = la."locationId"
    LEFT JOIN "Region" r ON r.id = l."regionId"
    JOIN "Pokemon" p ON p.id = e."pokemonId"
    WHERE e."versionId" = ${version.id} AND l.slug NOT LIKE ${HIDDEN_LOCATION_PREFIX + "%"}
    GROUP BY l.id, r."nameFr"`;

  const byRegion = new Map<string, VersionLocation[]>();
  for (const { region, ...location } of rows) {
    const key = region ?? "Autres lieux";
    byRegion.set(key, [...(byRegion.get(key) ?? []), location]);
  }
  // Ordre de progression du jeu ; les lieux absents de la liste ensuite, par ordre alphabétique (Route 2 avant Route 10).
  const ranks = locationRanks(version.versionGroupSlug);
  const rank = (location: VersionLocation) => ranks.get(location.slug) ?? ranks.size;
  const collator = new Intl.Collator("fr", { numeric: true });
  const groups: VersionLocationGroup[] = [...byRegion.entries()]
    .map(([region, locations]) => ({ region, locations: locations.sort((a, b) => rank(a) - rank(b) || collator.compare(a.nameFr, b.nameFr)) }))
    // Région principale du jeu d'abord (celle avec le plus de lieux), puis les autres.
    .sort((a, b) => b.locations.length - a.locations.length);

  return { version, groups, locationCount: rows.length };
}

/** Sous-zone d'un lieu où l'on rencontre l'espèce : « 1er ét. », « Zone 1 »… ; `label` vide pour la zone principale. */
export type SpeciesArea = {
  id: number;
  label: string | null;
  methods: string[];
  /** Chance de rencontrer l'espèce dans la zone, par méthode (slots cumulés), avec les conditions dont elle dépend. */
  rates: MethodRate[];
  minLevel: number;
  maxLevel: number;
};

export type SpeciesLocation = {
  id: number;
  slug: string;
  nameFr: string;
  /** Version qui porte la table de rencontre (le jeu de base, ou son extension pour un lieu de DLC). */
  versionSlug: string;
  methods: string[];
  minLevel: number;
  maxLevel: number;
  /** Sous-zones du lieu où l'on rencontre l'espèce : la zone principale d'abord, puis par id. */
  areas: SpeciesArea[];
};

/**
 * Index « espèce → lieux » d'un jeu, pour lister les Pokémon manquants avec où les trouver.
 * Toutes les formes confondues, extensions du jeu incluses (Épée ⊃ Isolarmure, Couronneige) ;
 * méthodes dans l'ordre PokeAPI, niveaux min/max tous lieux, puis le détail par sous-zone.
 */
export async function getVersionSpeciesLocations(versionId: number): Promise<Record<number, SpeciesLocation[]>> {
  cacheLife("max");
  cacheTag("reference");

  const version = await prisma.version.findUnique({ where: { id: versionId }, select: { slug: true } });
  if (!version) return {};

  const encounters = await prisma.encounter.findMany({
    where: {
      version: { slug: { in: [version.slug, ...dlcVersionSlugs(version.slug)] } },
      locationArea: { location: { slug: { not: { startsWith: HIDDEN_LOCATION_PREFIX } } } },
    },
    select: {
      minLevel: true,
      maxLevel: true,
      pokemon: { select: { speciesId: true } },
      rarity: true,
      method: { select: { slug: true, nameFr: true, order: true } },
      conditions: { select: { conditionValue: { select: { id: true, conditionId: true, nameFr: true, isDefault: true, condition: { select: { slug: true } } } } } },
      version: { select: { slug: true } },
      locationArea: { select: { id: true, slug: true, nameFr: true, location: { select: { id: true, slug: true, nameFr: true } } } },
    },
  });

  type ConditionLink = (typeof encounters)[number]["conditions"][number];
  const slotConditions = (links: ConditionLink[]): SlotCondition[] =>
    links.map(({ conditionValue: { condition, ...value } }) => ({ ...value, conditionSlug: condition.slug }));

  // Valeurs des conditions rencontrées par zone et par méthode, tous Pokémon confondus : « Le matin » ne s'affiche que
  // si la zone a aussi des rencontres à d'autres heures.
  const presentByArea = new Map<number, Map<string, SlotCondition[]>>();
  for (const e of encounters) {
    const byMethod = presentByArea.get(e.locationArea.id) ?? new Map<string, SlotCondition[]>();
    const list = byMethod.get(e.method.slug) ?? [];
    for (const value of slotConditions(e.conditions)) if (!list.some((v) => v.id === value.id)) list.push(value);
    byMethod.set(e.method.slug, list);
    presentByArea.set(e.locationArea.id, byMethod);
  }

  type AreaAcc = Omit<SpeciesArea, "methods" | "rates"> & { methodOrder: Map<string, number>; slots: Map<string, AreaSlot> };
  type Acc = Omit<SpeciesLocation, "areas"> & { methodOrder: Map<string, number>; areas: Map<number, AreaAcc> };
  const bySpecies = new Map<number, Map<number, Acc>>();
  for (const e of encounters) {
    const locations = bySpecies.get(e.pokemon.speciesId) ?? new Map<number, Acc>();
    const location = e.locationArea.location;
    const entry = locations.get(location.id) ?? {
      ...location,
      versionSlug: e.version.slug,
      methods: [],
      methodOrder: new Map(),
      minLevel: e.minLevel,
      maxLevel: e.maxLevel,
      areas: new Map(),
    };
    // Un lieu présent dans le jeu de base et une extension : on renvoie vers le jeu de base.
    if (e.version.slug === version.slug) entry.versionSlug = version.slug;
    entry.methodOrder.set(e.method.nameFr, e.method.order);
    entry.minLevel = Math.min(entry.minLevel, e.minLevel);
    entry.maxLevel = Math.max(entry.maxLevel, e.maxLevel);
    const area = entry.areas.get(e.locationArea.id) ?? {
      id: e.locationArea.id,
      label: areaLabel(e.locationArea, location.nameFr),
      methodOrder: new Map(),
      slots: new Map(),
      minLevel: e.minLevel,
      maxLevel: e.maxLevel,
    };
    // Plusieurs slots pour la même méthode et les mêmes conditions (Chenipotte 20 + 10 + 10 + 5) : on cumule.
    const values = slotConditions(e.conditions).sort((a, b) => a.id - b.id);
    const slotKey = `${e.method.nameFr}|${values.map((v) => v.id).join(".")}`;
    const slot = area.slots.get(slotKey) ?? { methodSlug: e.method.slug, method: e.method.nameFr, order: e.method.order, values, rate: 0 };
    slot.rate += e.rarity;
    area.slots.set(slotKey, slot);
    area.methodOrder.set(e.method.nameFr, e.method.order);
    area.minLevel = Math.min(area.minLevel, e.minLevel);
    area.maxLevel = Math.max(area.maxLevel, e.maxLevel);
    entry.areas.set(area.id, area);
    locations.set(location.id, entry);
    bySpecies.set(e.pokemon.speciesId, locations);
  }

  const collator = new Intl.Collator("fr", { numeric: true });
  const sortedMethods = (methodOrder: Map<string, number>) => [...methodOrder.entries()].sort((a, b) => a[1] - b[1]).map(([name]) => name);
  const index: Record<number, SpeciesLocation[]> = {};
  for (const [speciesId, locations] of bySpecies) {
    index[speciesId] = [...locations.values()]
      .sort((a, b) => collator.compare(a.nameFr, b.nameFr))
      .map(({ methodOrder, areas, ...location }) => ({
        ...location,
        methods: sortedMethods(methodOrder),
        // Zone principale d'abord, puis les sous-zones par id, comme le tableau d'un lieu.
        areas: [...areas.values()]
          .sort((a, b) => Number(a.label !== null) - Number(b.label !== null) || a.id - b.id)
          .map(({ methodOrder: areaMethods, slots, ...area }) => ({
            ...area,
            methods: sortedMethods(areaMethods),
            rates: summarizeRates([...slots.values()], presentByArea.get(area.id) ?? new Map()),
          })),
      }));
  }
  return index;
}
