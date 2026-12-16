import type { SettingPack } from "./types";

/** Space-opera federations and exploratory fleets; the sector-first default. */
export const ASTRAL_TREK_PACK: SettingPack = {
  id: "astralTrek",
  label: "Astral Trek",
  sciFi: true,
  cultureSet: "astralTrek",
  nameBases: ["TRKCO", "TRKTE", "TRKSY", "TRKLG", "TRKSK", "TRKHN", "TRKDR", "TRKMR", "TRKDM", "TRKCL"],
  vocabulary: {
    structures: {
      barracks: "Crew Barracks",
      hospital: "Medical Center",
      inn: "Crew Quarters",
      jail: "Security Brig",
      townHall: "Administration Hub",
      watchtower: "Sensor Mast",
      waterfront: "Starbase Concourse"
    },
    buildings: {
      hospital: "Sickbay",
      tavern: "Mess Lounge",
      warship: "Escort Cruiser"
    },
    rooms: {
      bar: "Mess Lounge",
      infirmary: "Sickbay"
    },
    factionArchetypes: {
      megacorp: "Commercial Combine",
      trade_league: "Trade Authority",
      research_institute: "Science Directorate",
      intelligence_agency: "Security Directorate",
      labor_combine: "Labor Cooperative",
      media_network: "Public Broadcast Network",
      colonial_company: "Colonial Development Authority",
      ai_collective: "Synthetic Citizens' Assembly",
      xeno_order: "Order of Seekers",
      ai_order: "Machine Custodians"
    }
  },
  goods: {},
  commodityFor: {},
  economy: "mixed",
  systemPopulation: { peopleAtOne: 20_000_000, exponent: 2, corePoints: 10 },
  development: { min: 44, max: 100, baseline: 72, spread: 12, feral: { min: 3, max: 30 } },
  organizations: {
    packages: {
      megacorp: { name: "Commercial Combine" },
      trade_league: { name: "Trade Authority Office" },
      research_institute: { name: "Science Institute" },
      intelligence_agency: { name: "Security Directorate Office" },
      labor_combine: { name: "Labor Cooperative Hall" },
      media_network: { name: "Broadcast Network" },
      colonial_company: { name: "Colonial Development Office" },
      ai_collective: { name: "Synthetic Assembly" },
      xeno_order: { name: "Seekers' Chapter" },
      ai_order: { name: "Custodian Shrine" }
    },
    namePatterns: {
      megacorp: ["{name} Combine", "United {name}"],
      trade_league: ["{name} Trade Authority"],
      research_institute: ["{name} Science Directorate"],
      xeno_order: ["Order of {name}", "{name} Seekers"]
    }
  }
};
