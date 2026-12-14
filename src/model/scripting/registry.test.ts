import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CapabilityRegistry, ScriptCapabilityRun, toEntityRef } from "@/model/scripting/registry";

const items = [
  { i: 1, name: "Alpha", value: 10 },
  { i: 2, name: "Beta", value: 20 }
];

function buildRegistry(): CapabilityRegistry {
  const registry = new CapabilityRegistry();
  const calls: number[] = [];
  registry.registerQuery({
    id: "items",
    scopes: ["world2d"],
    entityKind: "burg",
    description: "Test items",
    list: () => items,
    readField: (item, segments) =>
      segments.reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], item)
  });
  registry.registerVerb<{ id: number; value: number }>({
    id: "test.setValue",
    scopes: ["world2d"],
    description: "Set a test value",
    mutates: true,
    argsSchema: z.object({ id: z.number().int(), value: z.number() }),
    validate: args => (args.value >= 0 ? { ok: true } : { ok: false, reason: "value must be non-negative" }),
    label: args => `Set item ${args.id} to ${args.value}`,
    apply(args) {
      calls.push(args.id);
      items[args.id - 1]!.value = args.value;
    }
  });
  return registry;
}

describe("capability registry", () => {
  it("registers queries and reads record fields", () => {
    const registry = buildRegistry();
    const run = new ScriptCapabilityRun(registry, { mode: "commit", scope: { scale: "world2d" } });
    expect(run.query("items")).toHaveLength(2);
    expect(run.read("items", items[1], ["name"])).toBe("Beta");
    expect(() => run.query("missing")).toThrow("Unknown query");
  });

  it("applies in commit mode and only records ops in plan and sandbox modes", () => {
    const registry = buildRegistry();
    const before = items[0]!.value;

    const commit = new ScriptCapabilityRun(registry, { mode: "commit", scope: { scale: "world2d" } });
    const applied = commit.run("test.setValue", { id: 1, value: before + 5 });
    expect(applied.applied).toBe(true);
    expect(items[0]!.value).toBe(before + 5);

    const plan = new ScriptCapabilityRun(registry, { mode: "plan", scope: { scale: "world2d" } });
    const planned = plan.run("test.setValue", { id: 2, value: 99 });
    expect(planned.applied).toBe(false);
    expect(items[1]!.value).toBe(20);
    expect(plan.ops).toEqual([{ verb: "test.setValue", args: { id: 2, value: 99 }, scope: { scale: "world2d" } }]);
    expect(plan.labels).toEqual(["Set item 2 to 99"]);

    const sandbox = new ScriptCapabilityRun(registry, { mode: "sandbox", scope: { scale: "world2d" } });
    sandbox.run("test.setValue", { id: 1, value: 1 });
    expect(items[0]!.value).toBe(before + 5);
    expect(sandbox.results[0]?.mode).toBe("sandbox");
  });

  it("validates arguments, capability rules and scales", () => {
    const registry = buildRegistry();
    const run = new ScriptCapabilityRun(registry, { mode: "commit", scope: { scale: "world2d" } });
    expect(() => run.run("test.setValue", { id: 1, value: -1 })).toThrow("value must be non-negative");
    expect(() => run.run("test.setValue", { id: "nope", value: 1 })).toThrow("Invalid arguments");
    expect(() => run.run("missing", {})).toThrow("Unknown capability");

    const sectorRun = new ScriptCapabilityRun(registry, { mode: "commit", scope: { scale: "sector" } });
    expect(() => sectorRun.query("items")).toThrow("does not run at scale");
    expect(() => sectorRun.run("test.setValue", { id: 1, value: 0 })).toThrow("does not run at scale");
  });

  it("rejects duplicate registrations", () => {
    const registry = buildRegistry();
    expect(() =>
      registry.registerQuery({
        id: "items",
        scopes: ["world2d"],
        entityKind: "burg",
        description: "duplicate",
        list: () => [],
        readField: () => undefined
      })
    ).toThrow("already registered");
  });

  it("normalizes entity inputs", () => {
    expect(toEntityRef(4, "burg")).toEqual({ kind: "burg", id: 4 });
    expect(toEntityRef("burg:7", "burg")).toEqual({ kind: "burg", id: 7 });
    expect(toEntityRef("planet-2", "body")).toEqual({ kind: "body", id: "planet-2" });
    expect(toEntityRef({ kind: "marker", id: 9 }, "marker")).toEqual({ kind: "marker", id: 9 });
    expect(toEntityRef("system:7", "burg")).toEqual({ kind: "burg", id: 7 });
    expect(() => toEntityRef("state:1", "burg")).toThrow("Expected burg");
    expect(() => toEntityRef("ghost:1")).toThrow("Unknown entity kind");
  });
});
