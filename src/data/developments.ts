// System development templates; the location layer behind the Astral installation icons.
// See docs/plans/system-developments.md. Kingdom ids are suggestions, not requirements.
import type { DevelopmentDef } from "@/types/development";

export const DEVELOPMENTS: readonly DevelopmentDef[] = [
  {
    id: "spaceport",
    name: "Spaceport",
    icon: "icon-anchor",
    category: "logistics",
    allowedAnchors: ["region", "belt", "structure", "body", "star"],
    tags: ["port", "trade"],
    kingdomStructureId: "waterfront",
    order: 10
  },
  {
    id: "landingPier",
    name: "Landing Pier",
    icon: "icon-anchor",
    category: "logistics",
    allowedAnchors: ["region", "belt"],
    tags: ["port"],
    kingdomStructureId: "pier",
    order: 20
  },
  {
    id: "bastion",
    name: "Bastion",
    icon: "icon-chess-rook",
    category: "military",
    allowedAnchors: ["region", "structure", "body"],
    tags: ["citadel", "defense"],
    kingdomStructureId: "keep",
    order: 30
  },
  {
    id: "citadel",
    name: "Citadel",
    icon: "icon-chess-rook",
    category: "military",
    allowedAnchors: ["region", "structure"],
    tags: ["citadel", "defense"],
    kingdomStructureId: "castle",
    order: 40
  },
  {
    id: "shielding",
    name: "Shielding",
    icon: "icon-fort-awesome",
    category: "military",
    allowedAnchors: ["region", "structure"],
    tags: ["walls", "defense"],
    kingdomStructureId: "wallStone",
    order: 50,
    allowMultiple: true
  },
  {
    id: "civicCore",
    name: "Civic Core",
    icon: "icon-store",
    category: "civic",
    allowedAnchors: ["region", "structure"],
    tags: ["plaza", "civic"],
    kingdomStructureId: "marketplace",
    order: 60
  },
  {
    id: "administrativeCenter",
    name: "Administrative Center",
    icon: "icon-store",
    category: "civic",
    allowedAnchors: ["region", "structure"],
    tags: ["plaza", "civic"],
    kingdomStructureId: "townHall",
    order: 70
  },
  {
    id: "shrine",
    name: "Shrine",
    icon: "icon-chess-bishop",
    category: "faith",
    allowedAnchors: ["region", "structure"],
    tags: ["temple", "faith"],
    kingdomStructureId: "shrine",
    order: 80
  },
  {
    id: "temple",
    name: "Temple",
    icon: "icon-chess-bishop",
    category: "faith",
    allowedAnchors: ["region", "structure"],
    tags: ["temple", "faith"],
    kingdomStructureId: "temple",
    order: 90
  },
  {
    id: "hospital",
    name: "Hospital",
    icon: "icon-hospital",
    category: "civic",
    allowedAnchors: ["region", "structure"],
    tags: ["civic", "health"],
    kingdomStructureId: "hospital",
    order: 95
  },
  {
    id: "drift",
    name: "Drift",
    icon: "icon-campground",
    category: "hardship",
    allowedAnchors: ["region", "belt", "structure"],
    tags: ["shanty", "habitat"],
    kingdomStructureId: "tenement",
    order: 100,
    allowMultiple: true
  },
  {
    id: "habitatCluster",
    name: "Habitat Cluster",
    icon: "icon-home",
    category: "habitat",
    allowedAnchors: ["region", "belt", "structure"],
    tags: ["habitat"],
    kingdomStructureId: "houses",
    order: 110,
    allowMultiple: true
  },
  {
    id: "mine",
    name: "Mine",
    icon: "icon-mountain",
    category: "industry",
    allowedAnchors: ["region", "belt"],
    tags: ["industry", "extraction"],
    order: 120,
    allowMultiple: true
  },
  {
    id: "refinery",
    name: "Refinery",
    icon: "icon-cog",
    category: "industry",
    allowedAnchors: ["region", "belt", "structure"],
    tags: ["industry"],
    kingdomStructureId: "foundry",
    order: 130
  },
  {
    id: "researchOutpost",
    name: "Research Outpost",
    icon: "icon-flask",
    category: "science",
    allowedAnchors: ["region", "belt", "structure"],
    tags: ["science"],
    kingdomStructureId: "library",
    order: 140
  },
  {
    id: "shipyard",
    name: "Shipyard",
    icon: "icon-ship",
    category: "logistics",
    allowedAnchors: ["belt", "structure", "body", "star"],
    tags: ["port", "military", "industry"],
    kingdomStructureId: "waterfront",
    order: 150
  },
  {
    id: "defensePlatform",
    name: "Defense Platform",
    icon: "icon-shield-alt",
    category: "military",
    allowedAnchors: ["body", "star", "structure"],
    tags: ["walls", "defense"],
    kingdomStructureId: "watchtower",
    order: 160,
    allowMultiple: true
  },
  {
    id: "agricomplex",
    name: "Agricomplex",
    icon: "icon-leaf",
    category: "industry",
    allowedAnchors: ["body", "region", "structure"],
    tags: ["food", "habitation"],
    kingdomStructureId: "granary",
    order: 170,
    allowMultiple: true
  },
  {
    id: "academy",
    name: "Academy",
    icon: "icon-book",
    category: "science",
    allowedAnchors: ["body", "region", "structure"],
    tags: ["education", "research"],
    kingdomStructureId: "academy",
    order: 180,
    allowMultiple: true
  },
  {
    id: "observatory",
    name: "Observatory",
    icon: "icon-compass",
    category: "science",
    allowedAnchors: ["body", "region", "structure"],
    tags: ["science", "sensors"],
    kingdomStructureId: "library",
    order: 190,
    allowMultiple: true
  },
  {
    id: "archive",
    name: "Archive",
    icon: "icon-docs",
    category: "science",
    allowedAnchors: ["body", "region", "structure"],
    tags: ["lore", "records"],
    kingdomStructureId: "library",
    order: 200,
    allowMultiple: true
  },
  {
    id: "detentionComplex",
    name: "Detention Complex",
    icon: "icon-lock",
    category: "military",
    allowedAnchors: ["body", "region", "structure"],
    tags: ["security", "prison"],
    kingdomStructureId: "jail",
    order: 210,
    allowMultiple: true
  },
  {
    id: "ruinSite",
    name: "Ruin Site",
    icon: "icon-monument",
    category: "civic",
    allowedAnchors: ["body", "region", "belt"],
    tags: ["heritage", "ruin"],
    kingdomStructureId: "monument",
    order: 220,
    allowMultiple: true
  }
];

export const DEVELOPMENTS_BY_ID: Record<string, DevelopmentDef> = Object.fromEntries(
  DEVELOPMENTS.map(development => [development.id, development])
);
