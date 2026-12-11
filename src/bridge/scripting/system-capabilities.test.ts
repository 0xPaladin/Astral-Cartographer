import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createScriptingRegistry } from "@/bridge/scripting";
import type { ScriptBridgeHost, SystemScriptModel } from "@/bridge/scripting/hosts";
import { ScriptCapabilityRun } from "@/model/scripting/registry";
import { SolarSystem } from "@/model/system/solar-system";
import type { SystemSociety } from "@/model/system/system-society";
import { createDefaultStructure, type SystemStructure } from "@/model/system/system-structures";

describe("system capabilities", () => {
  let structures: SystemStructure[];
  let model: SystemScriptModel;
  let host: ScriptBridgeHost;

  beforeEach(() => {
    SolarSystem.initFromPreset();
    structures = [createDefaultStructure("station", { id: "s1", name: "Port Kessel" })];
    const society = {
      bodies: {
        "planet-1": {
          polities: [
            {
              id: "pol-1",
              name: "Aurelian Compact",
              kind: "nation",
              cultureId: "sys-cult-1",
              originBodyId: "planet-1",
              share: 0.5,
              color: "#fff"
            }
          ]
        }
      },
      belts: {},
      structures: {},
      cultures: [{ id: "sys-cult-1", name: "Aurelians" }]
    } as unknown as SystemSociety;

    model = {
      bodies: SolarSystem.bodies,
      belts: SolarSystem.belts,
      structures,
      routes: [],
      portals: [],
      society
    };
    host = {
      system: {
        getModel: () => model,
        updateStructure: (id, patch) => {
          const structure = structures.find(entry => entry.id === id);
          if (structure) Object.assign(structure, patch);
        },
        removeStructure: id => {
          structures = structures.filter(entry => entry.id !== id);
          model = { ...model, structures };
        }
      }
    };
  });

  afterEach(() => {
    SolarSystem.reset();
  });

  it("reads bodies, structures, polities and cultures", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "system" },
      host
    });

    expect(run.query("bodies").length).toBeGreaterThan(0);
    expect(run.query("planets").every(body => (body as { kind: string }).kind === "planet")).toBe(true);
    expect(run.query("structures")).toHaveLength(1);
    expect(run.read("structures", structures[0], ["name"])).toBe("Port Kessel");

    const polities = run.query<{ share: number }>("systemPolities");
    expect(polities).toHaveLength(1);
    expect(run.read("systemPolities", polities[0], ["share"])).toBe(0.5);
    expect(run.query("systemCultures")).toHaveLength(1);
  });

  it("renames and changes structure status on commit", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "system" },
      host
    });

    run.run("system.structure.rename", { structure: "s1", name: "Kessel Citadel" });
    run.run("system.structure.setStatus", { structure: "s1", status: "construction" });

    expect(structures[0]!.name).toBe("Kessel Citadel");
    expect(structures[0]!.status).toBe("construction");
  });

  it("activates every structure under construction", () => {
    structures.push(
      createDefaultStructure("station", { id: "s2", name: "Under Construction", status: "construction" })
    );
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "system" },
      host
    });

    run.run("system.structure.activateAll", {});
    expect(structures.find(structure => structure.id === "s2")?.status).toBe("active");
  });

  it("does not mutate on plan and removes only through the host", () => {
    const plan = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "plan",
      scope: { scale: "system" },
      host
    });
    plan.run("system.structure.rename", { structure: "s1", name: "Planned" });
    expect(structures[0]!.name).toBe("Port Kessel");

    const sandbox = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "sandbox",
      scope: { scale: "system" },
      host
    });
    sandbox.run("system.structure.setStatus", { structure: "s1", status: "ruin" });
    expect(structures[0]!.status).toBe("active");
    expect(sandbox.results[0]?.mode).toBe("sandbox");

    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "system" },
      host
    });
    run.run("system.structure.remove", { structure: "s1" });
    expect(structures).toHaveLength(0);
  });

  it("rejects unknown structures and wrong scales", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "system" },
      host
    });
    expect(() => run.run("system.structure.rename", { structure: "missing", name: "Nope" })).toThrow(
      "Unknown structure"
    );

    const world = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "world2d" }
    });
    expect(() => world.run("system.structure.remove", { structure: "s1" })).toThrow("does not run at scale");
  });
});
