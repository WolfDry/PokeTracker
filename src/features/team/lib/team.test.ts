import { describe, expect, it } from "vitest";
import { decodeTeam, encodeTeam, teamPokemonIds } from "./team";

describe("encodeTeam / decodeTeam", () => {
  it("encode les formes et capacités, sans les emplacements vides de fin", () => {
    expect(encodeTeam([{ pokemonId: 6, moveIds: [53, 394] }, null, { pokemonId: 25, moveIds: [] }, null])).toBe("6.53.394-0-25");
  });

  it("décode en six emplacements et vide les formes indisponibles", () => {
    const team = decodeTeam("6.53.394-0-25-9999", new Set([6, 25]));
    expect(team).toHaveLength(6);
    expect(team[0]).toEqual({ pokemonId: 6, moveIds: [53, 394] });
    expect(team[1]).toBeNull();
    expect(team[2]).toEqual({ pokemonId: 25, moveIds: [] });
    expect(team[3]).toBeNull();
  });

  it("dédoublonne les capacités", () => {
    expect(decodeTeam("6.53.53", new Set([6]))[0]).toEqual({ pokemonId: 6, moveIds: [53] });
  });
});

describe("teamPokemonIds", () => {
  it("lit les formes d'une équipe sauvegardée", () => {
    expect(teamPokemonIds("6.53-0-25")).toEqual([6, null, 25, null, null, null]);
    expect(teamPokemonIds("")).toEqual([null, null, null, null, null, null]);
  });
});
