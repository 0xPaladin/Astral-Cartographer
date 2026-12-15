import { CIV_BUILDING_BY_ID } from "@/data/living-civ-buildings";
import type { FactionAssetDef } from "@/types/factions";

/** Capacity fallbacks when an asset does not author its own non-market values. */
export const FACTION_ASSET_CAPACITY_COST: Record<1 | 2 | 3, number> = { 1: 0.5, 2: 1.2, 3: 2.5 };
export const FACTION_ASSET_CAPACITY_UPKEEP: Record<1 | 2 | 3, number> = { 1: 0.02, 2: 0.05, 3: 0.12 };
export const FACTION_ASSET_CAPACITY_YIELD: Record<1 | 2 | 3, number> = { 1: 0.03, 2: 0.06, 3: 0.12 };

export function factionAssetCapacityCost(def: FactionAssetDef): number {
  return def.capacityCost ?? FACTION_ASSET_CAPACITY_COST[def.tier];
}

export function factionAssetCapacityUpkeep(def: FactionAssetDef): number {
  return def.capacityUpkeep ?? FACTION_ASSET_CAPACITY_UPKEEP[def.tier];
}

export function factionAssetCapacityYield(def: FactionAssetDef): number {
  return def.yields?.capacity ?? FACTION_ASSET_CAPACITY_YIELD[def.tier];
}

export function factionAssetCapacityImpact(def: FactionAssetDef): {
  capacity: number;
  upkeep: number;
  unrest: number;
  stability: number;
  access: number;
} {
  return {
    capacity: def.burgImpact?.capacity ?? 0,
    upkeep: def.burgImpact?.upkeep ?? 0,
    unrest: def.burgImpact?.unrest ?? 0,
    stability: def.burgImpact?.stability ?? 0,
    access: def.burgImpact?.access ?? 0
  };
}

