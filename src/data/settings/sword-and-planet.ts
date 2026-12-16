import { SWORD_AND_PLANET_ERAS } from "@/data/development";
import type { SettingPack } from "./types";

/** Sword & Planet planetary romance: dying-sea canal kingdoms, air-corsairs, and radium-era houses. */
export const SWORD_AND_PLANET_PACK: SettingPack = {
  id: "swordAndPlanet",
  label: "Sword & Planet",
  sciFi: true,
  cultureSet: "antique",
  nameBases: [],
  vocabulary: {
    capitals: { magic: "Aether" },
    skills: { magic: "Psychic Art" },
    charters: {
      conquest: "Sword Writ",
      expansion: "Banner Claim",
      exploration: "Sky-Chart",
      grant: "Princely Grant",
      open: "Free Pact"
    },
    governments: {
      despotism: "Warlord Seat",
      feudalism: "Dynastic House",
      oligarchy: "Guild Conclave",
      republic: "Free City League",
      thaumocracy: "Radium Priesthood",
      yeomanry: "Nomad Horde"
    },
    roles: {
      ruler: "Jeddak",
      counselor: "Grand Savant",
      general: "High Warlord",
      emissary: "Banner Herald",
      magister: "Radium Savant",
      treasurer: "Arch-Factor",
      viceroy: "Tetrarch",
      warden: "Sky-Marshal"
    },
    structures: {
      alchemyLaboratory: "Radium Crucible",
      arcanistsTower: "Observation Spire",
      bank: "Canal Bank",
      barracks: "Guard Barracks",
      bridge: "Canal Bridge",
      castle: "Canal Citadel",
      granary: "Canal Granary",
      guildhall: "Canal Guildhall",
      herbalist: "Elixir House",
      lumberyard: "Timber & Alloy Yard",
      magicShop: "Relic Bazaar",
      magicalStreetlamps: "Phosphor Lanterns",
      mill: "Atmosphere Pump",
      mint: "Coin Mint",
      nobleVilla: "Canal Villa",
      occultShop: "Ancient Curios",
      palace: "Canal Palace",
      pavedStreets: "Grand Causeway",
      sacredGrove: "Sunken Garden",
      sewerSystem: "Canal Conduit",
      smithy: "Red-Steel Forge",
      stable: "Skiff Docks",
      temple: "Canal Sanctum",
      wallStone: "Citadel Rampart",
      wallWooden: "Obsidian Palisade",
      watchtower: "Signal Tower",
      waterfront: "Canal Docks"
    },
    teams: {
      mage: "Radium Savant",
      priest: "Hierophant",
      sailors: "Sky-Corsairs"
    },
    organizations: {
      caravan_crew: "Dune Caravan",
      ship_crew: "Air-Corsair Crew"
    },
    rooms: {
      alchemy_lab: "Radium Crucible",
      forge: "Red-Steel Forge"
    },
    buildings: {
      alchemist: "Radium Crucible",
      casters_tower: "Observation Spire",
      smithy: "Red-Steel Forge",
      stable: "Skiff Docks",
      sailing_ship: "Air-Skiff",
      warship: "Dreadnought Flyer",
      coach: "Baronial Barge"
    },
    vehicleKinds: { ship: "Air-Vessel", ships: "Air-Vessels", caravan: "Dune Caravan", caravans: "Dune Caravans" },
    factionArchetypes: {
      merchant_consortium: "Merchant-Prince House",
      noble_league: "Dynastic League",
      holy_order: "Sun Knightly Order",
      shadow_syndicate: "Slave Ring",
      mercenary_company: "Sky-Corsair Company",
      megacorp: "Merchant-Prince House",
      trade_league: "Canal Trade Guild",
      research_institute: "Savant Academy",
      intelligence_agency: "Sky-Marshal Bureau",
      labor_combine: "Canal Workers' Guild",
      media_network: "Herald Network",
      colonial_company: "Canal Colony Company",
      ai_collective: "Ancient Automaton",
      xeno_order: "Sun Order",
      ai_order: "Radium Machine Cult"
    },
    cultureTypes: {
      Generic: "Highborn",
      Hunting: "Dune-Stalker",
      Highland: "Plateau Clan",
      River: "Canal-Born",
      Lake: "Dead-Sea",
      Naval: "Sky-Corsair",
      Nomadic: "Steppe Raider"
    }
  },
  goods: {},
  commodityFor: {},
  economy: "market",
  systemPopulation: { peopleAtOne: 8_000_000, exponent: 2, corePoints: 5 },
  development: {
    min: 14,
    max: 38,
    baseline: 24,
    spread: 8,
    feral: { min: 3, max: 12 },
    eras: [...SWORD_AND_PLANET_ERAS]
  },
  organizations: {
    packages: {
      megacorp: { name: "Merchant-Prince House" },
      trade_league: { name: "Canal Trade Guild" },
      research_institute: { name: "Savant Academy" },
      intelligence_agency: { name: "Sky-Marshal Bureau" },
      labor_combine: { name: "Canal Workers' Guild" },
      media_network: { name: "Herald Network" },
      colonial_company: { name: "Canal Colony Company" },
      ai_collective: { name: "Ancient Automaton" },
      xeno_order: { name: "Sun Order" },
      ai_order: { name: "Radium Machine Cult" }
    },
    defaults: {
      megacorp: { icon: "👑" },
      trade_league: { defaultScale: 100 }
    },
    namePatterns: {
      megacorp: ["House {name}", "Princes of {name}"],
      xeno_order: ["Sun Order of {name}"]
    }
  }
};
