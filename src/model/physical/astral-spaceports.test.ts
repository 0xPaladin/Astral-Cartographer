import { describe, expect, it, vi } from "vitest";
import {
  SPACEPORT_MAJOR_DEVELOPMENT,
  SPACEPORT_STATION_DEVELOPMENT,
  spaceportTierFor,
  spaceportTierForDevelopment,
  spaceportTierLabel
} from "./astral-spaceports";

describe("Astral spaceport tiers", () => {
  it("upgrades a spaceport by the system's development", () => {
    expect(spaceportTierForDevelopment(0)).toBe("outpost");
    expect(spaceportTierForDevelopment(SPACEPORT_STATION_DEVELOPMENT - 1)).toBe("outpost");
    expect(spaceportTierForDevelopment(SPACEPORT_STATION_DEVELOPMENT)).toBe("station");
    expect(spaceportTierForDevelopment(SPACEPORT_MAJOR_DEVELOPMENT - 1)).toBe("station");
    expect(spaceportTierForDevelopment(SPACEPORT_MAJOR_DEVELOPMENT)).toBe("major");
    expect(spaceportTierForDevelopment(100)).toBe("major");
  });

  it("gives every inhabited system a spaceport and leaves the uninhabited without one", () => {
    expect(spaceportTierFor({ population: 0 }, 80)).toBeUndefined();
    expect(spaceportTierFor({ i: 1, population: 4 }, 45)).toBe("station");
    expect(spaceportTierFor({ i: 1, population: 4, removed: true }, 90)).toBeUndefined();
  });

  it("reads the system's development from the map cell, then its culture", () => {
    vi.stubGlobal("pack", {
      cells: { development: [10, 90] },
      cultures: [{ i: 0 }, { i: 1, development: 60 }]
    });
    try {
      expect(spaceportTierFor({ i: 1, population: 2, cell: 0 })).toBe("outpost");
      expect(spaceportTierFor({ i: 2, population: 2, cell: 1 })).toBe("major");
      expect(spaceportTierFor({ i: 3, population: 2, cell: 99, culture: 1 })).toBe("station");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("labels tiers for the UI", () => {
    expect(spaceportTierLabel("outpost")).toBe("Outpost");
    expect(spaceportTierLabel("station")).toBe("Station");
    expect(spaceportTierLabel("major")).toBe("Major");
  });
});
