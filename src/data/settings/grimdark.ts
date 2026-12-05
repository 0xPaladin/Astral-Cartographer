import type { SettingPack } from "./types";

/** Feudal hive worlds, gothic crusaders and machine cults. */
export const GRIMDARK_PACK: SettingPack = {
  id: "grimdark",
  label: "Grimdark",
  sciFi: true,
  cultureSet: "grimdark",
  nameBases: ["GRMCO", "GRMGO", "GRMIR", "GRMCH"],
  vocabulary: {
    skills: { magic: "Warp" },
    capitals: { magic: "Warp" }
  },
  goods: {},
  commodityFor: {},
  dossier: {},
  systemPopulation: { peopleAtOne: 3_000_000, exponent: 2, corePoints: 6 },
  development: { min: 24, max: 90, baseline: 48, spread: 14, feral: { min: 3, max: 20 } }
};
