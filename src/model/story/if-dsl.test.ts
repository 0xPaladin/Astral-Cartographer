import { describe, expect, it } from "vitest";
import { evaluateConditionExpr } from "@/model/story/if-eval";
import { parseConditionExpr } from "@/model/story/if-expr";
import { parseChapter, serializeChapterAst } from "@/model/story/if-parser";
import { StoryRuntime, type StoryRuntimeHost } from "@/model/story/if-runtime";
import { validateStoryBundle } from "@/model/story/if-validator";
import type { StoryBundle } from "@/types/story";

const MODULE = `@script id:"utils/fortify" kind:action scopes:[world2d,globe3d] portable:false
@input minPop: number = 5 label:"Minimum Population" min:0
@input onlyState: state?
@output fortified: number = 0
@store lastRun: number = 0

@run
let $targets = query.burgs where it.pop >= input.minPop & !it.removed order by it.pop desc top 2
for $b in $targets
  ! world.burg.setBuilding $b "walls" true
  ! set output.fortified += 1
  ! emit burg:fortified burg:$b.pop

@on burg:fortified when payload.burg > 0
  ! set output.seen = payload.burg

@plan phase:director
propose id:"revolt" actor:burg:1 kind:"province" action:"Uprising" target:burg:1 score:95 reason:"test"
  ! living.rebellion.ignite burg:1
`;

function bundle(source: string, id = "script-sample"): StoryBundle {
  return {
    schemaVersion: 1,
    meta: {
      id,
      title: "Script Sample",
      version: "1.0.0",
      entryScene: "ch1.intro",
      playOnly: false,
      compiledOnly: false,
      contentHash: "12345678"
    },
    clock: { unitSingular: "tick", unitPlural: "ticks", startTick: 0 },
    declarations: {
      vars: {},
      clocks: {},
      cast: { playablePovIds: [], allowPlayerPovSwitch: false, perPovKnowledge: false },
      spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [] }
    },
    chapters: [{ id: "ch1", source, ast: parseChapter("ch1", source) }]
  };
}

function makeHost(): {
  host: StoryRuntimeHost;
  capabilities: Array<{ verb: string; args: unknown[] }>;
  emitted: Array<{ event: string; payload: Record<string, unknown> }>;
  proposals: string[];
} {
  const capabilities: Array<{ verb: string; args: unknown[] }> = [];
  const emitted: Array<{ event: string; payload: Record<string, unknown> }> = [];
  const proposals: string[] = [];
  const host: StoryRuntimeHost = {
    mapId: "m1",
    worldScopeKey: () => "sector",
    readEntityField: () => undefined,
    readEntityName: ref => `entity-${ref.id}`,
    query: collection =>
      collection === "burgs"
        ? [
            { i: 1, name: "Low", pop: 3, removed: false },
            { i: 2, name: "High", pop: 9, removed: false },
            { i: 3, name: "Mid", pop: 7, removed: false }
          ]
        : [],
    runCapability: (verb, args) => {
      capabilities.push({ verb, args });
    },
    emit: (event, payload) => {
      emitted.push({ event, payload });
    },
    onPropose: proposal => {
      proposals.push(proposal.id);
      return true;
    }
  };
  return { host, capabilities, emitted, proposals };
}

