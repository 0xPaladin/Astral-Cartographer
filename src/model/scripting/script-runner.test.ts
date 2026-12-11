import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CapabilityRegistry } from "@/model/scripting/registry";
import { ScriptRunner, scriptPreviewRows } from "@/model/scripting/script-runner";
import { sealScriptPackage } from "@/model/scripting/script-schema";
import type { ScriptPackage } from "@/types/scripting";

function registryWithRecorder(calls: Array<Record<string, unknown>>): CapabilityRegistry {
  const registry = new CapabilityRegistry();
  registry.registerVerb<{ target: string; value: number }>({
    id: "test.write",
    scopes: ["world2d"],
    description: "Write a test value",
    mutates: true,
    argsSchema: z.object({ target: z.string().min(1), value: z.number() }),
    label: args => `Write ${args.value} to ${args.target}`,
    apply: args => {
      calls.push(args);
    }
  });
  return registry;
}

function childPackage(): ScriptPackage {
  return sealScriptPackage({
    meta: {
      id: "test/child",
      title: "Child",
      version: "1.0.0",
      kind: "action",
      scopes: ["world2d"],
      portable: true,
      tags: []
    },
    inputs: { value: { type: "number", required: true } },
    outputs: { doubled: { type: "number" } },
    modules: [
      {
        id: "main",
        program: {
          steps: [
            {
              kind: "verb",
              id: "write",
              verb: "test.write",
              args: { target: "child", value: { fromInput: "value" } }
            },
            { kind: "set", id: "out", output: "doubled", value: { fromInput: "value" } }
          ]
        }
      }
    ]
  });
}

function parentPackage(): ScriptPackage {
  return sealScriptPackage({
    meta: {
      id: "test/parent",
      title: "Parent",
      version: "1.0.0",
      kind: "action",
      scopes: ["world2d"],
      portable: true,
      tags: []
    },
    inputs: { amount: { type: "number", required: true } },
    outputs: { answer: { type: "number" } },
    modules: [
      {
        id: "main",
        program: {
          steps: [
            {
              kind: "call",
              id: "call",
              scriptId: "test/child",
              inputs: { value: { fromInput: "amount" } },
              output: "result"
            },
            { kind: "set", id: "out", output: "answer", value: { fromOutput: "result.doubled" } }
          ]
        }
      }
    ]
  });
}

