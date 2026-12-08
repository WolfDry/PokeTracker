"use cache";

import { cacheLife, cacheTag } from "next/cache";
import { dlcVersionSlugs, HIDDEN_LOCATION_PREFIX, humanizeSlug, isHiddenLocation, isHiddenVersion } from "@/lib/data/filters";
import { getVersionBySlug } from "@/lib/data/games";
import { locationRanks } from "@/lib/data/location-order";
import {
  type AreaSlot,
  areaLabel,
  collapseConditionRows,
  type ConditionMeta,
  type EncounterArea,
  type EncounterConditionRef,
  type EncounterMethodRef,
  type EncounterPokemon,
  type EncounterRow,
  type EncounterVersion,
  type LocationEncounterTable,
  type MethodRate,
  type SlotCondition,
  summarizeRates,
} from "@/lib/encounters";
import { prisma } from "@/lib/prisma";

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

/**
 * Tableau des rencontres d'un lieu pour un jeu et ses versions jumelles (même groupe) :
 * une ligne par Pokémon × méthode × conditions, avec le taux cumulé des slots et les niveaux par version.
 */
export async function getLocationEncounters(versionSlug: string, locationSlug: string) {
  cacheLife("max");
  cacheTag("reference");

  const version = await getVersionBySlug(versionSlug);
  if (!version || isHiddenLocation(locationSlug)) return null;
  const location = await prisma.location.findUnique({
    where: { slug: locationSlug },
    select: {
      id: true,
      slug: true,
      nameFr: true,
      region: { select: { nameFr: true } },
      areas: { orderBy: { id: "asc" }, select: { id: true, slug: true, nameFr: true } },
    },
  });
  if (!location) return null;

  // Le jeu demandé d'abord, puis ses jumelles.
  const versions: EncounterVersion[] = [
    { id: version.id, slug: version.slug, nameFr: version.nameFr },
    ...version.siblings.filter((v) => !isHiddenVersion(v.slug)),
  ];
  const versionIds = versions.map((v) => v.id);
  const areaIds = location.areas.map((a) => a.id);

  const [encounters, areaRates] = await Promise.all([
    prisma.encounter.findMany({
      where: { versionId: { in: versionIds }, locationAreaId: { in: areaIds } },
      select: {
        versionId: true,
        locationAreaId: true,
        rarity: true,
        minLevel: true,
        maxLevel: true,
        pokemon: { select: { id: true, speciesId: true, slug: true, isDefault: true, formNameFr: true, species: { select: { nameFr: true } } } },
        method: { select: { id: true, slug: true, nameFr: true, order: true } },
        conditions: { select: { conditionValue: { select: { id: true, conditionId: true, nameFr: true, isDefault: true } } } },
      },
    }),
    prisma.locationAreaEncounterRate.findMany({
      where: { versionId: { in: versionIds }, locationAreaId: { in: areaIds } },
      select: { locationAreaId: true, methodId: true, versionId: true, rate: true },
    }),
  ]);

  const methods = new Map<number, EncounterMethodRef>();
  const conditions: Record<number, EncounterConditionRef> = {};
  const pokemons: Record<number, EncounterPokemon> = {};
  const meta: ConditionMeta = { conditionOf: new Map(), defaults: new Set(), presentValues: new Map() };
  const rowsByArea = new Map<number, Map<string, EncounterRow>>();

  for (const e of encounters) {
    methods.set(e.method.id, e.method);
    pokemons[e.pokemon.id] ??= {
      speciesId: e.pokemon.speciesId,
      nameFr: e.pokemon.species.nameFr,
      formNameFr: e.pokemon.isDefault ? e.pokemon.formNameFr : (e.pokemon.formNameFr ?? humanizeSlug(e.pokemon.slug)),
      isDefault: e.pokemon.isDefault,
    };
    const conditionIds = e.conditions
      .map((c) => c.conditionValue)
      .map((value) => {
        conditions[value.id] = { id: value.id, conditionId: value.conditionId, nameFr: value.nameFr, isDefault: value.isDefault };
        meta.conditionOf.set(value.id, value.conditionId);
        if (value.isDefault) meta.defaults.add(value.id);
        meta.presentValues.set(value.conditionId, (meta.presentValues.get(value.conditionId) ?? new Set()).add(value.id));
        return value.id;
      })
      .sort((a, b) => a - b);

    const key = `${e.pokemon.id}-${e.method.id}-${conditionIds.join(".")}`;
    const areaRows = rowsByArea.get(e.locationAreaId) ?? new Map<string, EncounterRow>();
    const row = areaRows.get(key) ?? { pokemonId: e.pokemon.id, methodId: e.method.id, conditionIds, alternatives: [], byVersion: versions.map(() => null) };
    // Plusieurs slots pour le même Pokémon (ex. Chenipotte 20 % + 10 % + 10 % + 5 %) : on cumule.
    const index = versionIds.indexOf(e.versionId);
    const current = row.byVersion[index];
    row.byVersion[index] = current
      ? [current[0] + e.rarity, Math.min(current[1], e.minLevel), Math.max(current[2], e.maxLevel)]
      : [e.rarity, e.minLevel, e.maxLevel];
    areaRows.set(key, row);
    rowsByArea.set(e.locationAreaId, areaRows);
  }

  const methodOrder = (id: number) => methods.get(id)?.order ?? 0;
  const bestRate = (row: EncounterRow) => Math.max(...row.byVersion.map((v) => v?.[0] ?? 0));

  // Zone principale (sans nom propre) d'abord, puis les sous-zones (étages, antres…) par id.
  const isMainArea = (area: { slug: string | null; nameFr: string | null }) => !area.slug || area.slug === "main" || area.nameFr === location.nameFr;
  const areas: EncounterArea[] = location.areas
    .filter((area) => rowsByArea.has(area.id))
    .sort((a, b) => Number(isMainArea(b)) - Number(isMainArea(a)) || a.id - b.id)
    .map((area) => ({
      id: area.id,
      nameFr: area.nameFr ?? location.nameFr,
      rates: areaRates.filter((r) => r.locationAreaId === area.id).map(({ methodId, versionId, rate }) => ({ methodId, versionId, rate })),
      rows: collapseConditionRows([...rowsByArea.get(area.id)!.values()], meta).sort(
        (a, b) =>
          methodOrder(a.methodId) - methodOrder(b.methodId) ||
          bestRate(b) - bestRate(a) ||
          pokemons[a.pokemonId].speciesId - pokemons[b.pokemonId].speciesId ||
          a.pokemonId - b.pokemonId ||
          a.conditionIds.length - b.conditionIds.length,
      ),
    }));

  const table: LocationEncounterTable = {
    versions,
    methods: [...methods.values()].sort((a, b) => a.order - b.order),
    conditions,
    pokemons,
    areas,
  };

  return {
    version,
    location: { id: location.id, slug: location.slug, nameFr: location.nameFr, region: location.region?.nameFr ?? null },
    table,
  };
}
