import { describe, expect, it } from "vitest";
import { kindOf, rangeOf, toBattleUnit, toBattleUnits } from "./mapping";
import { UNIT_TYPES } from "./test-fixtures";

describe("tactical unit mapping", () => {
  it("turns roster categories into the tactical kinds the engine moves and fights with", () => {
    expect(kindOf("melee")).toBe("melee");
    expect(kindOf("ranged")).toBe("ranged");
    expect(kindOf("cavalry")).toBe("mounted");
    expect(kindOf("artillery")).toBe("machinery");
    expect(kindOf("monster")).toBe("mounted");
    expect(kindOf("spellcaster")).toBe("ranged");
  });

  it("keeps melee at zero range and scales missile units into metres", () => {
    expect(rangeOf(UNIT_TYPES.infantry!)).toBe(0);
    expect(rangeOf(UNIT_TYPES.archers!)).toBe(140);
    expect(rangeOf({ ...UNIT_TYPES.archers!, missile: 20 })).toBe(300);
  });

  it("maps a roster unit into one BattleUnit", () => {
    const unit = toBattleUnit(UNIT_TYPES.cavalry!);
    expect(unit).toMatchObject({
      name: "cavalry",
      type: "mounted",
      crew: 1,
      attack: 1.5,
      defense: 1.2,
      speed: 9,
      range: 0,
      morale: 1,
      category: "cavalry"
    });
  });

  it("throws the Lanchester error for an unknown unit type", () => {
    expect(() => toBattleUnits(UNIT_TYPES, ["ghost"])).toThrow(
      "battle: unknown unit type 'ghost' — content validation gap"
    );
  });
});