describe("script DSL", () => {
  it("parses module headers, inputs, handlers, queries, loops and proposals", () => {
    const ast = parseChapter("ch1", MODULE);
    expect(ast.diagnostics).toEqual([]);
    expect(ast.script).toEqual({
      id: "utils/fortify",
      kind: "action",
      scopes: ["world2d", "globe3d"],
      portable: false
    });
    expect(ast.inputs?.minPop).toEqual({
      type: "number",
      default: 5,
      label: "Minimum Population",
      min: 0
    });
    expect(ast.inputs?.onlyState).toEqual({ type: "entity", required: false });
    expect(ast.outputs?.fortified).toEqual({ type: "number", default: 0 });
    expect(ast.stores?.lastRun).toEqual({ type: "number", initial: 0 });
    expect(ast.handlers?.map(handler => handler.kind)).toEqual(["run", "on", "plan"]);
    expect(ast.handlers?.[1]).toMatchObject({ event: "burg:fortified" });

    const runBody = ast.handlers![0]!.body;
    expect(runBody[0]).toMatchObject({ kind: "let", name: "targets" });
    expect(runBody[0]!.kind === "let" ? runBody[0]!.value.kind : undefined).toBe("query");
    expect(runBody[1]).toMatchObject({ kind: "for", item: "b" });
    const forBody = runBody[1]!.kind === "for" ? runBody[1]!.body : [];
    expect(forBody.map(block => (block.kind === "effect" ? block.effect.kind : block.kind))).toEqual([
      "capability",
      "setOutput",
      "emit"
    ]);
    expect(ast.handlers![2]!.body[0]).toMatchObject({ kind: "propose", proposal: { id: "revolt" } });
  });

  it("round-trips the DSL AST back to markup", () => {
    const ast = parseChapter("ch1", MODULE);
    const serialized = serializeChapterAst(ast);
    const reparsed = parseChapter("ch1", serialized);
    expect(reparsed.diagnostics).toEqual([]);
    expect(reparsed.handlers?.map(handler => handler.kind)).toEqual(["run", "on", "plan"]);
    expect(reparsed.handlers![0]!.body[1]?.kind).toBe("for");
    expect(serializeChapterAst(reparsed)).toBe(serialized);
  });

  it("evaluates queries, locals, builtins and rng", () => {
    const items = [
      { i: 1, pop: 3 },
      { i: 2, pop: 9 },
      { i: 3, pop: 7 }
    ];
    const ctx = {
      tick: 0,
      clock: { unitSingular: "tick", unitPlural: "ticks", startTick: 0 },
      vars: {},
      clocks: {},
      activePovId: 1,
      locals: { input: { min: 5 }, b: { pop: 7 } },
      query: () => items,
      rng: (fn: string, args: unknown[]) => `${fn}:${args.join(",")}`,
      readPovField: () => undefined,
      readEntityField: () => undefined,
      readEntityName: () => undefined,
      getVisitCount: () => 0
    };

    const query = evaluateConditionExpr(
      parseConditionExpr("query.burgs where it.pop >= input.min order by it.pop desc top 2"),
      ctx
    ) as Array<{ i: number }>;
    expect(query.map(item => item.i)).toEqual([2, 3]);
    expect(evaluateConditionExpr(parseConditionExpr("$b.pop"), ctx)).toBe(7);
    expect(evaluateConditionExpr(parseConditionExpr("count(query.burgs where it.pop >= 5)"), ctx)).toBe(2);
    expect(evaluateConditionExpr(parseConditionExpr("sum(query.burgs, it.pop)"), ctx)).toBe(19);
    expect(evaluateConditionExpr(parseConditionExpr("avg(query.burgs, it.pop) > 5"), ctx)).toBe(true);
    expect(evaluateConditionExpr(parseConditionExpr("rng.int(1, 6)"), ctx)).toBe("int:1,6");
    expect(evaluateConditionExpr(parseConditionExpr('rng.chance(0.5, "tag")'), ctx)).toBe("chance:0.5,tag");
  });

  it("runs @run loops, emits events, and collects outputs", () => {
    const { host, capabilities, emitted } = makeHost();
    const runtime = new StoryRuntime(bundle(`${MODULE}\n=== intro ===\n-> @end\n`), host);
    const result = runtime.runHandler("run", { inputs: { minPop: 5 } });

    expect(result.ok).toBe(true);
    expect(result.outputs.fortified).toBe(2);
    expect(result.outputs.seen).toBe(7);
    expect(capabilities.map(call => call.verb)).toEqual(["world.burg.setBuilding", "world.burg.setBuilding"]);
    expect(emitted.map(event => event.event)).toEqual(["burg:fortified", "burg:fortified"]);
  });

  it("collects plan proposals without executing their bodies", () => {
    const { host, capabilities, proposals } = makeHost();
    const runtime = new StoryRuntime(bundle(`${MODULE}\n=== intro ===\n-> @end\n`), host);
    const result = runtime.runHandler("plan");

    expect(result.ok).toBe(true);
    expect(proposals).toEqual(["revolt"]);
    expect(result.proposals[0]).toMatchObject({ id: "revolt", action: "Uprising", score: 95 });
    expect(capabilities).toHaveLength(0);
  });

  it("calls automation scripts and reads their outputs", () => {
    const source = `@script id:"utils/caller" kind:action scopes:[world2d]
@output fortified: number = 0
@run
! call utils/fortify(minPop: 5) -> $res
! set output.fortified = $res.fortified

=== intro ===
-> @end
`;
    const calls: Array<{ id: string; inputs: Record<string, unknown> }> = [];
    const host = makeHost().host;
    host.runScript = (id, inputs) => {
      calls.push({ id, inputs });
      return { ok: true, outputs: { fortified: 3 } };
    };
    const runtime = new StoryRuntime(bundle(source), host);
    const result = runtime.runHandler("run");

    expect(result.ok).toBe(true);
    expect(result.outputs.fortified).toBe(3);
    expect(calls).toEqual([{ id: "utils/fortify", inputs: { minPop: 5 } }]);
  });

  it("flags portable ids, unbound locals, stray loop control and unknown capabilities", () => {
    const source = `@script id:"utils/bad" kind:action scopes:[world2d] portable:true
@run
let $list = query.burgs where it.pop > 0
! set output.x = $missing
! break
! living.rebellion.ignite burg:7
! call missing/script()

=== intro ===
-> @end
`;
    const result = validateStoryBundle(bundle(source), {
      hasEntity: () => true,
      hasCapability: verb => verb !== "living.rebellion.ignite",
      hasScript: () => false
    });
    const codes = result.diagnostics.map(diagnostic => diagnostic.code);
    expect(codes).toContain("PORTABLE_HARDCODED_ENTITY");
    expect(codes).toContain("UNBOUND_LOCAL");
    expect(codes).toContain("LOOP_CONTROL_OUTSIDE_LOOP");
    expect(codes).toContain("UNKNOWN_CAPABILITY");
    expect(codes).toContain("UNKNOWN_CALL_TARGET");
  });

  it("passes query records and literal entities to verbs and called scripts as ids", () => {
    const { host, capabilities } = makeHost();
    const calls: Array<{ id: string; inputs: Record<string, unknown> }> = [];
    host.query = collection =>
      collection === "burgs"
        ? [
            { i: 1, name: "Low", population: 3 },
            { i: 2, name: "High", population: 9 }
          ]
        : [];
    host.runScript = (id, inputs) => {
      calls.push({ id, inputs });
      return { ok: true, outputs: {} };
    };
    const source = `@script id:"utils/ids" kind:simulation scopes:[world2d]
@input hidden: boolean = false

@run
for $b in query.burgs where it.pop >= 5
  ! world.burg.rename $b "Renamed"
  ! call utils/log(burg: $b)
! world.marker.setHidden marker:19 input.hidden

@plan
propose id:"revolt" actor:burg:2 action:"Uprising" target:burg:1 score:95 reason:"test"
`;
    const runtime = new StoryRuntime(bundle(source, "utils/ids"), host);

    expect(runtime.runHandler("run", { inputs: { hidden: false } }).ok).toBe(true);
    expect(calls).toEqual([{ id: "utils/log", inputs: { burg: 2 } }]);
    expect(capabilities).toEqual([
      { verb: "world.burg.rename", args: [2, "Renamed"] },
      { verb: "world.marker.setHidden", args: [{ kind: "marker", id: 19 }, false] }
    ]);

    const plan = runtime.runHandler("plan");
    expect(plan.proposals[0]).toMatchObject({
      actor: { kind: "burg", id: 2 },
      target: { kind: "burg", id: 1 }
    });
  });

  it("runs a literal world call outside the story-era set as a capability", () => {
    const source = `@script id:"utils/literal" kind:action scopes:[world2d]
@run
! world.state.setRelation state:1 state:2 "Enemy"
! world.burg.setOwner burg:1 state:2
! world.state.diplomacy state:1 state:2 "Ally"
`;
    const { host, capabilities } = makeHost();
    expect(new StoryRuntime(bundle(source, "utils/literal"), host).runHandler("run").ok).toBe(true);
    expect(capabilities).toEqual([
      { verb: "world.state.setRelation", args: [{ kind: "state", id: 1 }, { kind: "state", id: 2 }, "Enemy"] },
      {
        verb: "world.burg.setOwner",
        args: [
          { kind: "burg", id: 1 },
          { kind: "state", id: 2 }
        ]
      }
    ]);

    // a host that runs no capabilities, like a story in Play Mode, skips it as it skips any capability
    const story = makeHost().host;
    delete story.runCapability;
    expect(new StoryRuntime(bundle(source, "utils/literal"), story).runHandler("run").ok).toBe(true);
  });

  it("flags literal world calls the registry does not know, and lets the story-era ones pass", () => {
    const source = `@script id:"utils/world" kind:action scopes:[world2d]
@run
! world.state.diplomacy state:1 state:2 "Enemy"
! world.state.setRelation state:1 state:2 "Enemy"
! world.zone.add "Neutral Zone" "Neutral"
`;
    const unknown = validateStoryBundle(bundle(source, "utils/world"), {
      hasEntity: () => true,
      hasCapability: verb => verb !== "world.zone.add"
    }).diagnostics.filter(diagnostic => diagnostic.code === "UNKNOWN_CAPABILITY");
    expect(unknown.map(diagnostic => diagnostic.line)).toEqual([5]);
  });
});
