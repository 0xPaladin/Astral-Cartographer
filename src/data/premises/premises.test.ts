import { describe, expect, it } from "vitest";
import { PREMISE_PRESETS, presetForRules } from "@/data/premises";
import { premiseRulesSchema } from "@/model/options/premise-schema";

describe("premise presets", () => {
  it("parses every preset against the options schema", () => {
    for (const preset of PREMISE_PRESETS) {
      expect(premiseRulesSchema.parse(preset.rules)).toEqual(preset.rules);
      expect(preset.label).toBeTruthy();
      expect(preset.blurb).toBeTruthy();
    }
    expect(new Set(PREMISE_PRESETS.map(preset => preset.id)).size).toBe(PREMISE_PRESETS.length);
  });

  it("matches a ruleset back to its preset, whatever the key order", () => {
    const neutral = PREMISE_PRESETS.find(preset => preset.id === "neutral-zone")!;
    const reordered = {
      neutralZone: { ...neutral.rules.neutralZone! },
      atWar: { ...neutral.rules.atWar! },
      oneEmpirePerCulture: true,
      oneCulturePerEmpire: true
    };
    expect(presetForRules(reordered)?.id).toBe("neutral-zone");
    expect(presetForRules({})).toBeUndefined();
    expect(presetForRules({ ...neutral.rules, atWar: { share: 0.1 } })).toBeUndefined();
  });

  it("keeps the rule values in their bands", () => {
    expect(premiseRulesSchema.safeParse({ atWar: { share: 1.5 } }).success).toBe(false);
    expect(
      premiseRulesSchema.safeParse({
        neutralZone: { between: "largest-borders", width: 9, systems: "independent", development: "border" }
      }).success
    ).toBe(false);
    expect(premiseRulesSchema.safeParse({ unknownRule: true }).success).toBe(false);
  });
});
