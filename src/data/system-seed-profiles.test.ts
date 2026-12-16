import { describe, expect, it } from "vitest";
import { DEVELOPMENTS_BY_ID } from "@/data/developments";
import { HOOK_SEED_PROFILES } from "@/data/hook-profiles";
import { CORE_ORGANIZATION_ARCHETYPES, CORE_ORGANIZATION_PACKAGES } from "@/data/organizations";
import { PF_BUILDINGS_CATALOG, PF_MANAGERS_CATALOG } from "@/data/pathfinder-downtime";
import { SYSTEM_HOOK_IDS } from "@/data/system-hooks";
import type { SystemSeedProfile } from "@/data/system-seed-profiles";
import { TAG_SEED_PROFILES } from "@/data/tag-profiles";
import { WORLD_TAG_IDS } from "@/data/world-tags";
import { STATION_ROLES, STATION_TIERS, STRUCTURE_STATUSES } from "@/model/system/system-structures";
import { DEVELOPMENT_ANCHOR_TYPES, DEVELOPMENT_STATUSES } from "@/types/development";

function assertValidProfile(label: string, profile: SystemSeedProfile): void {
  const structures = profile.structures ?? [];
  const developments = profile.developments ?? [];
  const orgs = profile.orgs ?? [];

  for (const structure of structures) {
    expect(STATION_ROLES, `${label} structure role ${structure.role}`).toContain(structure.role);
    if (structure.minTier) {
      expect(STATION_TIERS, `${label} structure minTier ${structure.minTier}`).toContain(structure.minTier);
    }
    if (structure.status) {
      expect(STRUCTURE_STATUSES, `${label} structure status ${structure.status}`).toContain(structure.status);
    }
  }

  for (const dev of developments) {
    const def = DEVELOPMENTS_BY_ID[dev.defId];
    expect(def, `${label} missing development template ${dev.defId}`).toBeDefined();
    expect(DEVELOPMENT_ANCHOR_TYPES, `${label} invalid anchor ${dev.anchor}`).toContain(dev.anchor);
    expect(def.allowedAnchors, `${label} anchor ${dev.anchor} not allowed on ${dev.defId}`).toContain(dev.anchor);
    if (dev.status) {
      expect(DEVELOPMENT_STATUSES, `${label} invalid development status ${dev.status}`).toContain(dev.status);
    }
    if (dev.anchor === "structure" || dev.targetHint === "matchingStructure") {
      expect(structures.length, `${label} targets a structure without declaring one`).toBeGreaterThan(0);
    }
  }

  for (const org of orgs) {
    expect(CORE_ORGANIZATION_ARCHETYPES[org.archetypeId], `${label} archetype ${org.archetypeId}`).toBeDefined();
    if (org.packageId) {
      expect(CORE_ORGANIZATION_PACKAGES[org.packageId], `${label} package ${org.packageId}`).toBeDefined();
    }
    if (org.managerId) {
      expect(PF_MANAGERS_CATALOG[org.managerId], `${label} manager ${org.managerId}`).toBeDefined();
    }
    if (org.buildingTypeId) {
      expect(PF_BUILDINGS_CATALOG[org.buildingTypeId], `${label} building ${org.buildingTypeId}`).toBeDefined();
    }
    if (org.vehicleTemplateId) {
      const vehicle = PF_BUILDINGS_CATALOG[org.vehicleTemplateId];
      expect(vehicle, `${label} vehicle ${org.vehicleTemplateId}`).toBeDefined();
      expect(vehicle.vehicleKind, `${label} ${org.vehicleTemplateId} is not a vehicle`).toBeDefined();
    }
  }
}

describe("seed profile catalogs", () => {
  it("covers all 79 system hook IDs with no missing or extra keys", () => {
    expect(Object.keys(HOOK_SEED_PROFILES).sort()).toEqual([...SYSTEM_HOOK_IDS].sort());
  });

  it("covers all 114 world tag IDs with no missing or extra keys", () => {
    expect(Object.keys(TAG_SEED_PROFILES).sort()).toEqual([...WORLD_TAG_IDS].sort());
  });

  it("references valid developments, structures, archetypes, packages, managers, buildings, and vehicles", () => {
    for (const [id, profile] of Object.entries(HOOK_SEED_PROFILES)) {
      assertValidProfile(`hook:${id}`, profile);
    }
    for (const [id, profile] of Object.entries(TAG_SEED_PROFILES)) {
      assertValidProfile(`tag:${id}`, profile);
    }
  });
});
