import { describe, expect, it } from "vitest";
import type { DevelopmentDef, SystemDevelopment } from "@/types/development";
import { DEVELOPMENT_EFFECT_CAPS, EMPTY_DEVELOPMENT_EFFECTS, resolveDevelopmentEffects } from "./development-effects";

const anchor = { type: "body", bodyId: "planet-1", zone: "high" } as const;

function development(id: string, defId: string, extra: Partial<SystemDevelopment> = {}): SystemDevelopment {
  return { id, defId, anchor, status: "active", ...extra };
}

describe("resolveDevelopmentEffects", () => {
  it("returns zero effects for empty or unknown developments", () => {
    expect(resolveDevelopmentEffects(undefined)).toBe(EMPTY_DEVELOPMENT_EFFECTS);
    expect(resolveDevelopmentEffects([])).toBe(EMPTY_DEVELOPMENT_EFFECTS);
    expect(resolveDevelopmentEffects([development("x", "not-a-template")])).toBe(EMPTY_DEVELOPMENT_EFFECTS);
    expect(
      resolveDevelopmentEffects([
        development("x", "smithy", { status: "planned" }),
        development("y", "tannery", { removed: true })
      ])
    ).toBe(EMPTY_DEVELOPMENT_EFFECTS);
  });

  it("applies station defaults, tier scaling and damaged scaling", () => {
    const station = resolveDevelopmentEffects([development("a", "spaceport")]);
    expect(station.productivityPct).toBeCloseTo(0.02, 6);
    expect(station.stationUpkeepFlat).toBeCloseTo(0.2, 6);
    expect(station.lines).toHaveLength(1);
    expect(station.lines[0]).toMatchObject({
      developmentId: "a",
      defId: "spaceport",
      name: "Spaceport",
      tier: "station",
      scale: 1
    });

    const outpost = resolveDevelopmentEffects([development("a", "spaceport", { tier: "outpost" })]);
    expect(outpost.productivityPct).toBeCloseTo(0.01, 6);
    expect(outpost.stationUpkeepFlat).toBeCloseTo(0.1, 6);

    const major = resolveDevelopmentEffects([development("a", "spaceport", { tier: "major" })]);
    expect(major.productivityPct).toBeCloseTo(0.04, 6);
    expect(major.stationUpkeepFlat).toBeCloseTo(0.4, 6);

    const damaged = resolveDevelopmentEffects([development("a", "spaceport", { status: "damaged" })]);
    expect(damaged.productivityPct).toBeCloseTo(0.01, 6);
    expect(damaged.stationUpkeepFlat).toBeCloseTo(0.1, 6);
    expect(damaged.lines[0]!.scale).toBe(0.5);
  });

  it("ignores construction, derelict and ruin statuses", () => {
    for (const status of ["planned", "construction", "derelict", "ruin"] as const) {
      expect(resolveDevelopmentEffects([development("a", "smithy", { status })])).toBe(EMPTY_DEVELOPMENT_EFFECTS);
    }
  });

  it("sums active developments and records one contributor line each", () => {
    const summary = resolveDevelopmentEffects([
      development("a", "smithy", { tier: "major" }),
      development("b", "tannery"),
      development("c", "hospital", { name: "Field Cross" })
    ]);
    // smithy major: +6% productivity, +2% infrastructure upkeep
    // tannery station: +3% productivity, +1% infrastructure upkeep
    // hospital station: -1% population upkeep, -0.01 unrest, +0.015 access
    expect(summary.productivityPct).toBeCloseTo(0.09, 6);
    expect(summary.infrastructureUpkeepPct).toBeCloseTo(0.03, 6);
    expect(summary.populationUpkeepPct).toBeCloseTo(-0.01, 6);
    expect(summary.unrestFlat).toBeCloseTo(-0.01, 6);
    expect(summary.accessFlat).toBeCloseTo(0.015, 6);
    expect(summary.lines.map(line => line.developmentId)).toEqual(["a", "b", "c"]);
    expect(summary.lines[2]!.name).toBe("Field Cross");
    expect(summary.lines[2]!.effects).toEqual({
      unrestFlat: -0.01,
      accessFlat: 0.015,
      populationUpkeepPct: -0.01
    });
  });

  it("clamps every system total at the documented caps", () => {
    const many = (defId: string, count: number, tier: "major" | "station" = "major") =>
      Array.from({ length: count }, (_, index) => development(`${defId}-${index}`, defId, { tier }));

    expect(resolveDevelopmentEffects(many("smithy", 20)).productivityPct).toBe(
      DEVELOPMENT_EFFECT_CAPS.productivityPct[1]
    );
    expect(resolveDevelopmentEffects(many("thievesGuild", 20)).corruptionPoints).toBe(
      DEVELOPMENT_EFFECT_CAPS.corruptionPoints[1]
    );
    expect(resolveDevelopmentEffects(many("secureWarehouse", 10)).stockpileDays).toBe(
      DEVELOPMENT_EFFECT_CAPS.stockpileDays[1]
    );
    expect(resolveDevelopmentEffects(many("generalStore", 20)).accessFlat).toBe(DEVELOPMENT_EFFECT_CAPS.accessFlat[1]);
    expect(resolveDevelopmentEffects(many("tavernDive", 20)).unrestFlat).toBe(DEVELOPMENT_EFFECT_CAPS.unrestFlat[1]);
  });

  it("applies per-template overrides on top of the named effect profile", () => {
    const customDefs: Record<string, DevelopmentDef> = {
      custom: {
        id: "custom",
        name: "Custom",
        icon: "icon-star",
        category: "civic",
        allowedAnchors: ["body"],
        tags: [],
        effectProfile: "civic",
        effects: { unrestFlat: -0.05, accessFlat: 0.03 }
      }
    };
    const summary = resolveDevelopmentEffects([development("a", "custom")], customDefs);
    expect(summary.adminFrictionDelta).toBeCloseTo(-0.015, 6);
    expect(summary.unrestFlat).toBeCloseTo(-0.05, 6);
    expect(summary.accessFlat).toBeCloseTo(0.03, 6);
  });
});
