import { PREMISE_PRESETS } from "./presets";
import type { PremisePreset, PremiseRules } from "./types";

export type { PremisePreset, PremiseRules, PremiseZoneRule, PremiseZoneSides } from "./types";
export { NEUTRAL_ZONE_TYPE } from "./types";
export { PREMISE_PRESETS };

/** The rules as one comparable key; object key order must not matter */
function rulesKey(rules: PremiseRules): string {
  const zone = rules.neutralZone;
  return JSON.stringify([
    Boolean(rules.oneCulturePerEmpire),
    Boolean(rules.oneEmpirePerCulture),
    rules.dominantPower?.share ?? null,
    rules.atWar?.share ?? null,
    zone ? [zone.between, zone.width, zone.systems, zone.development, zone.name ?? ""] : null
  ]);
}

/** The preset whose rules are exactly these, or undefined for a custom mix */
export function presetForRules(rules: PremiseRules): PremisePreset | undefined {
  const key = rulesKey(rules);
  return PREMISE_PRESETS.find(preset => rulesKey(preset.rules) === key);
}
