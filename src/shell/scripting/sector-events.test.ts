import { describe, expect, it, vi } from "vitest";
import type { ScriptBridgeHost } from "@/bridge/scripting/hosts";
import { PREMISE_PRESETS, type PremiseRules } from "@/data/premises";
import { sealScriptPackage } from "@/model/scripting/script-schema";
import type { ScriptPackage } from "@/types/scripting";
import { runSectorGeneratedScripts } from "./sector-events";

function eventScript(id: string, when: string): ScriptPackage {
  return sealScriptPackage({
    meta: {
      id,
      title: id,
      version: "1.0.0",
      kind: "simulation",
      scopes: ["sector"],
      portable: true,
      tags: ["event"]
    },
    modules: [
      {
        id: "main",
        source: `@script id:"${id}" kind:simulation scopes:[sector] portable:true

@on sector:generated when ${when}
  ! sector.setPremise "neutral-zone"
`
      }
    ]
  });
}

describe("sector generated event", () => {
  it("delivers the event to a pinned script's handler", () => {
    const setPremise = vi.fn<(rules: PremiseRules) => void>();
    const host: ScriptBridgeHost = { sector: { listVessels: () => [], setPremise } };
    const pkg = eventScript("user/on-generated", "payload.empires > 0");

    const ran = runSectorGeneratedScripts([pkg], host, { seed: "Sector-1", systems: 4, empires: 3, zones: 0 });

    expect(ran).toBe(1);
    expect(setPremise).toHaveBeenCalledTimes(1);
    expect(setPremise).toHaveBeenCalledWith(PREMISE_PRESETS.find(preset => preset.id === "neutral-zone")!.rules);
  });

  it("honours the handler condition and ignores other events", () => {
    const setPremise = vi.fn<(rules: PremiseRules) => void>();
    const host: ScriptBridgeHost = { sector: { listVessels: () => [], setPremise } };

    runSectorGeneratedScripts([eventScript("user/peaceful", "payload.empires > 5")], host, {
      seed: "Sector-1",
      systems: 4,
      empires: 3,
      zones: 0
    });
    expect(setPremise).not.toHaveBeenCalled();

    const runScript = eventScript("user/on-run", "true");
    const withoutEvent = {
      ...runScript,
      modules: [{ ...runScript.modules[0]!, source: "@run\n  ! set output.x = 1" }]
    };
    expect(
      runSectorGeneratedScripts([withoutEvent as ScriptPackage], host, { seed: "S", systems: 0, empires: 0, zones: 0 })
    ).toBe(0);
  });
});
