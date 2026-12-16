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
      arcane_college: "Psionic Schola"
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
  development: { min: 34, max: 96, baseline: 72, spread: 12, feral: { min: 3, max: 24 } }
};
