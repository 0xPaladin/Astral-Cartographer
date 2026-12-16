import { describe, expect, it } from "vitest";
import {
  SPACEPORT_MAJOR_POPULATION,
  SPACEPORT_STATION_POPULATION,
  spaceportTierFor,
  spaceportTierForBurgClass,
  spaceportTierLabel
} from "./astral-spaceports";

describe("Astral spaceport tiers", () => {
  it("reads the tier from FMG's settlement class", () => {
    expect(spaceportTierForBurgClass("capital", 1)).toBe("major");
    expect(spaceportTierForBurgClass("city", 6)).toBe("major");
    expect(spaceportTierForBurgClass("town", 3)).toBe("station");
    expect(spaceportTierForBurgClass("village", 1)).toBe("outpost");
    expect(spaceportTierForBurgClass("hamlet", 0.05)).toBe("outpost");
  });

  it("falls back to FMG's population bands for custom or missing classes", () => {
    expect(spaceportTierForBurgClass("custom", SPACEPORT_MAJOR_POPULATION)).toBe("major");
    expect(spaceportTierForBurgClass(undefined, SPACEPORT_STATION_POPULATION)).toBe("outpost");
    expect(spaceportTierForBurgClass(undefined, SPACEPORT_STATION_POPULATION + 0.1)).toBe("station");
    expect(spaceportTierForBurgClass("fort", 1)).toBe("outpost");
  });

  it("gives every inhabited system a spaceport and leaves the uninhabited without one", () => {
    expect(spaceportTierFor({ population: 0, group: "town" })).toBeUndefined();
    expect(spaceportTierFor({ i: 1, population: 4, group: "town" })).toBe("station");
    expect(spaceportTierFor({ i: 1, population: 4, group: "city", removed: true })).toBeUndefined();
    expect(spaceportTierFor({ i: 1, population: 2, capital: 1 })).toBe("major");
  });

  it("labels tiers for the UI", () => {
    expect(spaceportTierLabel("outpost")).toBe("Outpost");
    expect(spaceportTierLabel("station")).toBe("Station");
    expect(spaceportTierLabel("major")).toBe("Major");
  });
});
