import type { Vocabulary } from "./types";

/** The shared sci-fi words every non-fantasy setting starts from; packs override per group. */
export const CORE_VOCABULARY: Vocabulary = {
  commodities: {
    food: "Food",
    lumber: "Components",
    luxuries: "Luxuries",
    ore: "Metals",
    stone: "Structurals"
  },
  skills: {
    agriculture: "Agroponics",
    arts: "Arts",
    boating: "Piloting",
    defense: "Defense",
    engineering: "Engineering",
    exploration: "Survey",
    folklore: "Xenolore",
    industry: "Industry",
    intrigue: "Intrigue",
    magic: "Psionics",
    politics: "Politics",
    scholarship: "Scholarship",
    statecraft: "Statecraft",
    trade: "Trade",
    warfare: "Warfare",
    wilderness: "Survival"
  },
  capitals: {
    gp: "Credits",
    goods: "Goods",
    influence: "Influence",
    labor: "Labor",
    magic: "Psionics"
  },
  charters: {},
  governments: { thaumocracy: "Technocracy" },
  heartlands: {},
  roles: {
    ruler: "Chancellor",
    general: "Admiral",
    prophet: "Seer",
    rebel: "Insurgent",
    adventurer: "Pathfinder",
    specialist: "Specialist",
    agent: "Operative",
    magister: "Psionic Advisor"
  },
  structures: {
    alchemyLaboratory: "Exotic Laboratory",
    arcanistsTower: "Savant's Tower",
    granary: "Hydroponic Silo",
    herbalist: "Exobotanist",
    lumberyard: "Fabrication Yard",
    magicShop: "Exotic Goods Shop",
    magicalStreetlamps: "Sensor Grid",
    mill: "Fabricator",
    occultShop: "Curio Shop",
    pavedStreets: "Transit Tunnels",
    sacredGrove: "Preserve",
    sewerSystem: "Life Support",
    smithy: "Machine Shop",
    stable: "Garage",
    wallStone: "Wall, Armored",
    wallWooden: "Wall, Field"
  },
  activities: {
    hireAdventurers: "Hire Specialists",
    prognostication: "Forecasting",
    supernaturalSolution: "Psionic Solution"
  },
  events: {
    goblinBacklash: "Feral Backlash",
    monsterActivity: "Creature Activity",
    monsterHunt: "Creature Hunt",
    undeadUprising: "Servitor Uprising"
  },
  teams: { mage: "Psion", priest: "Chaplain" },
  organizations: {},
  rooms: { scriptorium: "Data Archive" },
  buildings: {},
  managers: {},
  cultureTypes: {
    Generic: "Cosmopolitan",
    Hunting: "Frontier",
    Highland: "Highland",
    River: "River",
    Lake: "Lake",
    Naval: "Orbital",
    Nomadic: "Nomadic"
  },
  virtues: { chaste: "disciplined", temperate: "measured", zealous: "driven" },
  factionCategories: {
    commercial: "Commercial",
    adventuring: "Expeditionary",
    underworld: "Syndicate",
    religious: "Creed",
    political: "Political",
    martial: "Naval"
  },
  factionArchetypes: {
    merchant_consortium: "Grand Trade Consortium",
    adventurer_guild: "Surveyors' Conclave",
    arcane_college: "Science & Psionic Directorate",
    ranger_wardens: "Frontier Patrol Order",
    holy_order: "Crusade Armada",
    heretical_cult: "Void Cult",
    shadow_syndicate: "Shadow Syndicate",
    noble_league: "Senatorial Bloc",
    mercenary_company: "Free Fleet Company",
    dread_host: "Corsair Armada"
  },
  factionAssets: {
    trade_depot: "Orbital Depot",
    counting_house: "Credit Clearinghouse",
    grand_exchange: "Sector Exchange",
    chapter_lodge: "Survey Outpost",
    seeker_archives: "Xenolore Archive",
    grand_conclave: "Grand Directorate",
    safe_house: "Clandestine Safehouse",
    smuggler_tunnel: "Smuggler Conduit",
    shadow_court: "Black Market Hub",
    wayside_shrine: "Sanctuary Beacon",
    monastic_scriptorium: "Data Scriptorium",
    ritual_sanctum: "Void Sanctum",
    informant_ring: "Listening Post",
    printing_cell: "Broadcast Cell",
    shadow_directorate: "Intelligence Directorate",
    muster_camp: "Muster Yard",
    armory_forge: "Shipwright Foundry",
    war_citadel: "Fleet Bastion",
    alchemical_lab: "Biotech & Exotic Lab",
    subterranean_delve: "Deep Core Rig"
  },
  heroArchetypes: {
    warden: "Vanguard",
    ranger: "Pathfinder",
    scholar: "Xenologist",
    priest: "Chaplain",
    shadow: "Operative",
    factor: "Quartermaster",
    envoy: "Ambassador",
    alchemist: "Chief Engineer",
    warlock: "Psion",
    freeblade: "Freelancer"
  }
};
