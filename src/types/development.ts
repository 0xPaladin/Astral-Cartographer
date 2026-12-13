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
  | "hardship";

export interface DevelopmentEffects {
  populationCapacity?: number;
  trade?: number;
  defense?: number;
  industry?: number;
  research?: number;
  influence?: number;
  prosperity?: number;
  corruption?: number;
  upkeep?: number;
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
  effects?: DevelopmentEffects;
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
