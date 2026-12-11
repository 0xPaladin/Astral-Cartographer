import { describe, expect, it } from "vitest";
import { BUILTIN_SCRIPTS } from "@/data/scripts/builtin-scripts";
import { LIVING_CLASSIC_PACKAGE, LIVING_SCRIPT_PACKAGES } from "@/data/scripts/living/classic";
import { LIVING_CLASSIC_PRESET } from "@/model/physical/living-primitives/preset";

describe("living classic script preset", () => {
  it("covers every classic step with a phase package", () => {
    const phaseIds = new Set(LIVING_SCRIPT_PACKAGES.map(pkg => pkg.meta.id));
    for (const step of LIVING_CLASSIC_PRESET.steps) {
      expect(phaseIds.has(`living/${step.id.replace(/\./g, "-")}`)).toBe(true);
    }
    const refs = (LIVING_CLASSIC_PACKAGE.pipeline?.phases ?? []).flatMap(phase => phase.steps);
    expect(refs).toHaveLength(LIVING_CLASSIC_PRESET.steps.length);
    expect(refs.every(ref => phaseIds.has(ref.scriptId))).toBe(true);
  });

  it("is published as a built-in chain", () => {
    const builtin = BUILTIN_SCRIPTS.find(pkg => pkg.meta.id === "living/classic");
    expect(builtin?.meta.kind).toBe("pipeline");
    expect(builtin?.meta.builtin).toBe(true);
    expect(BUILTIN_SCRIPTS.some(pkg => pkg.meta.id === "living/background-armies")).toBe(true);
  });
});
