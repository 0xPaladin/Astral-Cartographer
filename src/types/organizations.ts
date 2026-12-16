import type { Alignment } from "@/data/culture-traits";
import type { FactionAllegiance, FactionCategory, FactionExpansionScope } from "@/types/factions";
import type { DowntimeCapitalPool, DowntimeScale } from "@/types/pathfinder-downtime";

/** Starting teams, facilities and capital a new organization receives from its archetype. */
export interface OrganizationStartingPackage {
  id: string;
  name: string;
  teams: readonly { teamId: string; count: number }[];
  buildings?: readonly {
    templateId?: string;
    name?: string;
    rooms: readonly { roomId: string; count: number }[];
  }[];
  capital?: Partial<DowntimeCapitalPool>;
}

/** Shared definition of an organization kind, independent of scale and setting labels. */
export interface OrganizationArchetypeDef {
  id: string;
  name: string;
  category: FactionCategory;
  defaultAllegiance: FactionAllegiance;
  defaultExpansionScope: FactionExpansionScope;
  defaultScale?: DowntimeScale;
  defaultAlignment: Alignment;
  icon: string;
  description: string;
  startingPackageId: string;
  namePatterns?: readonly string[];
  /** Generation metadata carried from the existing faction archetype catalog. */
  sovereignAmbition?: boolean;
  stateForm?: string;
  stateRosterId?: string;
  raidThreshold?: number;
  desiredTechs?: readonly string[];
  defaultValues?: readonly string[];
  markerIcon?: string;
}

/** Pack overrides on the shared organization archetype catalog. */
export interface OrganizationArchetypeOverride extends Partial<OrganizationArchetypeDef> {
  hidden?: boolean;
}

export interface SettingOrganizationConfig {
  archetypes?: Record<string, OrganizationArchetypeOverride>;
  packages?: Record<string, Partial<OrganizationStartingPackage>>;
  defaults?: Partial<
    Record<
      string,
      Partial<
        Pick<
          OrganizationArchetypeDef,
          "category" | "defaultAllegiance" | "defaultExpansionScope" | "defaultScale" | "icon"
        >
      >
    >
  >;
  namePatterns?: Record<string, readonly string[]>;
}
