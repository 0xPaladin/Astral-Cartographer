import { afterEach, describe, expect, it, vi } from "vitest";
import { registerLivingCapabilities } from "@/bridge/scripting/living-capabilities";
import { Living } from "@/model/physical/living-generator";
import {
  getLivingPreset,
  LIVING_CLASSIC_PRESET,
  livingCapabilityId,
  resetLivingPreset,
  setLivingPreset
} from "@/model/physical/living-primitives/preset";
import { CapabilityRegistry, ScriptCapabilityRun } from "@/model/scripting/registry";
import type { LivingWorldState } from "@/types/living";

describe("living preset", () => {
  afterEach(() => {
    resetLivingPreset();
    vi.restoreAllMocks();
  });

  it("ships the classic tick as ordered, enabled steps", () => {
    expect(LIVING_CLASSIC_PRESET.steps[0]?.id).toBe("calendar");
    expect(LIVING_CLASSIC_PRESET.steps.at(-1)?.id).toBe("plan");
    expect(LIVING_CLASSIC_PRESET.steps.every(step => step.enabled)).toBe(true);
    expect(LIVING_CLASSIC_PRESET.steps.map(step => step.id)).toContain("background.armies");
  });

  it("runs only the enabled preset steps", () => {
    const id = "test/trimmed";
    setLivingPreset({
      id,
      title: "Trimmed",
      steps: [
        { id: "calendar", label: "Calendar", enabled: true },
        { id: "background.timers", label: "Timers", enabled: false },
        { id: "plan", label: "Plan", enabled: true }
      ]
    });
    const fake = { seed: "test", tick: 0, season: 0 } as LivingWorldState;
    const called: string[] = [];
    vi.spyOn(Living, "init").mockReturnValue(fake);
    vi.spyOn(Living, "runPresetStep").mockImplementation((stepId: string) => {
      called.push(stepId);
      return fake;
    });

    Living.tick(1);
    expect(called).toEqual(["calendar", "plan"]);
    expect(getLivingPreset().id).toBe(id);
  });

  it("defaults to the full classic order", () => {
    const fake = { seed: "test", tick: 0, season: 0 } as LivingWorldState;
    const called: string[] = [];
    vi.spyOn(Living, "init").mockReturnValue(fake);
    vi.spyOn(Living, "runPresetStep").mockImplementation((stepId: string) => {
      called.push(stepId);
      return fake;
    });

    Living.tick(1);
    expect(called).toEqual(LIVING_CLASSIC_PRESET.steps.map(step => step.id));
  });

  it("exposes each phase as a capability", () => {
    const registry = new CapabilityRegistry();
    registerLivingCapabilities(registry);
    const called: string[] = [];
    vi.spyOn(Living, "init").mockReturnValue({ seed: "test", tick: 0, season: 0 } as LivingWorldState);
    vi.spyOn(Living, "runPresetStep").mockImplementation((stepId: string) => {
      called.push(stepId);
      return {} as LivingWorldState;
    });

    const run = new ScriptCapabilityRun(registry, { mode: "commit", scope: { scale: "world2d" } });
    const result = run.run(livingCapabilityId("calendar"), {});
    expect(result.applied).toBe(true);
    expect(called).toEqual(["calendar"]);
    expect(registry.verb(livingCapabilityId("eschaton"))).toBeDefined();
  });
});
