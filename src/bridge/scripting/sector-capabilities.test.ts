import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createScriptingRegistry } from "@/bridge/scripting";
import type { AddSectorVesselInput, ScriptBridgeHost } from "@/bridge/scripting/hosts";
import { PREMISE_PRESETS, type PremiseRules } from "@/data/premises";
import { createDefaultVessel, type SectorVessel } from "@/model/astral/sector-vessels";
import { ScriptCapabilityRun } from "@/model/scripting/registry";

describe("sector capabilities", () => {
  let vessels: SectorVessel[];
  let host: ScriptBridgeHost;
  let advanced: number[];
  let premises: PremiseRules[];
  let generated: number;

  beforeEach(() => {
    advanced = [];
    premises = [];
    generated = 0;
    vessels = [createDefaultVessel("ark", { id: "v1", name: "Exodus", location: { kind: "sector", x: 0, y: 0 } })];
    host = {
      sector: {
        listVessels: () => vessels,
        advanceVessels: days => {
          advanced.push(days);
        },
        addVessel: (input: AddSectorVesselInput) => {
          const vessel = createDefaultVessel(input.vesselClass, { ...input, id: input.id ?? "v2" });
          vessels.push(vessel);
          return vessel;
        },
        updateVessel: (id, patch) => {
          vessels = vessels.map(vessel => (vessel.id === id ? { ...vessel, ...patch } : vessel));
        },
        removeVessel: id => {
          vessels = vessels.filter(vessel => vessel.id !== id);
        },
        setPremise: rules => {
          premises.push(structuredClone(rules));
        },
        generateSector: () => {
          generated += 1;
          return true;
        }
      }
    };

    vi.stubGlobal("options", { map: { networks: [], goods: [] } });
    vi.stubGlobal("pack", {
      burgs: [
        0,
        { i: 1, name: "Kessel", x: 10, y: 10, state: 1, population: 10, removed: false },
        { i: 2, name: "Haven", x: 20, y: 20, state: 2, population: 5, removed: false }
      ],
      states: [
        { i: 0, name: "Neutrals", diplomacy: [] },
        { i: 1, name: "Aurelia", diplomacy: [], military: [] },
        { i: 2, name: "Kessel", diplomacy: [], military: [] }
      ],
      provinces: [{ i: 1, name: "Core", removed: false }],
      routes: [{ i: 1, name: "Kessel Run", removed: false }],
      markers: [{ i: 1, name: "Anomaly" }]
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads sector collections and vessels", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "sector" },
      host
    });

    expect(run.query("systems").map(system => (system as { name: string }).name)).toEqual(["Kessel", "Haven"]);
    expect(run.query("empires")).toHaveLength(2);
    expect(run.query("vessels")).toHaveLength(1);
    expect(run.read("vessels", vessels[0], ["name"])).toBe("Exodus");
  });

  it("advances all transits and reveals anomalies", () => {
    pack.markers[0]!.hidden = true;
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "sector" },
      host
    });

    run.run("sector.vessel.advanceAll", { days: 2 });
    run.run("sector.anomaly.revealAll", {});

    expect(advanced).toEqual([2]);
    expect(pack.markers[0]!.hidden).toBeUndefined();
  });

  it("plots, advances, docks and undocks megaships on commit", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "sector" },
      host
    });

    run.run("sector.vessel.plotCourse", { vessel: "v1", fromBurgId: 1, toBurgId: 2 });
    expect(vessels[0]!.location).toEqual({ kind: "transit", fromBurgId: 1, toBurgId: 2, progress: 0 });

    run.run("sector.vessel.advance", { vessel: "v1", progress: 0.5 });
    expect(vessels[0]!.location.kind).toBe("transit");
    expect((vessels[0]!.location as { progress: number }).progress).toBeCloseTo(0.5);

    run.run("sector.vessel.dock", { vessel: "v1", burgId: 2 });
    expect(vessels[0]!.location).toEqual({
      kind: "system",
      burgId: 2,
      anchor: { type: "star", orbitAU: 1 }
    });

    run.run("sector.vessel.undock", { vessel: "v1", x: 4, y: 6 });
    expect(vessels[0]!.location).toEqual({ kind: "sector", x: 4, y: 6 });
  });

  it("creates and removes vessels through the host", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "sector" },
      host
    });

    const created = run.run("sector.vessel.create", {
      id: "v2",
      name: "Foundry",
      vesselClass: "foundry",
      location: { kind: "sector", x: 2, y: 3 }
    });
    expect(created.applied).toBe(true);
    expect(vessels).toHaveLength(2);

    run.run("sector.vessel.remove", { vessel: "v2" });
    expect(vessels).toHaveLength(1);
  });

  it("records plan ops without touching the host and requires a host to mutate", () => {
    const plan = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "plan",
      scope: { scale: "sector" },
      host
    });
    plan.run("sector.vessel.plotCourse", { vessel: "v1", fromBurgId: 1, toBurgId: 2 });
    expect(vessels[0]!.location).toEqual({ kind: "sector", x: 0, y: 0 });
    expect(plan.ops[0]?.verb).toBe("sector.vessel.plotCourse");

    const sandbox = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "sandbox",
      scope: { scale: "sector" },
      host
    });
    sandbox.run("sector.vessel.dock", { vessel: "v1", burgId: 2 });
    expect(vessels[0]!.location).toEqual({ kind: "sector", x: 0, y: 0 });
    expect(sandbox.results[0]?.mode).toBe("sandbox");

    const detached = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "sector" }
    });
    expect(() => detached.run("sector.vessel.update", { vessel: "v1", patch: { name: "Nope" } })).toThrow(
      "Unknown vessel"
    );
  });

  it("applies a preset, a JSON ruleset and generates through the host", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "sector" },
      host
    });

    run.run("sector.setPremise", { rules: "neutral-zone" });
    expect(premises[0]).toEqual(PREMISE_PRESETS.find(preset => preset.id === "neutral-zone")!.rules);

    run.run("sector.setPremise", { rules: '{"atWar":{"share":0.5},"oneEmpirePerCulture":true}' });
    expect(premises[1]).toEqual({ atWar: { share: 0.5 }, oneEmpirePerCulture: true });

    run.run("sector.setPremise", { rules: { oneCulturePerEmpire: true } });
    expect(premises[2]).toEqual({ oneCulturePerEmpire: true });

    const result = run.run("sector.generate", {});
    expect(result.applied).toBe(true);
    expect(generated).toBe(1);

    expect(() => run.run("sector.setPremise", { rules: "not-a-preset" })).toThrow("Unknown premise");
    expect(() => run.run("sector.setPremise", { rules: '{"atWar":{"share":2}}' })).toThrow("Unknown premise");
  });

  it("records premise and generation plans without touching the host", () => {
    const plan = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "plan",
      scope: { scale: "sector" },
      host
    });
    plan.run("sector.setPremise", { rules: "besieged" });
    plan.run("sector.generate", {});

    expect(premises).toHaveLength(0);
    expect(generated).toBe(0);
    expect(plan.ops.map(op => op.verb)).toEqual(["sector.setPremise", "sector.generate"]);
  });
});
