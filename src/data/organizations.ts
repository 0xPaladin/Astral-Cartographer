import { FACTIONS_CATALOG, LEGACY_FACTION_ALIASES } from "@/data/factions-catalog";
import { PF_BUILDINGS_CATALOG, PF_ORGANIZATIONS_CATALOG } from "@/data/pathfinder-downtime";
import type { OrganizationArchetypeDef, OrganizationStartingPackage } from "@/types/organizations";

const PACKAGE_BY_ARCHETYPE: Record<string, string> = {
  merchant_consortium: "artisans_guild",
  adventurer_guild: "bounty_hunters",
  arcane_college: "cabal",
  ranger_wardens: "hunting_party",
  holy_order: "cult",
  heretical_cult: "cult",
  shadow_syndicate: "thieves_guild",
  noble_league: "entourage",
  mercenary_company: "mercenary_company",
  dread_host: "mercenary_company",
  megacorp: "megacorp",
  trade_league: "trade_league",
  research_institute: "research_institute",
  intelligence_agency: "intelligence_agency",
  labor_combine: "labor_combine",
  media_network: "media_network",
  colonial_company: "colonial_company",
  ai_collective: "ai_collective",
  xeno_order: "xeno_order",
  ai_order: "ai_order"
};

function buildingFromTemplate(templateId: string) {
  const template = PF_BUILDINGS_CATALOG[templateId];
  if (!template) return undefined;
  return {
    templateId: template.id,
    name: template.name,
    rooms: template.rooms.map(room => ({ roomId: room.roomId, count: room.count }))
  };
}

function packageFromOrganization(
  id: string,
  name: string,
  teams: readonly { teamId: string; count: number }[],
  buildingTemplateId: string
): OrganizationStartingPackage {
  const building = buildingFromTemplate(buildingTemplateId);
  return {
    id,
    name,
    teams,
    ...(building ? { buildings: [building] } : {})
  };
}

/** Existing PF1e downtime organizations are starting packages, not archetypes. */
const PF_PACKAGES: Record<string, OrganizationStartingPackage> = Object.fromEntries(
  Object.values(PF_ORGANIZATIONS_CATALOG).map(organization => {
    const building = organization.recommendedBuildingIds
      .map(id => buildingFromTemplate(id))
      .find((entry): entry is NonNullable<typeof entry> => Boolean(entry));
    return [
      organization.id,
      {
        id: organization.id,
        name: organization.name,
        teams: organization.teams.map(team => ({ teamId: team.teamId, count: team.count })),
        ...(building ? { buildings: [building] } : {})
      }
    ];
  })
);

