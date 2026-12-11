import { sealScriptPackage } from "@/model/scripting/script-schema";
import type { ScriptArgValue, ScriptPackage } from "@/types/scripting";

const SECTOR = ["sector"] as const;
const SYSTEM = ["system"] as const;
const SITE = ["pointmap"] as const;
const WORLD = ["world2d", "globe3d"] as const;

function action(
  id: string,
  title: string,
  scopes: readonly ("sector" | "system" | "pointmap" | "world2d" | "globe3d")[],
  verb: string,
  inputs: ScriptPackage["inputs"],
  args: Record<string, ScriptArgValue>
): ScriptPackage {
  return sealScriptPackage({
    meta: {
      id,
      title,
      version: "1.0.0",
      description: `Built-in utility: ${title}`,
      kind: "action",
      scopes,
      portable: true,
      tags: ["builtin", "utility"],
      builtin: true
    },
    inputs,
    modules: [
      {
        id: "main",
        program: {
          steps: [{ kind: "verb", id: "run", verb, args }]
        }
      }
    ]
  });
}

export const UTILITY_SCRIPTS: readonly ScriptPackage[] = [
  action(
    "builtin/reveal-marker",
    "Reveal or Hide a Marker",
    WORLD,
    "world.marker.setHidden",
    {
      marker: { type: "number", required: true, label: "Marker id" },
      hidden: { type: "boolean", default: false, label: "Hide" }
    },
    { marker: { fromInput: "marker" }, hidden: { fromInput: "hidden" } }
  ),
  action(
    "builtin/plot-course",
    "Plot a Megaship Course",
    SECTOR,
    "sector.vessel.plotCourse",
    {
      vessel: { type: "string", required: true, label: "Vessel id" },
      fromBurgId: { type: "number", required: true, label: "From system" },
      toBurgId: { type: "number", required: true, label: "To system" }
    },
    { vessel: { fromInput: "vessel" }, fromBurgId: { fromInput: "fromBurgId" }, toBurgId: { fromInput: "toBurgId" } }
  ),
  action(
    "builtin/advance-transits",
    "Advance Megaship Transits",
    SECTOR,
    "sector.vessel.advanceAll",
    { days: { type: "number", default: 1, label: "Days" } },
    { days: { fromInput: "days" } }
  ),
  action("builtin/reveal-anomalies", "Reveal Sector Anomalies", SECTOR, "sector.anomaly.revealAll", {}, {}),
  action(
    "builtin/activate-structure",
    "Activate a System Structure",
    SYSTEM,
    "system.structure.setStatus",
    { structure: { type: "string", required: true, label: "Structure id" } },
    { structure: { fromInput: "structure" }, status: "active" }
  ),
  action(
    "builtin/commission-structures",
    "Commission Structures Under Construction",
    SYSTEM,
    "system.structure.activateAll",
    {},
    {}
  ),
  action(
    "builtin/visit-site-node",
    "Visit a Site Node",
    SITE,
    "site.node.visit",
    {
      marker: { type: "number", required: true, label: "Marker id" },
      node: { type: "number", required: true, label: "Node id" }
    },
    { marker: { fromInput: "marker" }, node: { fromInput: "node" } }
  )
];
