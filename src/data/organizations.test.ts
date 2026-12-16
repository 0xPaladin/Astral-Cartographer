import { afterEach, describe, expect, it } from "vitest";
import { FACTIONS_CATALOG } from "@/data/factions-catalog";
import {
  PF_BUILDINGS_CATALOG,
  PF_ORGANIZATIONS_CATALOG,
  PF_ROOMS_CATALOG,
  PF_TEAMS_CATALOG
} from "@/data/pathfinder-downtime";
import {
  resolveOrganizationArchetype,
  resolveOrganizationArchetypeDisplay,
  resolveOrganizationArchetypeId,
  resolveOrganizationArchetypes,
  resolveOrganizationCategories,
  resolveOrganizationPackage,
  resolveOrganizationPackages,
  SETTING_PACKS,
  type SettingPack
} from "@/data/settings";

const TEST_SETTING = "__testOrganizations";
const SHIPPED_SETTINGS = [
  "fantasy",
  "astralTrek",
  "astralImperium",
  "grimdark",
  "verse",
  "nearFuture",
  "swordAndPlanet"
] as const;
const NEW_ARCHETYPES = [
  "megacorp",
  "trade_league",
  "research_institute",
  "intelligence_agency",
  "labor_combine",
  "media_network",
  "colonial_company",
  "ai_collective",
  "xeno_order",
  "ai_order"
] as const;

afterEach(() => {
  delete SETTING_PACKS[TEST_SETTING];
});

