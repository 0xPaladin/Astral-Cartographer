import type { SettingPack } from "./types";

/** Space-opera federations and exploratory fleets; the sector-first default. */
export const ASTRAL_TREK_PACK: SettingPack = {
  id: "astralTrek",
  label: "Astral Trek",
  sciFi: true,
  cultureSet: "astralTrek",
  nameBases: ["TRKCO", "TRKTE", "TRKCN", "TRKSY"],
  vocabulary: {},
  goods: {},
  commodityFor: {},
  dossier: {},
  systemPopulation: { peopleAtOne: 1_000_000, exponent: 2, corePoints: 10 }
};
