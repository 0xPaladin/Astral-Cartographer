import { describe, expect, it } from "vitest";
import type { UnitType } from "@/data/roster-content";
import { SPACE_CLASSES } from "@/data/space-classes";
import {
  establishmentOf,
  fleetFielded,
  fleetHulls,
  fleetPremium,
  fleetUpkeep,
  footingOf,
  hullsOfClass,
  rootBillions,
  UPKEEP_PER_HULL
} from "./fleet-support";

describe("fleet support", () => {
  it("weights ship classes by force around the standard hull", () => {
    expect(SPACE_CLASSES.destroyer.hulls).toBeCloseTo(36 / 42, 2);
    expect(SPACE_CLASSES.cruiser.hulls).toBeCloseTo(48 / 42, 2);
    expect(SPACE_CLASSES.dreadnought.hulls).toBeCloseTo(120 / 42, 2);
    expect(hullsOfClass("destroyer") / hullsOfClass("fighter")).toBeCloseTo(36 / 10, 1);
  });

  it("bases 115 standard hulls per root-billion of people", () => {
    expect(establishmentOf(rootBillions([1e9]))).toBe(115);
    expect(establishmentOf(rootBillions([10e9]))).toBeCloseTo(364, 0);
    expect(establishmentOf(rootBillions([0.1e9, 1e9, 10e9]))).toBeCloseTo(115 + 36 + 364, 0);
  });

  it("sets the footing by the war alert, clamped to half and double", () => {
    expect(footingOf(1)).toBe(0.5);
    expect(footingOf(2)).toBeCloseTo(0.71, 2);
    expect(footingOf(4)).toBe(1);
    expect(footingOf(16)).toBe(2);
    expect(footingOf(20)).toBe(2);
  });

  it("fields the establishment at its footing when capacity allows", () => {
    const fleet = { establishment: 1000, footing: 1, militaryCapacity: 24_000, armyNeed: 0 };
    expect(fleetFielded(fleet)).toBe(1000);
    expect(fleetFielded({ ...fleet, footing: 0.5 })).toBe(500);
    expect(fleetFielded({ ...fleet, footing: 2 })).toBe(2000); // the doubled surge costs 20,000 with the premium
  });

  it("clamps to what the priority keeps before it surges", () => {
    expect(fleetFielded({ establishment: 1000, footing: 2, militaryCapacity: 3000, armyNeed: 200 })).toBe(700);
    expect(fleetFielded({ establishment: 1000, footing: 1, militaryCapacity: 4000, armyNeed: 0 })).toBe(1000);
    expect(fleetFielded({ establishment: 1000, footing: 2, militaryCapacity: 400, armyNeed: 400 })).toBe(0);
  });

  it("pays the surge premium from the priority, stopping short of the footing", () => {
    const fielded = fleetFielded({ establishment: 1000, footing: 2, militaryCapacity: 6400, armyNeed: 0 });
    expect(fielded).toBeGreaterThan(1000);
    expect(fielded).toBeLessThan(2000);
    expect(fleetPremium(fielded, 1000)).toBeGreaterThan(1);
    expect(fleetUpkeep(fielded, 1000)).toBeLessThanOrEqual(6400 + 1e-6);
  });

  it("prices a fleet by its standard hulls and the surge premium", () => {
    expect(fleetUpkeep(1000, 1000)).toBe(1000 * UPKEEP_PER_HULL);
    expect(fleetPremium(1500, 1000)).toBeCloseTo(1 + 1.5 * 0.25, 5);
    expect(fleetPremium(500, 1000)).toBe(1);
  });

  it("counts ships and hulls of fleet regiments with space-classed units", () => {
    const types = {
      destroyer_squadrons: { quantity: 10, space: { class: "destroyer" } },
      cruiser_squadrons: { quantity: 10, space: { class: "cruiser" } }
    } as unknown as Record<string, UnitType>;
    const { ships, hulls } = fleetHulls(
      [
        { n: 1, u: { destroyer_squadrons: 300, cruiser_squadrons: 200 } },
        { n: 0, u: { infantry: 5000 } },
        { n: 1, u: { infantry: 100 } }
      ],
      types
    );
    expect(ships).toBe(50);
    expect(hulls).toBeCloseTo(30 * SPACE_CLASSES.destroyer.hulls + 20 * SPACE_CLASSES.cruiser.hulls, 5);
  });

  it("falls back to an Astral branch's ship class when an old unit table lacks it", () => {
    const types = { destroyer_squadrons: { quantity: 10 } } as unknown as Record<string, UnitType>;
    expect(fleetHulls([{ n: 1, u: { destroyer_squadrons: 100 } }], types).ships).toBe(10);
  });
});
