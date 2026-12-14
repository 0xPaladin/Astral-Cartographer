import { describe, expect, it } from "vitest";
import { genericUnitType, genericUnitTypes, groundClassFor } from "@/data/generic-units";
import { GROUND_CLASSES, groundArmourFactor, groundMatchup, groundStatsOf } from "@/data/ground-classes";
import type { UnitType } from "@/data/roster-content";
import { MEN_PER_BLOCK } from "@/data/roster-content";
import { getAstralMilitaryUnits } from "@/model/political/military-units";
import type { MilitaryUnit } from "@/types/military";

const unit = (overrides: Partial<UnitType> = {}): UnitType =>
  ({
    id: "test",
    name: "Test",
    category: "melee",
    quantity: 100,
    men: 100,
    blocks: 100 / MEN_PER_BLOCK,
    attack: 5,
    defense: 5,
    charge: 0,
    missile: 0,
    cost: 1,
    upkeep: 0.01,
    ...overrides
  }) as UnitType;

const branch = (overrides: Partial<MilitaryUnit>): MilitaryUnit => ({
  icon: "",
  name: "infantry",
  rural: 0.1,
  urban: 0.1,
  crew: 1,
  power: 1,
  type: "melee",
  separate: 0,
  ...overrides
});

describe("ground classes", () => {
  it("registers a class for every modern ground role", () => {
    expect(Object.keys(GROUND_CLASSES)).toHaveLength(21);
    expect(GROUND_CLASSES.mainBattleTank.role).toBe("armor");
    expect(GROUND_CLASSES.selfPropelledGun.indirectRange).toBeGreaterThan(10000);
    expect(GROUND_CLASSES.machineGun.suppression).toBeGreaterThan(GROUND_CLASSES.rifleInfantry.suppression);
  });

  it("reads the class, then the unit's overrides, then the land stats", () => {
    const tank = unit({ ground: { class: "mainBattleTank" } });
    expect(groundStatsOf(tank)).toMatchObject({ role: "armor", armor: 22, range: 2500 });

    const tuned = unit({ ground: { class: "mainBattleTank", attack: 40, armor: 30 } });
    expect(groundStatsOf(tuned)).toMatchObject({ attack: 40, armor: 30 });

    const medieval = unit();
    expect(groundStatsOf(medieval).role).toBe("infantry");
    expect(groundStatsOf(medieval).armor).toBe(0);
    expect(groundStatsOf(medieval)).toBe(groundStatsOf(medieval)); // cached per unit type
  });

  it("lets penetration decide what a hit can do to armour", () => {
    const rifle = groundStatsOf(unit({ ground: { class: "rifleInfantry" } }));
    const antiTank = groundStatsOf(unit({ ground: { class: "antiTank" } }));
    const tank = groundStatsOf(unit({ ground: { class: "mainBattleTank" } }));

    expect(groundArmourFactor(rifle, tank)).toBeLessThan(0.3);
    expect(groundArmourFactor(antiTank, tank)).toBeGreaterThan(groundArmourFactor(rifle, tank));
    expect(groundArmourFactor(rifle, groundStatsOf(unit()))).toBe(1);
  });

  it("counters roles rather than unit categories", () => {
    expect(groundMatchup("armor", "infantry")).toBeGreaterThan(1);
    expect(groundMatchup("infantry", "armor")).toBeLessThan(1);
    expect(groundMatchup("airDefence", "aviation")).toBeGreaterThan(1);
    expect(groundMatchup("aviation", "airDefence")).toBeLessThan(1);
    expect(groundMatchup("artillery", "logistics")).toBe(1);
  });
});

describe("generic branch units", () => {
  it("keys a unit by its branch and derives its class", () => {
    const marines = genericUnitType(branch({ name: "marines", groundClass: "assaultInfantry" }));
    expect(marines.id).toBe("marines");
    expect(marines.name).toBe("marines");
    expect(marines.ground?.class).toBe("assaultInfantry");
    expect(marines.domain).toBe("ground");
    expect(marines.category).toBe("melee");
  });

  it("keeps classic branches on the familiar categories", () => {
    const archers = genericUnitType(branch({ name: "archers", type: "ranged", groundClass: "archer" }));
    expect(archers.category).toBe("ranged");
    expect(archers.ground?.class).toBe("archer");

    const cavalry = genericUnitType(branch({ name: "cavalry", type: "mounted", groundClass: "cavalry" }));
    expect(cavalry.category).toBe("cavalry");
  });

  it("marks a branch with a ship class as space", () => {
    const fleet = genericUnitType(branch({ name: "strike_wings", type: "naval", spaceClass: "fighter" }));
    expect(fleet.domain).toBe("space");
    expect(fleet.space?.class).toBe("fighter");
  });

  it("maps every Astral branch to a class and role", () => {
    for (const branch of getAstralMilitaryUnits()) {
      expect(Boolean(branch.groundClass || branch.spaceClass)).toBe(true);
      if (branch.spaceClass) continue;
      expect(GROUND_CLASSES[branch.groundClass!]).toBeTruthy();
      expect(groundStatsOf(genericUnitType(branch, 100)).role).toBeTruthy();
    }
  });

  it("picks a class variant by development", () => {
    const armor = getAstralMilitaryUnits().find(branch => branch.name === "armor")!;
    const marines = getAstralMilitaryUnits().find(branch => branch.name === "marines")!;
    expect(groundClassFor(armor, 20)).toBe("infantryFightingVehicle");
    expect(groundClassFor(armor, 60)).toBe("mainBattleTank");
    expect(groundClassFor(marines, 10)).toBe("rifleInfantry");
    expect(groundClassFor(marines, 60)).toBe("assaultInfantry");
    expect(genericUnitType(armor, 20).ground?.class).toBe("infantryFightingVehicle");
    expect(genericUnitType(armor, 60).ground?.class).toBe("mainBattleTank");
  });

  it("caches the table for a branch list", () => {
    const units = [branch({ name: "infantry" }), branch({ name: "archers", type: "ranged" })];
    const first = genericUnitTypes(units);
    expect(genericUnitTypes(units)).toBe(first);
    expect(Object.keys(first)).toEqual(["infantry", "archers"]);
  });
});
