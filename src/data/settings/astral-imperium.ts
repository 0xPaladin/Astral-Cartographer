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
      granary: "Grain Vault",
      herbalist: "Apothecary",
      lumberyard: "Timber Yard",
      magicShop: "Psionic Salon",
      magicalStreetlamps: "Gas Lamps",
      mill: "Fabricator",
      occultShop: "Curio House",
      pavedStreets: "Grand Concourse",
      sacredGrove: "Preserve",
      sewerSystem: "Underworks",
      smithy: "Forge",
      stable: "Stable",
      wallStone: "Rampart",
      wallWooden: "Palisade"
    },
    events: { undeadUprising: "Servitor Mutiny" },
    teams: { mage: "Psion" },
    rooms: { scriptorium: "Charter Vault" },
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
    }
  },
  goods: {
    "Drugs, Recreational": "Recreational Pharmacopoeia",
    "Exotic Circuitry & AI Cores": "Crystal Circuitry & AI Cores",
    "Longevity Treatment": "Regenerative Treatment",
    "Matter Compiler Matrix": "Fabricator Matrix",
    "Native Artwork": "Provincial Artwork"
  },
  commodityFor: {
    "crystal circuitry & ai cores": "lumber",
    "fabricator matrix": "lumber",
    "regenerative treatment": "luxuries"
  },
  dossier: {
    worldTypes: {
      advanced: "high-tech world",
      agricultural: "agri-world",
      capital: "subsector capital",
      frontier: "frontier world",
      industrial: "industrial world",
      mining: "mining world",
      settled: "settled world",
      subject: "client world",
      trade: "trade station",
      wilderness: "vacant world"
    },
    hookLabels: {
      border: "Subsector border",
      deadEnd: "Dead end",
      fallback: "Quiet",
      independent: "Independent",
      junction: "Junction",
      province: "New claim"
    },
    pressures: {
      border: "a disputed subsector",
      deadEnd: "isolation at the end of a jump lane",
      deposits: "wealth under a noble's claim",
      independent: "independence under an imperial eye",
      junction: "traffic every house wants to tax",
      lowTech: "a widening technology gap",
      province: "a claim newer than its chart",
      shipyard: "a fleet yard without a fortress"
    },
    hooks: {
      border: [
        "Two subsector lords claim {system}, and the Imperial court has not ruled.",
        "The boundary runs through {system}; every hull is logged and taxed twice.",
        "A garrison holds {system} for a house that cannot defend it alone."
      ],
      province: [
        "The {sector} was chartered only lately, and {system} is its thin edge.",
        "{system} was folded into the {sector} by warrant; the old loyalties remain.",
        "A new subsector needs a garrison, and {system} has not got one."
      ]
    }
  },
  systemPopulation: { peopleAtOne: 2_000_000, exponent: 2, corePoints: 8 },
  development: { min: 34, max: 96, baseline: 72, spread: 12, feral: { min: 3, max: 24 } }
};
