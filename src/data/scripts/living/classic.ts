import { LIVING_CLASSIC_PRESET, livingCapabilityId } from "@/model/physical/living-primitives/preset";
import { sealScriptPackage } from "@/model/scripting/script-schema";
import type { PipelinePhase, ScriptPackage } from "@/types/scripting";

const LIVING_SCOPES = ["world2d", "globe3d"] as const;

function phasePackage(stepId: string, label: string): ScriptPackage {
  const id = `living/${stepId.replace(/\./g, "-")}`;
  return sealScriptPackage({
    meta: {
      id,
      title: label,
      version: "1.0.0",
      description: `Living World phase: ${label}`,
      kind: "simulation",
      scopes: LIVING_SCOPES,
      portable: true,
      tags: ["living", "builtin"],
      builtin: true
    },
    modules: [
      {
        id: "main",
        program: {
          steps: [{ kind: "verb", id: "run", verb: livingCapabilityId(stepId), args: {} }]
        }
      }
    ]
  });
}

const phasePackages = LIVING_CLASSIC_PRESET.steps.map(step => phasePackage(step.id, step.label));

function phase(id: string, label: string, stepIds: readonly string[]): PipelinePhase {
  return {
    id,
    label,
    mode: "direct",
    steps: stepIds.map(stepId => ({
      id: `${id}-${stepId.replace(/\./g, "-")}`,
      scriptId: `living/${stepId.replace(/\./g, "-")}`,
      enabled: true
    }))
  };
}

const phases: PipelinePhase[] = [
  phase(
    "calendar",
    "Calendar",
    LIVING_CLASSIC_PRESET.steps.filter(step => step.id === "calendar").map(step => step.id)
  ),
  phase(
    "background",
    "Background Sync",
    LIVING_CLASSIC_PRESET.steps.filter(step => step.id.startsWith("background.")).map(step => step.id)
  ),
  phase(
    "active",
    "Active Operations",
    LIVING_CLASSIC_PRESET.steps
      .filter(step => ["rebellions", "schemes", "notable"].includes(step.id))
      .map(step => step.id)
  ),
  phase(
    "post",
    "Post-Tick",
    LIVING_CLASSIC_PRESET.steps.filter(step => ["trouble", "eschaton", "plan"].includes(step.id)).map(step => step.id)
  )
];

export const LIVING_CLASSIC_PACKAGE: ScriptPackage = sealScriptPackage({
  meta: {
    id: "living/classic",
    title: "Living World (Classic)",
    version: "1.0.0",
    description: "The seasonal Living World tick as a toggleable phased chain.",
    kind: "pipeline",
    scopes: LIVING_SCOPES,
    portable: true,
    tags: ["living", "simulation", "builtin"],
    builtin: true
  },
  modules: [{ id: "main", title: "Living World" }],
  pipeline: {
    mode: "phased",
    phases,
    defaults: { beatBudget: 2 }
  }
});

export const LIVING_SCRIPT_PACKAGES: readonly ScriptPackage[] = [LIVING_CLASSIC_PACKAGE, ...phasePackages];
