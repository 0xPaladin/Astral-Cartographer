// The system-hook catalog: one hook per star system explains why it is on the chart, and a
// save stores only its id. See docs/plans/system-hooks.md.
import hooks from "./system-hooks.json" with { type: "json" };

export const SYSTEM_HOOK_GROUPS = [
  "production",
  "trade",
  "military",
  "governance",
  "faith",
  "knowledge",
  "heritage",
  "society",
  "environment",
  "shadow"
] as const;

export type SystemHookGroup = (typeof SYSTEM_HOOK_GROUPS)[number];

/** The chart facts a hook's requirements can read, all derived from the system's burg */
export const SYSTEM_HOOK_REQUIREMENTS = [
  "anomaly",
  "bastion",
  "border",
  "core",
  "founder",
  "habitable",
  "highTech",
  "independent",
  "junction",
  "lowTech",
  "market",
  "minority",
  "outpost",
  "provinceCapital",
  "shipyard",
  "stateCapital",
  "temple",
  "unstable",
  "war"
] as const;

export type SystemHookRequirement = (typeof SYSTEM_HOOK_REQUIREMENTS)[number];

export const SYSTEM_HOOK_CAP_SCOPES = ["state", "religion", "culture", "sector"] as const;

export type SystemHookCapScope = (typeof SYSTEM_HOOK_CAP_SCOPES)[number];

export interface SystemHookCap {
  scope: SystemHookCapScope;
  count: number;
}

export interface SystemHook {
  /** the display name; freely editable, unlike the id */
  name: string;
  group: SystemHookGroup;
  icon: string;
  reading: string;
  /** chart facts that must hold before the hook rolls for a system; a GM pick is never gated */
  requires?: SystemHookRequirement[];
  /** institutional quota per scope; absent means unlimited */
  cap?: SystemHookCap;
  /** anomaly families (or "any") that multiply roll weight when an anomaly sits in reach */
  boost?: string[];
}

/** id → hook; the keys are the only thing a save carries */
export const SYSTEM_HOOKS = hooks as unknown as Record<string, SystemHook>;

export const SYSTEM_HOOK_IDS = Object.keys(SYSTEM_HOOKS);

export function systemHook(id: string): SystemHook | undefined {
  return SYSTEM_HOOKS[id];
}
