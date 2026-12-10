"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { searchSpecies, type SpeciesPick } from "@/features/pokedex/data/search";
import {
  completeHunt,
  createHunt,
  createShiny,
  deleteHunt,
  deleteShiny,
  setHuntCount,
  setHuntStatus,
  setShinyObtained,
} from "@/features/shiny/data/shiny";
import { getCapturableForms, getVersionFormScopes } from "@/features/pokedex/data/forms";
import { getPokemonForm } from "@/features/pokedex/data/species";
import { formsInGame } from "@/features/pokedex/lib/forms";
import { getCurrentUser } from "@/server/session";
import { huntHref, MAX_HUNT_COUNT } from "@/features/shiny/lib/shiny";

// Server Actions des shasses shiny. Les formulaires (nouvelle shasse, clôture, ajout manuel)
// passent par useActionState ; le compteur appelle `setHuntCountAction` avec un délai.

export type ShinyField = "speciesId" | "pokemonId" | "versionId" | "method" | "count" | "encounters" | "nickname" | "note" | "caughtAt";

export type ShinyFormState = {
  error?: string;
  fieldErrors?: Partial<Record<ShinyField, string>>;
  /** Valeurs à réafficher après une erreur. */
  values?: Partial<Record<ShinyField, string>>;
};

export type ShinyActionResult = { ok: true } | { ok: false; error: string };

const NOT_SIGNED_IN = "Connecte-toi pour gérer tes shasses shiny.";
const NOT_FOUND = "Shasse introuvable, ou déjà terminée.";
const FAILED = "Impossible d'enregistrer pour le moment.";

const blankToNull = (value: unknown) => (typeof value === "string" && value.trim() === "" ? null : value);
const DAY = 24 * 60 * 60 * 1000;

