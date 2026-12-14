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
      barracks: "Sentinel Barracks",
      castle: "Citadel Bastion",
      cathedral: "Citadel Sanctum",
      granary: "Supply Silo",
      herbalist: "Med Bay",
      hospital: "Medical Bay",
      keep: "Citadel Keep",
      lumberyard: "Requisition Yard",
      magicShop: "Biotic Supply",
      magicalStreetlamps: "Relay Lighting",
      mill: "Fabricator",
      occultShop: "Relic Exchange",
      palace: "Citadel Core",
      pavedStreets: "Transit Lanes",
      sacredGrove: "Preserve Deck",
      sewerSystem: "Conduit Network",
      smithy: "Fabrication Bay",
      stable: "Vehicle Bay",
      temple: "Sanctum",
      townHall: "Citadel Administration",
      wallStone: "Citadel Wall",
      wallWooden: "Barrier",
      watchtower: "Relay Tower"
    },
    activities: { supernaturalSolution: "Biotic Solution" },
    events: { undeadUprising: "Synthetic Uprising" },
    teams: { mage: "Biotic", priest: "Adept" },
    organizations: { cabal: "Biotic Conclave", mercenary_company: "Private Security Corps" },
    rooms: { scriptorium: "Archive Room", alchemy_lab: "Biotics Lab" },
    buildings: {
      alchemist: "Biotics Lab",
      casters_tower: "Citadel Spire",
      magic_shop: "Biotic Supply",
      magical_academy: "Biotic Academy",
      smithy: "Fabrication Bay",
      stable: "Vehicle Bay",
      sailing_ship: "Freighter",
      warship: "Frigate"
    },
    vehicleKinds: { ship: "Starship", ships: "Starships" },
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
    },
    factionArchetypes: {
      arcane_college: "Biotic Conclave",
      ranger_wardens: "Citadel Spectre Corps"
    },
    heroArchetypes: {
      warlock: "Biotic Adept",
      ranger: "Spectre"
    }
  },
  goods: {
    "Exotic Circuitry & AI Cores": "Exotic Circuitry & Combat VI Cores",
    "Immortality Tech": "Gene-Mod Treatment",
    "Matter Compiler Matrix": "Universal Fabricator Matrix",
    "Native Artwork": "Colony Artwork"
  },
  commodityFor: {
    "exotic circuitry & combat vi cores": "lumber",
    "gene-mod treatment": "luxuries",
    "universal fabricator matrix": "lumber"
  },
  economy: "mixed",
  systemPopulation: { peopleAtOne: 500_000, exponent: 2, corePoints: 8 },
  development: { min: 44, max: 96, baseline: 72, spread: 12, feral: { min: 3, max: 30 } }
};
