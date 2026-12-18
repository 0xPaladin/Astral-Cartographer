// System development templates; the location layer behind the Astral installation icons.
// See docs/plans/system-developments.md and docs/plans/development-economy.md.
import type { DevelopmentAnchorType, DevelopmentCategory, DevelopmentDef } from "@/types/development";

type DevelopmentOptions = Partial<
  Omit<DevelopmentDef, "id" | "name" | "icon" | "category" | "allowedAnchors" | "tags">
>;

const D = (
  id: string,
  name: string,
  icon: string,
  category: DevelopmentCategory,
  allowedAnchors: readonly DevelopmentAnchorType[],
  tags: readonly string[],
  options: DevelopmentOptions = {}
): DevelopmentDef => ({ id, name, icon, category, allowedAnchors, tags, ...options });

/** PF2e structures intentionally not represented as development templates. */
export const DEVELOPMENT_EXCLUDED_STRUCTURES = ["rubble"] as const;

export const DEVELOPMENTS: readonly DevelopmentDef[] = [
  D(
    "spaceport",
    "Spaceport",
    "icon-anchor",
    "logistics",
    ["region", "belt", "structure", "body", "star"],
    ["port", "trade"],
    {
      kingdomStructureId: "waterfront",
      order: 10,
      effectProfile: "station"
    }
  ),
  D("landingPier", "Landing Pier", "icon-anchor", "logistics", ["region", "belt"], ["port"], {
    kingdomStructureId: "pier",
    order: 20,
    effectProfile: "logistics"
  }),
  D("bastion", "Bastion", "icon-chess-rook", "military", ["region", "structure", "body"], ["citadel", "defense"], {
    kingdomStructureId: "keep",
    order: 30,
    effectProfile: "defense"
  }),
  D("citadel", "Citadel", "icon-chess-rook", "military", ["region", "structure"], ["citadel", "defense"], {
    kingdomStructureId: "castle",
    order: 40,
    effectProfile: "defense"
  }),
  D("shielding", "Shielding", "icon-fort-awesome", "military", ["region", "structure"], ["walls", "defense"], {
    kingdomStructureId: "wallStone",
    order: 50,
    effectProfile: "defense",
    allowMultiple: true
  }),
  D("civicCore", "Civic Core", "icon-store", "civic", ["region", "structure"], ["plaza", "civic"], {
    kingdomStructureId: "marketplace",
    order: 60,
    effectProfile: "trade"
  }),
  D(
    "administrativeCenter",
    "Administrative Center",
    "icon-store",
    "civic",
    ["region", "structure"],
    ["plaza", "civic"],
    {
      kingdomStructureId: "townHall",
      order: 70,
      effectProfile: "civic"
    }
  ),
  D("shrine", "Shrine", "icon-chess-bishop", "faith", ["region", "structure"], ["temple", "faith"], {
    kingdomStructureId: "shrine",
    order: 80,
    effectProfile: "faith"
  }),
  D("temple", "Temple", "icon-chess-bishop", "faith", ["region", "structure"], ["temple", "faith"], {
    kingdomStructureId: "temple",
    order: 90,
    effectProfile: "faith"
  }),
  D("hospital", "Hospital", "icon-hospital", "civic", ["region", "structure"], ["civic", "health"], {
    kingdomStructureId: "hospital",
    order: 95,
    effectProfile: "health"
  }),
  D("drift", "Drift", "icon-campground", "hardship", ["region", "belt", "structure"], ["shanty", "habitat"], {
    kingdomStructureId: "tenement",
    order: 100,
    effectProfile: "drift",
    allowMultiple: true
  }),
  D("habitatCluster", "Habitat Cluster", "icon-home", "habitat", ["region", "belt", "structure"], ["habitat"], {
    kingdomStructureId: "houses",
    order: 110,
    effectProfile: "residence",
    allowMultiple: true
  }),
  D("mine", "Mine", "icon-mountain", "industry", ["region", "belt"], ["industry", "extraction"], {
    order: 120,
    effectProfile: "extraction",
    allowMultiple: true
  }),
  D("refinery", "Refinery", "icon-cog", "industry", ["region", "belt", "structure"], ["industry"], {
    kingdomStructureId: "foundry",
    order: 130,
    effectProfile: "industry"
  }),
  D("researchOutpost", "Research Outpost", "icon-flask", "science", ["region", "belt", "structure"], ["science"], {
    kingdomStructureId: "library",
    order: 140,
    effectProfile: "science"
  }),
  D(
    "shipyard",
    "Shipyard",
    "icon-ship",
    "logistics",
    ["belt", "structure", "body", "star"],
    ["port", "military", "industry"],
    {
      kingdomStructureId: "waterfront",
      order: 150,
      effectProfile: "station"
    }
  ),
  D(
    "defensePlatform",
    "Defense Platform",
    "icon-shield-alt",
    "military",
    ["body", "star", "structure"],
    ["walls", "defense"],
    {
      kingdomStructureId: "watchtower",
      order: 160,
      effectProfile: "defense",
      allowMultiple: true
    }
  ),
  D("agricomplex", "Agricomplex", "icon-leaf", "industry", ["body", "region", "structure"], ["food", "habitation"], {
    kingdomStructureId: "granary",
    order: 170,
    effectProfile: "agriculture",
    allowMultiple: true
  }),
  D("academy", "Academy", "icon-book", "science", ["body", "region", "structure"], ["education", "research"], {
    kingdomStructureId: "academy",
    order: 180,
    effectProfile: "militaryEducation",
    allowMultiple: true
  }),
  D("observatory", "Observatory", "icon-compass", "science", ["body", "region", "structure"], ["science", "sensors"], {
    kingdomStructureId: "library",
    order: 190,
    effectProfile: "science",
    allowMultiple: true
  }),
  D("archive", "Archive", "icon-docs", "science", ["body", "region", "structure"], ["lore", "records"], {
    kingdomStructureId: "library",
    order: 200,
    effectProfile: "science",
    allowMultiple: true
  }),
  D(
    "detentionComplex",
    "Detention Complex",
    "icon-lock",
    "military",
    ["body", "region", "structure"],
    ["security", "prison"],
    {
      kingdomStructureId: "jail",
      order: 210,
      effectProfile: "justice",
      allowMultiple: true
    }
  ),
  D("ruinSite", "Ruin Site", "icon-monument", "civic", ["body", "region", "belt"], ["heritage", "ruin"], {
    kingdomStructureId: "monument",
    order: 220,
    effectProfile: "ruin",
    allowMultiple: true
  }),
  D("palace", "Palace", "icon-chess-king", "civic", ["region", "structure"], ["capital", "civic"], {
    kingdomStructureId: "palace",
    order: 230,
    effectProfile: "civic",
    requiresCapital: true
  }),
  D("embassy", "Embassy", "icon-flag", "civic", ["region", "structure"], ["civic", "diplomacy"], {
    kingdomStructureId: "embassy",
    order: 240,
    effectProfile: "civic"
  }),
  D("museum", "Museum", "icon-docs", "civic", ["region", "structure"], ["civic", "culture"], {
    kingdomStructureId: "museum",
    order: 250,
    effectProfile: "culture"
  }),
  D("festivalHall", "Festival Hall", "icon-star", "civic", ["region", "structure"], ["civic", "culture"], {
    kingdomStructureId: "festivalHall",
    order: 260,
    effectProfile: "culture"
  }),
  D("theater", "Theater", "icon-paint-roller", "civic", ["region", "structure"], ["civic", "culture"], {
    kingdomStructureId: "theater",
    order: 270,
    effectProfile: "culture"
  }),
  D("operaHouse", "Opera House", "icon-crown", "civic", ["region", "structure"], ["civic", "culture"], {
    kingdomStructureId: "operaHouse",
    order: 280,
    effectProfile: "culture"
  }),
  D("arena", "Arena", "icon-chess-knight", "civic", ["region", "structure"], ["civic", "culture"], {
    kingdomStructureId: "arena",
    order: 290,
    effectProfile: "culture"
  }),
  D(
    "gladiatorialArena",
    "Gladiatorial Arena",
    "icon-shield-alt",
    "civic",
    ["region", "structure"],
    ["civic", "culture", "companion"],
    {
      kingdomStructureId: "gladiatorialArena",
      order: 300,
      effectProfile: "culture",
      source: "companion"
    }
  ),
  D("university", "University", "icon-book", "science", ["region", "structure"], ["education", "research"], {
    kingdomStructureId: "university",
    order: 310,
    effectProfile: "militaryEducation"
  }),
  D("menagerie", "Menagerie", "icon-paw", "civic", ["region", "structure"], ["civic", "culture"], {
    kingdomStructureId: "menagerie",
    order: 320,
    effectProfile: "culture"
  }),
  D(
    "printingHouse",
    "Printing House",
    "icon-doc",
    "civic",
    ["region", "structure"],
    ["civic", "culture", "companion"],
    {
      kingdomStructureId: "printingHouse",
      order: 330,
      effectProfile: "culture",
      source: "companion"
    }
  ),
  D("orphanage", "Orphanage", "icon-child", "civic", ["region", "structure"], ["civic", "habitation"], {
    kingdomStructureId: "orphanage",
    order: 340,
    effectProfile: "civic"
  }),
  D("park", "Park", "icon-tree", "civic", ["region", "structure"], ["civic", "habitation"], {
    kingdomStructureId: "park",
    order: 350,
    effectProfile: "culture"
  }),
  D("cathedral", "Cathedral", "icon-place-of-worship", "faith", ["region", "structure"], ["temple", "faith"], {
    kingdomStructureId: "cathedral",
    order: 360,
    effectProfile: "faith"
  }),
  D("cemetery", "Cemetery", "icon-book-dead", "faith", ["region", "structure"], ["temple", "faith"], {
    kingdomStructureId: "cemetery",
    order: 370,
    effectProfile: "faith"
  }),
  D("sacredGrove", "Sacred Grove", "icon-leaf", "faith", ["region", "structure"], ["temple", "faith"], {
    kingdomStructureId: "sacredGrove",
    order: 380,
    effectProfile: "faith"
  }),
  D("bank", "Bank", "icon-bank", "logistics", ["region", "structure"], ["trade", "finance"], {
    kingdomStructureId: "bank",
    order: 390,
    effectProfile: "finance"
  }),
  D("mint", "Mint", "icon-percent", "logistics", ["region", "structure"], ["trade", "finance"], {
    kingdomStructureId: "mint",
    order: 400,
    effectProfile: "finance"
  }),
  D("generalStore", "General Store", "icon-tags", "logistics", ["region", "structure"], ["trade", "commerce"], {
    kingdomStructureId: "generalStore",
    order: 410,
    effectProfile: "trade"
  }),
  D("luxuryStore", "Luxury Store", "icon-star", "logistics", ["region", "structure"], ["trade", "commerce"], {
    kingdomStructureId: "luxuryStore",
    order: 420,
    effectProfile: "trade"
  }),
  D("tradeShop", "Trade Shop", "icon-store", "logistics", ["region", "structure"], ["trade", "commerce"], {
    kingdomStructureId: "tradeShop",
    order: 430,
    effectProfile: "trade"
  }),
  D("guildhall", "Guildhall", "icon-sitemap", "logistics", ["region", "structure"], ["trade", "commerce"], {
    kingdomStructureId: "guildhall",
    order: 440,
    effectProfile: "trade"
  }),
  D("illicitMarket", "Illicit Market", "icon-eye-off", "logistics", ["region", "structure"], ["trade", "vice"], {
    kingdomStructureId: "illicitMarket",
    order: 450,
    effectProfile: "vice"
  }),
  D("thievesGuild", "Thieves' Guild", "icon-user-secret", "logistics", ["region", "structure"], ["trade", "vice"], {
    kingdomStructureId: "thievesGuild",
    order: 460,
    effectProfile: "vice"
  }),
  D(
    "alchemyLaboratory",
    "Alchemy Laboratory",
    "icon-flask",
    "industry",
    ["region", "structure"],
    ["industry", "science"],
    {
      kingdomStructureId: "alchemyLaboratory",
      order: 470,
      effectProfile: "industry"
    }
  ),
  D("brewery", "Brewery", "icon-leaf", "industry", ["region", "structure"], ["industry", "agriculture"], {
    kingdomStructureId: "brewery",
    order: 480,
    effectProfile: "agriculture"
  }),
  D("lumberyard", "Lumberyard", "icon-tree", "industry", ["region", "belt"], ["industry", "extraction"], {
    kingdomStructureId: "lumberyard",
    order: 490,
    effectProfile: "extraction"
  }),
  D("secureWarehouse", "Secure Warehouse", "icon-box", "industry", ["region", "structure"], ["industry", "storage"], {
    kingdomStructureId: "secureWarehouse",
    order: 500,
    effectProfile: "storage"
  }),
  D("mill", "Mill", "icon-cog", "industry", ["region", "structure"], ["industry", "agriculture"], {
    kingdomStructureId: "mill",
    order: 510,
    effectProfile: "reduction"
  }),
  D("stockyard", "Stockyard", "icon-paw", "industry", ["region", "structure"], ["industry", "agriculture"], {
    kingdomStructureId: "stockyard",
    order: 520,
    effectProfile: "reduction"
  }),
  D("stonemason", "Stonemason", "icon-hammer", "industry", ["region", "structure"], ["industry", "extraction"], {
    kingdomStructureId: "stonemason",
    order: 530,
    effectProfile: "extraction"
  }),
  D("tannery", "Tannery", "icon-leaf", "industry", ["region", "structure"], ["industry"], {
    kingdomStructureId: "tannery",
    order: 540,
    effectProfile: "industry"
  }),
  D("smithy", "Smithy", "icon-hammer", "industry", ["region", "structure"], ["industry"], {
    kingdomStructureId: "smithy",
    order: 550,
    effectProfile: "industry"
  }),
  D("specializedArtisan", "Specialized Artisan", "icon-pen-nib", "industry", ["region", "structure"], ["industry"], {
    kingdomStructureId: "specializedArtisan",
    order: 560,
    effectProfile: "industry"
  }),
  D("stable", "Stable", "icon-paw", "logistics", ["region", "structure"], ["logistics"], {
    kingdomStructureId: "stable",
    order: 570,
    effectProfile: "logistics"
  }),
  D(
    "constructionYard",
    "Construction Yard",
    "icon-drafting-compass",
    "infrastructure",
    ["region", "structure"],
    ["infrastructure", "industry"],
    {
      kingdomStructureId: "constructionYard",
      order: 580,
      effectProfile: "infrastructure"
    }
  ),
  D("dump", "Dump", "icon-trash", "infrastructure", ["region", "structure"], ["infrastructure"], {
    kingdomStructureId: "dump",
    order: 590,
    effectProfile: "infrastructure"
  }),
  D("bridge", "Bridge", "icon-map-signs", "infrastructure", ["region", "belt"], ["infrastructure", "logistics"], {
    kingdomStructureId: "bridge",
    order: 600,
    effectProfile: "logistics"
  }),
  D("pavedStreets", "Paved Streets", "icon-map-signs", "infrastructure", ["region", "structure"], ["infrastructure"], {
    kingdomStructureId: "pavedStreets",
    order: 610,
    effectProfile: "infrastructure"
  }),
  D(
    "sewerSystem",
    "Sewer System",
    "icon-network-wired",
    "infrastructure",
    ["region", "structure"],
    ["infrastructure"],
    {
      kingdomStructureId: "sewerSystem",
      order: 620,
      effectProfile: "reduction"
    }
  ),
  D(
    "magicalStreetlamps",
    "Magical Streetlamps",
    "icon-sun",
    "infrastructure",
    ["region", "structure"],
    ["infrastructure"],
    {
      kingdomStructureId: "magicalStreetlamps",
      order: 630,
      effectProfile: "infrastructure"
    }
  ),
  D("barracks", "Barracks", "icon-users", "military", ["region", "structure"], ["defense"], {
    kingdomStructureId: "barracks",
    order: 640,
    effectProfile: "defense"
  }),
  D("garrison", "Garrison", "icon-user-shield", "military", ["region", "structure"], ["defense"], {
    kingdomStructureId: "garrison",
    order: 650,
    effectProfile: "defense"
  }),
  D(
    "militaryAcademy",
    "Military Academy",
    "icon-chess-knight",
    "military",
    ["region", "structure"],
    ["defense", "education"],
    {
      kingdomStructureId: "militaryAcademy",
      order: 660,
      effectProfile: "militaryEducation"
    }
  ),
  D(
    "woodenShielding",
    "Wooden Shielding",
    "icon-fort-awesome",
    "military",
    ["region", "structure"],
    ["walls", "defense"],
    {
      kingdomStructureId: "wallWooden",
      order: 670,
      effectProfile: "defense"
    }
  ),
  D("herbalist", "Herbalist", "icon-leaf", "civic", ["region", "structure"], ["health", "civic"], {
    kingdomStructureId: "herbalist",
    order: 680,
    effectProfile: "health"
  }),
  D("mansion", "Mansion", "icon-home", "habitat", ["region", "structure"], ["habitation"], {
    kingdomStructureId: "mansion",
    order: 690,
    effectProfile: "residence"
  }),
  D("nobleVilla", "Noble Villa", "icon-chess-queen", "habitat", ["region", "structure"], ["habitation"], {
    kingdomStructureId: "nobleVilla",
    order: 700,
    effectProfile: "residence"
  }),
  D("arcanistsTower", "Arcanist's Tower", "icon-star", "science", ["region", "structure"], ["arcane", "science"], {
    kingdomStructureId: "arcanistsTower",
    order: 710,
    effectProfile: "arcane"
  }),
  D("magicShop", "Magic Shop", "icon-flask", "logistics", ["region", "structure"], ["trade", "arcane"], {
    kingdomStructureId: "magicShop",
    order: 720,
    effectProfile: "arcane"
  }),
  D("occultShop", "Occult Shop", "icon-book-dead", "logistics", ["region", "structure"], ["trade", "arcane"], {
    kingdomStructureId: "occultShop",
    order: 730,
    effectProfile: "arcane"
  }),
  D("inn", "Inn", "icon-home", "civic", ["region", "structure"], ["hospitality"], {
    kingdomStructureId: "inn",
    order: 740,
    effectProfile: "hospitality"
  }),
  D("tavernDive", "Tavern, Dive", "icon-campground", "civic", ["region", "structure"], ["hospitality", "vice"], {
    kingdomStructureId: "tavernDive",
    order: 750,
    effectProfile: "vice"
  }),
  D("tavernPopular", "Tavern, Popular", "icon-campground", "civic", ["region", "structure"], ["hospitality"], {
    kingdomStructureId: "tavernPopular",
    order: 760,
    effectProfile: "hospitality"
  }),
  D("tavernLuxury", "Tavern, Luxury", "icon-campground", "civic", ["region", "structure"], ["hospitality"], {
    kingdomStructureId: "tavernLuxury",
    order: 770,
    effectProfile: "hospitality"
  }),
  D("tavernWorldClass", "Tavern, World-Class", "icon-campground", "civic", ["region", "structure"], ["hospitality"], {
    kingdomStructureId: "tavernWorldClass",
    order: 780,
    effectProfile: "hospitality"
  })
];

export const DEVELOPMENTS_BY_ID: Record<string, DevelopmentDef> = Object.fromEntries(
  DEVELOPMENTS.map(development => [development.id, development])
);
