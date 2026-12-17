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
  },
  markers: {
    types: {
      "listening-array": {
        multiplier: 1.9,
        icon: "🛰️",
        reading: "DSN Relay Array",
        names: ["{state} Deep-Space Dish", "Telemetry Array {burg}", "Orbital SIGINT Node"]
      },
      "quarantine-buoy": {
        multiplier: 1.8,
        reading: "Bio-Containment Buoy",
        names: ["Level-4 Exclusion Buoy", "{state} Bio-Safety Cordon"]
      },
      "sleeper-ark": {
        multiplier: 1.6,
        icon: "🚀",
        reading: "Generation Ship",
        names: ["CSV {culture} Ark", "Long-Haul Seeder {burg}", "Slow-Boat Habitat"]
      },
      mines: {
        multiplier: 1.5,
        reading: "Regolith Extractor",
        names: ["{good} Extraction Rig", "{state} Volatiles Refinery"]
      },
      "customs-houses": {
        multiplier: 1.5,
        reading: "Lagrange Transfer Port",
        names: ["{burg} L-Point Depot", "{state} Orbital Dock"]
      },
      lighthouses: {
        multiplier: 1.4,
        reading: "Laser-Nav Beacon",
        names: ["Optical Nav Buoy {burg}", "{state} Pulsar Calibrator"]
      },
      libraries: {
        multiplier: 1.4,
        reading: "Seed Vault / Archive",
        names: ["{state} Genome Vault", "{culture} Cold Archive"]
      },
      "warp-storm": { multiplier: 0 },
      "dyson-fragment": { multiplier: 0 },
      portals: { multiplier: 0 },
      statues: { multiplier: 0.2, reading: "Unexplained Core Sample" },
      "sacred-forests": { multiplier: 0.3, reading: "Protected Biome Dome" },
      "hill-monsters": { multiplier: 0 }
    },
    families: {
      lanes: {
        leads: [
          "High-gain laser relays maintain continuous delta-v tracking.",
          "Standardized transponder buoys line the Hohmann transfer window."
        ],
        codas: [
          "Signal lag runs twelve minutes back to central control.",
          "Treaty inspectors audit transmission logs quarterly."
        ]
      },
      stations: {
        leads: [
          "A spin-gravity ring transfers volatiles and crew between orbits.",
          "Solar sails and radiator fins flank the pressurized docking hub."
        ],
        codas: [
          "Air-tax and reaction mass quotas govern every berth.",
          "Corporate contractors outnumber national astronauts three to one."
        ]
      },
      derelicts: {
        leads: [
          "An early-era generation hull drifts off-course on cold thrusters.",
          "Radiators hang shattered along an abandoned corporate freighter."
        ],
        codas: [
          "Space-law insurers contest salvage rights in lunar court.",
          "Decompression logs still sit intact inside the flight recorder."
        ]
      },
      resources: {
        leads: [
          "Autonomous drills harvest water ice and industrial volatiles.",
          "Refinery barges flare hydrogen plumes against the dark."
        ],
        codas: [
          "Syndicate futures price every kilo before launch.",
          "One strike or pump failure stalls three orbital shipyards."
        ]
      }
    }
  }
};
