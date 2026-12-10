import { describe, expect, it } from "vitest";
import { teamMarks, unchosenStarters } from "./shared";

describe("unchosenStarters", () => {
  const groups = [[1, 4, 7]];

  it("ne grise rien tant qu'aucun starter n'est attrapé", () => {
    expect(unchosenStarters(groups, new Set())).toEqual(new Set());
  });

  it("grise les autres starters du groupe dès qu'un est attrapé", () => {
    expect(unchosenStarters(groups, new Set([4]))).toEqual(new Set([1, 7]));
  });
});

describe("teamMarks", () => {
  it("repère les membres et leurs pré-évolutions", () => {
    const pikachu = { pokemonId: 25, speciesId: 25, nameFr: "Pikachu", preEvolutions: [172] };
    const marks = teamMarks({ id: "t", name: "Équipe", members: [pikachu] });
    expect(marks.get(25)).toEqual({ member: true, targets: [] });
    expect(marks.get(172)).toEqual({ member: false, targets: [pikachu] });
  });

  it("ne marque rien sans équipe", () => {
    expect(teamMarks(undefined).size).toBe(0);
  });
});
