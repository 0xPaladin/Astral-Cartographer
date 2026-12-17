import { beforeEach, describe, expect, it, vi } from "vitest";
import { Characters } from "@/model/society/characters";
import { Names } from "@/model/society/names-generator";
import type { Formation } from "./astral-forces";
import {
  attachFormationCharacter,
  detachFormationCharacter,
  formationCharacters,
  generateFormationCharacter
} from "./formation-characters";

function setup(): Formation {
  globalThis.options = {
    map: { seed: "formation-chars", lore: { calendar: { year: 1000 } } }
  } as unknown as typeof options;
  const formation: Formation = {
    i: 0,
    state: 1,
    theater: 0,
    echelon: "fleet",
    role: "frontier",
    name: "1st Fleet",
    icon: "x",
    homeSystem: 1,
    stationSystem: 1,
    regimentIds: [],
    childIds: [],
    readiness: 1
  };
  globalThis.pack = {
    cells: { province: [] },
    cultures: [
      { i: 0, name: "Wild" },
      { i: 1, name: "Terrans", alignment: "neutral" }
    ],
    burgs: [0, { i: 1, name: "Sol", cell: 0, culture: 1 }],
    states: [{ i: 0 }, { i: 1, name: "Terran Union", culture: 1, capital: 1, formations: [formation] }],
    history: { figures: [] }
  } as unknown as typeof pack;
  return formation;
}

describe("formation characters", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("generates a general for the state and attaches them", () => {
    const formation = setup();
    const name = vi.spyOn(Names, "getCulture").mockReturnValue("Commander Vex");
    try {
      const id = generateFormationCharacter(1, 0);
      const character = Characters.get(id)!;
      expect(character.name).toBe("Commander Vex");
      expect(character.culture).toBe(1);
      expect(character.roles[0]).toMatchObject({
        type: "general",
        target: { kind: "state", id: 1 },
        from: 1000
      });
      expect(formation.characterIds).toEqual([id]);
      expect(formationCharacters(1, 0).map(entry => entry.i)).toEqual([id]);
    } finally {
      name.mockRestore();
    }
  });

  it("attaches existing characters once and detaches without deleting them", () => {
    const formation = setup();
    const first = Characters.add({ name: "Admiral One", culture: 1, birth: 950 });
    const second = Characters.add({ name: "Admiral Two", culture: 1, birth: 945 });
    attachFormationCharacter(1, 0, first.i);
    attachFormationCharacter(1, 0, first.i);
    attachFormationCharacter(1, 0, second.i);
    expect(formation.characterIds).toEqual([first.i, second.i]);
    expect(formationCharacters(1, 0).map(entry => entry.i)).toEqual([first.i, second.i]);

    detachFormationCharacter(1, 0, first.i);
    expect(formationCharacters(1, 0).map(entry => entry.i)).toEqual([second.i]);
    expect(Characters.get(first.i)?.removed).toBeUndefined();

    detachFormationCharacter(1, 0, second.i);
    expect(formation.characterIds).toBeUndefined();
    expect(() => attachFormationCharacter(1, 0, 999)).toThrow(/not available/);
    expect(() => detachFormationCharacter(99, 0, first.i)).toThrow(/does not exist/);
  });

  it("rolls a power tier for generated characters when the pack has powers", () => {
    setup();
    (globalThis.options as any).generation = { setting: "cosmicSupers" };
    const poweredId = generateFormationCharacter(1, 0);
    const powered = Characters.get(poweredId)!;
    expect(powered.powerTier).toBeGreaterThanOrEqual(0);
    expect(powered.powerTier).toBeLessThanOrEqual(6);

    (globalThis.options as any).generation = { setting: "fantasy" };
    const plainId = generateFormationCharacter(1, 0);
    expect(Characters.get(plainId)?.powerTier).toBeUndefined();
  });
});