export const CORE_ORGANIZATION_PACKAGES: Record<string, OrganizationStartingPackage> = {
  ...PF_PACKAGES,
  megacorp: packageFromOrganization(
    "megacorp",
    "Corporate Combine",
    [
      { teamId: "bureaucrats", count: 1 },
      { teamId: "driver", count: 1 },
      { teamId: "craftspeople", count: 1 },
      { teamId: "guards", count: 1 }
    ],
    "guildhall"
  ),
  trade_league: packageFromOrganization(
    "trade_league",
    "Trade League",
    [
      { teamId: "driver", count: 1 },
      { teamId: "sailors", count: 1 },
      { teamId: "bureaucrats", count: 1 },
      { teamId: "guards", count: 1 }
    ],
    "trade_shop"
  ),
  research_institute: {
    id: "research_institute",
    name: "Research Institute",
    teams: [
      { teamId: "sage", count: 1 },
      { teamId: "apprentice", count: 1 },
      { teamId: "bureaucrats", count: 1 },
      { teamId: "guards", count: 1 }
    ],
    buildings: [
      {
        templateId: "university",
        name: "Research Institute",
        rooms: [
          { roomId: "classroom", count: 2 },
          { roomId: "book_repository", count: 1 },
          { roomId: "scriptorium", count: 1 },
          { roomId: "office", count: 2 },
          { roomId: "observation_dome", count: 1 }
        ]
      }
    ]
  },
  intelligence_agency: packageFromOrganization(
    "intelligence_agency",
    "Intelligence Agency",
    [
      { teamId: "bureaucrats", count: 1 },
      { teamId: "scofflaws", count: 1 },
      { teamId: "guards", count: 1 }
    ],
    "bureau"
  ),
  labor_combine: packageFromOrganization(
    "labor_combine",
    "Labor Combine",
    [
      { teamId: "laborers", count: 2 },
      { teamId: "craftspeople", count: 1 },
      { teamId: "bureaucrats", count: 1 },
      { teamId: "guards", count: 1 }
    ],
    "guildhall"
  ),
  media_network: packageFromOrganization(
    "media_network",
    "Media Network",
    [
      { teamId: "bureaucrats", count: 1 },
      { teamId: "lackeys", count: 2 },
      { teamId: "guards", count: 1 }
    ],
    "theater"
  ),
  colonial_company: {
    id: "colonial_company",
    name: "Colonial Company",
    teams: [
      { teamId: "laborers", count: 1 },
      { teamId: "craftspeople", count: 1 },
      { teamId: "driver", count: 1 },
      { teamId: "guards", count: 1 }
    ],
    buildings: [
      {
        templateId: "waterfront",
        name: "Colonial Outpost",
        rooms: [
          { roomId: "dock", count: 1 },
          { roomId: "storage", count: 2 },
          { roomId: "office", count: 1 },
          { roomId: "workstation", count: 1 }
        ]
      }
    ]
  },
  ai_collective: packageFromOrganization(
    "ai_collective",
    "AI Collective",
    [
      { teamId: "sage", count: 1 },
      { teamId: "mage", count: 1 },
      { teamId: "apprentice", count: 2 },
      { teamId: "guards", count: 1 }
    ],
    "library"
  ),
  xeno_order: packageFromOrganization(
    "xeno_order",
    "Xeno Order",
    [
      { teamId: "acolyte", count: 2 },
      { teamId: "priest", count: 1 },
      { teamId: "lackeys", count: 1 },
      { teamId: "guards", count: 1 }
    ],
    "temple"
  ),
  ai_order: packageFromOrganization(
    "ai_order",
    "Machine Order",
    [
      { teamId: "acolyte", count: 1 },
      { teamId: "priest", count: 1 },
      { teamId: "mage", count: 1 },
      { teamId: "guards", count: 1 }
    ],
    "shrine"
  )
};

const LEGACY_ARCHETYPES: Record<string, OrganizationArchetypeDef> = Object.fromEntries(
  Object.values(FACTIONS_CATALOG).map(archetype => [
    archetype.type,
    {
      id: archetype.type,
      name: archetype.name,
      category: archetype.category,
      defaultAllegiance: archetype.defaultAllegiance,
      defaultExpansionScope: archetype.defaultExpansionScope,
      defaultAlignment: archetype.defaultAlignment,
      icon: archetype.markerIcon,
      markerIcon: archetype.markerIcon,
      description: archetype.description,
      startingPackageId: PACKAGE_BY_ARCHETYPE[archetype.type] ?? "artisans_guild",
      sovereignAmbition: archetype.sovereignAmbition,
      stateForm: archetype.stateForm,
      stateRosterId: archetype.stateRosterId,
      raidThreshold: archetype.raidThreshold,
      desiredTechs: archetype.desiredTechs,
      defaultValues: archetype.defaultValues
    }
  ])
);

