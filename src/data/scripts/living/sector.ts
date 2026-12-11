import { sealScriptPackage } from "@/model/scripting/script-schema";
import type { ScriptPackage } from "@/types/scripting";

const transits = sealScriptPackage({
  meta: {
    id: "living/sector-transits",
    title: "Sector Transits",
    version: "1.0.0",
    description: "Advance every in-transit megaship by one day.",
    kind: "simulation",
    scopes: ["sector"],
    portable: true,
    tags: ["living", "sector", "builtin"],
    builtin: true
  },
  modules: [
    {
      id: "main",
      program: { steps: [{ kind: "verb", id: "advance", verb: "sector.vessel.advanceAll", args: { days: 1 } }] }
    }
  ]
});

const anomalies = sealScriptPackage({
  meta: {
    id: "living/sector-anomalies",
    title: "Sector Anomalies",
    version: "1.0.0",
    description: "Reveal hidden anomalies on the chart.",
    kind: "simulation",
    scopes: ["sector"],
    portable: true,
    tags: ["living", "sector", "builtin"],
    builtin: true
  },
  modules: [
    {
      id: "main",
      program: { steps: [{ kind: "verb", id: "reveal", verb: "sector.anomaly.revealAll", args: {} }] }
    }
  ]
});

export const SECTOR_LIVING_PACKAGES: readonly ScriptPackage[] = [
  transits,
  anomalies,
  sealScriptPackage({
    meta: {
      id: "living/sector-classic",
      title: "Living Sector (Starter)",
      version: "1.0.0",
      description: "A starter sector tick: move megaships, reveal anomalies.",
      kind: "pipeline",
      scopes: ["sector"],
      portable: true,
      tags: ["living", "sector", "builtin"],
      builtin: true
    },
    modules: [{ id: "main", title: "Living Sector" }],
    pipeline: {
      mode: "sequential",
      steps: [
        { id: "transits", scriptId: "living/sector-transits", enabled: true },
        { id: "anomalies", scriptId: "living/sector-anomalies", enabled: true }
      ]
    }
  })
];