describe("script runner", () => {
  it("runs typed inputs, verbs and outputs", () => {
    const calls: Array<Record<string, unknown>> = [];
    const runner = new ScriptRunner(registryWithRecorder(calls));
    const pkg = sealScriptPackage({
      meta: {
        id: "test/action",
        title: "Action",
        version: "1.0.0",
        kind: "action",
        scopes: ["world2d"],
        portable: true,
        tags: []
      },
      inputs: { value: { type: "number", default: 3 }, walls: { type: "boolean", default: true } },
      outputs: { written: { type: "number" }, walls: { type: "boolean" } },
      modules: [
        {
          id: "main",
          program: {
            steps: [
              {
                kind: "verb",
                id: "write",
                verb: "test.write",
                args: { target: "burg:1", value: { fromInput: "value" } }
              },
              { kind: "set", id: "wrote", output: "written", value: { fromInput: "value" } },
              { kind: "set", id: "walls-out", output: "walls", value: { fromInput: "walls" } }
            ]
          }
        }
      ]
    });

    const result = runner.run(pkg);
    expect(result.ok).toBe(true);
    expect(result.outputs).toEqual({ written: 3, walls: true });
    expect(calls).toEqual([{ target: "burg:1", value: 3 }]);
    expect(result.labels).toEqual(["Write 3 to burg:1"]);
  });

  it("validates required inputs and types", () => {
    const runner = new ScriptRunner(registryWithRecorder([]));
    const result = runner.run(childPackage());
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Missing required input 'value'");

    const wrong = runner.run(childPackage(), { inputs: { value: "nope" } });
    expect(wrong.ok).toBe(false);
    expect(wrong.error).toContain("must be a number");
  });

  it("previews through the sandbox sink without applying", () => {
    const calls: Array<Record<string, unknown>> = [];
    const runner = new ScriptRunner(registryWithRecorder(calls));
    const result = runner.preview(childPackage(), { inputs: { value: 4 } });

    expect(result.ok).toBe(true);
    expect(result.mode).toBe("sandbox");
    expect(result.outputs.doubled).toBe(4);
    expect(calls).toHaveLength(0);
    expect(scriptPreviewRows(result)).toEqual([
      { verb: "test.write", label: "Write 4 to child", args: { target: "child", value: 4 } }
    ]);
  });

  it("calls child scripts with inputs and reads their outputs", () => {
    const calls: Array<Record<string, unknown>> = [];
    const child = childPackage();
    const runner = new ScriptRunner(registryWithRecorder(calls), id => (id === child.meta.id ? child : undefined));

    const result = runner.run(parentPackage(), { inputs: { amount: 6 } });
    expect(result.ok).toBe(true);
    expect(result.outputs.answer).toBe(6);
    expect(result.outputs["result.doubled"]).toBe(6);
    expect(result.calls).toHaveLength(1);
    expect(result.ops).toHaveLength(1);
    expect(calls).toEqual([{ target: "child", value: 6 }]);
  });

  it("runs sequential pipelines and merges step outputs", () => {
    const calls: Array<Record<string, unknown>> = [];
    const child = childPackage();
    const pipeline = sealScriptPackage({
      meta: {
        id: "test/pipeline",
        title: "Pipeline",
        version: "1.0.0",
        kind: "pipeline",
        scopes: ["world2d"],
        portable: true,
        tags: []
      },
      inputs: { amount: { type: "number", required: true } },
      modules: [{ id: "main" }],
      pipeline: {
        mode: "sequential",
        steps: [
          {
            id: "first",
            scriptId: child.meta.id,
            enabled: true,
            inputs: { value: { fromInput: "amount" } }
          }
        ]
      }
    });
    const runner = new ScriptRunner(registryWithRecorder(calls), id => (id === child.meta.id ? child : undefined));
    const result = runner.run(pipeline, { inputs: { amount: 8 } });

    expect(result.ok).toBe(true);
    expect(result.outputs["first.doubled"]).toBe(8);
    expect(result.calls.map(call => call.scriptId)).toEqual(["test/child"]);
    expect(result.ops).toHaveLength(1);
    expect(calls).toEqual([{ target: "child", value: 8 }]);
  });

  it("branches with if steps", () => {
    const runner = new ScriptRunner(registryWithRecorder([]));
    const pkg = sealScriptPackage({
      meta: {
        id: "test/branch",
        title: "Branch",
        version: "1.0.0",
        kind: "action",
        scopes: ["world2d"],
        portable: true,
        tags: []
      },
      inputs: { amount: { type: "number", required: true } },
      outputs: { level: { type: "string" } },
      modules: [
        {
          id: "main",
          program: {
            steps: [
              {
                kind: "if",
                id: "branch",
                when: { left: { fromInput: "amount" }, op: ">", right: 10 },
                thenSteps: [{ kind: "set", id: "big", output: "level", value: "high" }],
                elseSteps: [{ kind: "set", id: "small", output: "level", value: "low" }]
              }
            ]
          }
        }
      ]
    });

    expect(runner.run(pkg, { inputs: { amount: 11 } }).outputs.level).toBe("high");
    expect(runner.run(pkg, { inputs: { amount: 2 } }).outputs.level).toBe("low");
  });

  it("fails cleanly on missing scripts and recursion", () => {
    const runner = new ScriptRunner(registryWithRecorder([]));
    expect(runner.run(parentPackage(), { inputs: { amount: 1 } }).error).toContain("No script resolver");

    const child = childPackage();
    const loop = sealScriptPackage({
      meta: {
        id: child.meta.id,
        title: "Child",
        version: "1.0.0",
        kind: "action",
        scopes: ["world2d"],
        portable: true,
        tags: []
      },
      inputs: { value: { type: "number", required: true } },
      modules: [
        {
          id: "main",
          program: {
            steps: [{ kind: "call", id: "self", scriptId: child.meta.id, inputs: { value: { fromInput: "value" } } }]
          }
        }
      ]
    });
    const recursive = new ScriptRunner(registryWithRecorder([]), id => (id === child.meta.id ? loop : undefined));
    const result = recursive.run(loop, { inputs: { value: 1 } });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Recursive script call");
  });
});
