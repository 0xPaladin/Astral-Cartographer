import { describe, expect, it } from "vitest";
import { advanceVesselTransit, createDefaultVessel, normalizeVessel, VESSEL_CLASSES } from "./sector-vessels";

describe("sector-vessels", () => {
  it("builds valid default records for every vessel class", () => {
    for (const vesselClass of VESSEL_CLASSES) {
      const vessel = createDefaultVessel(vesselClass, { id: `v-${vesselClass}`, lock: true });
      expect(vessel.id).toBe(`v-${vesselClass}`);
      expect(vessel.vesselClass).toBe(vesselClass);
      expect(vessel.status).toBe("active");
      expect(vessel.lengthKm).toBeGreaterThan(0);
      expect(vessel.widthKm).toBeGreaterThan(0);
      expect(vessel.population).toBeGreaterThan(0);
      expect(vessel.capabilities.length).toBeGreaterThan(0);
      expect(vessel.lock).toBe(true);
    }
  });

  it("clamps numeric invariants, trims strings, deduplicates capabilities, and normalizes locations", () => {
    const docked = normalizeVessel({
      ...createDefaultVessel("worldship", { id: "v-1" }),
      name: "   ",
      subClass: "  Heavy  ",
      commandName: "   ",
      notes: "  Flagship  ",
      lengthKm: -5,
      widthKm: 0,
      bays: -3.7,
      speedLyPerDay: -2,
      population: -100,
      capabilities: ["habitat", "shipyard", "habitat"],
      stateId: -1,
      cultureId: 2,
      location: { kind: "system", burgId: 0.4, anchor: { type: "star", orbitAU: 0.001 } }
    });

    expect(docked.name).toBe("Unnamed Vessel");
    expect(docked.subClass).toBe("Heavy");
    expect("commandName" in docked).toBe(false);
    expect(docked.notes).toBe("Flagship");
    expect(docked.lengthKm).toBe(0.1);
    expect(docked.widthKm).toBe(0.05);
    expect(docked.bays).toBe(0);
    expect(docked.speedLyPerDay).toBe(0);
    expect(docked.population).toBe(0);
    expect(docked.capabilities).toEqual(["habitat", "shipyard"]);
    expect("stateId" in docked).toBe(false);
    expect(docked.cultureId).toBe(2);
    expect(docked.location).toEqual({ kind: "system", burgId: 1, anchor: { type: "star", orbitAU: 0.05 } });

    const transit = normalizeVessel({
      ...createDefaultVessel("survey_cruiser", { id: "v-2" }),
      location: { kind: "transit", fromBurgId: 2, toBurgId: 5, progress: 1.8 }
    });
    expect(transit.location).toEqual({ kind: "transit", fromBurgId: 2, toBurgId: 5, progress: 1 });

    const deepSpace = normalizeVessel({
      ...createDefaultVessel("ark", { id: "v-3" }),
      location: { kind: "sector", x: Number.NaN, y: 240.5 }
    });
    expect(deepSpace.location).toEqual({ kind: "sector", x: 0, y: 240.5 });
  });

  it("advances transit progress and auto-docks upon arrival", () => {
    const base = createDefaultVessel("worldship", {
      id: "v-transit",
      location: { kind: "transit", fromBurgId: 1, toBurgId: 4, progress: 0.25 }
    });
    const mid = advanceVesselTransit(base, 0.35);
    expect(mid.location).toEqual({ kind: "transit", fromBurgId: 1, toBurgId: 4, progress: 0.6 });

    const arrived = advanceVesselTransit(mid, 0.5);
    expect(arrived.location).toEqual({
      kind: "system",
      burgId: 4,
      anchor: { type: "star", orbitAU: 1 }
    });

    // Non-positive delta or non-transit vessel is unchanged
    expect(advanceVesselTransit(arrived, 0.2)).toBe(arrived);
    expect(advanceVesselTransit(base, 0)).toBe(base);
  });
});
