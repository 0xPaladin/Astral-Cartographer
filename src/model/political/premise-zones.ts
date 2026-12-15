import { NEUTRAL_ZONE_TYPE, type PremiseRules, type PremiseZoneRule } from "@/data/premises";

/** The active premise rules, or none; see docs/plans/sector-premises.md */
export function activePremise(): PremiseRules {
  return typeof options === "undefined" ? {} : (options.generation?.premise ?? {});
}

/** Cells of every neutral-zone premise zone, or undefined when the map has none */
export function neutralZoneCells(): Set<number> | undefined {
  const zones = (pack.zones ?? []).filter(zone => zone?.type === NEUTRAL_ZONE_TYPE);
  return zones.length ? new Set(zones.flatMap(zone => zone.cells)) : undefined;
}

/** The neutral-zone rule with the zone's cells, or undefined when either is missing */
export function neutralZoneRule():
  | { cells: ReadonlySet<number>; development: PremiseZoneRule["development"] }
  | undefined {
  const rule = activePremise().neutralZone;
  const cells = neutralZoneCells();
  return rule && cells ? { cells, development: rule.development } : undefined;
}