export const CORE_ORGANIZATION_ARCHETYPES: Record<string, OrganizationArchetypeDef> = {
  ...LEGACY_ARCHETYPES,
  megacorp: {
    id: "megacorp",
    name: "Megacorporation",
    category: "commercial",
    defaultAllegiance: "chartered",
    defaultExpansionScope: "global",
    defaultScale: 1000,
    defaultAlignment: "neutral",
    icon: "🏢",
    description: "Vast corporate combine with private fleets, arcologies, charters and subsidiaries.",
    startingPackageId: "megacorp",
    namePatterns: ["{name} Holdings", "{name} Combine", "{name} Industries"]
  },
  trade_league: {
    id: "trade_league",
    name: "Trade League",
    category: "commercial",
    defaultAllegiance: "autonomous",
    defaultExpansionScope: "global",
    defaultScale: 1000,
    defaultAlignment: "neutral",
    icon: "⚖️",
    description: "Merchant guild, shipping consortium or cartel governing trade across a region.",
    startingPackageId: "trade_league",
    namePatterns: ["{name} Trade League", "League of {name}"]
  },
  research_institute: {
    id: "research_institute",
    name: "Research Institute",
    category: "adventuring",
    defaultAllegiance: "autonomous",
    defaultExpansionScope: "state",
    defaultScale: 100,
    defaultAlignment: "neutral",
    icon: "🔬",
    description: "University, think tank or survey corps charting the frontiers of science and space.",
    startingPackageId: "research_institute",
    namePatterns: ["{name} Institute", "{name} Research Council"]
  },
  intelligence_agency: {
    id: "intelligence_agency",
    name: "Intelligence Agency",
    category: "political",
    defaultAllegiance: "state_arm",
    defaultExpansionScope: "state",
    defaultScale: 100,
    defaultAlignment: "lawful",
    icon: "🕵️",
    description: "Secret police, espionage network or state security directorate.",
    startingPackageId: "intelligence_agency",
    namePatterns: ["{name} Directorate", "{name} Intelligence Service"]
  },
  labor_combine: {
    id: "labor_combine",
    name: "Labor Combine",
    category: "political",
    defaultAllegiance: "autonomous",
    defaultExpansionScope: "state",
    defaultScale: 100,
    defaultAlignment: "neutral",
    icon: "🛠️",
    description: "Workers' union, cooperative or industrial combine organizing labor and production.",
    startingPackageId: "labor_combine",
    namePatterns: ["{name} Combine", "{name} Workers' Council"]
  },
  media_network: {
    id: "media_network",
    name: "Media Network",
    category: "political",
    defaultAllegiance: "autonomous",
    defaultExpansionScope: "global",
    defaultScale: 1000,
    defaultAlignment: "neutral",
    icon: "📡",
    description: "Broadcaster, propaganda ministry or news combine shaping public opinion.",
    startingPackageId: "media_network",
    namePatterns: ["{name} Network", "{name} Broadcast Group"]
  },
  colonial_company: {
    id: "colonial_company",
    name: "Colonial Company",
    category: "commercial",
    defaultAllegiance: "chartered",
    defaultExpansionScope: "global",
    defaultScale: 1000,
    defaultAlignment: "lawful",
    icon: "🚀",
    description: "Chartered colonization, terraforming or frontier development company.",
    startingPackageId: "colonial_company",
    namePatterns: ["{name} Colonial Company", "{name} Frontier Company"]
  },
  ai_collective: {
    id: "ai_collective",
    name: "AI Collective",
    category: "adventuring",
    defaultAllegiance: "autonomous",
    defaultExpansionScope: "global",
    defaultScale: 1000,
    defaultAlignment: "neutral",
    icon: "🤖",
    description: "Machine intelligence, robot guild or transhumanist collective pursuing its own agenda.",
    startingPackageId: "ai_collective",
    namePatterns: ["{name} Collective", "{name} Machine Assembly"]
  },
  xeno_order: {
    id: "xeno_order",
    name: "Xeno Order",
    category: "religious",
    defaultAllegiance: "autonomous",
    defaultExpansionScope: "culture",
    defaultScale: 100,
    defaultAlignment: "good",
    icon: "🌌",
    description: "Uplift society, xenorelations order or exploration faith devoted to other life.",
    startingPackageId: "xeno_order",
    namePatterns: ["Order of {name}", "{name} Concord"]
  },
  ai_order: {
    id: "ai_order",
    name: "Machine Order",
    category: "religious",
    defaultAllegiance: "autonomous",
    defaultExpansionScope: "culture",
    defaultScale: 100,
    defaultAlignment: "lawful",
    icon: "⚙️",
    description: "Machine cult, data-shrine order or technological mystery faith.",
    startingPackageId: "ai_order",
    namePatterns: ["Order of {name}", "{name} Machine Creed"]
  }
};

/** PF organization ids resolve to a likely archetype when only an archetype is needed. */
const PF_ARCHETYPE_ALIASES: Record<string, string> = {
  artisans_guild: "merchant_consortium",
  bounty_hunters: "adventurer_guild",
  brute_squad: "mercenary_company",
  cabal: "arcane_college",
  caravan_crew: "trade_league",
  cult: "heretical_cult",
  entourage: "noble_league",
  fight_club: "mercenary_company",
  hunting_party: "ranger_wardens",
  ship_crew: "trade_league",
  theater_company: "adventurer_guild",
  vagabonds: "adventurer_guild"
};

export const ORGANIZATION_ARCHETYPE_ALIASES: Record<string, string> = {
  ...LEGACY_FACTION_ALIASES,
  ...PF_ARCHETYPE_ALIASES
};

/** Legacy faction type aliases map to their nearest starting package. */
export const ORGANIZATION_PACKAGE_ALIASES: Record<string, string> = Object.fromEntries(
  Object.entries(LEGACY_FACTION_ALIASES).map(([legacy, archetype]) => [
    legacy,
    PACKAGE_BY_ARCHETYPE[archetype] ?? "artisans_guild"
  ])
);
