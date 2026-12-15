import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { editJournal, installEditJournal } from "@/bridge/edit-journal";
import { createScriptingRegistry } from "@/bridge/scripting";
import { ScriptCapabilityRun } from "@/model/scripting/registry";

describe("world capabilities", () => {
  beforeEach(() => {
    editJournal.reset();
    editJournal.attach("Sector-1", { base: "recipe" });
    installEditJournal();

    vi.stubGlobal("options", {
      map: {
        goods: [],
        units: { population: { rate: 1000 } },
        population: { urbanization: 1 },
        lore: { calendar: { year: 120 } }
      }
    });
    vi.stubGlobal("pack", {
      cells: {
        i: [0, 1, 2, 3],
        h: [25, 25, 25, 25],
        state: [1, 1, 2, 2],
        province: [0, 0, 0, 0],
        culture: [1, 1, 2, 2],
        burg: [0, 1, 2, 0],
        c: [[1], [0, 2], [1, 3], [2]],
        p: [
          [0, 0],
          [10, 10],
          [20, 20],
          [30, 30]
        ]
      },
      states: [
        { i: 0, name: "Neutrals", diplomacy: [] },
        { i: 1, name: "Aurelia", center: 0, diplomacy: ["x", "x", "Neutral"], provinces: [] },
        { i: 2, name: "Kessel", center: 3, diplomacy: ["x", "Neutral", "x"], provinces: [] }
      ],
      provinces: [],
      burgs: [
        0,
        { i: 1, name: "Old Haven", cell: 1, state: 1, x: 10, y: 10, population: 10 },
        { i: 2, name: "Outpost", cell: 2, state: 2, x: 20, y: 20, population: 5 }
      ],
      zones: [],
      markers: [
        {
          i: 19,
          name: "Derelict",
          hidden: true,
          pointmap: {
            timeUnit: "hour",
            nodes: [{ i: 3, name: "Airlock", x: 10, y: 10, hidden: true }],
            routes: [{ i: 2, from: 3, to: 3, status: "locked" }]
          }
        }
      ],
      factions: [undefined, { i: 1, name: "Syndicate", influence: 40, removed: false }],
      history: { figures: [] }
    });
  });

  afterEach(() => {
    editJournal.reset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reads pack collections and entity fields", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "world2d" }
    });

    const burgs = run.query<{ i: number; name: string; population: number }>("burgs");
    expect(burgs.map(burg => burg.name)).toEqual(["Old Haven", "Outpost"]);
    expect(run.read("burgs", burgs[0], ["pop"])).toBe(10);

    const states = run.query<{ i: number; name: string }>("states");
    expect(run.read("states", states[0], ["diplomacy", "state:2"])).toBe("Neutral");

    const markers = run.query<{ i: number }>("markers");
    expect(run.read("markers", markers[0], ["revealed"])).toBe(false);
  });

  it("commits world mutations through journaled model setters", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "world2d" }
    });

    run.run("world.burg.rename", { burg: "burg:1", name: "New Haven" });
    run.run("world.state.setRelation", { state: 1, other: 2, relation: "Enemy" });
    run.run("world.faction.setInfluence", { faction: 1, influence: 85 });
    run.run("world.marker.setHidden", { marker: 19, hidden: false });

    expect(pack.burgs[1].name).toBe("New Haven");
    expect(pack.states[1].diplomacy?.[2]).toBe("Enemy");
    expect(pack.factions[1]!.influence).toBe(85);
    expect(pack.markers[0].hidden).toBeUndefined();
    expect(editJournal.snapshot("Sector-1")?.entries.length).toBeGreaterThan(0);
  });

  it("sets a form, declares war and carves a neutral band between states", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "world2d" }
    });

    run.run("world.state.setForm", { state: 1, form: "Kingdom" });
    expect(pack.states[1].formName).toBe("Kingdom");
    expect(pack.states[1].form).toBe("Monarchy");

    run.run("world.state.declareWar", { state: 1, other: 2 });
    const war = pack.states[1].campaigns?.[0];
    expect(war).toMatchObject({ attacker: 1, defender: 2 });
    expect(pack.states[2].campaigns?.[0]).toBe(war);
    expect(pack.states[1].diplomacy?.[2]).toBe("Enemy");
    expect(pack.states[2].diplomacy?.[1]).toBe("Enemy");
    expect(pack.states[0].diplomacy as unknown as string[][]).toContainEqual([
      war!.name,
      "Aurelia declared a war on Kessel"
    ]);

    run.run("world.state.carveZone", { state: 1, other: 2, width: 1, name: "Buffer" });
    expect(pack.cells.state[1]).toBe(0);
    expect(pack.cells.state[2]).toBe(0);
    expect(pack.zones).toHaveLength(1);
    expect(pack.zones[0]).toMatchObject({ name: "Buffer", type: "Neutral Zone" });
    expect([...pack.zones[0]!.cells].sort()).toEqual([1, 2]);
  });

  it("does not touch the world in plan or sandbox mode", () => {
    const registry = createScriptingRegistry();
    const plan = new ScriptCapabilityRun(registry, { mode: "plan", scope: { scale: "world2d" } });
    const result = plan.run("world.burg.rename", { burg: 1, name: "Planned" });

    expect(result.applied).toBe(false);
    expect(result.label).toBe("Rename a burg or star system");
    expect(pack.burgs[1].name).toBe("Old Haven");
    expect(editJournal.revision("Sector-1")).toBe(0);

    plan.run("world.state.setForm", { state: 1, form: "Kingdom" });
    plan.run("world.state.carveZone", { state: 1, other: 2, width: 1 });
    expect(pack.states[1].formName).toBeUndefined();
    expect(pack.zones).toHaveLength(0);

    const sandbox = new ScriptCapabilityRun(registry, { mode: "sandbox", scope: { scale: "world2d" } });
    sandbox.run("world.faction.setInfluence", { faction: 1, influence: 1 });
    expect(pack.factions[1]!.influence).toBe(40);
    expect(sandbox.ops[0]?.verb).toBe("world.faction.setInfluence");
  });

  it("rejects unknown entities and wrong scales", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "world2d" }
    });
    expect(() => run.run("world.marker.setHidden", { marker: 404, hidden: false })).not.toThrow();
    expect(pack.markers[0].hidden).toBe(true);
    expect(() => run.run("world.state.setRelation", { state: 1, other: 2, relation: "" })).toThrow("Invalid arguments");

    const site = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "pointmap", markerId: 19 }
    });
    expect(() => site.run("world.burg.rename", { burg: 1, name: "Nope" })).toThrow("does not run at scale");
  });
});
