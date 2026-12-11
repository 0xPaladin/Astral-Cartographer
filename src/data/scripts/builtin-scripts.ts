import { LIVING_SCRIPT_PACKAGES } from "@/data/scripts/living/classic";
import { sealScriptPackage } from "@/model/scripting/script-schema";
import type { ScriptPackage } from "@/types/scripting";

const fortifyBurg = sealScriptPackage({
  meta: {
    id: "builtin/fortify-burg",
    title: "Fortify a Burg",
    version: "1.0.0",
    description: "Raise or lower the walls of one settlement.",
    kind: "action",
    scopes: ["sector", "world2d", "globe3d"],
    portable: true,
    tags: ["builtin", "utility"],
    builtin: true
  },
  inputs: {
    burg: { type: "entity", required: true, label: "Burg" },
    walls: { type: "boolean", default: true, label: "Build walls" }
  },
  outputs: {
    fortified: { type: "boolean", label: "Fortified" }
  },
  modules: [
    {
      id: "main",
      program: {
        steps: [
          {
            kind: "verb",
            id: "walls",
            verb: "world.burg.setBuilding",
            args: { burg: { fromInput: "burg" }, building: "walls", present: { fromInput: "walls" } }
          },
          { kind: "set", id: "result", output: "fortified", value: { fromInput: "walls" } }
        ]
      }
    }
  ]
});

const fortifyPipeline = sealScriptPackage({
  meta: {
    id: "builtin/fortify-frontier",
    title: "Fortify Frontier",
    version: "1.0.0",
    description: "Sequential chain example: fortify one burg.",
    kind: "pipeline",
    scopes: ["sector", "world2d", "globe3d"],
    portable: true,
    tags: ["builtin", "example"],
    builtin: true
  },
  inputs: {
    burg: { type: "entity", required: true, label: "Burg" }
  },
  modules: [{ id: "main", title: "Chain" }],
  pipeline: {
    mode: "sequential",
    steps: [
      {
        id: "fortify",
        scriptId: "builtin/fortify-burg",
        enabled: true,
        inputs: { burg: { fromInput: "burg" }, walls: true }
      }
    ]
  }
});

export const BUILTIN_SCRIPTS: readonly ScriptPackage[] = [fortifyBurg, fortifyPipeline, ...LIVING_SCRIPT_PACKAGES];
