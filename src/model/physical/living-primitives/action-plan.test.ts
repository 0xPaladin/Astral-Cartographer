import { describe, expect, it } from "vitest";
import { livingActionPlanRows, toLivingActionPlanRow } from "@/model/physical/living-primitives/action-plan";
import type { PlannedRow } from "@/types/living";

function row(overrides: Partial<PlannedRow> = {}): PlannedRow {
  return {
    id: "12:state:1:0",
    tick: 12,
    actor: { kind: "state", id: 1 },
    action: "conquer",
    label: "Attack Karth",
    score: 84,
    reason: "war agenda",
    origin: "director",
    ...overrides
  };
}

describe("living action plan adapter", () => {
  it("maps planned rows to generic Action Plan rows", () => {
    const mapped = toLivingActionPlanRow(row());
    expect(mapped).toMatchObject({
      id: "12:state:1:0",
      scriptId: "living/state",
      actorKind: "state",
      actorId: "1",
      action: "conquer",
      target: "Attack Karth",
      score: 84,
      origin: "director",
      paused: false,
      editable: true
    });
  });

  it("marks army rows editable and event rows read-only", () => {
    expect(toLivingActionPlanRow(row({ actor: { kind: "state_army", id: 2 }, regiment: 1 })).actorKind).toBe(
      "regiment"
    );
    expect(toLivingActionPlanRow(row({ actor: { kind: "province", id: 3 } })).editable).toBe(false);
    expect(livingActionPlanRows(undefined)).toEqual([]);
  });
});
