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
  roles: { magister: "Psionic Advisor" },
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
  virtues: { chaste: "disciplined", temperate: "measured", zealous: "driven" }
};
