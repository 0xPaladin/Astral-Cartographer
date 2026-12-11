import type { PlannedRow } from "@/types/living";

export type LivingActionPlanActorKind = "state" | "faction" | "regiment" | "character" | "province" | "world";

/** Generic Action Plan row: the Living World plan's stable adapter shape. */
export interface LivingActionPlanRow {
  id: string;
  scriptId: string;
  actorKind: LivingActionPlanActorKind;
  actorId: string;
  action: string;
  target: string;
  score: number;
  reason: string;
  origin: "director" | "user" | "standby";
  paused: boolean;
  status?: "done" | "failed" | "skipped";
  editable: boolean;
}

const KIND_MAP: Record<PlannedRow["actor"]["kind"], LivingActionPlanActorKind> = {
  state: "state",
  faction: "faction",
  state_army: "regiment",
  faction_army: "regiment",
  villain: "character",
  province: "province",
  world: "world"
};

export function toLivingActionPlanRow(row: PlannedRow): LivingActionPlanRow {
  const actorKind = KIND_MAP[row.actor.kind];
  return {
    id: row.id,
    scriptId: `living/${row.actor.kind}`,
    actorKind,
    actorId: String(row.actor.id),
    action: row.action,
    target: row.label,
    score: row.score,
    reason: row.reason,
    origin: row.origin,
    paused: Boolean(row.paused),
    ...(row.status ? { status: row.status } : {}),
    editable: row.actor.kind === "state" || row.actor.kind === "faction" || row.actor.kind.endsWith("_army")
  };
}

export function livingActionPlanRows(rows: readonly PlannedRow[] | undefined): LivingActionPlanRow[] {
  return (rows ?? []).map(toLivingActionPlanRow);
}
