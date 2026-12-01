// Pathfinder 1e downtime state and catalog shapes. See docs/plans/pathfinder-burg-organizations.md

export type DowntimeCapitalType = "gp" | "goods" | "influence" | "labor" | "magic";

/** Create cost of a room, team, building or organization, in capital. */
export interface DowntimeCapitalCost {
  goods: number;
  influence: number;
  labor: number;
  magic: number;
  gp: number;
}

/** A settlement's saved stock of the five Pathfinder capital types. */
export interface DowntimeCapitalPool {
  gp: number;
  goods: number;
  influence: number;
  labor: number;
  magic: number;
}

export interface BurgRoomInstance {
  id: string;
  roomId: string;
  customName?: string;
  targetCapital: DowntimeCapitalType;
  furnished?: boolean;
  fortified?: boolean;
  broken?: boolean;
}

export interface BurgBuilding {
  id: string;
  name: string;
  templateId?: string;
  rooms: BurgRoomInstance[];
  private?: boolean;
  broken?: boolean;
  note?: string;
}

export interface BurgTeamInstance {
  id: string;
  teamId: string;
  customName?: string;
  targetCapital: DowntimeCapitalType;
}

export interface BurgOrganization {
  id: string;
  name: string;
  templateId?: string;
  teams: BurgTeamInstance[];
  buildingIds: string[];
  private?: boolean;
  syncToEconomy?: boolean;
  note?: string;
}

/** The downtime state stored on `Burg.downtime`. */
export interface BurgDowntimeState {
  organizations: BurgOrganization[];
  buildings: BurgBuilding[];
  capital?: DowntimeCapitalPool;
}

export interface PfTeamDef {
  id: string;
  name: string;
  earningsTypes: readonly DowntimeCapitalType[];
  earningsBonus: number;
  createCost: DowntimeCapitalCost;
  timeDays: number;
  sizePeople: number;
  minLevel: number;
  /** Upper bound when the source gives a level range (Bureaucrats 1–3). */
  maxLevel?: number;
  upgradesFrom: readonly string[];
  upgradesTo: readonly string[];
  description: string;
}

export interface PfTeamRecipe {
  teamId: string;
  count: number;
}

export interface PfOrganizationDef {
  id: string;
  name: string;
  createCost: DowntimeCapitalCost;
  teams: readonly PfTeamRecipe[];
  recommendedBuildingIds: readonly string[];
  description: string;
}

export interface PfRoomDef {
  id: string;
  name: string;
  /** Empty when the room earns nothing; all five when it earns any capital. */
  earningsTypes: readonly DowntimeCapitalType[];
  earningsBonus: number;
  createCost: DowntimeCapitalCost;
  timeDays: number;
  sizeMin?: number;
  sizeMax?: number;
  upgradesFrom: readonly string[];
  upgradesTo: readonly string[];
  benefit?: string;
  /** Earns the linked building's primary capital type (Bell Tower, Courtyard, Storefront). */
  buildingCapital?: boolean;
  /** Furnishings or Fortification: augments another room instead of standing alone. */
  augmentation?: boolean;
}

export interface PfBuildingRoom {
  roomId: string;
  count: number;
  furnished?: boolean;
  fortified?: boolean;
}

export interface PfBuildingDef {
  id: string;
  name: string;
  description: string;
  rooms: readonly PfBuildingRoom[];
  referenceCost: DowntimeCapitalCost;
}

/** One day's capital check, Take 10 or rolled. */
export interface DowntimeCheckResult {
  capitalType: DowntimeCapitalType;
  roll: number;
  modifier: number;
  total: number;
  /** gp or capital points earned. */
  earned: number;
  /** gp paid for earned capital points; 0 for gp. */
  earnedCost: number;
}

/** Per-capital earnings for one organization or building. */
export interface DowntimeEarningsSummary {
  capitalType: DowntimeCapitalType;
  modifier: number;
  perDay: number;
  earnedCostPerDay: number;
}
