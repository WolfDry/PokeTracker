import { describe, expect, it } from "vitest";
import { formsInGame, isCapturableForm, isFormInGame } from "./forms";

const scope = { order: 20, groupIds: [17, 18], hasMoveData: true };

describe("isFormInGame", () => {
  it("exclut une forme sortie après le jeu", () => {
    expect(isFormInGame({ introducedOrder: 21, groupIds: null }, scope)).toBe(false);
  });

  it("suit les groupes du jeu quand PokeAPI a ses capacités", () => {
    expect(isFormInGame({ introducedOrder: 10, groupIds: [17] }, scope)).toBe(true);
    expect(isFormInGame({ introducedOrder: 10, groupIds: [5] }, scope)).toBe(false);
  });

  it("ne garde que la date de sortie quand le jeu n'a pas de capacités", () => {
    expect(isFormInGame({ introducedOrder: 10, groupIds: [5] }, { ...scope, hasMoveData: false })).toBe(true);
  });

  it("refuse tout sans jeu", () => {
    expect(isFormInGame({ introducedOrder: 1, groupIds: null }, undefined)).toBe(false);
    expect(formsInGame(undefined, scope)).toEqual([]);
  });
});

describe("isCapturableForm", () => {
  it("écarte les formes de combat et les formes non capturables", () => {
    expect(isCapturableForm("charizard-mega-x", true)).toBe(false);
    expect(isCapturableForm("raticate-totem-alola", false)).toBe(false);
    expect(isCapturableForm("minior-red", false)).toBe(false);
    expect(isCapturableForm("vivillon-icy-snow", false)).toBe(true);
  });
});
