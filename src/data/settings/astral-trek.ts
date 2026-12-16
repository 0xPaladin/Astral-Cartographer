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
    }
  },
  goods: {},
  commodityFor: {},
  economy: "mixed",
  systemPopulation: { peopleAtOne: 20_000_000, exponent: 2, corePoints: 10 },
  development: { min: 44, max: 100, baseline: 72, spread: 12, feral: { min: 3, max: 30 } }
};
