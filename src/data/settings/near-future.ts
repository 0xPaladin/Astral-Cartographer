import { NEAR_FUTURE_ERAS } from "@/data/development";
import type { SettingPack } from "./types";

/** Near-future Earth-style colonies: cislunar habitats, Mars charters, and outer-system fusion hubs. */
export const NEAR_FUTURE_PACK: SettingPack = {
  id: "nearFuture",
  label: "Near-Future Colonies",
  sciFi: true,
  cultureSet: "world",
  nameBases: [],
  vocabulary: {
    capitals: { magic: "Compute" },
    skills: { magic: "Cybernetics", trade: "Logistics" },
    charters: {
      conquest: "Security Mandate",
      expansion: "Settlement Charter",
      exploration: "Survey Contract",
      grant: "Corporate Lease",
      open: "Open Registry"
    },
    governments: {
      despotism: "Executive Directorate",
      feudalism: "Corporate fief",
      oligarchy: "Syndicate Board",
      republic: "Federal Union",
      thaumocracy: "Technate",
      yeomanry: "Belter Collective"
    },
    roles: {
      ruler: "Administrator",
      counselor: "Secretary",
      general: "Fleet Commander",
      emissary: "Attaché",
      magister: "Chief Scientist",
      treasurer: "Controller",
      viceroy: "Colonial Director",
      warden: "Station Marshal"
    },
    structures: {
      alchemyLaboratory: "Cleanroom Lab",
      arcanistsTower: "Comms Array",
      bank: "Credit Union",
      barracks: "Security Barracks",
      castle: "Fortified Complex",
      embassy: "Diplomatic Office",
      granary: "Hydroponics Bay",
      herbalist: "Biomed Clinic",
      hospital: "Clinic",
      lumberyard: "Fabrication Bay",
      magicShop: "Augment Exchange",
      magicalStreetlamps: "Grid Lighting",
      mill: "Refinery",
      mint: "Treasury Office",
      occultShop: "Surplus Tech",
      palace: "Administration Complex",
      pavedStreets: "Transit Spine",
      sacredGrove: "Biosphere Dome",
      sewerSystem: "ECLSS Recycler",
      smithy: "Machine Shop",
      stable: "Shuttle Apron",
      townHall: "Civic Center",
      university: "Technical Institute",
      wallStone: "Pressure Bulkhead",
      wallWooden: "Perimeter Fence",
      watchtower: "Sensor Mast",
      waterfront: "Launch Terminal"
    },
    teams: {
      mage: "Netrunner",
      priest: "Counselor",
      driver: "Pilot"
    },
    organizations: {
      cabal: "R&D Directorate",
      caravan_crew: "Rover Convoy",
      ship_crew: "Orbital Flight Crew"
    },
    rooms: {
      alchemy_lab: "Cleanroom Lab",
      scriptorium: "Server Rack"
    },
    buildings: {
      alchemist: "Cleanroom Lab",
      casters_tower: "Comms Array",
      inn: "Hab Quarters",
      tavern: "Commissary",
      river_barge: "Orbital Tug",
      sailing_ship: "Bulk Freighter",
      warship: "Patrol Cutter",
      wagon: "Pressurized Rover",
      caravan: "Surface Convoy",
      coach: "Orbital Shuttle"
    },
    vehicleKinds: { ship: "Spacecraft", ships: "Spacecraft", caravan: "Rover Convoy", caravans: "Rover Convoys" },
    factionArchetypes: {
      merchant_consortium: "Corporate Conglomerate",
      arcane_college: "Research Directorate",
      holy_order: "Security Command",
      shadow_syndicate: "Criminal Syndicate",
      noble_league: "Political Directorate",
      mercenary_company: "Private Military Company",
      megacorp: "Megacorporation",
      trade_league: "Trade Bloc",
      research_institute: "Research Institute",
      intelligence_agency: "Intelligence Agency",
      labor_combine: "Labor Union",
      media_network: "Media Network",
      colonial_company: "Colonial Corporation",
      ai_collective: "AI Collective",
      xeno_order: "Xeno Rights Movement",
      ai_order: "Machine Cult"
    },
    cultureTypes: {
      Generic: "Terrestrial",
      Hunting: "Prospecting",
      Highland: "Crater-Born",
      River: "Canal-Irrigated",
      Lake: "Basin",
      Naval: "Orbital",
      Nomadic: "Belt-Roamer"
    }
  },
  goods: {},
  commodityFor: {},
  economy: "market",
  systemPopulation: { peopleAtOne: 20_000_000, exponent: 2, corePoints: 8 },
  development: {
    min: 38,
    max: 78,
    baseline: 56,
    spread: 10,
    feral: { min: 15, max: 35 },
    eras: [...NEAR_FUTURE_ERAS]
  },
  organizations: {
    packages: {
      megacorp: { name: "Megacorporation" },
      trade_league: { name: "Trade Bloc" },
      research_institute: { name: "Research Institute" },
      intelligence_agency: { name: "Intelligence Agency" },
      labor_combine: { name: "Labor Union" },
      media_network: { name: "Media Network" },
      colonial_company: { name: "Colonial Corporation" },
      ai_collective: { name: "AI Collective" },
      xeno_order: { name: "Xeno Rights Movement" },
      ai_order: { name: "Machine Cult" }
    },
    defaults: {
      megacorp: { defaultScale: 1000 }
    },
    namePatterns: {
      megacorp: ["{name} Incorporated", "{name} Group"],
      intelligence_agency: ["{name} Intelligence Agency"],
      colonial_company: ["{name} Colonial Corporation"]
    }
  }
};
