// System-seed profiles for all 79 catalog system hooks (docs/plans/hooks-drive-systems.md).

import type { SystemSeedProfile } from "@/data/system-seed-profiles";

export const HOOK_SEED_PROFILES: Record<string, SystemSeedProfile> = {
  // ── Production (9) ──────────────────────────────────────────────────────────
  "forge-world": {
    structures: [
      { role: "mining", minTier: "station", anchorHint: "belt" },
      { role: "shipyard", minTier: "outpost", anchorHint: "homeworld" }
    ],
    developments: [
      { defId: "refinery", anchor: "region", targetHint: "homeworld" },
      { defId: "drift", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "labor_combine",
        packageId: "labor_combine",
        role: "primary",
        managerId: "guildmaster_artisans",
        buildingTypeId: "smithy"
      },
      { archetypeId: "megacorp", packageId: "megacorp", role: "branch" }
    ]
  },
  agriworld: {
    structures: [{ role: "trade_hub", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "agricomplex", anchor: "region", targetHint: "homeworld" },
      { defId: "landingPier", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "colonial_company",
        packageId: "colonial_company",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "granary"
      },
      { archetypeId: "trade_league", packageId: "caravan_crew", role: "branch", vehicleTemplateId: "caravan" }
    ]
  },
  "major-exporter": {
    structures: [{ role: "trade_hub", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" },
      { defId: "civicCore", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "trade_league",
        packageId: "trade_league",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "waterfront",
        vehicleTemplateId: "sailing_ship"
      },
      { archetypeId: "megacorp", packageId: "megacorp", role: "branch" }
    ]
  },
  "mining-concern": {
    structures: [{ role: "mining", minTier: "station", anchorHint: "belt" }],
    developments: [
      { defId: "mine", anchor: "belt", targetHint: "belt" },
      { defId: "refinery", anchor: "belt", targetHint: "belt" }
    ],
    orgs: [
      {
        archetypeId: "megacorp",
        packageId: "megacorp",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "guildhall"
      },
      { archetypeId: "labor_combine", packageId: "labor_combine", role: "primary" }
    ]
  },
  "fuel-skimming": {
    structures: [
      { role: "mining", minTier: "station", anchorHint: "gas", nameHint: "Skimmer Rig" },
      { role: "waystation", minTier: "outpost", anchorHint: "gas" }
    ],
    developments: [{ defId: "refinery", anchor: "structure", targetHint: "matchingStructure" }],
    orgs: [
      {
        archetypeId: "colonial_company",
        packageId: "ship_crew",
        role: "primary",
        managerId: "captain",
        vehicleTemplateId: "sailing_ship"
      }
    ]
  },
  "refinery-world": {
    structures: [{ role: "mining", minTier: "station", anchorHint: "belt" }],
    developments: [
      { defId: "refinery", anchor: "region", targetHint: "homeworld" },
      { defId: "refinery", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "megacorp",
        packageId: "artisans_guild",
        role: "primary",
        managerId: "guildmaster_artisans",
        buildingTypeId: "alchemist"
      }
    ]
  },
  shipbreakers: {
    structures: [
      { role: "shipyard", minTier: "outpost", status: "derelict", anchorHint: "outer", nameHint: "Hulk Yard" },
      { role: "mining", minTier: "outpost", anchorHint: "belt" }
    ],
    developments: [
      { defId: "drift", anchor: "belt", targetHint: "belt" },
      { defId: "shipyard", anchor: "belt", targetHint: "belt", status: "damaged" }
    ],
    orgs: [
      {
        archetypeId: "labor_combine",
        packageId: "vagabonds",
        role: "primary",
        managerId: "guildmaster_artisans",
        buildingTypeId: "smithy"
      },
      { archetypeId: "shadow_syndicate", packageId: "thieves_guild", role: "branch" }
    ]
  },
  "deep-vein": {
    structures: [{ role: "mining", minTier: "station", anchorHint: "belt" }],
    developments: [
      { defId: "mine", anchor: "region", targetHint: "homeworld" },
      { defId: "mine", anchor: "belt", targetHint: "belt" }
    ],
    orgs: [
      {
        archetypeId: "colonial_company",
        packageId: "artisans_guild",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "guildhall"
      }
    ]
  },
  "vintner-world": {
    structures: [{ role: "trade_hub", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "agricomplex", anchor: "region", targetHint: "homeworld", nameHint: "Terraced Vineyards" },
      { defId: "landingPier", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "artisans_guild",
        role: "primary",
        managerId: "innkeeper",
        buildingTypeId: "brewery"
      },
      { archetypeId: "noble_league", packageId: "entourage", role: "branch" }
    ]
  },

  // ── Trade (8) ───────────────────────────────────────────────────────────────
  "trade-junction": {
    structures: [{ role: "trade_hub", minTier: "citadel", anchorHint: "homeworld" }],
    developments: [
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" },
      { defId: "civicCore", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "trade_league",
        packageId: "trade_league",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "waterfront",
        vehicleTemplateId: "sailing_ship"
      },
      { archetypeId: "merchant_consortium", packageId: "caravan_crew", role: "primary" }
    ]
  },
  "way-station": {
    structures: [{ role: "waystation", minTier: "station", anchorHint: "outer" }],
    developments: [
      { defId: "spaceport", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "habitatCluster", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "trade_league",
        packageId: "caravan_crew",
        role: "primary",
        managerId: "innkeeper",
        buildingTypeId: "inn",
        vehicleTemplateId: "coach"
      }
    ]
  },
  "free-port": {
    structures: [
      { role: "trade_hub", minTier: "station", anchorHint: "homeworld" },
      { role: "waystation", minTier: "outpost", anchorHint: "outer" }
    ],
    developments: [
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" },
      { defId: "drift", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "ship_crew",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "waterfront",
        vehicleTemplateId: "sailing_ship"
      },
      { archetypeId: "shadow_syndicate", packageId: "thieves_guild", role: "primary", managerId: "smuggler" }
    ]
  },
  "shadow-port": {
    structures: [{ role: "waystation", minTier: "outpost", anchorHint: "belt" }],
    developments: [
      { defId: "drift", anchor: "belt", targetHint: "belt" },
      { defId: "landingPier", anchor: "belt", targetHint: "belt" }
    ],
    orgs: [
      {
        archetypeId: "shadow_syndicate",
        packageId: "thieves_guild",
        role: "primary",
        managerId: "smuggler",
        buildingTypeId: "black_market",
        vehicleTemplateId: "sailing_ship"
      },
      { archetypeId: "intelligence_agency", packageId: "intelligence_agency", role: "branch" }
    ]
  },
  "toll-gate": {
    structures: [
      { role: "waystation", minTier: "station", anchorHint: "outer" },
      { role: "citadel", minTier: "outpost", anchorHint: "outer" }
    ],
    developments: [
      { defId: "defensePlatform", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "administrativeCenter", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "mercenary_company",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "watchtower",
        vehicleTemplateId: "warship"
      }
    ]
  },
  "exchange-house": {
    structures: [{ role: "trade_hub", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "civicCore", anchor: "region", targetHint: "homeworld" },
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "trade_league",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "bank"
      },
      { archetypeId: "megacorp", packageId: "megacorp", role: "primary" }
    ]
  },
  "bonded-depot": {
    structures: [{ role: "trade_hub", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "spaceport", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "shielding", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "trade_league",
        packageId: "caravan_crew",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "trade_shop",
        vehicleTemplateId: "caravan"
      }
    ]
  },
  "beast-market": {
    structures: [{ role: "trade_hub", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "civicCore", anchor: "region", targetHint: "homeworld", nameHint: "Livestock Exchange" },
      { defId: "agricomplex", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "hunting_party",
        role: "primary",
        managerId: "innkeeper",
        buildingTypeId: "stockyard",
        vehicleTemplateId: "caravan"
      },
      { archetypeId: "ranger_wardens", packageId: "hunting_party", role: "branch" }
    ]
  },

  // ── Military (9) ────────────────────────────────────────────────────────────
  "fleet-anchorage": {
    structures: [
      { role: "citadel", minTier: "citadel", anchorHint: "homeworld" },
      { role: "shipyard", minTier: "station", anchorHint: "homeworld" }
    ],
    developments: [
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" },
      { defId: "shipyard", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "mercenary_company",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "garrison",
        vehicleTemplateId: "warship"
      }
    ]
  },
  "shipyard-world": {
    structures: [
      { role: "shipyard", minTier: "citadel", anchorHint: "homeworld" },
      { role: "mining", minTier: "outpost", anchorHint: "belt" }
    ],
    developments: [
      { defId: "shipyard", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "refinery", anchor: "belt", targetHint: "belt" }
    ],
    orgs: [
      {
        archetypeId: "labor_combine",
        packageId: "labor_combine",
        role: "primary",
        managerId: "guildmaster_artisans",
        buildingTypeId: "waterfront"
      },
      { archetypeId: "megacorp", packageId: "megacorp", role: "primary" }
    ]
  },
  "fortress-world": {
    structures: [{ role: "citadel", minTier: "citadel", anchorHint: "homeworld" }],
    developments: [
      { defId: "bastion", anchor: "region", targetHint: "homeworld" },
      { defId: "citadel", anchor: "region", targetHint: "homeworld" },
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "mercenary_company",
        role: "primary",
        managerId: "lieutenant",
        buildingTypeId: "castle"
      }
    ]
  },
  "listening-post": {
    structures: [{ role: "research", minTier: "outpost", anchorHint: "outer", nameHint: "Sensor Array" }],
    developments: [
      { defId: "observatory", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "defensePlatform", anchor: "star" }
    ],
    orgs: [
      {
        archetypeId: "intelligence_agency",
        packageId: "intelligence_agency",
        role: "primary",
        managerId: "lieutenant",
        buildingTypeId: "watchtower"
      }
    ]
  },
  "penal-legion": {
    structures: [{ role: "citadel", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "detentionComplex", anchor: "region", targetHint: "homeworld" },
      { defId: "bastion", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "brute_squad",
        role: "primary",
        managerId: "lieutenant",
        buildingTypeId: "barracks"
      }
    ]
  },
  "munitions-depot": {
    structures: [{ role: "citadel", minTier: "station", anchorHint: "outer" }],
    developments: [
      { defId: "bastion", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "refinery", anchor: "belt", targetHint: "belt" }
    ],
    orgs: [
      {
        archetypeId: "megacorp",
        packageId: "mercenary_company",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "fort"
      }
    ]
  },
  "proving-grounds": {
    structures: [{ role: "citadel", minTier: "outpost", anchorHint: "outer" }],
    developments: [
      { defId: "academy", anchor: "region", targetHint: "homeworld", nameHint: "Tactical Proving Grounds" },
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "fight_club",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "military_academy"
      },
      { archetypeId: "research_institute", packageId: "research_institute", role: "branch" }
    ]
  },
  "blockade-point": {
    structures: [
      { role: "citadel", minTier: "station", anchorHint: "outer" },
      { role: "waystation", minTier: "outpost", anchorHint: "outer" }
    ],
    developments: [
      { defId: "defensePlatform", anchor: "star" },
      { defId: "bastion", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "mercenary_company",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "garrison",
        vehicleTemplateId: "warship"
      }
    ]
  },
  "picket-station": {
    structures: [{ role: "waystation", minTier: "outpost", anchorHint: "outer" }],
    developments: [
      { defId: "defensePlatform", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "observatory", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "ranger_wardens",
        packageId: "hunting_party",
        role: "primary",
        managerId: "lieutenant",
        buildingTypeId: "watchtower",
        vehicleTemplateId: "warship"
      }
    ]
  },

  // ── Governance (7) ──────────────────────────────────────────────────────────
  "bureau-world": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" },
      { defId: "archive", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "noble_league",
        packageId: "entourage",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "bureau"
      }
    ]
  },
  "treaty-port": {
    structures: [{ role: "trade_hub", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "administrativeCenter", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "trade_league",
        packageId: "trade_league",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "courthouse"
      },
      { archetypeId: "noble_league", packageId: "entourage", role: "primary" }
    ]
  },
  "neutral-ground": {
    structures: [{ role: "waystation", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "civicCore", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "trade_league",
        packageId: "entourage",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "courthouse"
      }
    ]
  },
  "exiles-seat": {
    structures: [{ role: "habitat", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld", nameHint: "Government-in-Exile" },
      { defId: "bastion", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "noble_league",
        packageId: "entourage",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "noble_villa"
      },
      { archetypeId: "intelligence_agency", packageId: "intelligence_agency", role: "branch" }
    ]
  },
  "prison-world": {
    structures: [{ role: "citadel", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "detentionComplex", anchor: "region", targetHint: "homeworld" },
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "brute_squad",
        role: "primary",
        managerId: "lieutenant",
        buildingTypeId: "jail"
      }
    ]
  },
  "quarantine-station": {
    structures: [{ role: "research", minTier: "station", anchorHint: "outer" }],
    developments: [
      { defId: "hospital", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "research_institute",
        role: "primary",
        managerId: "doctor",
        buildingTypeId: "hospital"
      }
    ]
  },
  "vassal-court": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" },
      { defId: "citadel", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "noble_league",
        packageId: "entourage",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "palace"
      }
    ]
  },

  // ── Faith (7) ───────────────────────────────────────────────────────────────
  "holy-world": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "temple", anchor: "region", targetHint: "homeworld" },
      { defId: "shrine", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "holy_order",
        packageId: "cult",
        role: "primary",
        managerId: "abbot",
        buildingTypeId: "cathedral"
      }
    ]
  },
  "pilgrim-destination": {
    structures: [{ role: "waystation", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "temple", anchor: "region", targetHint: "homeworld" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "holy_order",
        packageId: "cult",
        role: "primary",
        managerId: "abbot",
        buildingTypeId: "temple",
        vehicleTemplateId: "coach"
      },
      { archetypeId: "trade_league", packageId: "caravan_crew", role: "branch" }
    ]
  },
  "monastery-retreat": {
    structures: [{ role: "habitat", minTier: "outpost", anchorHint: "outer" }],
    developments: [
      { defId: "shrine", anchor: "region", targetHint: "homeworld" },
      { defId: "archive", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "holy_order",
        packageId: "cult",
        role: "primary",
        managerId: "abbot",
        buildingTypeId: "monastery"
      }
    ]
  },
  "schism-site": {
    structures: [{ role: "habitat", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "temple", anchor: "region", targetHint: "homeworld" },
      { defId: "shrine", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      { archetypeId: "holy_order", packageId: "cult", role: "primary", managerId: "abbot", buildingTypeId: "temple" },
      {
        archetypeId: "heretical_cult",
        packageId: "cult",
        role: "primary",
        managerId: "abbot",
        buildingTypeId: "shrine"
      }
    ]
  },
  "tomb-world": {
    structures: [{ role: "waystation", minTier: "outpost", status: "derelict", anchorHint: "outer" }],
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "shrine", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "holy_order",
        packageId: "cult",
        role: "primary",
        managerId: "abbot",
        buildingTypeId: "graveyard"
      }
    ]
  },
  "oracles-seat": {
    structures: [{ role: "research", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "temple", anchor: "region", targetHint: "homeworld" },
      { defId: "observatory", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      { archetypeId: "holy_order", packageId: "cabal", role: "primary", managerId: "abbot", buildingTypeId: "shrine" },
      { archetypeId: "xeno_order", packageId: "xeno_order", role: "branch" }
    ]
  },
  "mission-frontier": {
    structures: [{ role: "waystation", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "shrine", anchor: "region", targetHint: "homeworld" },
      { defId: "hospital", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "holy_order",
        packageId: "cult",
        role: "primary",
        managerId: "abbot",
        buildingTypeId: "monastery"
      },
      { archetypeId: "colonial_company", packageId: "colonial_company", role: "branch" }
    ]
  },

  // ── Knowledge (7) ───────────────────────────────────────────────────────────
  "university-world": {
    structures: [{ role: "research", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "academy", anchor: "region", targetHint: "homeworld" },
      { defId: "archive", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "research_institute",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "university"
      },
      { archetypeId: "arcane_college", packageId: "cabal", role: "primary" }
    ]
  },
  "research-station": {
    structures: [{ role: "research", minTier: "station", anchorHint: "outer" }],
    developments: [
      { defId: "researchOutpost", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "observatory", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "research_institute",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "alchemist"
      }
    ]
  },
  "data-archive": {
    structures: [{ role: "research", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "archive", anchor: "region", targetHint: "homeworld" },
      { defId: "archive", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "research_institute",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "library"
      },
      { archetypeId: "ai_collective", packageId: "ai_collective", role: "branch" }
    ]
  },
  "deep-sky-observatory": {
    structures: [{ role: "research", minTier: "station", anchorHint: "outer" }],
    developments: [
      { defId: "observatory", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "observatory", anchor: "body", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "research_institute",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "observatory"
      }
    ]
  },
  "plague-college": {
    structures: [{ role: "research", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "hospital", anchor: "region", targetHint: "homeworld" },
      { defId: "academy", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "research_institute",
        role: "primary",
        managerId: "doctor",
        buildingTypeId: "hospital"
      }
    ]
  },
  conservatory: {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "academy", anchor: "region", targetHint: "homeworld" },
      { defId: "archive", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "arcane_college",
        packageId: "theater_company",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "bardic_college"
      }
    ]
  },
  "navigators-guild": {
    structures: [{ role: "waystation", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "observatory", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "academy", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "trade_league",
        packageId: "ship_crew",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "observatory",
        vehicleTemplateId: "sailing_ship"
      }
    ]
  },

  // ── Heritage (8) ────────────────────────────────────────────────────────────
  "precursor-ruins": {
    structures: [{ role: "research", minTier: "outpost", status: "ruin", anchorHint: "outer" }],
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "ruinSite", anchor: "belt", targetHint: "belt", status: "ruin" }
    ],
    orgs: [
      {
        archetypeId: "xeno_order",
        packageId: "xeno_order",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "museum"
      },
      { archetypeId: "research_institute", packageId: "research_institute", role: "primary" }
    ]
  },
  "first-contact-site": {
    structures: [{ role: "waystation", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "observatory", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "xeno_order",
        packageId: "xeno_order",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "monument"
      },
      { archetypeId: "research_institute", packageId: "research_institute", role: "branch" }
    ]
  },
  "fallen-capital": {
    structures: [{ role: "habitat", minTier: "citadel", status: "ruin", anchorHint: "homeworld" }],
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "citadel", anchor: "region", targetHint: "homeworld", status: "ruin" }
    ],
    orgs: [
      {
        archetypeId: "noble_league",
        packageId: "entourage",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "palace"
      }
    ]
  },
  "memorial-field": {
    structures: [{ role: "waystation", minTier: "outpost", status: "derelict", anchorHint: "outer" }],
    developments: [
      { defId: "ruinSite", anchor: "belt", targetHint: "belt", nameHint: "Orbital War Memorial" },
      { defId: "shrine", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "holy_order",
        packageId: "cult",
        role: "primary",
        managerId: "abbot",
        buildingTypeId: "monument"
      }
    ]
  },
  "museum-world": {
    structures: [{ role: "trade_hub", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "archive", anchor: "region", targetHint: "homeworld" },
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "research_institute",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "museum"
      }
    ]
  },
  "birthplace-of-a-hero": {
    structures: [{ role: "waystation", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "shrine", anchor: "region", targetHint: "homeworld" },
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld", nameHint: "Founder's Sanctuary" }
    ],
    orgs: [
      {
        archetypeId: "adventurer_guild",
        packageId: "bounty_hunters",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "monument"
      }
    ]
  },
  "cradle-of-the-folk": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "archive", anchor: "region", targetHint: "homeworld" },
      { defId: "temple", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "noble_league",
        packageId: "entourage",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "monument"
      }
    ]
  },
  "working-dig": {
    structures: [{ role: "mining", minTier: "outpost", anchorHint: "belt" }],
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "researchOutpost", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "adventurer_guild",
        packageId: "bounty_hunters",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "museum"
      },
      { archetypeId: "research_institute", packageId: "research_institute", role: "primary" }
    ]
  },

  // ── Society (10) ────────────────────────────────────────────────────────────
  "variant-heartland": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" },
      { defId: "civicCore", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "labor_combine",
        packageId: "artisans_guild",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "town_hall"
      }
    ]
  },
  "refuge-world": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "drift", anchor: "region", targetHint: "homeworld" },
      { defId: "hospital", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "colonial_company",
        packageId: "vagabonds",
        role: "primary",
        managerId: "doctor",
        buildingTypeId: "orphanage"
      }
    ]
  },
  "utopian-commune": {
    structures: [{ role: "habitat", minTier: "arcology", anchorHint: "homeworld" }],
    developments: [
      { defId: "habitatCluster", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "agricomplex", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "labor_combine",
        packageId: "artisans_guild",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "town_hall"
      }
    ]
  },
  "nomad-rendezvous": {
    structures: [{ role: "waystation", minTier: "station", anchorHint: "belt" }],
    developments: [
      { defId: "drift", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "spaceport", anchor: "belt", targetHint: "belt" }
    ],
    orgs: [
      {
        archetypeId: "trade_league",
        packageId: "caravan_crew",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "tavern",
        vehicleTemplateId: "sailing_ship"
      }
    ]
  },
  "diaspora-hub": {
    structures: [{ role: "trade_hub", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "media_network",
        packageId: "media_network",
        role: "primary",
        managerId: "innkeeper",
        buildingTypeId: "guildhall"
      },
      { archetypeId: "trade_league", packageId: "ship_crew", role: "branch" }
    ]
  },
  "festival-world": {
    structures: [{ role: "trade_hub", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "civicCore", anchor: "region", targetHint: "homeworld" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "media_network",
        packageId: "theater_company",
        role: "primary",
        managerId: "innkeeper",
        buildingTypeId: "theater"
      }
    ]
  },
  "fashion-capital": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "civicCore", anchor: "region", targetHint: "homeworld" },
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "artisans_guild",
        role: "primary",
        managerId: "guildmaster_artisans",
        buildingTypeId: "luxury_store"
      },
      { archetypeId: "media_network", packageId: "media_network", role: "primary" }
    ]
  },
  "sporting-circuit": {
    structures: [{ role: "habitat", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "civicCore", anchor: "region", targetHint: "homeworld", nameHint: "Grand Arena" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "media_network",
        packageId: "fight_club",
        role: "primary",
        managerId: "innkeeper",
        buildingTypeId: "arena"
      }
    ]
  },
  "broadcast-hub": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "administrativeCenter", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "observatory", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "media_network",
        packageId: "media_network",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "theater"
      }
    ]
  },
  "company-town": {
    structures: [{ role: "mining", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" },
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "megacorp",
        packageId: "megacorp",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "bureau"
      },
      { archetypeId: "labor_combine", packageId: "labor_combine", role: "primary" }
    ]
  },

  // ── Environment (7) ─────────────────────────────────────────────────────────
  "garden-world": {
    structures: [{ role: "habitat", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "agricomplex", anchor: "region", targetHint: "homeworld" },
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "ranger_wardens",
        packageId: "hunting_party",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "farm"
      }
    ]
  },
  "resort-world": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" },
      { defId: "civicCore", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "entourage",
        role: "primary",
        managerId: "innkeeper",
        buildingTypeId: "inn"
      },
      { archetypeId: "media_network", packageId: "media_network", role: "branch" }
    ]
  },
  "wild-frontier": {
    structures: [{ role: "waystation", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "landingPier", anchor: "region", targetHint: "homeworld" },
      { defId: "bastion", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "colonial_company",
        packageId: "colonial_company",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "watchtower",
        vehicleTemplateId: "caravan"
      },
      { archetypeId: "ranger_wardens", packageId: "hunting_party", role: "primary" }
    ]
  },
  "phenomenon-tourism": {
    structures: [{ role: "waystation", minTier: "station", anchorHint: "outer" }],
    developments: [
      { defId: "observatory", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "spaceport", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "media_network",
        packageId: "theater_company",
        role: "primary",
        managerId: "innkeeper",
        buildingTypeId: "inn",
        vehicleTemplateId: "coach"
      }
    ]
  },
  "terraforming-project": {
    structures: [{ role: "research", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "agricomplex", anchor: "region", targetHint: "homeworld", status: "construction" },
      { defId: "researchOutpost", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "colonial_company",
        packageId: "colonial_company",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "alchemist"
      },
      { archetypeId: "research_institute", packageId: "research_institute", role: "primary" }
    ]
  },
  "doomed-world": {
    structures: [{ role: "habitat", minTier: "station", status: "construction", anchorHint: "homeworld" }],
    developments: [
      { defId: "shielding", anchor: "region", targetHint: "homeworld" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "research_institute",
        role: "primary",
        managerId: "doctor",
        buildingTypeId: "hospital"
      }
    ]
  },
  "dark-reserve": {
    structures: [{ role: "research", minTier: "outpost", anchorHint: "outer" }],
    developments: [
      { defId: "researchOutpost", anchor: "region", targetHint: "homeworld" },
      { defId: "observatory", anchor: "body", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "ranger_wardens",
        packageId: "hunting_party",
        role: "primary",
        managerId: "lieutenant",
        buildingTypeId: "herbalist"
      }
    ]
  },

  // ── Shadow (7) ──────────────────────────────────────────────────────────────
  "pirate-port": {
    structures: [{ role: "waystation", minTier: "station", anchorHint: "belt" }],
    developments: [
      { defId: "drift", anchor: "belt", targetHint: "belt" },
      { defId: "defensePlatform", anchor: "body" }
    ],
    orgs: [
      {
        archetypeId: "shadow_syndicate",
        packageId: "ship_crew",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "black_market",
        vehicleTemplateId: "warship"
      }
    ]
  },
  "black-bazaar": {
    structures: [{ role: "trade_hub", minTier: "outpost", anchorHint: "belt" }],
    developments: [
      { defId: "drift", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "civicCore", anchor: "region", targetHint: "homeworld", nameHint: "Shadow Bazaar" }
    ],
    orgs: [
      {
        archetypeId: "shadow_syndicate",
        packageId: "thieves_guild",
        role: "primary",
        managerId: "smuggler",
        buildingTypeId: "black_market"
      }
    ]
  },
  "cult-stronghold": {
    structures: [{ role: "citadel", minTier: "outpost", anchorHint: "outer" }],
    developments: [
      { defId: "shrine", anchor: "region", targetHint: "homeworld" },
      { defId: "bastion", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "heretical_cult",
        packageId: "cult",
        role: "primary",
        managerId: "abbot",
        buildingTypeId: "shrine"
      }
    ]
  },
  "secret-prison": {
    structures: [{ role: "citadel", minTier: "outpost", anchorHint: "outer" }],
    developments: [
      { defId: "detentionComplex", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "shielding", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "intelligence_agency",
        packageId: "intelligence_agency",
        role: "primary",
        managerId: "underboss",
        buildingTypeId: "jail"
      }
    ]
  },
  "forbidden-lab": {
    structures: [{ role: "research", minTier: "outpost", anchorHint: "outer" }],
    developments: [
      { defId: "researchOutpost", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "shielding", anchor: "structure", targetHint: "matchingStructure" }
    ],
    orgs: [
      {
        archetypeId: "ai_collective",
        packageId: "cabal",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "casters_tower"
      },
      { archetypeId: "intelligence_agency", packageId: "intelligence_agency", role: "branch" }
    ]
  },
  "mercenary-hall": {
    structures: [{ role: "citadel", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "bastion", anchor: "region", targetHint: "homeworld" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "mercenary_company",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "barracks",
        vehicleTemplateId: "warship"
      }
    ]
  },
  "salvage-claim": {
    structures: [{ role: "mining", minTier: "outpost", status: "derelict", anchorHint: "belt" }],
    developments: [
      { defId: "ruinSite", anchor: "belt", targetHint: "belt", status: "derelict" },
      { defId: "mine", anchor: "belt", targetHint: "belt" }
    ],
    orgs: [
      {
        archetypeId: "adventurer_guild",
        packageId: "vagabonds",
        role: "primary",
        managerId: "smuggler",
        buildingTypeId: "trade_shop",
        vehicleTemplateId: "sailing_ship"
      }
    ]
  }
};
