import { describe, expect, it } from "vitest";
import { kindOf, rangeOf, spaceStatsOf, toBattleUnit, toBattleUnits } from "./mapping";
import { UNIT_TYPES, unitType } from "./test-fixtures";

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

  it("derives space stats from the land stats when the roster has none", () => {
    const stats = spaceStatsOf(UNIT_TYPES.cavalry!);
    expect(stats).toMatchObject({ role: "corvette", salvo: 3, heat: 0.08 });
    expect(stats.shield).toBeGreaterThanOrEqual(0);
    expect(stats.pointDefence).toBe(0);
  });

  it("uses explicit space stats from the roster", () => {
    const unit = unitType("dread", "artillery", {
      space: { role: "capital", shield: 0.55, shieldRegen: 0.02, pointDefence: 0.24, salvo: 9, heat: 0.2 }
    });
    expect(spaceStatsOf(unit)).toMatchObject({
      role: "capital",
      shield: 0.55,
      shieldRegen: 0.02,
      pointDefence: 0.24,
      salvo: 9,
      heat: 0.2
    });
  });

  it("lets a ship class set the hull, speed and range", () => {
    const frigate = unitType("frigate", "artillery", {
      attack: 1,
      defense: 1,
      space: { class: "frigate", role: "corvette", pointDefence: 0.44 }
    });
    expect(spaceStatsOf(frigate)).toMatchObject({
      class: "frigate",
      role: "corvette",
      attack: 11,
      defense: 12,
      speed: 4.5,
      range: 160,
      pointDefence: 0.44
    });
    expect(toBattleUnit(frigate, { space: true, doctrine: "line" })).toMatchObject({
      spaceClass: "frigate",
      spaceRole: "corvette",
      attack: 11,
      defense: 12,
      speed: 4.5,
      range: 160
    });
  });

  it("maps a space unit by role and lays assault ships off in a missile duel", () => {
    const line = toBattleUnit(UNIT_TYPES.cavalry!, { space: true, doctrine: "line" });
    expect(line).toMatchObject({ type: "mounted", speed: 5, spaceRole: "corvette" });

    const screen = toBattleUnit(UNIT_TYPES.infantry!, { space: true, doctrine: "missile" });
    expect(screen).toMatchObject({ type: "ranged", spaceRole: "assault" });
    expect(screen.range).toBeGreaterThan(0);
    expect(screen.pointDefence).toBeGreaterThan(0);
  });

  it("throws the Lanchester error for an unknown unit type", () => {
    expect(() => toBattleUnits(UNIT_TYPES, ["ghost"])).toThrow(
      "battle: unknown unit type 'ghost' — content validation gap"
    );
  });
});
