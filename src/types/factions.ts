import type { Alignment } from "@/data/culture-traits";
import type { EconomyMode } from "@/types/economy";
import type { Emblem } from "@/types/emblems";
import type { BurgSimState } from "@/types/living";
import type {
  BurgBuilding,
  BurgManagerAssignment,
  BurgTeamInstance,
  DowntimeBurgBreakdown,
  DowntimeCapitalPool,
  DowntimeScale
} from "@/types/pathfinder-downtime";

export type FactionCategory = "commercial" | "adventuring" | "underworld" | "religious" | "political" | "martial";

export type FactionAllegiance = "state_arm" | "chartered" | "autonomous" | "clandestine" | "hostile";

export type FactionExpansionScope = "local" | "province" | "state" | "culture" | "religion" | "global";

export type FactionRelation = "Ally" | "Friendly" | "Neutral" | "Suspicion" | "Rival" | "Enemy";

export type FactionAgendaKind = "expand_network" | "subvert" | "crusade_or_raid" | "ascend";

export interface FactionAgenda {
  kind: FactionAgendaKind;
  label: string;
  targetBurgId?: number;
  targetProvinceId?: number;
  targetCell?: number;
  targetFactionId?: number;
  targetStateId?: number;
  progress: number;
  required: number;
}

/** Staff and guards a node keeps beyond what its assets require */
export interface FactionPersonnel {
  extraStaff: number;
  extraGuards: number;
}

/** Flat host impact a node's user sets, over and above the influence-scaled core presence */
export interface FactionHostAdjustments {
  gold?: number;
  stability?: number;
}

export interface FactionHq {
  cell: number;
  burgId?: number;
  markerId?: number;
  provinceId?: number;
  maritime?: boolean;
  fortified: boolean;
  pillaged?: boolean;
  influence?: number; // 0..100, urban HQ suppression health (defaults to 70)
  secrecy: number; // 0..100
  personnel?: FactionPersonnel;
  hostAdjustments?: FactionHostAdjustments;
  sim?: BurgSimState;
  teams?: BurgTeamInstance[];
  building?: BurgBuilding;
  buildings?: BurgBuilding[];
  managers?: BurgManagerAssignment[];
}

export type FactionNodeKey = "hq" | `outpost:${number}`;

export interface FactionOutpost {
  burgId: number;
  cell: number;
  tier: 1 | 2 | 3;
  influence: number; // 0..100
  secrecy: number; // 0..100
  personnel?: FactionPersonnel;
  hostAdjustments?: FactionHostAdjustments;
  establishedYear: number;
  pillaged?: boolean;
  sim?: BurgSimState;
  teams?: BurgTeamInstance[];
  building?: BurgBuilding;
  buildings?: BurgBuilding[];
  managers?: BurgManagerAssignment[];
}

export interface Faction {
  i: number;
  name: string;
  category: FactionCategory;
  type: string;
  allegiance: FactionAllegiance;
  patronStateId?: number;
  /** User-configured daily revenue/cost adjustments */
  adjustments?: { name: string; value: number }[];
  /** Sim-owned daily revenue/cost lines (scheme pushes, hazards); merged with the user's where the economy reads them */
  simAdjustments?: { name: string; value: number }[];

  // Identity & Visuals
  color: string;
  coa?: Emblem;
  icon: string;
  culture: number;
  religion?: number;
  foundedYear: number;
  leaderId?: number;
  memberIds: number[];
  candidateIds?: number[];

  // Culture-like Ethos & Growth
  alignment: Alignment;
  values: string[];
  expansionism: number; // 0.2 .. 2.0
  expansionScope: FactionExpansionScope;
  sovereignAmbition: boolean;
  stateForm?: string;
  stateRosterId?: string;

  // HQ & Outposts
  hq: FactionHq;
  outposts: FactionOutpost[];

  // Economy, Diplomacy & Military
  /** Credit balance for market factions; influence reserve for command/post-scarcity factions */
  treasury: number;
  /** Capacity reserve for non-market factions, in the same unit as system net */
  capacityReserve?: number;
  /** Accumulated patrimony (crown jewels, art, relics), not the spending balance */
  stash?: number;
  influence: number;
  rosterId?: string;
  /** Threat level 1..10 for dangerous factions; drives mission DC and display. */
  threatLevel?: number;
  raidThreshold?: number;
  raidPending?: boolean;
  stateRelations: Record<number, FactionRelation>;
  factionRelations: Record<number, FactionRelation>;

  // Operations
  doctrine?: "auto_expand" | "auto_bounties" | "auto_lairs" | "auto_excavate" | "auto_subvert" | "manual";
  agenda: FactionAgenda | null;
  seasonsActive: number;

  // Map entity metadata
  tags?: string[];
  lock?: boolean;
  removed?: boolean;
  note?: string;
  /** Pathfinder Downtime scale: 10x on World maps, 1000x on Sector view, editable up to 10000x. */
  scale?: DowntimeScale;
  pfTemplateId?: string;
  capital?: DowntimeCapitalPool;
  /** User-configurable corruption percentage (0..100). */
  corruption?: number;
  /** User-configurable stability percentage (0..100). */
  stability?: number;
  parentFactionId?: number;
}

export interface FactionArchetypeDef {
  type: string;
  name: string;
  category: FactionCategory;
  defaultAllegiance: FactionAllegiance;
  defaultExpansionScope: FactionExpansionScope;
  defaultAlignment: Alignment;
  sovereignAmbition: boolean;
  stateForm?: string;
  stateRosterId?: string;
  raidThreshold?: number;
  markerIcon: string;
  description: string;
  desiredTechs: readonly string[];
  defaultValues: readonly string[];
}

export interface FactionYieldBreakdown {
  /** The host polity's economy mode: market credits, command capacity or post-scarcity access */
  mode: EconomyMode;
  scale: DowntimeScale;
  /** Unified Pathfinder 1e Downtime rollup across HQ and active branches */
  downtime: DowntimeBurgBreakdown;
  /** Daily Take-10 net gp across all active sites after manager wages */
  dailyIncome: number;
  headcount: number;
  buildingCount: number;
  roomCount: number;
  /** User-editable corruption (0..100) and stability (0..1) */
  corruption: number;
  stability: number;
}
