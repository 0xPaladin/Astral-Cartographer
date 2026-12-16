import type { SettingPack } from "./types";

/** The app's own catalog and naming: nothing is relabelled. */
export const FANTASY_PACK: SettingPack = {
  id: "fantasy",
  label: "Fantasy",
  sciFi: false,
  nameBases: [],
  vocabulary: {},
  goods: {},
  commodityFor: {},
  economy: "market",
  organizations: {
    archetypes: {
      megacorp: { hidden: true },
      trade_league: { hidden: true },
      research_institute: { hidden: true },
      intelligence_agency: { hidden: true },
      labor_combine: { hidden: true },
      media_network: { hidden: true },
      colonial_company: { hidden: true },
      ai_collective: { hidden: true },
      xeno_order: { hidden: true },
      ai_order: { hidden: true }
    }
  }
};
