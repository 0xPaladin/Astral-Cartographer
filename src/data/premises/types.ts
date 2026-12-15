/** The zone type a neutral zone carries; the band is found by type between regenerations */
export const NEUTRAL_ZONE_TYPE = "Neutral Zone";

/** The sides a neutral zone can be cut between */
export type PremiseZoneSides = "largest-borders" | "largest-pair" | "every-border";

/** An unclaimed band left between the chosen sides */
export interface PremiseZoneRule {
  between: PremiseZoneSides;
  /** cells taken into each side of the border */
  width: number;
  systems: "independent" | "uninhabited";
  development: "border" | "feral" | number;
  name?: string;
}

/** Generic generation rules; every field is optional and composes with the counts */
export interface PremiseRules {
  /** an empire's land is one culture */
  oneCulturePerEmpire?: boolean;
  /** every living culture seats one empire, never two and never none */
  oneEmpirePerCulture?: boolean;
  /** one empire holds this share of the claimed land (0–1) */
  dominantPower?: { share: number };
  /** this share of the living empires is at war (0–1) */
  atWar?: { share: number };
  neutralZone?: PremiseZoneRule;
}

/** A named combination of rules, offered as a chip in Create */
export interface PremisePreset {
  id: string;
  label: string;
  blurb: string;
  rules: PremiseRules;
}
