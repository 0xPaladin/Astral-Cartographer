// Location-anchored system developments: the editable layer behind the Astral installation icons.
// Pure types; see docs/plans/system-developments.md.

export const DEVELOPMENT_STATUSES = ["planned", "construction", "active", "damaged", "derelict", "ruin"] as const;
export type DevelopmentStatus = (typeof DEVELOPMENT_STATUSES)[number];

export const DEVELOPMENT_TIERS = ["outpost", "station", "major"] as const;
export type DevelopmentTier = (typeof DEVELOPMENT_TIERS)[number];

export const DEVELOPMENT_ANCHOR_TYPES = ["region", "belt", "structure", "body", "star"] as const;
export type DevelopmentAnchorType = (typeof DEVELOPMENT_ANCHOR_TYPES)[number];

export type DevelopmentAnchor =
  | { type: "region"; bodyId: string; regionId: string }
  | { type: "belt"; beltId: string }
  | { type: "structure"; structureId: string }
  | { type: "body"; bodyId: string; zone: "low" | "high" | "lagrange" }
  | { type: "star"; orbitAU: number };

export type DevelopmentCategory =
  | "civic"
  | "military"
  | "industry"
  | "habitat"
  | "science"
  | "faith"
  | "logistics"
  | "infrastructure"
  | "hardship";

/** Ledger-aligned system-economy effects. Values are base values at `station` tier. */
export interface DevelopmentEffects {
  /** Scalar production: multiplies gross productivity. */
  productivityPct?: number;
  /** Fixed capacity/day, for assets that are not people-scaled. Use sparingly. */
  capacityFlat?: number;
  /** Percentage points added to the 0–100 corruption tendency before the friction rate. */
  corruptionPoints?: number;
  /** Additive adjustment to the polity profile's admin friction rate. */
  adminFrictionDelta?: number;
  /** Multiplier delta on the reach penalty: -0.1 reduces reach friction by 10%. */
  reachPct?: number;
  /** General additive friction rate, capped by MAX_FRICTION. */
  frictionRateDelta?: number;
  /** Multiplier deltas on local upkeep components. */
  populationUpkeepPct?: number;
  infrastructureUpkeepPct?: number;
  /** Flat capacity/day added to local garrison and station upkeep. */
  garrisonUpkeepFlat?: number;
  stationUpkeepFlat?: number;
  /** General additive local upkeep; reserved for unusual effects. */
  upkeepFlat?: number;
  /** Additive local unrest after the profile multiplier, in 0..1 units. */
  unrestFlat?: number;
  /** Multiplier delta on shortage/size unrest before adding faction unrest. */
  unrestPct?: number;
  /** Additive access after accessFromParts, in 0..1 units. */
  accessFlat?: number;
  /** Additive infrastructure provision fed into accessFromParts. */
  infrastructureProvision?: number;
  /** Added to the local stockpile cap in days (feeds the stockpile phase). */
  stockpileDays?: number;
}

/** A reusable development template. */
export interface DevelopmentDef {
  id: string;
  name: string;
  icon: string;
  category: DevelopmentCategory;
  allowedAnchors: readonly DevelopmentAnchorType[];
  tags: readonly string[];
  /** Optional PF2e settlement structure id for later kingdom linking. */
  kingdomStructureId?: string;
  order?: number;
  /** Named profile in `src/data/development-effect-profiles.ts`. */
  effectProfile?: string;
  /** Optional per-template effect override on top of the profile. */
  effects?: DevelopmentEffects;
  /** Soft placement rule: the anchor must be the system capital. */
  requiresCapital?: boolean;
  /** Catalog provenance; companion entries come from the Kingmaker Companion Guide. */
  source?: "core" | "companion" | "astral";
  /** Multiple copies on one anchor (habitats, mines, drift). Default false. */
  allowMultiple?: boolean;
}

/** A placed development on one system location. */
export interface SystemDevelopment {
  id: string;
  defId: string;
  name?: string;
  anchor: DevelopmentAnchor;
  status: DevelopmentStatus;
  tier?: DevelopmentTier;
  ownerPolityId?: string;
  population?: number;
  notes?: string;
  /** User-authored records are locked so system regeneration keeps them. */
  lock?: boolean;
  removed?: boolean;
  source?: "manual" | "kingdom" | "generated" | "legacy";
  kingdomLink?: {
    burgId: number;
    structureInstanceId: string;
  };
}
