// Shared schema for system-hook and world-tag seed profiles and their composed plan.
// Kept pure data types so src/data tables avoid circular dependencies with model composers.

import type { StationRole, StationTier, StructureStatus } from "@/model/system/system-structures";
import type { DevelopmentAnchorType, DevelopmentStatus } from "@/types/development";

export interface SeedStructureSpec {
  role: StationRole;
  minTier?: StationTier;
  status?: StructureStatus;
  /** preferred orbital target when placing the station */
  anchorHint?: "homeworld" | "primary" | "gas" | "outer" | "belt";
  /** fallback label prefix when regional naming is unavailable */
  nameHint?: string;
}

export interface SeedDevelopmentSpec {
  /** template id in DEVELOPMENTS_BY_ID */
  defId: string;
  anchor: DevelopmentAnchorType;
  status?: DevelopmentStatus;
  /** optional anchor placement preference */
  targetHint?: "homeworld" | "belt" | "matchingStructure";
  nameHint?: string;
}

export interface SeedOrgSpec {
  /** id in CORE_ORGANIZATION_ARCHETYPES */
  archetypeId: string;
  /** optional id in CORE_ORGANIZATION_PACKAGES */
  packageId?: string;
  /** primary seeds a local org; branch attaches a local branch/holding */
  role: "primary" | "branch";
  /** optional id in PF_MANAGERS_CATALOG */
  managerId?: string;
  /** optional building id in PF_BUILDINGS_CATALOG */
  buildingTypeId?: string;
  /** optional vehicle id in PF_BUILDINGS_CATALOG */
  vehicleTemplateId?: string;
  nameHint?: string;
}

export interface SystemSeedProfile {
  structures?: readonly SeedStructureSpec[];
  developments?: readonly SeedDevelopmentSpec[];
  orgs?: readonly SeedOrgSpec[];
}

export interface ComposedStructureSeed extends SeedStructureSpec {
  sources: string[];
}

export interface ComposedDevelopmentSeed extends SeedDevelopmentSpec {
  sources: string[];
}

export interface ComposedOrgSeed extends SeedOrgSpec {
  sources: string[];
}

export interface ComposedSystemSeed {
  structures: ComposedStructureSeed[];
  developments: ComposedDevelopmentSeed[];
  orgs: ComposedOrgSeed[];
}