export const FACTION_ASSETS_CATALOG: Record<string, FactionAssetDef> = {
  trade_depot: {
    id: "trade_depot",
    name: "Trade Depot",
    track: "commercial",
    tier: 1,
    cost: 50,
    capacityCost: 0.5,
    capacityUpkeep: 0.02,
    requiredTech: "pottery",
    location: "any",
    description: "Warehousing and caravansary coordinating local and regional exchange.",
    crew: 1,
    yields: { influence: 1, capacity: 0.04 },
    burgImpact: { gold: 1, capacity: 0.02 }
  },
  counting_house: {
    id: "counting_house",
    name: "Counting House",
    track: "commercial",
    tier: 2,
    cost: 120,
    capacityCost: 1.2,
    capacityUpkeep: 0.05,
    requiredTech: "currency",
    location: "burg",
    description: "Financial hub handling credit, coin exchange, and commercial loans.",
    crew: 2,
    yields: { influence: 2, capacity: 0.08 },
    burgImpact: { gold: 2, capacity: 0.05 }
  },
  grand_exchange: {
    id: "grand_exchange",
    name: "Grand Exchange",
    track: "commercial",
    tier: 3,
    cost: 300,
    capacityCost: 2.5,
    capacityUpkeep: 0.12,
    requiredTech: "banking",
    location: "burg",
    description: "Continental trading floor driving international commodity monopolies.",
    crew: 3,
    garrison: 1,
    yields: { influence: 4, development: 1, capacity: 0.15 },
    burgImpact: { gold: 4, capacity: 0.1, access: 0.02 }
  },
  chapter_lodge: {
    id: "chapter_lodge",
    name: "Chapter Lodge",
    track: "adventuring",
    tier: 1,
    cost: 40,
    capacityCost: 0.5,
    capacityUpkeep: 0.02,
    location: "any",
    description: "Meeting hall and posting board for wandering heroes and scouts.",
    crew: 1,
    garrison: 3,
    yields: { influence: 2, capacity: 0.03 },
    burgImpact: { stability: 2, unrest: -0.02 }
  },
  seeker_archives: {
    id: "seeker_archives",
    name: "Seeker Archives",
    track: "adventuring",
    tier: 2,
    cost: 100,
    capacityCost: 1.2,
    capacityUpkeep: 0.05,
    requiredTech: "writing",
    location: "any",
    description: "Repository of ancient cartography, relic histories, and monster lore.",
    crew: 2,
    garrison: 1,
    yields: { influence: 3, development: 2, capacity: 0.05 },
    burgImpact: { stability: 1, access: 0.01 }
  },
  grand_conclave: {
    id: "grand_conclave",
    name: "Grand Conclave",
    track: "adventuring",
    tier: 3,
    cost: 250,
    capacityCost: 2.5,
    capacityUpkeep: 0.12,
    requiredTech: "education",
    location: "hq_only",
    description: "Sovereign hall uniting legendary guilds and artifact researchers.",
    crew: 3,
    garrison: 1,
    yields: { influence: 6, development: 4, capacity: 0.1 },
    burgImpact: { stability: 4, access: 0.03 }
  },
  safe_house: {
    id: "safe_house",
    name: "Safe House",
    track: "underworld",
    tier: 1,
    cost: 35,
    capacityCost: 0.4,
    capacityUpkeep: 0.02,
    location: "burg",
    description: "Concealed cellar and bolt-hole for covert operators and contraband.",
    crew: 1,
    garrison: 2,
    yields: { secrecy: 15, capacity: 0.01 },
    burgImpact: { gold: -1, stability: -1, capacity: -0.02, unrest: 0.02 }
  },
  smuggler_tunnel: {
    id: "smuggler_tunnel",
    name: "Smuggler Warren",
    track: "underworld",
    tier: 2,
    cost: 90,
    capacityCost: 1,
    capacityUpkeep: 0.05,
    requiredTech: "masonry",
    location: "any",
    description: "Subterranean canal network bypassing city walls and state customs gates.",
    crew: 2,
    garrison: 2,
    yields: { secrecy: 25, capacity: 0.02 },
    burgImpact: { gold: -2, stability: -3, capacity: -0.04, unrest: 0.03 }
  },
  shadow_court: {
    id: "shadow_court",
    name: "Shadow Court",
    track: "underworld",
    tier: 3,
    cost: 220,
    capacityCost: 2.2,
    capacityUpkeep: 0.12,
    requiredTech: "guilds",
    location: "hq_only",
    description: "Clandestine underworld senate orchestrating black markets and contract hits.",
    crew: 3,
    garrison: 1,
    yields: { influence: 4, secrecy: 10, capacity: 0.05 },
    burgImpact: { stability: -6, capacity: -0.08, unrest: 0.05 }
  },
  wayside_shrine: {
    id: "wayside_shrine",
    name: "Wayside Shrine",
    track: "religious",
    tier: 1,
    cost: 30,
    capacityCost: 0.4,
    capacityUpkeep: 0.02,
    location: "any",
    description: "Consecrated sanctuary offering shelter and receiving pious tithes.",
    crew: 1,
    yields: { influence: 2, capacity: 0.02 },
    burgImpact: { stability: 2, access: 0.02 }
  },
  monastic_scriptorium: {
    id: "monastic_scriptorium",
    name: "Scriptorium",
    track: "religious",
    tier: 2,
    cost: 80,
    capacityCost: 1,
    capacityUpkeep: 0.05,
    requiredTech: "philosophy",
    location: "any",
    description: "Scholarly cloister illuminating sacred manuscripts and compiling historical annals.",
    crew: 2,
    yields: { influence: 3, development: 2, capacity: 0.04 },
    burgImpact: { stability: 1, access: 0.02 }
  },
  ritual_sanctum: {
    id: "ritual_sanctum",
    name: "Ritual Sanctum",
    track: "religious",
    tier: 3,
    cost: 200,
    capacityCost: 2.2,
    capacityUpkeep: 0.12,
    requiredTech: "theology",
    location: "any",
    description: "Grand sanctum radiating divine zeal, mystical rites, or forbidden sorceries.",
    crew: 3,
    garrison: 1,
    yields: { influence: 5, militaryCap: 1, capacity: 0.08 },
    burgImpact: { stability: -2, access: 0.03, unrest: 0.02 }
  },
  informant_ring: {
    id: "informant_ring",
    name: "Informant Ring",
    track: "political",
    tier: 1,
    cost: 45,
    capacityCost: 0.5,
    capacityUpkeep: 0.02,
    location: "burg",
    description: "Loose web of tavern whispers, palace servants, and courier intercepts.",
    crew: 1,
    yields: { influence: 2, secrecy: 15, capacity: 0.02 },
    burgImpact: { stability: 1, unrest: 0.01 }
  },
  printing_cell: {
    id: "printing_cell",
    name: "Pamphlet Press",
    track: "political",
    tier: 2,
    cost: 110,
    capacityCost: 1.2,
    capacityUpkeep: 0.05,
    requiredTech: "machinery",
    location: "burg",
    description: "Movable-type workshop printing doctrine, royal edicts, or subversive manifestos.",
    crew: 2,
    yields: { influence: 5, development: 2, capacity: 0.05 },
    burgImpact: { stability: 2, access: 0.01 }
  },
  shadow_directorate: {
    id: "shadow_directorate",
    name: "Directorate HQ",
    track: "political",
    tier: 3,
    cost: 260,
    capacityCost: 2.5,
    capacityUpkeep: 0.12,
    requiredTech: "civil_service",
    location: "hq_only",
    description: "Administrative intelligence center coordinating diplomatic intrigue and state coups.",
    crew: 3,
    garrison: 1,
    yields: { influence: 6, militaryCap: 1, capacity: 0.1 },
    burgImpact: { stability: 3, unrest: 0.02 }
  },
  muster_camp: {
    id: "muster_camp",
    name: "Muster Camp",
    track: "martial",
    tier: 1,
    cost: 50,
    capacityCost: 0.5,
    capacityUpkeep: 0.03,
    location: "any",
    description: "Fortified drill grounds training foot soldiers and housing mercenary recruits.",
    crew: 1,
    garrison: 4,
    yields: { militaryCap: 1, capacity: 0.01 },
    burgImpact: { stability: 1, upkeep: 0.02 }
  },
  armory_forge: {
    id: "armory_forge",
    name: "Armory & Forge",
    track: "martial",
    tier: 2,
    cost: 120,
    capacityCost: 1.2,
    capacityUpkeep: 0.06,
    requiredTech: "iron_working",
    location: "any",
    description: "Blacksmith forge manufacturing arms, heavy armor, and siege gear.",
    crew: 2,
    garrison: 2,
    yields: { militaryCap: 1, development: 1, capacity: 0.05 },
    burgImpact: { gold: 2, capacity: 0.02, upkeep: 0.02 }
  },
  war_citadel: {
    id: "war_citadel",
    name: "War Citadel",
    track: "martial",
    tier: 3,
    cost: 300,
    capacityCost: 2.5,
    capacityUpkeep: 0.15,
    requiredTech: "chivalry",
    location: "hq_only",
    description: "High stone fortress anchoring heavy garrisons, war councils, and siege engines.",
    crew: 3,
    garrison: 3,
    yields: { militaryCap: 2, capacity: 0.1 },
    burgImpact: { stability: 4, upkeep: 0.05 }
  },
  alchemical_lab: {
    id: "alchemical_lab",
    name: "Alchemical Lab",
    track: "scholarly",
    tier: 2,
    cost: 130,
    capacityCost: 1.2,
    capacityUpkeep: 0.05,
    requiredTech: "chemistry",
    location: "any",
    description: "Laboratory refining explosive reagents, healing draughts, and transmutations.",
    crew: 2,
    yields: { influence: 2, development: 3, capacity: 0.08 },
    burgImpact: { gold: 1, capacity: 0.02 }
  },
  subterranean_delve: {
    id: "subterranean_delve",
    name: "Deep Delve",
    track: "wilder",
    tier: 2,
    cost: 100,
    capacityCost: 1,
    capacityUpkeep: 0.05,
    requiredTech: "mining",
    location: "wilderness",
    description: "Excavated mine tapping deep ore veins and subterranean fortifications.",
    crew: 2,
    garrison: 1,
    yields: { gold: 3, development: 2, capacity: 0.1 },
    burgImpact: { capacity: 0.05 }
  }
};

