import { describe, expect, it } from "vitest";
import { CORE_ORGANIZATION_PACKAGES } from "@/data/organizations";
import {
  resolveOrganizationArchetype,
  resolveOrganizationArchetypes,
  resolveOrganizationPackage
} from "@/data/settings";
import type { OrganizationStartingPackage } from "@/types/organizations";
import type { DowntimeScale } from "@/types/pathfinder-downtime";
import { computeOrganizationBreakdown } from "./downtime-engine";
import { createPackageBuildings, createPackageTeams, packageCapital } from "./organization-packages";

const SHIPPED_SETTINGS = [
  "fantasy",
  "astralTrek",
  "astralImperium",
  "grimdark",
  "verse",
  "nearFuture",
  "swordAndPlanet"
] as const;

// Legacy PF organizations yield 2.8–8.9 Take-10 gp per scale; new packages stay in that band.
const MIN_GP_PER_SCALE = 2.5;
const MAX_GP_PER_SCALE = 9.0;

function packageOutput(seed: OrganizationStartingPackage, scale: DowntimeScale) {
  const teams = createPackageTeams(seed);
  const buildings = createPackageBuildings(seed);
  const organization = {
    id: "calibration",
    name: seed.name,
    scale,
    teams,
    buildingIds: buildings.map(building => building.id)
  };
  return {
    teams,
    buildings,
    breakdown: computeOrganizationBreakdown([organization], buildings, organization.id, scale)
  };
}

describe("organization starting package calibration", () => {
  it("keeps every shipped setting's archetype packages inside the legacy downtime output band", () => {
    for (const settingId of SHIPPED_SETTINGS) {
      for (const archetype of resolveOrganizationArchetypes(settingId)) {
        const seed = resolveOrganizationPackage(archetype.startingPackageId, settingId);
        expect(seed, `${settingId}:${archetype.id}:${archetype.startingPackageId}`).toBeDefined();
        const scale = archetype.defaultScale ?? 10;
        const { teams, buildings, breakdown } = packageOutput(seed!, scale);
        expect(teams.length, `${settingId}:${archetype.id}:teams`).toBeGreaterThan(0);
        expect(buildings.length, `${settingId}:${archetype.id}:buildings`).toBeGreaterThan(0);
        expect(
          buildings.some(building => building.rooms.length > 0),
          `${settingId}:${archetype.id}:rooms`
        ).toBe(true);
        expect(breakdown.headcount, `${settingId}:${archetype.id}:headcount`).toBeGreaterThan(0);
        expect(breakdown.netTake10GpPerDay, `${settingId}:${archetype.id}:net`).toBeGreaterThan(0);
        const gpPerScale = breakdown.netTake10GpPerDay / scale;
        expect(gpPerScale, `${settingId}:${archetype.id}:low`).toBeGreaterThanOrEqual(MIN_GP_PER_SCALE);
        expect(gpPerScale, `${settingId}:${archetype.id}:high`).toBeLessThanOrEqual(MAX_GP_PER_SCALE);
        expect(
          breakdown.contributions.some(contribution => contribution.capitalType === "gp"),
          `${settingId}:${archetype.id}:gp`
        ).toBe(true);
      }
    }
  });

  it("keeps the adjusted sci-fi package rosters thematic and in band", () => {
    const research = resolveOrganizationArchetype("research_institute", "astralTrek")!;
    const researchSeed = resolveOrganizationPackage(research.startingPackageId, "astralTrek")!;
    const researchOutput = packageOutput(researchSeed, research.defaultScale ?? 10);
    expect(researchOutput.buildings[0]?.templateId).toBe("university");
    expect(researchOutput.buildings[0]?.rooms.map(room => room.roomId)).toContain("classroom");
    expect(researchOutput.buildings[0]?.rooms.map(room => room.roomId)).toContain("observation_dome");
    expect(researchOutput.breakdown.netTake10GpPerDay / (research.defaultScale ?? 10)).toBeLessThanOrEqual(
      MAX_GP_PER_SCALE
    );

    const colonial = resolveOrganizationArchetype("colonial_company", "astralTrek")!;
    const colonialSeed = resolveOrganizationPackage(colonial.startingPackageId, "astralTrek")!;
    const colonialOutput = packageOutput(colonialSeed, colonial.defaultScale ?? 10);
    expect(colonialOutput.buildings[0]?.templateId).toBe("waterfront");
    expect(colonialOutput.buildings[0]?.rooms.map(room => room.roomId)).toContain("dock");
    expect(colonialOutput.breakdown.netTake10GpPerDay / (colonial.defaultScale ?? 10)).toBeLessThanOrEqual(
      MAX_GP_PER_SCALE
    );
  });

  it("resolves optional package capital pools to full downtime pools", () => {
    expect(packageCapital(undefined)).toBeUndefined();
    expect(packageCapital(CORE_ORGANIZATION_PACKAGES.megacorp)).toBeUndefined();
    expect(packageCapital({ id: "test", name: "Test", teams: [], capital: { gp: 120, influence: 4 } })).toEqual({
      gp: 120,
      goods: 0,
      influence: 4,
      labor: 0,
      magic: 0
    });
  });
});
