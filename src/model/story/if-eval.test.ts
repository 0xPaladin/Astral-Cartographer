import { describe, expect, it } from "vitest";
import {
  entityArg,
  evaluateConditionExpr,
  formatStoryClock,
  renderInlineNodes,
  type StoryEvalContext
} from "@/model/story/if-eval";
import { parseConditionExpr } from "@/model/story/if-expr";
import type { InlineNode, StoryClockConfig } from "@/types/story";

const CLOCK_CFG: StoryClockConfig = {
  unitSingular: "watch",
  unitPlural: "watches",
  startTick: 0,
  ticksPerCycle: 4,
  phases: ["Dawn", "Midday", "Dusk", "Night"],
  displayTemplate: "Day {cycle} · {phase} ({tick} {unit})"
};

function makeCtx(overrides: Partial<StoryEvalContext> = {}): StoryEvalContext {
  return {
    tick: 6,
    clock: CLOCK_CFG,
    vars: { clearance: 2, ship: "Aegis" },
    clocks: { alert: 3 },
    activePovId: 14,
    povName: "Kael",
    readPovField: (id, segs) => {
      if (id !== 14) return undefined;
      if (segs[0] === "actions" && segs[1] === "infiltrate") return "d8";
      if (segs[0] === "inventory") return ["Imperial Cipher", "Medkit"];
      return undefined;
    },
    readEntityField: (ref, segs) => {
      if (ref.kind === "state" && ref.id === 1 && segs[0] === "diplomacy" && segs[1] === "state:2") return "Enemy";
      if (ref.kind === "burg" && ref.id === 7 && segs[0] === "pop") return 25;
      return undefined;
    },
    readEntityName: ref => (ref.kind === "burg" && ref.id === 7 ? "Port Haven" : undefined),
    readPointmap: (_m, target, prop) => target.id === 3 && prop === "visited",
    getVisitCount: scene => (scene === "intro" ? 2 : 0),
    ...overrides
  };
}

describe("if-eval", () => {
  it("formats clock cycles, phases, and custom templates", () => {
    expect(formatStoryClock(CLOCK_CFG, 0)).toMatchObject({ cycle: 1, phase: "Dawn", unit: "watches" });
    expect(formatStoryClock(CLOCK_CFG, 1).unit).toBe("watch");
    expect(formatStoryClock(CLOCK_CFG, 6).text).toBe("Day 2 · Dusk (6 watches)");
  });

  it("evaluates dice comparisons, membership, world queries, calls, and logic", () => {
    const ctx = makeCtx();
    expect(evaluateConditionExpr(parseConditionExpr("pov.actions.infiltrate >= d8"), ctx)).toBe(true);
    expect(evaluateConditionExpr(parseConditionExpr("pov.actions.infiltrate > d10"), ctx)).toBe(false);
    expect(evaluateConditionExpr(parseConditionExpr('pov.inventory has "Imperial Cipher"'), ctx)).toBe(true);
    expect(evaluateConditionExpr(parseConditionExpr('clock.phase == "Dusk" & clock.cycle == 2'), ctx)).toBe(true);
    expect(
      evaluateConditionExpr(parseConditionExpr('state:1.diplomacy.state:2 == "Enemy" & burg:7.pop >= 20'), ctx)
    ).toBe(true);
    expect(evaluateConditionExpr(parseConditionExpr("visited(intro) & visit_count(intro) == 2"), ctx)).toBe(true);
    expect(evaluateConditionExpr(parseConditionExpr("pointmap(marker:19, node:3).visited"), ctx)).toBe(true);
    expect(evaluateConditionExpr(parseConditionExpr("(var.clearance + 1) * 2 == 6"), ctx)).toBe(true);
  });

  it("interpolates live entity names, aliases, pov, and vars in prose", () => {
    const inlines: InlineNode[] = [
      { kind: "text", text: "Pilot " },
      { kind: "expr", path: ["pov", "name"] },
      { kind: "text", text: " docks " },
      { kind: "expr", path: ["var", "ship"] },
      { kind: "text", text: " at " },
      { kind: "entity", ref: { kind: "burg", id: 7 } },
      { kind: "text", text: " (" },
      { kind: "entity", ref: { kind: "burg", id: 7 }, label: "the harbor" },
      { kind: "text", text: ")" }
    ];
    const parts = renderInlineNodes(inlines, makeCtx());
    expect(parts.map(p => p.text).join("")).toBe("Pilot Kael docks Aegis at Port Haven (the harbor)");
    expect(parts[5]).toEqual({ kind: "entity", text: "Port Haven", ref: { kind: "burg", id: 7 } });
  });

  it("reads a bare entity as its reference and compares references by kind and id", () => {
    const ctx = makeCtx();
    expect(evaluateConditionExpr(parseConditionExpr("burg:7"), ctx)).toEqual({ kind: "burg", id: 7 });
    expect(evaluateConditionExpr(parseConditionExpr("burg:7 == burg:7"), ctx)).toBe(true);
    expect(evaluateConditionExpr(parseConditionExpr("burg:7 != burg:7"), ctx)).toBe(false);
    expect(evaluateConditionExpr(parseConditionExpr("burg:7 != burg:8"), ctx)).toBe(true);
    expect(evaluateConditionExpr(parseConditionExpr("burg:7 != state:7"), ctx)).toBe(true);
  });

  it("reads a query record's aliases, as `it` or as a loop item", () => {
    const ctx = makeCtx();
    const burg = { i: 7, population: 25 };
    const marker = { i: 19, hidden: true };
    const state = { i: 1, diplomacy: ["x", "Enemy"] };

    expect(evaluateConditionExpr(parseConditionExpr("it.pop"), { ...ctx, it: burg })).toBe(25);
    expect(evaluateConditionExpr(parseConditionExpr("it.revealed"), { ...ctx, it: marker })).toBe(false);
    expect(evaluateConditionExpr(parseConditionExpr("it.diplomacy.state:1"), { ...ctx, it: state })).toBe("Enemy");
    // a record that already reads as a reference, like a planet, falls back to its own fields
    const planet = { kind: "planet", id: "planet-2", name: "Kessel I" };
    expect(evaluateConditionExpr(parseConditionExpr("it.name"), { ...ctx, it: planet })).toBe("Kessel I");
    expect(evaluateConditionExpr(parseConditionExpr("$loop.population"), { ...ctx, locals: { loop: burg } })).toBe(25);

    const burgs = [
      { i: 1, population: 3 },
      { i: 2, population: 9 }
    ];
    const query = evaluateConditionExpr(
      parseConditionExpr("query.burgs where it.pop >= 5 order by it.pop desc top 1"),
      makeCtx({ query: () => burgs })
    ) as Array<{ i: number }>;
    expect(query.map(entry => entry.i)).toEqual([2]);
  });

  it("reduces a query record to the id a verb addresses it by", () => {
    expect(entityArg({ i: 3, name: "A" })).toBe(3);
    expect(entityArg({ id: "station-1" })).toBe("station-1");
    expect(entityArg({ kind: "planet", id: "planet-2" })).toEqual({ kind: "planet", id: "planet-2" });
    expect(entityArg("burg:7")).toBe("burg:7");
    expect(entityArg({ fortified: 3 })).toEqual({ fortified: 3 });
  });
});
