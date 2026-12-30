export const POLITICAL_MODELS = ["standard", "sector"] as const;
export type PoliticalModel = (typeof POLITICAL_MODELS)[number];

export interface PoliticalModelConfig {
  politicalModel: PoliticalModel;
  sectorCurrents: boolean;
}

export const DEFAULT_POLITICAL_MODEL: PoliticalModel = "standard";
export const DEFAULT_SECTOR_CURRENTS = true;

/** Resolve the active generation model from pipeline context, else the map's saved options. */
export function resolvePoliticalConfig(overrides?: Partial<PoliticalModelConfig>): PoliticalModelConfig {
  const map = typeof options === "undefined" ? undefined : options?.map;
  return {
    politicalModel: overrides?.politicalModel ?? map?.politicalModel ?? DEFAULT_POLITICAL_MODEL,
    sectorCurrents: overrides?.sectorCurrents ?? map?.sectorCurrents ?? DEFAULT_SECTOR_CURRENTS
  };
}

export const getPoliticalModel = (): PoliticalModel => resolvePoliticalConfig().politicalModel;
export const useSectorCurrents = (): boolean => resolvePoliticalConfig().sectorCurrents;
