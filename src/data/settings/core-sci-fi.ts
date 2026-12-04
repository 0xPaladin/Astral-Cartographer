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
  governments: {},
  heartlands: {},
  roles: {},
  structures: {},
  activities: {},
  events: {},
  teams: {},
  organizations: {},
  rooms: {},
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
  virtues: {}
};