/** Identifiant obligatoire ("" ou absent → 0 → refusé). */
const requiredId = (error: string) => z.coerce.number({ error }).int({ error }).positive({ error });
/** Compteur facultatif : vide → null, sinon entier dans [0, MAX_HUNT_COUNT]. */
const optionalCount = z.preprocess(
  blankToNull,
  z.coerce
    .number({ error: "Un nombre entier." })
    .int({ error: "Un nombre entier." })
    .min(0, { error: "Pas de nombre négatif." })
    .max(MAX_HUNT_COUNT, { error: `Au plus ${MAX_HUNT_COUNT.toLocaleString("fr-FR")}.` })
    .nullable(),
);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Au plus ${max} caractères.` })
    .transform((value) => value || null);

const speciesId = requiredId("Choisis un Pokémon dans la liste.");
const versionId = requiredId("Choisis un jeu.");
const method = optionalText(60);
const nickname = optionalText(40);
const note = optionalText(500);
// <input type="date"> : "2026-09-14" ; vide → maintenant.
const caughtAt = z.preprocess(
  (value) => blankToNull(value) ?? new Date(),
  z.coerce.date({ error: "Date invalide." }).refine((date) => date.getTime() <= Date.now() + DAY, { error: "La date est dans le futur." }),
);

// Forme choisie (Rattata d'Alola) ; vide = forme par défaut.
const pokemonId = z.preprocess(blankToNull, z.coerce.number().int().positive().nullable());

const huntSchema = z.object({ speciesId, pokemonId, versionId, method, count: optionalCount });
const completeSchema = z.object({ huntId: z.string().min(1), count: optionalCount, nickname, note, caughtAt });
const shinySchema = z.object({ speciesId, pokemonId, versionId, method, encounters: optionalCount, nickname, note, caughtAt });

const UNKNOWN_FORM = "Forme inconnue pour ce Pokémon.";
const FORM_NOT_IN_GAME = "Cette forme n'existe pas dans ce jeu.";

/** La forme doit appartenir à l'espèce et exister hors combat (pas de Méga) ; `null` = forme par défaut. */
async function isValidForm(speciesId: number, pokemonId: number | null) {
  if (pokemonId === null) return true;
  const form = await getPokemonForm(pokemonId);
  return form !== null && form.speciesId === speciesId && !form.isBattleOnly;
}

/** Une forme non par défaut doit être dans le jeu (pas de Rattata d'Alola dans Rouge), comme pour les captures. */
async function isFormInGame(speciesId: number, pokemonId: number | null, versionId: number) {
  if (pokemonId === null) return true;
  const form = await getPokemonForm(pokemonId);
  if (!form || form.isDefault) return true;
  const [forms, scopes] = await Promise.all([getCapturableForms(), getVersionFormScopes()]);
  return formsInGame(forms[speciesId], scopes[versionId]).some((f) => f.key === `p${pokemonId}`);
}

function fieldErrors(error: z.ZodError): Partial<Record<ShinyField, string>> {
  const flat = z.flattenError(error).fieldErrors as Partial<Record<ShinyField, string[]>>;
  return Object.fromEntries(Object.entries(flat).map(([field, messages]) => [field, messages?.[0]]));
}

/** Valeurs saisies telles quelles, pour les réafficher après une erreur. */
function values(formData: FormData, fields: ShinyField[]): Partial<Record<ShinyField, string>> {
  return Object.fromEntries(fields.map((field) => [field, String(formData.get(field) ?? "")]));
}

function isForeignKeyError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2003";
}

/** Suggestions d'espèces pour le champ « Pokémon » des formulaires. */
export async function searchSpeciesAction(query: string): Promise<SpeciesPick[]> {
  if (typeof query !== "string") return [];
  return searchSpecies(query.slice(0, 50));
}

export async function createHuntAction(_prev: ShinyFormState, formData: FormData): Promise<ShinyFormState> {
  const fields: ShinyField[] = ["speciesId", "pokemonId", "versionId", "method", "count"];
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN, values: values(formData, fields) };

  const parsed = huntSchema.safeParse(Object.fromEntries(fields.map((f) => [f, formData.get(f)])));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: values(formData, fields) };

  let hunt: { id: string; version: { slug: string } };
  try {
    const { speciesId, pokemonId, versionId, method, count } = parsed.data;
    if (!(await isValidForm(speciesId, pokemonId))) return { fieldErrors: { speciesId: UNKNOWN_FORM }, values: values(formData, fields) };
    if (!(await isFormInGame(speciesId, pokemonId, versionId))) return { fieldErrors: { speciesId: FORM_NOT_IN_GAME }, values: values(formData, fields) };
    hunt = await createHunt(user.id, { speciesId, pokemonId, versionId, method, count: count ?? 0 });
  } catch (error) {
    console.error("[shiny]", error);
    return { error: isForeignKeyError(error) ? "Pokémon ou jeu inconnu." : FAILED, values: values(formData, fields) };
  }
  // La shasse s'ouvre dans l'onglet Shiny dex de son jeu.
  redirect(huntHref(hunt.version.slug, hunt.id));
}

/** Enregistre le compteur d'une shasse (valeur absolue, envoyée après un court délai par le client). */
export async function setHuntCountAction(huntId: string, count: number): Promise<ShinyActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: NOT_SIGNED_IN };
  if (typeof huntId !== "string" || !Number.isInteger(count) || count < 0 || count > MAX_HUNT_COUNT) {
    return { ok: false, error: "Requête invalide." };
  }
  try {
    return (await setHuntCount(user.id, huntId, count)) ? { ok: true } : { ok: false, error: NOT_FOUND };
  } catch (error) {
    console.error("[shiny]", error);
    return { ok: false, error: FAILED };
  }
}

export async function completeHuntAction(_prev: ShinyFormState, formData: FormData): Promise<ShinyFormState> {
  const fields: ShinyField[] = ["count", "nickname", "note", "caughtAt"];
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN, values: values(formData, fields) };

  const parsed = completeSchema.safeParse({ huntId: formData.get("huntId"), ...Object.fromEntries(fields.map((f) => [f, formData.get(f)])) });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: values(formData, fields) };

  let versionSlug: string;
  try {
    const { huntId, ...data } = parsed.data;
    const shiny = await completeHunt(user.id, huntId, data);
    if (!shiny) return { error: NOT_FOUND, values: values(formData, fields) };
    versionSlug = shiny.versionSlug;
  } catch (error) {
    console.error("[shiny]", error);
    return { error: FAILED, values: values(formData, fields) };
  }
  // Retour au shiny dex du jeu, où l'espèce est désormais cochée.
  redirect(`/jeu/${versionSlug}/shiny`);
}

/** Met une shasse en pause (elle reste listée, reprenable). */
export async function pauseHuntAction(huntId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  await setHuntStatus(user.id, huntId, "ABANDONED");
  refresh();
}

export async function resumeHuntAction(huntId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  await setHuntStatus(user.id, huntId, "ACTIVE");
  refresh();
}

export async function deleteHuntAction(huntId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  const deleted = await deleteHunt(user.id, huntId);
  redirect(deleted ? `/jeu/${deleted.versionSlug}/shiny` : "/");
}

/** Ajout d'un shiny sans shasse (full odds, œuf, échange…). */
export async function addShinyAction(_prev: ShinyFormState, formData: FormData): Promise<ShinyFormState> {
  const fields: ShinyField[] = ["speciesId", "pokemonId", "versionId", "method", "encounters", "nickname", "note", "caughtAt"];
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN, values: values(formData, fields) };

  const parsed = shinySchema.safeParse(Object.fromEntries(fields.map((f) => [f, formData.get(f)])));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: values(formData, fields) };

  let shiny: { version: { slug: string } };
  try {
    if (!(await isValidForm(parsed.data.speciesId, parsed.data.pokemonId))) {
      return { fieldErrors: { speciesId: UNKNOWN_FORM }, values: values(formData, fields) };
    }
    if (!(await isFormInGame(parsed.data.speciesId, parsed.data.pokemonId, parsed.data.versionId))) {
      return { fieldErrors: { speciesId: FORM_NOT_IN_GAME }, values: values(formData, fields) };
    }
    shiny = await createShiny(user.id, parsed.data);
  } catch (error) {
    console.error("[shiny]", error);
    return { error: isForeignKeyError(error) ? "Pokémon ou jeu inconnu." : FAILED, values: values(formData, fields) };
  }
  // Retour au shiny dex du jeu du shiny, où l'espèce est désormais cochée.
  redirect(`/jeu/${shiny.version.slug}/shiny`);
}

/** Coche / décoche une espèce dans le shiny dex d'un jeu. L'UI est optimiste : le résultat sert à annuler en cas d'échec. */
export async function toggleShinyAction(versionId: number, speciesId: number, obtained: boolean, pokemonId?: number): Promise<ShinyActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: NOT_SIGNED_IN };
  const form = pokemonId ?? null;
  if (!Number.isInteger(versionId) || !Number.isInteger(speciesId) || typeof obtained !== "boolean" || (form !== null && !Number.isInteger(form))) {
    return { ok: false, error: "Requête invalide." };
  }
  try {
    if (!(await isValidForm(speciesId, form))) return { ok: false, error: UNKNOWN_FORM };
    await setShinyObtained(user.id, versionId, speciesId, obtained, form);
    return { ok: true };
  } catch (error) {
    console.error("[shiny]", error);
    return { ok: false, error: isForeignKeyError(error) ? "Pokémon ou jeu inconnu." : FAILED };
  }
}

export async function deleteShinyAction(shinyId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  await deleteShiny(user.id, shinyId);
  refresh();
}
