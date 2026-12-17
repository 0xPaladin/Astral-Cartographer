import { describe, expect, it } from "vitest";
import { CORE_ORGANIZATION_PACKAGES } from "@/data/organizations";
import { generateSystemCharacters, systemCharacterProfileForTemplate } from "@/model/system/system-characters";
import type { SystemSociety } from "@/model/system/system-society";
import type { SystemOrganization } from "@/types/pathfinder-downtime";

describe("system character sci-fi and PF org package mapping", () => {
  it("maps every core organization package id without falling back to generic freeblade unless intentional", () => {
    for (const id of Object.keys(CORE_ORGANIZATION_PACKAGES)) {
      const mapped = systemCharacterProfileForTemplate(id);
      expect(mapped.archetype, id).toBeDefined();
      expect(mapped.role, id).toBeDefined();
      if (id !== "fight_club") {
        expect(mapped.archetype, id).not.toBe("freeblade");
      }
    }
  });

  it("derives distinct archetypes and roles for hook/tag-generated sci-fi organizations", () => {
    const society = {
      cradleBodyId: "planet-1",
      cultures: [{ id: "c1", name: "Solar", color: "#38bdf8" }],
      effectiveBodies: [{ id: "planet-1", name: "Prime", colonizable: true, archetype: "terran" }],
      bodies: {}
    } as unknown as SystemSociety;

    const orgs = [
      {
        id: "sys-org-hook-1",
        name: "Orbital Research Combine",
        templateId: "research_institute",
        scale: 10,
        anchor: { kind: "node", nodeId: "hook-struct-1" },
        color: "#38bdf8",
        icon: "🔬",
        allegiance: "chartered",
        alignment: "neutral",
        teams: [],
        buildingIds: [],
        relations: {}
      },
      {
        id: "sys-org-tag-cold-war-1",
        name: "Watchers Directorate",
        templateId: "intelligence_agency",
        scale: 10,
        anchor: { kind: "node", nodeId: "planet-1" },
        color: "#6366f1",
        icon: "👁️",
        allegiance: "clandestine",
        alignment: "neutral",
        teams: [],
        buildingIds: [],
        relations: {}
      },
      {
        id: "sys-org-tag-alien-ruins-1",
        name: "Xeno Synod",
        templateId: "xeno_order",
        scale: 10,
        anchor: { kind: "node", nodeId: "planet-1" },
        color: "#a855f7",
        icon: "🛸",
        allegiance: "chartered",
        alignment: "neutral",
        teams: [],
        buildingIds: [],
        relations: {}
      },
      {
        id: "sys-org-tag-unbound-ai-1",
        name: "Machine Mesh",
        templateId: "ai_collective",
        scale: 10,
        anchor: { kind: "node", nodeId: "planet-1" },
        color: "#14b8a6",
        icon: "🤖",
        allegiance: "autonomous",
        alignment: "neutral",
        teams: [],
        buildingIds: [],
        relations: {}
      }
    ] as unknown as SystemOrganization[];

    const chars = generateSystemCharacters({ systemSeed: "scifi-chars-1", society, organizations: orgs });
    expect(chars.map(c => ({ target: c.roles[0]?.targetId, role: c.roles[0]?.type, arch: c.hero?.archetype }))).toEqual(
      [
        { target: "sys-org-hook-1", role: "specialist", arch: "scholar" },
        { target: "sys-org-tag-cold-war-1", role: "agent", arch: "shadow" },
        { target: "sys-org-tag-alien-ruins-1", role: "prophet", arch: "scholar" },
        { target: "sys-org-tag-unbound-ai-1", role: "specialist", arch: "alchemist" }
      ]
    );
  });
});
