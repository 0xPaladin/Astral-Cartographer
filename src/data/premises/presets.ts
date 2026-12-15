import type { PremisePreset } from "./types";

/** Setting-agnostic combinations; the setting only decides which peoples fill them */
export const PREMISE_PRESETS: readonly PremisePreset[] = [
  {
    id: "neutral-zone",
    label: "Neutral Zone",
    blurb:
      "Every people seats one empire, no wars, and an unclaimed corridor between the largest power and its neighbours.",
    rules: {
      oneCulturePerEmpire: true,
      oneEmpirePerCulture: true,
      atWar: { share: 0 },
      neutralZone: {
        between: "largest-borders",
        width: 2,
        systems: "independent",
        development: "border",
        name: "Neutral Zone"
      }
    }
  },
  {
    id: "besieged",
    label: "Besieged Sector",
    blurb: "One large block, two thirds of the empires at war, the largest pair first.",
    // no oneCulturePerEmpire: the besieger has to cross peoples to reach its share
    rules: {
      oneEmpirePerCulture: true,
      dominantPower: { share: 0.35 },
      atWar: { share: 0.67 }
    }
  }
];