export function getFactionAsset(id: string): FactionAssetDef | undefined {
  if (FACTION_ASSETS_CATALOG[id]) return FACTION_ASSETS_CATALOG[id];
  const civ = CIV_BUILDING_BY_ID[id];
  if (!civ) return undefined;
  const cost = civ.cost ?? 60;
  const tier: 1 | 2 | 3 = civ.factionTier ?? (cost >= 200 ? 3 : cost >= 100 ? 2 : 1);
  return {
    id: civ.id,
    name: civ.name,
    track: civ.factionCategory ?? "commercial",
    tier,
    cost,
    capacityCost: FACTION_ASSET_CAPACITY_COST[tier],
    capacityUpkeep: FACTION_ASSET_CAPACITY_UPKEEP[tier],
    requiredTech: civ.requiredTech,
    location: civ.factionLocation ?? "any",
    description: civ.name,
    crew: tier,
    garrison: tier >= 3 ? 1 : 0,
    yields: {
      influence: civ.stats.culture,
      capacity: FACTION_ASSET_CAPACITY_YIELD[tier]
    }
  };
}

export function getAllFactionAssets(): FactionAssetDef[] {
  return Object.values(FACTION_ASSETS_CATALOG);
}

export function getFactionAssetsByTrack(track: FactionAssetDef["track"]): FactionAssetDef[] {
  return Object.values(FACTION_ASSETS_CATALOG).filter(a => a.track === track);
}
