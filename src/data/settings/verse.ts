import type { SettingPack } from "./types";

/**
 * The Verse: a baroque science-fantasy galaxy of transhuman Celestials, Lovecraftian Ancients,
 * panhuman thralls and the independent powers caught between them. Source: the local
 * `AstrumAurumPub/worldbuilding/Verse` corpus (Verse_Intro, factions, tech_and_magic).
 */
export const VERSE_PACK: SettingPack = {
  id: "verse",
  label: "Verse",
  sciFi: true,
  cultureSet: "verse",
  nameBases: [
    "VRARC",
    "VRACN",
    "VRELY",
    "VRSOL",
    "VRCEL",
    "VRHEG",
    "VRMIG",
    "VRHUI",
    "VRCRY",
    "VRECH",
    "VRGRY",
    "VRXOT",
    "VRFRN",
    "VRONE"
  ],
  vocabulary: {
    capitals: { magic: "Essence" },
    skills: { magic: "Esoteric", trade: "Commerce" },
    charters: {
      conquest: "Conquest Mandate",
      expansion: "Haven Mandate",
      exploration: "Survey Mandate",
      grant: "Accord Grant",
      open: "Open Charter"
    },
    governments: {
      despotism: "Autocratic Domain",
      feudalism: "Feudal Domain",
      oligarchy: "Oligarchic Council",
      republic: "Representative Assembly",
      thaumocracy: "Esoteric Directorate",
      yeomanry: "Frontier Commune"
    },
    heartlands: {
      forest: "Garden",
      swamp: "Mire",
      hill: "Ridge",
      plain: "Breadbasket",
      lake: "Lake",
      river: "River",
      mountain: "Crag",
      ruins: "Precursor Ruin"
    },
    roles: {
      ruler: "Sovereign",
      counselor: "Consul",
      general: "Archon",
      emissary: "Envoy",
      magister: "Esoteric",
      treasurer: "Chamberlain",
      viceroy: "Warden",
      warden: "Guardian"
    },
    structures: {
      alchemyLaboratory: "Esoteric Laboratory",
      arcanistsTower: "Esoteric Spire",
      bank: "Accord Bank",
      barracks: "Guard Barracks",
      castle: "Celestial Bastion",
      cathedral: "Grand Sanctum",
      embassy: "Accord Embassy",
      granary: "Hydroponic Silo",
      herbalist: "Xenobotanist",
      lumberyard: "Fabrication Yard",
      magicShop: "Esoteric Shop",
      magicalStreetlamps: "Sensor Grid",
      mill: "Fabricator",
      mint: "Essence Mint",
      nobleVilla: "Patrician Villa",
      occultShop: "Relic Exchange",
      palace: "Sovereign Palace",
      pavedStreets: "Transit Lanes",
      sacredGrove: "Preserve",
      sewerSystem: "Life Support",
      smithy: "Forge",
      stable: "Hangar",
      temple: "Sanctum",
      university: "Esoteric Academy",
      wallStone: "Shield Wall",
      wallWooden: "Field Barrier"
    },
    activities: { supernaturalSolution: "Esoteric Solution" },
    events: {
      goblinBacklash: "Xothian Flare",
      monsterActivity: "Ancient Activity",
      monsterHunt: "Relic Hunt",
      undeadUprising: "Thrall Uprising"
    },
    teams: { mage: "Esoteric", priest: "Mender" },
    organizations: { cabal: "Esoteric Conclave", entourage: "Celestial Court" },
    rooms: {
      alchemy_lab: "Esoteric Lab",
      scriptorium: "Archive Vault",
      throne_room: "Audience Chamber"
    },
    buildings: {
      alchemist: "Esoteric Laboratory",
      casters_tower: "Esoteric Spire",
      magic_shop: "Esoteric Shop",
      stable: "Hangar",
      warship: "Corsair"
    },
    cultureTypes: {
      Generic: "Cosmopolitan",
      Hunting: "Frontier",
      Highland: "Highland",
      River: "Riverine",
      Lake: "Lacustrine",
      Naval: "Orbital",
      Nomadic: "Nomadic"
    },
    virtues: {
      charitable: "generous",
      courteous: "gracious",
      honorable: "honorbound",
      loyal: "oathbound",
      protective: "watchful",
      zealous: "fervent"
    },
    factionArchetypes: {
      arcane_college: "Esoteric Conclave",
      heretical_cult: "Xothian Cult",
      noble_league: "Celestial Directorate",
      megacorp: "Alliance Conglomerate",
      trade_league: "Independents Guild",
      research_institute: "Xenology Institute",
      intelligence_agency: "Consular Intelligence",
      labor_combine: "Worker Syndicate",
      media_network: "Broadcast Communion",
      colonial_company: "Haven Charter Company",
      ai_collective: "Celestial Machina",
      xeno_order: "Seekers of the Ancients",
      ai_order: "Machine Reliquary"
    },
    heroArchetypes: {
      warlock: "Esoteric",
      priest: "Mender"
    }
  },
  goods: {
    "Exotic Circuitry & AI Cores": "Esoteric Circuitry & VI Cores",
    "Immortality Tech": "Immortality Treatment",
    "Matter Compiler Matrix": "Fabricator Matrix",
    "Native Artwork": "Baroque Artwork"
  },
  commodityFor: {
    "esoteric circuitry & vi cores": "lumber",
    "fabricator matrix": "lumber",
    "immortality treatment": "luxuries"
  },
  economy: "mixed",
  systemPopulation: { peopleAtOne: 100_000_000, exponent: 2, corePoints: 8 },
  development: { min: 54, max: 100, baseline: 86, spread: 10, feral: { min: 3, max: 34 } },
  organizations: {
    packages: {
      megacorp: { name: "Alliance Conglomerate" },
      trade_league: { name: "Independents Guild" },
      research_institute: { name: "Xenology Institute" },
      intelligence_agency: { name: "Consular Intelligence" },
      labor_combine: { name: "Worker Syndicate" },
      media_network: { name: "Broadcast Communion" },
      colonial_company: { name: "Haven Charter Company" },
      ai_collective: { name: "Celestial Machina" },
      xeno_order: { name: "Seekers of the Ancients" },
      ai_order: { name: "Machine Reliquary" }
    },
    defaults: {
      megacorp: { icon: "🜏" },
      ai_collective: { defaultScale: 1000 }
    },
    namePatterns: {
      megacorp: ["{name} Conglomerate", "Alliance {name}"],
      xeno_order: ["Seekers of {name}", "{name} Communion"]
    }
  }
};
