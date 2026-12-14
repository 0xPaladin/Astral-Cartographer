import { describe, expect, it } from "vitest";
import type { BurgBuilding, BurgOrganization } from "@/types/pathfinder-downtime";
import {
  buildingCreateCost,
  computeOrganizationBreakdown,
  computeSubtreeRollup,
  organizationCreateCost,
  resolveScaledCheck
} from "./downtime-engine";

describe("downtime-engine scaling", () => {
  const guild: BurgOrganization = {
    id: "org1",
    name: "Sector Guild",
    teams: [{ id: "t1", teamId: "soldiers", targetCapital: "gp" }],
    buildingIds: ["b1"],
    managers: [{ id: "m1", managerId: "lieutenant", active: true }]
  };
  const hall: BurgBuilding = {
    id: "b1",
    name: "Compound",
    rooms: [{ id: "r1", roomId: "barracks", targetCapital: "gp" }],
    vehicle: { kind: "ship", status: "docked" }
  };

  it("scales headcount, money, and wages by 10x, 100x, 1000x and 10000x while keeping d20 modifiers intact", () => {
    const b1 = computeOrganizationBreakdown([guild], [hall], "org1", 1);
    const b10 = computeOrganizationBreakdown([guild], [hall], "org1", 10);
    const b100 = computeOrganizationBreakdown([guild], [hall], "org1", 100);
    const b1000 = computeOrganizationBreakdown([guild], [hall], "org1", 1000);
    const b10000 = computeOrganizationBreakdown([guild], [hall], "org1", 10000);

    expect(b10.headcount).toBe(b1.headcount * 10);
    expect(b100.headcount).toBe(b1.headcount * 100);
    expect(b1000.headcount).toBe(b1.headcount * 1000);
    expect(b10000.headcount).toBe(b1.headcount * 10000);
    expect(b10.take10GpPerDay).toBeCloseTo(b1.take10GpPerDay * 10, 6);
    expect(b100.take10GpPerDay).toBeCloseTo(b1.take10GpPerDay * 100, 6);
    expect(b1000.take10GpPerDay).toBeCloseTo(b1.take10GpPerDay * 1000, 6);
    expect(b10000.take10GpPerDay).toBeCloseTo(b1.take10GpPerDay * 10000, 6);
    expect(b10.dailyManagerWageGp).toBe(b1.dailyManagerWageGp * 10);
    expect(b100.dailyManagerWageGp).toBe(b1.dailyManagerWageGp * 100);
    expect(b1000.dailyManagerWageGp).toBe(b1.dailyManagerWageGp * 1000);
    expect(b10000.dailyManagerWageGp).toBe(b1.dailyManagerWageGp * 10000);
    expect(b100.modifiers.gp).toBe(b1.modifiers.gp);

    expect(organizationCreateCost(guild, 100).gp).toBe(organizationCreateCost(guild, 1).gp * 100);
    expect(buildingCreateCost(hall, 10).gp).toBe(buildingCreateCost(hall, 1).gp * 10);

    const gpRoll100 = resolveScaledCheck("gp", 5, 10, 100);
    expect(gpRoll100.earned).toBe(150);
    const laborRoll10 = resolveScaledCheck("labor", 10, 10, 10);
    expect(laborRoll10.earned).toBe(2);
    expect(laborRoll10.earnedCost).toBe(200);
  });

  it("computes subtree rollups across HQ and child branch orgs", () => {
    const branch: BurgOrganization = {
      id: "org2",
      name: "Rim Branch",
      teams: [{ id: "t2", teamId: "guards", targetCapital: "gp" }],
      buildingIds: []
    };
    const rollup = computeSubtreeRollup(guild, [branch], org => (org.id === "org1" ? [hall] : []), 100);
    expect(rollup.branchCount).toBe(1);
    expect(rollup.buildingCount).toBe(1);
    expect(rollup.vehicleCount).toBe(1);
    expect(rollup.headcount).toBe(1000);
  });
});
