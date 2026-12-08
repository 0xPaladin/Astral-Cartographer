import { describe, expect, it } from "vitest";
import { Battlefields } from "@/model/political/battle/battlefield";
import { modifiers } from "./test-fixtures";
import { createField, defineBattleType, defineSpaceType } from "./type";

describe("tactical battle type", () => {
  it("is a field battle in the open", () => {
    expect(defineBattleType({ assault: false, modifiers: modifiers() })).toBe("field");
  });

  it("is a siege when the defender holds walls or the attack is an assault", () => {
    expect(defineBattleType({ assault: false, modifiers: modifiers({ walls: 2 }) })).toBe("siege");
    expect(defineBattleType({ assault: true, modifiers: modifiers() })).toBe("siege");
  });

  it("gives naval and air battles an empty field", () => {
    expect(createField("naval", 0, 0)).toMatchObject({ open: "sea" });
    expect(createField("air", 0, 0)).toMatchObject({ open: "sky" });
    expect(Battlefields.createEmpty("sea").open).toBe("sea");
  });

  it("uses an empty space field for a sector-scale map", () => {
    expect(defineBattleType({ assault: false, modifiers: modifiers({ walls: 3 }) }, { astral: true })).toBe("field");
    expect(createField("field", 0, 0, { astral: true }).open).toBe("space");
  });

  it("picks the space type from the doctrine", () => {
    expect(defineSpaceType("line")).toBe("void");
    expect(defineSpaceType("missile")).toBe("missile");
    expect(createField("void", 0, 0, { space: true, seed: 3 })).toMatchObject({
      open: "space",
      seed: 3,
      scale: { unit: "km", metresPerUnit: 100_000 }
    });
  });
});
