import type { SettingPack } from "./types";

/** A decaying interstellar imperium of noble houses, marchwardens and chartered worlds. */
export const ASTRAL_IMPERIUM_PACK: SettingPack = {
  id: "astralImperium",
  label: "Astral Imperium",
  sciFi: true,
  cultureSet: "astralImperium",
  nameBases: ["IMPCO", "IMPMR", "IMPNB"],
  vocabulary: {
    capitals: { influence: "Patronage" },
    charters: {
      conquest: "Conquest Warrant",
      expansion: "Settlement Warrant",
      exploration: "Survey Warrant",
      grant: "Grant of Domain",
      open: "Open Warrant"
    },
    governments: {
      despotism: "Autocracy",
      feudalism: "Feudal Imperium",
      oligarchy: "Patrician Council",
      republic: "Estates Assembly",
      thaumocracy: "Noble Technocracy",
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
      ruins: "Relic"
    },
    roles: {
      ruler: "Sovereign",
      counselor: "Chancellor",
      general: "High Marshal",
      emissary: "Envoy",
      magister: "Court Psion",
      treasurer: "Chamberlain",
      viceroy: "Viceroy",
      warden: "Warden"
    },
    structures: {
      alchemyLaboratory: "Psionic Laboratory",
      arcanistsTower: "Court Spire",
      barracks: "Household Barracks",
      castle: "Imperial Fortress",
      cathedral: "High Basilica",
      embassy: "Imperial Mission",
      granary: "Grain Vault",
      herbalist: "Apothecary",
      houses: "Habitation Blocks",
      lumberyard: "Timber Yard",
      magicShop: "Psionic Salon",
      magicalStreetlamps: "Gas Lamps",
      mansion: "Noble Residence",
      mill: "Fabricator",
      mint: "Imperial Mint",
      nobleVilla: "Noble Estate",
      occultShop: "Curio House",
      palace: "Imperial Palace",
      pavedStreets: "Grand Concourse",
      sacredGrove: "Preserve",
      sewerSystem: "Underworks",
      smithy: "Forge",
      stable: "Stable",
      tavernDive: "Dockside Taproom",
      townHall: "Prefecture Hall",
      university: "Imperial Institute",
      wallStone: "Rampart",
      wallWooden: "Palisade"
    },
    events: { undeadUprising: "Servitor Mutiny" },
    teams: { mage: "Psion", priest: "Prelate" },
    organizations: {
      artisans_guild: "Chartered Guild",
      entourage: "House Retinue",
      mercenary_company: "Free Lance Company"
    },
    rooms: { scriptorium: "Charter Vault", throne_room: "High Dais" },
    buildings: {
      casters_tower: "Court Spire",
      guildhall: "Charter Hall",
      magical_academy: "Psionic Schola",
      noble_villa: "House Estate",
      palace: "Imperial Palace"
    },
    managers: {
      abbot: "Confessor-Prelate",
      steward: "Lord Seneschal"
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
      courteous: "courtly",
      diligent: "dutiful",
      honorable: "honorbound",
      steadfast: "unbending",
      zealous: "devout"
    },
    factionCategories: {
      political: "Great House",
      adventuring: "Warrant Order",
      martial: "Armada"
    },
    factionArchetypes: {
      merchant_consortium: "Guild Cartel",
      noble_league: "Great House League",
      holy_order: "Imperial Knightly Order",
      arcane_college: "Psionic Schola",
      megacorp: "Chartist Mega-Combine",
      trade_league: "Chartered Trade Cartel",
      research_institute: "Psionic Schola",
      intelligence_agency: "Inquisition Cadre",
      labor_combine: "Workers' Guild",
      media_network: "Imperial Propaganda Ministry",
      colonial_company: "Colonial Charter Company",
      ai_collective: "Machine Intelligence",
      xeno_order: "Xenos Covenant",
      ai_order: "Cogitator Cult"
    },
    heroArchetypes: {
      warden: "Knight-Warden",
      warlock: "Court Psion",
      envoy: "Herald-Envoy"
    }
  },
  goods: {
    "Drugs, Recreational": "Recreational Pharmacopoeia",
    "Exotic Circuitry & AI Cores": "Crystal Circuitry & AI Cores",
    "Immortality Tech": "Regenerative Treatment",
    "Matter Compiler Matrix": "Fabricator Matrix",
    "Native Artwork": "Provincial Artwork"
  },
  commodityFor: {
    "crystal circuitry & ai cores": "lumber",
    "fabricator matrix": "lumber",
    "regenerative treatment": "luxuries"
  },
  economy: "command",
  systemPopulation: { peopleAtOne: 40_000_000, exponent: 2, corePoints: 8 },
  development: { min: 34, max: 96, baseline: 72, spread: 12, feral: { min: 3, max: 24 } },
  organizations: {
    packages: {
      megacorp: { name: "Chartist Combine" },
      trade_league: { name: "Chartered Trade Cartel" },
      research_institute: { name: "Psionic Schola" },
      intelligence_agency: { name: "Inquisition Cadre" },
      labor_combine: { name: "Workers' Guild" },
      media_network: { name: "Propaganda Ministry" },
      colonial_company: { name: "Colonial Charter Company" },
      ai_collective: { name: "Machine Intelligence" },
      xeno_order: { name: "Xenos Covenant" },
      ai_order: { name: "Cogitator Cult" }
    },
    archetypes: {
      rogue_trader: {
        id: "rogue_trader",
        name: "Rogue Trader Dynasty",
        category: "commercial",
        defaultAllegiance: "chartered",
        defaultExpansionScope: "global",
        defaultScale: 1000,
        defaultAlignment: "neutral",
        icon: "🚀",
        description: "Warrant-bearing trader-noble with a private starship, household retinue and charter.",
        startingPackageId: "trade_league",
        namePatterns: ["House {name}", "{name} Dynasty"]
      }
    },
    defaults: {
      megacorp: { icon: "🏛️" }
    },
    namePatterns: {
      megacorp: ["House {name} Combine", "{name} Charter"],
      rogue_trader: ["House {name}", "{name} Dynasty"]
    }
  },
  markers: {
    types: {
      "conduit-anchor": {
        multiplier: 1.8,
        icon: "🗝️",
        reading: "JumpGate Key",
        names: ["House {state} Gate Lock", "Imperial {burg} Conduit", "{state} Sovereign Key"]
      },
      portals: {
        multiplier: 1.5,
        reading: "Imperial JumpGate",
        names: ["Royal {burg} JumpGate", "{state} Star-Loom Arch"]
      },
      fairs: {
        multiplier: 1.5,
        icon: "👑",
        reading: "Charter Conclave",
        names: ["{state} Noble Conclave", "{burg} Trade Synod"]
      },
      statues: {
        multiplier: 1.5,
        reading: "Dynasty Monument",
        names: ["Founder Pillar of {state}", "{culture} House Cenotaph"]
      },
      "customs-houses": {
        multiplier: 1.3,
        reading: "Charter Customs",
        names: ["{state} Marches Customs", "{culture} Charter House"]
      },
      bridges: {
        multiplier: 1.4,
        reading: "Patent Toll-Span",
        names: ["Crown Tariff Lock {burg}", "{state} Gate Customs"]
      },
      "sleeper-ark": { multiplier: 0.4, reading: "Diaspora Ark" },
      encounters: { multiplier: 0.5 },
      "disturbed-burials": { multiplier: 0 }
    },
    families: {
      lanes: {
        leads: [
          "A JumpGate lock anchors the royal courier current.",
          "Chartered beacon barges hold the imperial lane open."
        ],
        codas: [
          "Great Houses collect a tithe on every passing manifesto.",
          "House frigates revoke transit from unsealed merchants."
        ]
      },
      stations: {
        leads: [
          "Noble factors and merchant-barons throng the high concourse.",
          "Armored customs halls overlook the main docking ring."
        ],
        codas: [
          "Dynastic marriages and trade patents are brokered behind closed bulkheads.",
          "Imperial decrees post here weeks before frontier worlds hear them."
        ]
      },
      relics: {
        leads: [
          "First-Empire masonry drifts intact inside the exclusion zone.",
          "An older throne's vault-beacon still answers ancestral codes."
        ],
        codas: [
          "Three rival Houses hold overlapping imperial patents to excavate.",
          "Armed retainers guard every airlock on rotation."
        ]
      }
    }
  }
};
