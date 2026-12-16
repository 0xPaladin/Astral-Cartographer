// System-seed profiles for all 114 catalog world tags (docs/plans/hooks-drive-systems.md).

import type { SystemSeedProfile } from "@/data/system-seed-profiles";

export const TAG_SEED_PROFILES: Record<string, SystemSeedProfile> = {
  // ── Mystery (12) ────────────────────────────────────────────────────────────
  "abandoned-colony": {
    structures: [{ role: "habitat", minTier: "outpost", status: "derelict", anchorHint: "homeworld" }],
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld", status: "derelict" },
      { defId: "drift", anchor: "region", targetHint: "homeworld", status: "derelict" }
    ],
    orgs: [{ archetypeId: "adventurer_guild", packageId: "vagabonds", role: "branch" }]
  },
  "alien-ruins": {
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "researchOutpost", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "xeno_order", packageId: "xeno_order", role: "primary", buildingTypeId: "museum" }]
  },
  "cyclical-doom": {
    developments: [
      { defId: "observatory", anchor: "region", targetHint: "homeworld" },
      { defId: "shielding", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "heretical_cult", packageId: "cult", role: "branch" }]
  },
  "doomed-world": {
    structures: [{ role: "waystation", minTier: "station", status: "construction", anchorHint: "homeworld" }],
    developments: [
      { defId: "shielding", anchor: "region", targetHint: "homeworld" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "colonial_company", packageId: "vagabonds", role: "branch" }]
  },
  "friendly-foe": {
    developments: [{ defId: "bastion", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "intelligence_agency", packageId: "intelligence_agency", role: "branch" }]
  },
  "tech-wardens": {
    structures: [{ role: "citadel", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "archive", anchor: "region", targetHint: "homeworld" },
      { defId: "bastion", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "ai_order", packageId: "ai_order", role: "primary", managerId: "abbot" }]
  },
  "knowledge-archive": {
    structures: [{ role: "research", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "archive", anchor: "region", targetHint: "homeworld" },
      { defId: "academy", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "research_institute",
        role: "primary",
        buildingTypeId: "library"
      }
    ]
  },
  "relic-cultists": {
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "shrine", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "heretical_cult", packageId: "cult", role: "primary", managerId: "abbot" }]
  },
  "primitive-aliens": {
    structures: [{ role: "research", minTier: "outpost", anchorHint: "outer" }],
    developments: [{ defId: "researchOutpost", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "xeno_order", packageId: "xeno_order", role: "primary" }]
  },
  "psychic-academy": {
    developments: [
      { defId: "academy", anchor: "region", targetHint: "homeworld" },
      { defId: "observatory", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "arcane_college",
        packageId: "cabal",
        role: "primary",
        managerId: "headmaster",
        buildingTypeId: "magical_academy"
      }
    ]
  },
  "psychic-fear": {
    developments: [{ defId: "detentionComplex", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "intelligence_agency", packageId: "intelligence_agency", role: "branch" }]
  },
  "psychic-worship": {
    developments: [
      { defId: "temple", anchor: "region", targetHint: "homeworld" },
      { defId: "academy", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "holy_order", packageId: "cabal", role: "primary", managerId: "abbot" }]
  },

  // ── Society (41) ────────────────────────────────────────────────────────────
  "altered-humanity": {
    developments: [{ defId: "hospital", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "research_institute", packageId: "research_institute", role: "branch", managerId: "doctor" }]
  },
  anthropomorphs: {
    developments: [{ defId: "habitatCluster", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "xeno_order", packageId: "hunting_party", role: "branch" }]
  },
  beastmasters: {
    developments: [{ defId: "agricomplex", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "ranger_wardens", packageId: "hunting_party", role: "primary", buildingTypeId: "menagerie" }]
  },
  "bubble-cities": {
    structures: [{ role: "habitat", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [
      { defId: "shielding", anchor: "region", targetHint: "homeworld" },
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "colonial_company", packageId: "colonial_company", role: "branch" }]
  },
  "cheap-life": {
    developments: [{ defId: "drift", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "labor_combine", packageId: "labor_combine", role: "primary" }]
  },
  "cultural-power": {
    developments: [{ defId: "civicCore", anchor: "region", targetHint: "homeworld" }],
    orgs: [
      {
        archetypeId: "media_network",
        packageId: "theater_company",
        role: "primary",
        buildingTypeId: "theater"
      }
    ]
  },
  cyborgs: {
    developments: [
      { defId: "hospital", anchor: "region", targetHint: "homeworld" },
      { defId: "refinery", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "ai_order", packageId: "ai_order", role: "branch" }]
  },
  "dying-race": {
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "archive", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "noble_league", packageId: "entourage", role: "branch" }]
  },
  "eugenic-cult": {
    developments: [{ defId: "hospital", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "heretical_cult", packageId: "cabal", role: "primary", managerId: "doctor" }]
  },
  "flying-cities": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "gas" }],
    developments: [{ defId: "habitatCluster", anchor: "structure", targetHint: "matchingStructure" }],
    orgs: [{ archetypeId: "colonial_company", packageId: "ship_crew", role: "branch" }]
  },
  "former-warriors": {
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "shrine", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "mercenary_company", packageId: "mercenary_company", role: "branch" }]
  },
  fusion: {
    developments: [{ defId: "civicCore", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "media_network", packageId: "artisans_guild", role: "branch" }]
  },
  hivemind: {
    developments: [{ defId: "habitatCluster", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "ai_collective", packageId: "ai_collective", role: "primary" }]
  },
  immortals: {
    developments: [
      { defId: "citadel", anchor: "region", targetHint: "homeworld" },
      { defId: "hospital", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "noble_league", packageId: "entourage", role: "primary", buildingTypeId: "mansion" }]
  },
  "gender-hierarchy": {
    developments: [{ defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "noble_league", packageId: "entourage", role: "branch" }]
  },
  nomads: {
    structures: [{ role: "waystation", minTier: "outpost", anchorHint: "belt" }],
    developments: [{ defId: "landingPier", anchor: "region", targetHint: "homeworld" }],
    orgs: [
      {
        archetypeId: "trade_league",
        packageId: "caravan_crew",
        role: "primary",
        vehicleTemplateId: "caravan"
      }
    ]
  },
  "pilgrimage-site": {
    structures: [{ role: "waystation", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "temple", anchor: "region", targetHint: "homeworld" },
      { defId: "shrine", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "holy_order", packageId: "cult", role: "primary", managerId: "abbot" }]
  },
  "pleasure-world": {
    structures: [{ role: "habitat", minTier: "station", anchorHint: "homeworld" }],
    developments: [{ defId: "civicCore", anchor: "region", targetHint: "homeworld" }],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "theater_company",
        role: "primary",
        managerId: "innkeeper",
        buildingTypeId: "dance_hall"
      }
    ]
  },
  refugees: {
    developments: [
      { defId: "drift", anchor: "region", targetHint: "homeworld" },
      { defId: "hospital", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "colonial_company", packageId: "vagabonds", role: "branch", managerId: "doctor" }]
  },
  "rigid-culture": {
    developments: [{ defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "holy_order", packageId: "cult", role: "branch" }]
  },
  "ritual-combat": {
    developments: [{ defId: "bastion", anchor: "region", targetHint: "homeworld" }],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "fight_club",
        role: "primary",
        buildingTypeId: "arena"
      }
    ]
  },
  robots: {
    developments: [{ defId: "refinery", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "ai_collective", packageId: "ai_collective", role: "primary" }]
  },
  "seagoing-cities": {
    developments: [
      { defId: "landingPier", anchor: "region", targetHint: "homeworld" },
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "trade_league", packageId: "ship_crew", role: "branch", vehicleTemplateId: "sailing_ship" }]
  },
  sectarians: {
    developments: [{ defId: "shrine", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "heretical_cult", packageId: "cult", role: "primary" }]
  },
  "societal-despair": {
    developments: [{ defId: "drift", anchor: "region", targetHint: "homeworld", status: "damaged" }],
    orgs: [{ archetypeId: "shadow_syndicate", packageId: "vagabonds", role: "branch" }]
  },
  "urbanized-surface": {
    structures: [{ role: "habitat", minTier: "arcology", anchorHint: "homeworld" }],
    developments: [
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" },
      { defId: "civicCore", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "megacorp", packageId: "megacorp", role: "branch" }]
  },
  utopia: {
    structures: [{ role: "habitat", minTier: "arcology", anchorHint: "homeworld" }],
    developments: [
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" },
      { defId: "academy", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "research_institute", packageId: "research_institute", role: "branch" }]
  },
  xenophiles: {
    developments: [{ defId: "spaceport", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "xeno_order", packageId: "xeno_order", role: "branch" }]
  },
  xenophobes: {
    developments: [
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" },
      { defId: "shielding", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "intelligence_agency", packageId: "brute_squad", role: "branch" }]
  },
  artistic: {
    developments: [{ defId: "civicCore", anchor: "region", targetHint: "homeworld" }],
    orgs: [
      {
        archetypeId: "media_network",
        packageId: "theater_company",
        role: "primary",
        buildingTypeId: "theater"
      }
    ]
  },
  deceptive: {
    developments: [{ defId: "civicCore", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "shadow_syndicate", packageId: "thieves_guild", role: "branch", managerId: "smuggler" }]
  },
  fashion: {
    developments: [{ defId: "civicCore", anchor: "region", targetHint: "homeworld" }],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "artisans_guild",
        role: "branch",
        buildingTypeId: "luxury_store"
      }
    ]
  },
  honorable: {
    developments: [{ defId: "bastion", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "noble_league", packageId: "entourage", role: "branch" }]
  },
  liberal: {
    developments: [{ defId: "academy", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "media_network", packageId: "media_network", role: "branch" }]
  },
  obsessed: {
    developments: [{ defId: "archive", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "arcane_college", packageId: "cabal", role: "branch" }]
  },
  peaceful: {
    developments: [{ defId: "agricomplex", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "trade_league", packageId: "artisans_guild", role: "branch" }]
  },
  progressive: {
    developments: [{ defId: "academy", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "research_institute", packageId: "research_institute", role: "branch" }]
  },
  recovering: {
    developments: [
      { defId: "hospital", anchor: "region", targetHint: "homeworld" },
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "colonial_company", packageId: "vagabonds", role: "branch" }]
  },
  taboo: {
    developments: [{ defId: "shrine", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "holy_order", packageId: "cult", role: "branch" }]
  },
  "unusual-custom": {
    developments: [{ defId: "civicCore", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "merchant_consortium", packageId: "theater_company", role: "branch" }]
  },
  violent: {
    developments: [{ defId: "bastion", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "mercenary_company", packageId: "brute_squad", role: "primary", managerId: "underboss" }]
  },

  // ── Politics (28) ───────────────────────────────────────────────────────────
  anarchists: {
    developments: [{ defId: "drift", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "labor_combine", packageId: "vagabonds", role: "primary" }]
  },
  "hidden-contact": {
    developments: [{ defId: "observatory", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "intelligence_agency", packageId: "intelligence_agency", role: "branch" }]
  },
  battleground: {
    structures: [{ role: "citadel", minTier: "station", status: "derelict", anchorHint: "outer" }],
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "bastion", anchor: "region", targetHint: "homeworld", status: "damaged" }
    ],
    orgs: [{ archetypeId: "mercenary_company", packageId: "mercenary_company", role: "primary", managerId: "captain" }]
  },
  "civil-war": {
    developments: [
      { defId: "bastion", anchor: "region", targetHint: "homeworld" },
      { defId: "hospital", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      { archetypeId: "mercenary_company", packageId: "mercenary_company", role: "primary" },
      { archetypeId: "labor_combine", packageId: "brute_squad", role: "branch" }
    ]
  },
  "cold-war": {
    structures: [{ role: "citadel", minTier: "station", anchorHint: "homeworld" }],
    developments: [{ defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }],
    orgs: [
      {
        archetypeId: "intelligence_agency",
        packageId: "intelligence_agency",
        role: "primary",
        managerId: "underboss"
      }
    ]
  },
  "colonized-population": {
    developments: [
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" },
      { defId: "drift", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "colonial_company", packageId: "colonial_company", role: "primary" }]
  },
  cybercommunists: {
    developments: [{ defId: "habitatCluster", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "ai_collective", packageId: "labor_combine", role: "primary" }]
  },
  "fallen-hegemon": {
    structures: [{ role: "citadel", minTier: "citadel", status: "derelict", anchorHint: "homeworld" }],
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "citadel", anchor: "region", targetHint: "homeworld", status: "derelict" }
    ],
    orgs: [{ archetypeId: "noble_league", packageId: "entourage", role: "primary", buildingTypeId: "palace" }]
  },
  hatred: {
    developments: [{ defId: "bastion", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "mercenary_company", packageId: "brute_squad", role: "branch" }]
  },
  "holy-war": {
    structures: [{ role: "citadel", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "temple", anchor: "region", targetHint: "homeworld" },
      { defId: "bastion", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "holy_order", packageId: "mercenary_company", role: "primary", managerId: "abbot" }]
  },
  mandarinate: {
    developments: [
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" },
      { defId: "academy", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "noble_league", packageId: "entourage", role: "primary", buildingTypeId: "bureau" }]
  },
  "imperial-remnant": {
    structures: [{ role: "citadel", minTier: "citadel", anchorHint: "homeworld" }],
    developments: [
      { defId: "citadel", anchor: "region", targetHint: "homeworld" },
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "mercenary_company",
        packageId: "mercenary_company",
        role: "primary",
        managerId: "captain",
        vehicleTemplateId: "warship"
      }
    ]
  },
  megacorps: {
    structures: [{ role: "trade_hub", minTier: "station", anchorHint: "homeworld" }],
    developments: [{ defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" }],
    orgs: [
      { archetypeId: "megacorp", packageId: "megacorp", role: "primary", managerId: "steward", buildingTypeId: "bank" }
    ]
  },
  "minimal-contact": {
    developments: [{ defId: "landingPier", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "ranger_wardens", packageId: "hunting_party", role: "branch" }]
  },
  "out-of-contact": {
    structures: [{ role: "waystation", minTier: "outpost", status: "derelict", anchorHint: "outer" }],
    developments: [{ defId: "archive", anchor: "region", targetHint: "homeworld", status: "derelict" }],
    orgs: [{ archetypeId: "colonial_company", packageId: "vagabonds", role: "branch" }]
  },
  "police-state": {
    developments: [
      { defId: "detentionComplex", anchor: "region", targetHint: "homeworld" },
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "intelligence_agency",
        packageId: "brute_squad",
        role: "primary",
        managerId: "lieutenant",
        buildingTypeId: "jail"
      }
    ]
  },
  "prison-planet": {
    structures: [{ role: "citadel", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "detentionComplex", anchor: "region", targetHint: "homeworld" },
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "mercenary_company", packageId: "brute_squad", role: "primary", buildingTypeId: "jail" }]
  },
  "quarantined-world": {
    structures: [{ role: "citadel", minTier: "outpost", anchorHint: "outer" }],
    developments: [
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" },
      { defId: "hospital", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "research_institute", packageId: "research_institute", role: "branch", managerId: "doctor" }]
  },
  "regional-hegemon": {
    structures: [
      { role: "citadel", minTier: "citadel", anchorHint: "homeworld" },
      { role: "trade_hub", minTier: "station", anchorHint: "homeworld" }
    ],
    developments: [
      { defId: "citadel", anchor: "region", targetHint: "homeworld" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "noble_league", packageId: "entourage", role: "primary", buildingTypeId: "palace" }]
  },
  "restrictive-laws": {
    developments: [
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" },
      { defId: "detentionComplex", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "intelligence_agency", packageId: "intelligence_agency", role: "branch" }]
  },
  revanchists: {
    structures: [{ role: "shipyard", minTier: "station", anchorHint: "homeworld" }],
    developments: [{ defId: "bastion", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "mercenary_company", packageId: "mercenary_company", role: "primary" }]
  },
  revolutionaries: {
    developments: [{ defId: "drift", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "labor_combine", packageId: "vagabonds", role: "primary" }]
  },
  "rising-hegemon": {
    structures: [{ role: "shipyard", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "shipyard", anchor: "structure", targetHint: "matchingStructure" },
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      { archetypeId: "megacorp", packageId: "megacorp", role: "primary" },
      { archetypeId: "mercenary_company", packageId: "mercenary_company", role: "branch" }
    ]
  },
  "secret-masters": {
    developments: [{ defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "intelligence_agency", packageId: "cabal", role: "primary", managerId: "underboss" }]
  },
  "shackled-world": {
    structures: [{ role: "citadel", minTier: "station", anchorHint: "homeworld" }],
    developments: [{ defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "ai_collective", packageId: "ai_order", role: "primary" }]
  },
  theocracy: {
    developments: [
      { defId: "temple", anchor: "region", targetHint: "homeworld" },
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "holy_order", packageId: "cult", role: "primary", managerId: "abbot" }]
  },
  tyranny: {
    developments: [
      { defId: "citadel", anchor: "region", targetHint: "homeworld" },
      { defId: "detentionComplex", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "noble_league", packageId: "brute_squad", role: "primary", managerId: "underboss" }]
  },
  warlords: {
    developments: [{ defId: "bastion", anchor: "region", targetHint: "homeworld" }],
    orgs: [
      {
        archetypeId: "dread_host",
        packageId: "mercenary_company",
        role: "primary",
        managerId: "captain",
        buildingTypeId: "fort"
      }
    ]
  },

  // ── Environment (12) ────────────────────────────────────────────────────────
  "badlands-world": {
    developments: [
      { defId: "mine", anchor: "region", targetHint: "homeworld" },
      { defId: "landingPier", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "ranger_wardens", packageId: "hunting_party", role: "branch" }]
  },
  "desert-world": {
    developments: [
      { defId: "agricomplex", anchor: "region", targetHint: "homeworld", nameHint: "Moisture Farm" },
      { defId: "mine", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "trade_league", packageId: "caravan_crew", role: "branch", vehicleTemplateId: "caravan" }]
  },
  "freak-geology": {
    developments: [
      { defId: "mine", anchor: "region", targetHint: "homeworld" },
      { defId: "researchOutpost", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "colonial_company", packageId: "artisans_guild", role: "branch" }]
  },
  "freak-weather": {
    developments: [
      { defId: "shielding", anchor: "region", targetHint: "homeworld" },
      { defId: "observatory", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "research_institute", packageId: "research_institute", role: "branch" }]
  },
  "hostile-biosphere": {
    developments: [
      { defId: "shielding", anchor: "region", targetHint: "homeworld" },
      { defId: "bastion", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "ranger_wardens", packageId: "hunting_party", role: "primary", managerId: "lieutenant" }]
  },
  "hostile-space": {
    structures: [{ role: "waystation", minTier: "outpost", anchorHint: "outer" }],
    developments: [{ defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "trade_league", packageId: "ship_crew", role: "branch", vehicleTemplateId: "warship" }]
  },
  "night-world": {
    developments: [
      { defId: "observatory", anchor: "region", targetHint: "homeworld" },
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "research_institute", packageId: "research_institute", role: "branch" }]
  },
  "oceanic-world": {
    developments: [
      { defId: "landingPier", anchor: "region", targetHint: "homeworld" },
      { defId: "agricomplex", anchor: "region", targetHint: "homeworld", nameHint: "Kelp Aquaculture" }
    ],
    orgs: [{ archetypeId: "trade_league", packageId: "ship_crew", role: "branch", vehicleTemplateId: "sailing_ship" }]
  },
  "radioactive-world": {
    developments: [
      { defId: "shielding", anchor: "region", targetHint: "homeworld" },
      { defId: "hospital", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "labor_combine", packageId: "vagabonds", role: "branch" }]
  },
  "seismic-instability": {
    structures: [{ role: "habitat", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [{ defId: "shielding", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "colonial_company", packageId: "colonial_company", role: "branch" }]
  },
  "terraform-failure": {
    developments: [
      { defId: "agricomplex", anchor: "region", targetHint: "homeworld", status: "damaged" },
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "colonial_company", packageId: "colonial_company", role: "primary" }]
  },
  "tomb-world": {
    developments: [
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" },
      { defId: "shielding", anchor: "region", targetHint: "homeworld", status: "ruin" }
    ],
    orgs: [{ archetypeId: "xeno_order", packageId: "vagabonds", role: "branch", buildingTypeId: "graveyard" }]
  },

  // ── Economy (15) ────────────────────────────────────────────────────────────
  "banking-house": {
    developments: [
      { defId: "administrativeCenter", anchor: "region", targetHint: "homeworld" },
      { defId: "civicCore", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "trade_league",
        role: "primary",
        managerId: "steward",
        buildingTypeId: "bank"
      }
    ]
  },
  "gold-rush": {
    structures: [{ role: "mining", minTier: "outpost", anchorHint: "belt" }],
    developments: [
      { defId: "mine", anchor: "belt", targetHint: "belt" },
      { defId: "drift", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "adventurer_guild", packageId: "vagabonds", role: "primary", managerId: "smuggler" }]
  },
  "great-work": {
    structures: [{ role: "habitat", minTier: "arcology", status: "construction", anchorHint: "homeworld" }],
    developments: [{ defId: "refinery", anchor: "structure", targetHint: "matchingStructure" }],
    orgs: [{ archetypeId: "labor_combine", packageId: "artisans_guild", role: "primary" }]
  },
  "heavy-industry": {
    structures: [{ role: "mining", minTier: "station", anchorHint: "belt" }],
    developments: [{ defId: "refinery", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "labor_combine", packageId: "labor_combine", role: "primary", buildingTypeId: "smithy" }]
  },
  "heavy-mining": {
    structures: [{ role: "mining", minTier: "station", anchorHint: "belt" }],
    developments: [
      { defId: "mine", anchor: "belt", targetHint: "belt" },
      { defId: "mine", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "megacorp", packageId: "labor_combine", role: "primary" }]
  },
  "local-specialty": {
    developments: [
      { defId: "civicCore", anchor: "region", targetHint: "homeworld" },
      { defId: "landingPier", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "merchant_consortium",
        packageId: "artisans_guild",
        role: "primary",
        buildingTypeId: "exotic_artisan"
      }
    ]
  },
  "local-tech": {
    developments: [
      { defId: "academy", anchor: "region", targetHint: "homeworld" },
      { defId: "refinery", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [
      {
        archetypeId: "research_institute",
        packageId: "artisans_guild",
        role: "primary",
        managerId: "guildmaster_artisans"
      }
    ]
  },
  "major-spaceyard": {
    structures: [{ role: "shipyard", minTier: "citadel", anchorHint: "homeworld" }],
    developments: [{ defId: "shipyard", anchor: "structure", targetHint: "matchingStructure" }],
    orgs: [{ archetypeId: "megacorp", packageId: "megacorp", role: "primary", buildingTypeId: "waterfront" }]
  },
  mercenaries: {
    developments: [{ defId: "bastion", anchor: "region", targetHint: "homeworld" }],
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
  "outpost-world": {
    structures: [{ role: "waystation", minTier: "outpost", anchorHint: "homeworld" }],
    developments: [{ defId: "landingPier", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "colonial_company", packageId: "colonial_company", role: "primary" }]
  },
  "post-scarcity": {
    structures: [{ role: "habitat", minTier: "arcology", anchorHint: "homeworld" }],
    developments: [
      { defId: "habitatCluster", anchor: "region", targetHint: "homeworld" },
      { defId: "academy", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "ai_collective", packageId: "ai_collective", role: "branch" }]
  },
  "sole-supplier": {
    structures: [{ role: "trade_hub", minTier: "station", anchorHint: "homeworld" }],
    developments: [
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" },
      { defId: "defensePlatform", anchor: "body", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "megacorp", packageId: "megacorp", role: "primary" }]
  },
  "taboo-treasure": {
    developments: [
      { defId: "mine", anchor: "region", targetHint: "homeworld" },
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "shadow_syndicate", packageId: "thieves_guild", role: "branch", managerId: "smuggler" }]
  },
  "trade-hub": {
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
      }
    ]
  },
  "tourist-attraction": {
    developments: [
      { defId: "spaceport", anchor: "region", targetHint: "homeworld" },
      { defId: "civicCore", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "media_network", packageId: "theater_company", role: "branch", managerId: "innkeeper" }]
  },

  // ── Danger (6) ──────────────────────────────────────────────────────────────
  "feral-world": {
    developments: [{ defId: "ruinSite", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "dread_host", packageId: "brute_squad", role: "primary" }]
  },
  "forbidden-tech": {
    developments: [
      { defId: "researchOutpost", anchor: "region", targetHint: "homeworld" },
      { defId: "archive", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "ai_collective", packageId: "cabal", role: "primary" }]
  },
  "man-eaters": {
    developments: [{ defId: "bastion", anchor: "region", targetHint: "homeworld" }],
    orgs: [{ archetypeId: "ranger_wardens", packageId: "hunting_party", role: "branch" }]
  },
  "sealed-menace": {
    developments: [
      { defId: "detentionComplex", anchor: "region", targetHint: "homeworld" },
      { defId: "shielding", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "holy_order", packageId: "cabal", role: "branch" }]
  },
  "unbound-ai": {
    structures: [{ role: "research", minTier: "station", anchorHint: "outer" }],
    developments: [{ defId: "researchOutpost", anchor: "structure", targetHint: "matchingStructure" }],
    orgs: [{ archetypeId: "ai_collective", packageId: "ai_collective", role: "primary" }]
  },
  zombies: {
    developments: [
      { defId: "hospital", anchor: "region", targetHint: "homeworld", status: "damaged" },
      { defId: "ruinSite", anchor: "region", targetHint: "homeworld" }
    ],
    orgs: [{ archetypeId: "heretical_cult", packageId: "cult", role: "branch", buildingTypeId: "graveyard" }]
  }
};