describe("organization catalog resolution", () => {
  it("contains the legacy faction archetypes and the new sci-fi archetypes", () => {
    const ids = new Set(resolveOrganizationArchetypes("astralTrek").map(archetype => archetype.id));
    for (const id of Object.keys(FACTIONS_CATALOG)) expect(ids.has(id), id).toBe(true);
    for (const id of [
      "megacorp",
      "trade_league",
      "research_institute",
      "intelligence_agency",
      "labor_combine",
      "media_network",
      "colonial_company",
      "ai_collective",
      "xeno_order",
      "ai_order"
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("exposes every legacy PF organization as a starting package", () => {
    const packages = new Set(resolveOrganizationPackages("astralTrek").map(entry => entry.id));
    for (const id of Object.keys(PF_ORGANIZATIONS_CATALOG)) expect(packages.has(id), id).toBe(true);
  });

  it("resolves a valid starting package for every archetype", () => {
    const packages = new Set(resolveOrganizationPackages("astralTrek").map(entry => entry.id));
    for (const archetype of resolveOrganizationArchetypes("astralTrek")) {
      expect(packages.has(archetype.startingPackageId), archetype.id).toBe(true);
    }
  });

  it("keeps every package team, building and room id valid", () => {
    for (const pack of resolveOrganizationPackages("astralTrek")) {
      for (const team of pack.teams) expect(PF_TEAMS_CATALOG[team.teamId], `${pack.id}:${team.teamId}`).toBeDefined();
      for (const building of pack.buildings ?? []) {
        if (building.templateId)
          expect(PF_BUILDINGS_CATALOG[building.templateId], `${pack.id}:${building.templateId}`).toBeDefined();
        for (const room of building.rooms)
          expect(PF_ROOMS_CATALOG[room.roomId], `${pack.id}:${room.roomId}`).toBeDefined();
      }
    }
  });

  it("resolves legacy archetype and package aliases", () => {
    expect(resolveOrganizationArchetypeId("thieves_guild")).toBe("shadow_syndicate");
    expect(resolveOrganizationArchetypeId("artisans_guild")).toBe("merchant_consortium");
    expect(resolveOrganizationArchetype("thieves_guild")?.id).toBe("shadow_syndicate");
    expect(resolveOrganizationPackage("artisans_guild")?.id).toBe("artisans_guild");
    expect(resolveOrganizationPackage("trade_guild")?.id).toBe("artisans_guild");
  });

  it("applies setting vocabulary labels to archetypes and packages", () => {
    expect(resolveOrganizationArchetype("merchant_consortium", "astralTrek")?.name).toBe("Grand Trade Consortium");
    expect(resolveOrganizationPackage("artisans_guild", "astralTrek")?.name).toBe("Fabricators' Guild");
  });

  it("supports hidden archetypes, pack overrides, defaults and package changes", () => {
    const testPack: SettingPack = {
      ...SETTING_PACKS.fantasy,
      id: TEST_SETTING,
      label: "Test Pack",
      organizations: {
        archetypes: {
          megacorp: { hidden: true },
          test_guild: {
            name: "Test Guild",
            category: "political",
            defaultAllegiance: "state_arm",
            defaultExpansionScope: "state",
            defaultAlignment: "lawful",
            icon: "🧪",
            description: "A test archetype.",
            startingPackageId: "megacorp"
          }
        },
        defaults: {
          trade_league: { category: "political" }
        },
        namePatterns: {
          megacorp: ["{name} Test Corp"]
        },
        packages: {
          megacorp: {
            teams: [{ teamId: "sage", count: 2 }]
          }
        }
      }
    };
    SETTING_PACKS[TEST_SETTING] = testPack;

    const archetypes = resolveOrganizationArchetypes(TEST_SETTING);
    expect(archetypes.some(archetype => archetype.id === "megacorp")).toBe(false);
    expect(resolveOrganizationArchetype("megacorp", TEST_SETTING)).toBeUndefined();
    expect(archetypes.find(archetype => archetype.id === "trade_league")?.category).toBe("political");
    expect(archetypes.find(archetype => archetype.id === "test_guild")?.name).toBe("Test Guild");
    expect(resolveOrganizationPackage("megacorp", TEST_SETTING)?.teams).toEqual([{ teamId: "sage", count: 2 }]);
  });

  it("derives ordered categories from the visible catalog and keeps hidden archetypes displayable", () => {
    expect(resolveOrganizationCategories("astralTrek")).toEqual([
      "commercial",
      "adventuring",
      "underworld",
      "religious",
      "political",
      "martial"
    ]);

    const hidden = Object.fromEntries(
      resolveOrganizationArchetypes("astralImperium").map(archetype => [archetype.id, { hidden: true }])
    );
    SETTING_PACKS[TEST_SETTING] = {
      ...SETTING_PACKS.fantasy,
      id: TEST_SETTING,
      label: "Empty Pack",
      organizations: { archetypes: hidden }
    };

    expect(resolveOrganizationArchetypes(TEST_SETTING)).toEqual([]);
    expect(resolveOrganizationCategories(TEST_SETTING)).toEqual([]);
    expect(resolveOrganizationArchetype("megacorp", TEST_SETTING)).toBeUndefined();
    expect(resolveOrganizationArchetypeDisplay("megacorp", TEST_SETTING)?.name).toBe("Megacorporation");
    expect(resolveOrganizationArchetypeDisplay("thieves_guild", TEST_SETTING)?.id).toBe("shadow_syndicate");
    expect(resolveOrganizationArchetypeDisplay("__custom_org", TEST_SETTING)).toBeUndefined();
  });

  it("resolves valid archetypes and starting packages for every shipped setting", () => {
    for (const settingId of SHIPPED_SETTINGS) {
      const archetypes = resolveOrganizationArchetypes(settingId);
      const packages = new Set(resolveOrganizationPackages(settingId).map(entry => entry.id));
      const ids = archetypes.map(archetype => archetype.id);
      expect(new Set(ids).size, settingId).toBe(ids.length);
      for (const archetype of archetypes) {
        expect(archetype.name, `${settingId}:${archetype.id}`).toBeTruthy();
        expect(archetype.icon, `${settingId}:${archetype.id}`).toBeTruthy();
        expect(packages.has(archetype.startingPackageId), `${settingId}:${archetype.id}`).toBe(true);
      }
      for (const pack of resolveOrganizationPackages(settingId)) {
        for (const team of pack.teams) {
          expect(PF_TEAMS_CATALOG[team.teamId], `${settingId}:${pack.id}:${team.teamId}`).toBeDefined();
        }
        for (const building of pack.buildings ?? []) {
          if (building.templateId) {
            expect(PF_BUILDINGS_CATALOG[building.templateId], `${settingId}:${pack.id}`).toBeDefined();
          }
          for (const room of building.rooms) {
            expect(PF_ROOMS_CATALOG[room.roomId], `${settingId}:${pack.id}:${room.roomId}`).toBeDefined();
          }
        }
      }
    }
  });

  it("keeps every sci-fi archetype visible in sci-fi packs and hides the new ones in fantasy", () => {
    for (const settingId of SHIPPED_SETTINGS.filter(id => id !== "fantasy")) {
      const ids = new Set(resolveOrganizationArchetypes(settingId).map(archetype => archetype.id));
      for (const id of NEW_ARCHETYPES) expect(ids.has(id), `${settingId}:${id}`).toBe(true);
    }
    const fantasyIds = new Set(resolveOrganizationArchetypes("fantasy").map(archetype => archetype.id));
    for (const id of NEW_ARCHETYPES) {
      expect(fantasyIds.has(id), id).toBe(false);
      expect(resolveOrganizationArchetype(id, "fantasy"), id).toBeUndefined();
    }
  });

  it("applies pack-specific labels, additions, defaults and name patterns", () => {
    expect(resolveOrganizationArchetype("megacorp", "astralTrek")?.name).toBe("Commercial Combine");
    expect(resolveOrganizationArchetype("megacorp", "astralImperium")?.name).toBe("Chartist Mega-Combine");
    expect(resolveOrganizationArchetype("megacorp", "astralImperium")?.icon).toBe("🏛️");
    expect(resolveOrganizationArchetype("megacorp", "verse")?.icon).toBe("🜏");
    expect(resolveOrganizationArchetype("megacorp", "swordAndPlanet")?.icon).toBe("👑");
    expect(resolveOrganizationArchetype("rogue_trader", "astralImperium")?.name).toBe("Rogue Trader Dynasty");
    expect(resolveOrganizationArchetype("forge_cult", "grimdark")?.name).toBe("Forge-Cult");
    expect(resolveOrganizationPackage("megacorp", "astralTrek")?.name).toBe("Commercial Combine");
    expect(resolveOrganizationArchetype("megacorp", "astralTrek")?.namePatterns).toContain("United {name}");
    expect(resolveOrganizationArchetype("megacorp", "astralImperium")?.namePatterns).toContain("House {name} Combine");
  });
});
