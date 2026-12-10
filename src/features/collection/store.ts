import { create } from "zustand";
import { loadCollectionAction } from "@/features/collection/actions";
import {
  type CollectionKind,
  type ItemOf,
  type LocalChange,
  mergeLoaded,
  toSets,
  type VersionSets,
  withItem,
} from "@/features/collection/lib/collection";

/**
 * Collection de l'utilisateur (captures, formes, shinies de tous ses jeux), chargée une fois par session de
 * navigation puis tenue à jour par les coches : le living dex, le shiny dex et la fiche Pokémon lisent et écrivent
 * au même endroit, sans attendre le serveur.
 *
 * - Avant le chargement, chaque page amorce le jeu qu'elle affiche avec les données reçues du serveur (`seed`).
 * - Une fois chargé (`ready`), le store fait foi ; il se relit quand l'onglet revient au premier plan.
 * - Une coche s'applique tout de suite, puis s'annule si le serveur la refuse.
 */
type CollectionState = {
  status: "idle" | "loading" | "ready";
  /** Utilisateur de la collection : un autre compte (connexion, déconnexion) repart de zéro. */
  userId: string | null;
  versions: { id: number; nameFr: string }[];
  captures: VersionSets<number>;
  forms: VersionSets<string>;
  shinies: VersionSets<number>;
  /**
   * Coches faites avant le chargement sur un jeu encore jamais amorcé (depuis la fiche Pokémon) :
   * `"captures:31:25"` → coché ou non. Elles se rangent dans leur jeu à l'amorçage ou au chargement.
   */
  overrides: Readonly<Record<string, boolean>>;
};

const EMPTY: Omit<CollectionState, "userId"> = { status: "idle", versions: [], captures: {}, forms: {}, shinies: {}, overrides: {} };

export const useCollectionStore = create<CollectionState>()(() => ({ ...EMPTY, userId: null }));

const get = useCollectionStore.getState;
const set = useCollectionStore.setState;

export const changeKey = (kind: CollectionKind, versionId: number, item: string | number) => `${kind}:${versionId}:${item}`;

// Coches locales numérotées : un chargement garde celles faites (ou confirmées) après son départ.
let sequence = 0;
const touched = new Map<string, { seq: number; kind: CollectionKind; change: LocalChange<string | number> }>();
let loadedAt = 0;
/** Une page s'est déjà servie de la collection (et l'écoute du retour au premier plan est en place). */
let watching = false;
/** Chargement en cours : un nouvel utilisateur ignore la réponse destinée au précédent. */
let loading: { seq: number; userId: string | null } | null = null;

/** Utilisateur connecté, donné par l'en-tête de chaque page (`null` : personne). */
export function setCollectionUser(userId: string | null) {
  const current = get();
  if (current.userId === userId) return;
  if (current.userId !== null || userId === null) {
    touched.clear();
    loading = null;
    set({ ...EMPTY, userId });
    // Pages déjà affichées pour l'ancien compte : elles retombent sur leurs props, puis sur la nouvelle collection.
    if (userId !== null && watching) void loadCollection();
  } else set({ userId });
}

/** Charge la collection si ce n'est pas déjà fait. */
export function ensureCollection() {
  watchVisibility();
  if (get().status === "idle") void loadCollection();
}

async function loadCollection() {
  const start = ++sequence;
  const request = { seq: start, userId: get().userId };
  loading = request;
  set({ status: get().status === "ready" ? "ready" : "loading" });
  let snapshot: Awaited<ReturnType<typeof loadCollectionAction>>;
  try {
    snapshot = await loadCollectionAction();
  } catch (error) {
    console.error("[collection]", error);
    snapshot = null;
  }
  if (loading !== request) return;
  loading = null;
  const current = get();
  if (!snapshot || (current.userId !== null && current.userId !== snapshot.userId)) {
    // Pas de session (ou plus la même) : les pages gardent les données du serveur.
    if (current.status === "loading") set({ status: "idle" });
    return;
  }
  // Coches locales que la lecture n'a peut-être pas vues : on les remet par-dessus.
  const later = { captures: [] as LocalChange<number>[], forms: [] as LocalChange<string>[], shinies: [] as LocalChange<number>[] };
  for (const [key, entry] of touched) {
    if (entry.seq > start) (later[entry.kind] as LocalChange<string | number>[]).push(entry.change);
    else touched.delete(key);
  }
  loadedAt = Date.now();
  set({
    status: "ready",
    userId: snapshot.userId,
    versions: snapshot.versions,
    captures: mergeLoaded(toSets(snapshot.captures), later.captures),
    forms: mergeLoaded(toSets(snapshot.forms), later.forms),
    shinies: mergeLoaded(toSets(snapshot.shinies), later.shinies),
    overrides: {},
  });
}

// Coches faites sur un autre appareil : relues quand l'onglet revient, au plus une fois toutes les 30 s.
function watchVisibility() {
  if (watching || typeof document === "undefined") return;
  watching = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && get().status === "ready" && !loading && Date.now() - loadedAt > 30_000) void loadCollection();
  });
}

/** Amorce un jeu avec les données reçues par la page, tant que la collection n'est pas chargée. */
export function seedCollection<K extends CollectionKind>(kind: K, versionId: number, items: readonly ItemOf<K>[]) {
  const state = get();
  if (state.status === "ready" || state[kind][versionId] !== undefined) return;
  let seeded: ReadonlySet<string | number> = new Set<string | number>(items);
  const overrides = { ...state.overrides };
  const prefix = `${kind}:${versionId}:`;
  for (const [key, value] of Object.entries(state.overrides)) {
    if (!key.startsWith(prefix)) continue;
    const raw = key.slice(prefix.length);
    seeded = withItem(seeded, kind === "forms" ? raw : Number(raw), value);
    delete overrides[key];
  }
  set({ [kind]: { ...state[kind], [versionId]: seeded }, overrides } as Partial<CollectionState>);
}

/** Écrit une coche dans le store (sans appeler le serveur). */
function write<K extends CollectionKind>(kind: K, versionId: number, item: ItemOf<K>, value: boolean) {
  const key = changeKey(kind, versionId, item);
  touched.set(key, { seq: ++sequence, kind, change: { versionId, item, value } });
  const state = get();
  const sets = state[kind] as VersionSets<string | number>;
  if (state.status === "ready" || sets[versionId] !== undefined) {
    set({ [kind]: { ...sets, [versionId]: withItem(sets[versionId], item, value) } } as Partial<CollectionState>);
  } else {
    set({ overrides: { ...state.overrides, [key]: value } });
  }
}

export type CollectionActionResult = { ok: true } | { ok: false; error: string };

/** Coche ou décoche tout de suite, enregistre avec `save`, et revient en arrière si le serveur refuse. */
export async function toggleCollection<K extends CollectionKind>(
  kind: K,
  versionId: number,
  item: ItemOf<K>,
  value: boolean,
  save: () => Promise<CollectionActionResult>,
): Promise<CollectionActionResult> {
  write(kind, versionId, item, value);
  let result: CollectionActionResult;
  try {
    result = await save();
  } catch (error) {
    console.error("[collection]", error);
    result = { ok: false, error: "Impossible d'enregistrer pour le moment." };
  }
  // Confirmée ou annulée : plus récente qu'un chargement parti pendant l'enregistrement.
  write(kind, versionId, item, result.ok ? value : !value);
  return result;
}
