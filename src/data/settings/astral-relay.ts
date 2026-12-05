import type { SettingPack } from "./types";

/** A relay network of citadel politics, species councils and biotic adepts. */
export const ASTRAL_RELAY_PACK: SettingPack = {
  id: "astralRelay",
  label: "Astral Relay",
  sciFi: true,
  cultureSet: "astralRelay",
  nameBases: ["RLYCO", "RLYSP", "RLYFR"],
  vocabulary: {
    capitals: { magic: "Biotics" },
    skills: { magic: "Biotics" },
    charters: {
      conquest: "Conquest Charter",
      expansion: "Colony Charter",
      exploration: "Survey Charter",
      grant: "Citadel Grant",
      open: "Open Charter"
    },
    governments: {
      despotism: "Directorate",
      feudalism: "Warden Clans",
      oligarchy: "Species Assembly",
      republic: "Citadel Assembly",
      thaumocracy: "Biotic Directorate",
      yeomanry: "Colony Compact"
    },
    heartlands: {
      forest: "Garden",
      swamp: "Marsh",
      hill: "Ridge",
      plain: "Breadbasket",
      lake: "Lake",
      river: "River",
      mountain: "Crag",
      ruins: "Relic"
    },
    roles: {
      ruler: "Councilor",
      counselor: "Consul",
      general: "Warden",
      emissary: "Envoy",
      magister: "Biotic Adept",
      treasurer: "Quartermaster",
      viceroy: "Governor",
      warden: "Sentinel"
    },
    structures: {
      alchemyLaboratory: "Biotics Lab",
      arcanistsTower: "Citadel Spire",
      granary: "Supply Silo",
      herbalist: "Med Bay",
      lumberyard: "Requisition Yard",
      magicShop: "Biotic Supply",
      magicalStreetlamps: "Relay Lighting",
      mill: "Fabricator",
      occultShop: "Relic Exchange",
      pavedStreets: "Transit Lanes",
      sacredGrove: "Preserve Deck",
      sewerSystem: "Conduit Network",
      smithy: "Fabrication Bay",
      stable: "Vehicle Bay",
      wallStone: "Citadel Wall",
      wallWooden: "Barrier"
    },
    activities: { supernaturalSolution: "Biotic Solution" },
    events: { undeadUprising: "Synthetic Uprising" },
    teams: { mage: "Biotic" },
    rooms: { scriptorium: "Archive Room" },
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
      adaptable: "adaptive",
      curious: "inquisitive",
      decisive: "decisive",
      ingenious: "inventive",
      resourceful: "improvising"
    }
  },
  goods: {
    "Exotic Circuitry & AI Cores": "Exotic Circuitry & Combat VI Cores",
    "Longevity Treatment": "Gene-Mod Treatment",
    "Matter Compiler Matrix": "Universal Fabricator Matrix",
    "Native Artwork": "Colony Artwork"
  },
  commodityFor: {
    "exotic circuitry & combat vi cores": "lumber",
    "gene-mod treatment": "luxuries",
    "universal fabricator matrix": "lumber"
  },
  dossier: {
    worldTypes: {
      advanced: "high-tech world",
      agricultural: "garden world",
      capital: "citadel world",
      frontier: "colony",
      industrial: "forge world",
      mining: "mining world",
      settled: "settled world",
      subject: "protectorate",
      trade: "relay hub",
      wilderness: "uncharted world"
    },
    hookLabels: {
      anomaly: "Relay anomaly",
      fallback: "Quiet",
      independent: "Independent",
      junction: "Relay junction",
      province: "New colony",
      shipyard: "Shipyard"
    },
    pressures: {
      anomaly: "a relay phenomenon under study",
      border: "a contested relay lane",
      independent: "independence off the relay network",
      junction: "traffic every council wants to tax",
      province: "a colony newer than its charter",
      shipyard: "a fleet yard without a citadel"
    },
    hooks: {
      anomaly: [
        "{anomaly} has opened beside {system}, and the relay lanes will not hold.",
        "Ships at {system} report {anomaly}; the Council has sealed the approach.",
        "{anomaly} is close enough to {system} that every courier reroutes."
      ],
      independent: [
        "{system} answers to no council, and the {neighborEmpire} is a relay hop away.",
        "Independent {system} sits off the network, and the {neighborEmpire} wants a berth.",
        "No council flag flies at {system}; the {neighborEmpire} next door would like to change that."
      ],
      junction: [
        "{lanes} relay lanes meet at {system}, and every one of them carries a toll.",
        "{system} is a junction; the Council taxes what it cannot guard.",
        "Every courier in the {sector} passes through {system}, and every one is logged."
      ]
    }
  },
  systemPopulation: { peopleAtOne: 500_000, exponent: 2, corePoints: 8 },
  development: { min: 44, max: 96, baseline: 72, spread: 12, feral: { min: 3, max: 30 } }
};
