import { z } from "zod";
import { Living } from "@/model/physical/living-generator";
import { LIVING_CLASSIC_PRESET, livingCapabilityId } from "@/model/physical/living-primitives/preset";
import type { CapabilityRegistry } from "@/model/scripting/registry";

/** One capability per preset phase, so scripts can run, toggle or replace Living World steps. */
export function registerLivingCapabilities(registry: CapabilityRegistry): void {
  for (const step of LIVING_CLASSIC_PRESET.steps) {
    registry.registerVerb<Record<string, never>>({
      id: livingCapabilityId(step.id),
      scopes: ["world2d", "globe3d"],
      description: step.label,
      mutates: true,
      argsSchema: z.object({}),
      apply: () => {
        Living.runPresetStep(step.id);
      }
    });
  }
}
