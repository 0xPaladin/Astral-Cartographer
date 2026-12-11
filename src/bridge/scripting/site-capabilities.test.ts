import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createScriptingRegistry } from "@/bridge/scripting";
import { ScriptCapabilityRun } from "@/model/scripting/registry";

describe("site capabilities", () => {
  beforeEach(() => {
    vi.stubGlobal("pack", {
      markers: [
        {
          i: 19,
          name: "Derelict",
          pointmap: {
            timeUnit: "hour",
            nodes: [
              { i: 3, name: "Airlock", x: 10, y: 10, hidden: true },
              { i: 4, name: "Bridge", x: 20, y: 20 }
            ],
            routes: [{ i: 2, from: 3, to: 4, status: "locked" }]
          }
        }
      ]
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads pointmap nodes and routes from the active marker", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "pointmap", markerId: 19 }
    });

    const nodes = run.query<{ i: number; name: string }>("pointmapNodes");
    expect(nodes.map(node => node.name)).toEqual(["Airlock", "Bridge"]);
    expect(run.read("pointmapNodes", nodes[0], ["hidden"])).toBe(true);
    expect(run.query("pointmapNodes", { kind: "marker", id: 19 })).toHaveLength(2);
    expect(run.query("pointmapRoutes")).toHaveLength(1);
  });

  it("reveals, visits and unlocks site records on commit", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "pointmap", markerId: 19 }
    });

    run.run("site.node.reveal", { node: 3 });
    run.run("site.node.visit", { node: 3 });
    run.run("site.route.setStatus", { route: 2, status: "open" });

    const pointmap = pack.markers[0]!.pointmap!;
    expect(pointmap.nodes[0]!.hidden).toBeUndefined();
    expect(pointmap.nodes[0]!.visited).toBe(true);
    expect(pointmap.routes[0]!.status).toBe("open");
  });

  it("records plan ops without mutating the site", () => {
    const plan = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "plan",
      scope: { scale: "pointmap", markerId: 19 }
    });
    plan.run("site.node.reveal", { marker: 19, node: 3 });
    plan.run("site.route.setStatus", { marker: 19, route: 2, status: "open" });

    const sandbox = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "sandbox",
      scope: { scale: "pointmap", markerId: 19 }
    });
    sandbox.run("site.node.visit", { node: 4 });

    const pointmap = pack.markers[0]!.pointmap!;
    expect(pointmap.nodes[0]!.hidden).toBe(true);
    expect(pointmap.nodes[1]!.visited).toBeUndefined();
    expect(pointmap.routes[0]!.status).toBe("locked");
    expect(plan.ops.map(op => op.verb)).toEqual(["site.node.reveal", "site.route.setStatus"]);
    expect(sandbox.results[0]?.mode).toBe("sandbox");
  });

  it("rejects unknown sites and empty scopes", () => {
    const run = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "pointmap", markerId: 19 }
    });
    expect(() => run.run("site.node.visit", { node: 404 })).toThrow("Unknown site node");

    const empty = new ScriptCapabilityRun(createScriptingRegistry(), {
      mode: "commit",
      scope: { scale: "pointmap" }
    });
    expect(empty.query("pointmapNodes")).toHaveLength(0);
  });
});
