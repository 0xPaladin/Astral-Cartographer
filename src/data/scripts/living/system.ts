import { sealScriptPackage } from "@/model/scripting/script-schema";
import type { ScriptPackage } from "@/types/scripting";

const works = sealScriptPackage({
  meta: {
    id: "living/system-works",
    title: "System Works",
    version: "1.0.0",
    description: "Commission every structure under construction in the active system.",
    kind: "simulation",
    scopes: ["system"],
    portable: true,
    tags: ["living", "system", "builtin"],
    builtin: true
  },
  modules: [
    {
      id: "main",
      program: { steps: [{ kind: "verb", id: "commission", verb: "system.structure.activateAll", args: {} }] }
    }
  ]
});

export const SYSTEM_LIVING_PACKAGES: readonly ScriptPackage[] = [
  works,
  sealScriptPackage({
    meta: {
      id: "living/system-classic",
      title: "Living System (Starter)",
      version: "1.0.0",
      description: "A starter system tick: commission structures under construction.",
      kind: "pipeline",
      scopes: ["system"],
      portable: true,
      tags: ["living", "system", "builtin"],
      builtin: true
    },
    modules: [{ id: "main", title: "Living System" }],
    pipeline: {
      mode: "sequential",
      steps: [{ id: "works", scriptId: "living/system-works", enabled: true }]
    }
  })
];
