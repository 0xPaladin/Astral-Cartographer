// Pure helpers for the Living World action plan. See docs/plans/living-action-plan.md
import type { PlanActorKind, PlannedRow } from "@/types/living";

/** Standby rows kept beyond the beat budget, promotable from the editor. */
export const STANDBY_ROWS = 6;

/** The actions each actor family takes, for the editor's Action select. */
const PLAN_ACTION_OPTIONS: Partial<Record<PlanActorKind, { kind: string; label: string }[]>> = {
  state: [
    { kind: "conquer", label: "Attack or claim" },
    { kind: "pacify", label: "Pacify a province" },
    { kind: "build_work", label: "Build a work" },
    { kind: "muster", label: "Muster troops" },
    { kind: "suppress_faction", label: "Suppress a faction" }
  ],
  faction: [
    { kind: "expand_network", label: "Establish an outpost" },
    { kind: "build_work", label: "Build an asset" },
    { kind: "subvert", label: "Subvert a province" },
    { kind: "crusade_or_raid", label: "Crusade or raid" },
    { kind: "ascend", label: "Claim sovereignty" }
  ],
  state_army: [{ kind: "march", label: "March to a cell" }],
  faction_army: [{ kind: "march", label: "March to a cell" }]
};

/** Valid actions for one actor family; empty for delete-only rows. */
export function planActionOptions(actor: PlanActorKind): { kind: string; label: string }[] {
  return PLAN_ACTION_OPTIONS[actor] ?? [];
}

/** Deterministic row id: `${tick}:${kind}:${id}:${slot}`. */
export function planRowId(tick: number, kind: string, id: number, slot = ""): string {
  return slot ? `${tick}:${kind}:${id}:${slot}` : `${tick}:${kind}:${id}`;
}

/** The `living.armies` key for a planned army row, matching `unitKey` / `factionUnitKey`. */
export function planArmyKey(row: PlannedRow): string {
  return `${row.actor.kind === "faction_army" ? "f" : ""}${row.actor.id}-${row.regiment ?? 0}`;
}

/** Which actors and armies sit the coming season out. */
export interface PlanIndex {
  armyPaused: Set<string>;
  armyRows: Map<string, PlannedRow>;
  actorPaused: Set<string>;
}

export function buildPlanIndex(plan: PlannedRow[] | undefined, tick: number): PlanIndex {
  const index: PlanIndex = { armyPaused: new Set(), armyRows: new Map(), actorPaused: new Set() };
  for (const row of plan ?? []) {
    if (row.tick !== tick) continue;
    if (row.actor.kind === "state_army" || row.actor.kind === "faction_army") {
      const key = planArmyKey(row);
      index.armyRows.set(key, row);
      if (row.paused) index.armyPaused.add(key);
    } else if (row.actor.kind === "state" || row.actor.kind === "faction") {
      if (row.paused) index.actorPaused.add(`${row.actor.kind}:${row.actor.id}`);
    }
  }
  return index;
}
