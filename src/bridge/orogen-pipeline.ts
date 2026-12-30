import Alea from "alea";
import { AddedLabels } from "@/model/annotations/added-labels";
import { Legends } from "@/model/annotations/legends";
import { Measurers } from "@/model/annotations/measurers-generator";
import { Goods } from "@/model/economy/goods-generator";
import { Markets } from "@/model/economy/markets-generator";
import { Production } from "@/model/economy/production-generator";
import { Routes } from "@/model/economy/routes-generator";
import { Taxes } from "@/model/economy/taxes";
import { GraphOverride } from "@/model/graph/graph-override";
import { Grid } from "@/model/graph/grid-generator";
import { Pack } from "@/model/graph/pack-generator";
import { systemPopulationScale } from "@/model/physical/astral-naming";
import type { Moon, Planet } from "@/model/physical/astral-system/planet";
import { Biomes } from "@/model/physical/biomes-generator";
import { Coordinates } from "@/model/physical/coordinates";
import { Features } from "@/model/physical/features-generator";
import { Chronicle } from "@/model/physical/history-generator";
import { Ice } from "@/model/physical/ice-generator";
import { Rivers } from "@/model/physical/river-generator";
import { Pipeline, type PipelineStep } from "@/model/pipeline";
import { Burgs } from "@/model/political/burgs-generator";
import { Factions } from "@/model/political/factions-generator";
import { Military } from "@/model/political/military-generator";
import { type PoliticalModel, resolvePoliticalConfig } from "@/model/political/political-model";
import { scaleBurgsToPeople } from "@/model/political/population-summary";
import { Provinces } from "@/model/political/provinces-generator";
import { States } from "@/model/political/states-generator";
import { Zones } from "@/model/political/zones-generator";
import { Cultures } from "@/model/society/cultures-generator";
import { Development } from "@/model/society/development-generator";
import { Population } from "@/model/society/population-generator";
import { Religions } from "@/model/society/religions-generator";
import { Journeys } from "@/model/story/journeys/journeys-generator";
import { Markers } from "@/model/story/markers-generator";
import { Schemes } from "@/model/story/schemes-generator";
import {
  applySystemPolityContext,
  preparePlanetaryGenerationConfig,
  seedPlanetaryCultures
} from "@/model/system/planetary-polity";
import {
  seedRegionCapitals,
  seedRegionCultureCenters,
  seedSurfaceEconomy,
  seedWildlandDeposits,
  summarizeSurfaceIntoRegions
} from "@/model/system/region-bridge";
import { usesSystemEconomy } from "@/model/system/system-economy";
import type { BodySociety, SystemSociety } from "@/model/system/system-society";
import { applySectorPolicy, measureBodyProfile, seedCultureDevelopment } from "@/model/system/system-stats";
import type { GridGraph } from "@/types/grid-graph";
import type { SystemOriginContext } from "@/types/planetary";
import { applyOrogenBiomesAndIce } from "./biome-bridge";
import { applyOrogenDeposits, applyOrogenFarming } from "./resource-bridge";
import { snapOrogenRivers } from "./river-bridge";
import type { PlanetWorldData } from "./world-data";
import { isSkinWorld } from "./world-data";
import { configureGlobeGraphOptions, hydrateGridPhysicalFromOrogen } from "./world-hydrator";

export interface OrogenGenerationContext {
  world: PlanetWorldData;
  graph?: GridGraph;
  width?: number;
  height?: number;
  points?: number;
  civSeed?: string;
  originContext?: SystemOriginContext;
  systemSociety?: SystemSociety;
  bodySociety?: BodySociety;
  bodyAstro?: Planet | Moon;
  bodyName?: string;
  politicalModel?: PoliticalModel;
  sectorCurrents?: boolean;
}

/** Auto worlds are top-down: the surface neither seeds nor writes back the region economy. */
const isSystemEconomy = (society: SystemSociety | undefined): boolean =>
  Boolean(society && usesSystemEconomy(society.regime));

/** A skin body classifies through FMG's archetype biomes (13..27), not through a Köppen climate. */
function skinBiomes(): void {
  Biomes.generate();
  Ice.generate();
}

const civilizationSteps = [
  {
    id: "goods",
    run: ({ world, civSeed }) => Goods.generate({ randomSeed: Number(world.numericSeed) || civSeed?.length || 1 })
  },
  { id: "orogenDeposits", run: ({ world }) => applyOrogenDeposits(world) },
  {
    id: "seedWildlandDeposits",
    run: ({ bodySociety, systemSociety }) => {
      if (!bodySociety?.regionMap || isSystemEconomy(systemSociety)) return;
      seedWildlandDeposits(globalThis.pack, bodySociety.regionMap);
    }
  },
  { id: "rankCells", run: () => Population.rankCells() },
  { id: "orogenFarming", run: ({ world }) => applyOrogenFarming(world) },
  {
    id: "seedSectorCultures",
    run: ({ originContext, systemSociety, bodySociety, bodyAstro }) => {
      if (bodySociety && typeof options !== "undefined") {
        const astro = (bodyAstro ?? { HI: bodySociety.effectiveHI }) as Planet | Moon;
        preparePlanetaryGenerationConfig(options, astro, originContext, { bodySociety, systemSociety });
      }
      if (originContext || bodySociety) {
        seedPlanetaryCultures(globalThis.pack, originContext, { bodySociety, systemSociety });
      }
      if (bodySociety?.policy) seedCultureDevelopment(bodySociety.profile);
    }
  },
  {
    id: "seedRegionCultures",
    run: ({ bodySociety }) => {
      if (!bodySociety?.regionMap) return;
      seedRegionCultureCenters(globalThis.pack, bodySociety.regionMap, bodySociety.cultures);
    }
  },
  { id: "cultures", run: context => Cultures.generate(resolvePoliticalConfig(context)) },
  { id: "culturesExpand", run: context => Cultures.expand(resolvePoliticalConfig(context)) },
  { id: "burgs", run: () => Burgs.generate() },
  { id: "realmHubs", run: () => Burgs.assignRealmHubs() },
  { id: "states", run: context => States.generate(resolvePoliticalConfig(context)) },
  {
    id: "seedRegionCapitals",
    run: ({ bodySociety }) => {
      if (!bodySociety?.regionMap) return;
      seedRegionCapitals(globalThis.pack, bodySociety.regionMap, bodySociety.polities);
    }
  },
  { id: "routes", run: () => Routes.generate() },
  { id: "development", run: () => Development.generate() },
  { id: "religions", run: () => Religions.generate() },
  { id: "burgsSpecify", run: () => Burgs.specify() },
  {
    id: "bodyPopulation",
    run: ({ bodySociety, systemSociety }) => {
      if (!bodySociety?.population || !systemSociety) return;
      const settingId = systemSociety.settingId;
      if (!systemPopulationScale(settingId)) return;
      scaleBurgsToPeople(
        globalThis.pack.burgs.filter(burg => burg?.i && !burg.removed),
        bodySociety.population,
        settingId
      );
    }
  },
  { id: "stateStatistics", run: () => States.collectStatistics() },
  { id: "stateForms", run: () => States.defineStateForms() },
  { id: "provinces", run: () => Provinces.generate() },
  {
    id: "applySectorPolity",
    run: ({ originContext, systemSociety, bodySociety, bodyAstro, bodyName, world }) => {
      if (!originContext && !bodySociety) return;
      const astro = { ...(bodyAstro ?? { HI: 1 }), ...(bodyName ? { name: bodyName } : { name: world.spec.seed }) };
      applySystemPolityContext(globalThis.pack, astro as Planet | Moon, originContext, {
        bodySociety,
        systemSociety
      });
    }
  },
  {
    id: "seedSocietyPolicy",
    run: ({ bodySociety }) => {
      if (!bodySociety?.policy) return;
      applySectorPolicy(globalThis.pack, bodySociety.policy, bodySociety.profile);
    }
  },
  { id: "provincePoles", run: () => Provinces.getPoles() },
  { id: "riversSpecify", run: () => Rivers.specify() },
  { id: "featureNames", run: () => Features.defineNames() },
  { id: "markets", run: () => Markets.generate() },
  {
    id: "seedRegionEconomy",
    run: ({ bodySociety, systemSociety }) => {
      if (!bodySociety?.regionMap || isSystemEconomy(systemSociety)) return;
      seedSurfaceEconomy(globalThis.pack, bodySociety.regionMap, systemSociety?.offworld);
    }
  },
  { id: "production", run: () => Production.produce() },
  { id: "taxes", run: () => Taxes.collect() },
  {
    id: "measureSocietyStats",
    run: ({ bodySociety, systemSociety }) => {
      if (!bodySociety || isSystemEconomy(systemSociety)) return;
      measureBodyProfile(globalThis.pack, bodySociety);
    }
  },
  {
    id: "summarizeRegionSurface",
    run: ({ bodySociety, systemSociety }) => {
      if (!bodySociety?.regionMap || isSystemEconomy(systemSociety)) return;
      summarizeSurfaceIntoRegions(globalThis.pack, bodySociety, systemSociety?.settingId);
    }
  },
  { id: "military", run: () => Military.generate() },
  { id: "markers", run: () => Markers.generate() },
  { id: "factions", run: () => Factions.generate() },
  { id: "zones", run: () => Zones.generate() },
  { id: "addedLabels", run: () => AddedLabels.initiate() },
  { id: "journeys", run: () => Journeys.generate() },
  { id: "history", run: () => Chronicle.generate() },
  { id: "schemes", run: () => Schemes.generate() },
  { id: "legends", run: () => Legends.initiate() }
] as const satisfies PipelineStep<string, OrogenGenerationContext>[];

const fullSteps = [
  {
    id: "configureGlobe",
    run: ({ world, width, height, points, civSeed }) => {
      Math.random = Alea(civSeed ?? world.spec.seed);
      configureGlobeGraphOptions(world, { width, height, points });
    }
  },
  { id: "grid", run: ({ graph }) => Grid.prepare(graph) },
  { id: "orogenPhysical", run: ({ world }) => hydrateGridPhysicalFromOrogen(world) },
  { id: "markupGrid", run: () => Features.markupGrid() },
  { id: "depressionLakes", run: () => Grid.addDeepDepressionLakes() },
  { id: "nearSeaLakes", run: () => Grid.openNearSeaLakes() },
  { id: "mapSize", run: () => Coordinates.generate() },
  { id: "clearPack", run: () => Pack.clear() },
  { id: "clearGraphOverride", run: () => GraphOverride.clear() },
  { id: "regraph", run: () => Pack.generate() },
  { id: "markupPack", run: () => Features.markupPack() },
  { id: "defaultRuler", run: () => Measurers.createDefaultRuler() },
  { id: "orogenRivers", run: ({ world }) => snapOrogenRivers(world) },
  {
    id: "orogenBiomesAndIce",
    run: ({ world }) => (isSkinWorld(world) ? skinBiomes() : applyOrogenBiomesAndIce(world))
  },
  { id: "featureGroups", run: () => Features.defineGroups() },
  ...civilizationSteps
] as const satisfies PipelineStep<string, OrogenGenerationContext>[];

export type OrogenPipelineStepId = (typeof fullSteps)[number]["id"];
export type CivilizationRegenStepId = (typeof civilizationSteps)[number]["id"];

export const OrogenGenerationPipeline = new Pipeline<OrogenPipelineStepId, OrogenGenerationContext>(
  "Orogen Generation Pipeline",
  fullSteps
);

export const CivilizationRegenPipeline = new Pipeline<CivilizationRegenStepId, OrogenGenerationContext>(
  "Orogen Civilization Regeneration Pipeline",
  [
    {
      id: "goods",
      run: ctx => {
        Math.random = Alea(ctx.civSeed ?? ctx.world.spec.seed);
        return civilizationSteps[0].run(ctx);
      }
    },
    ...civilizationSteps.slice(1)
  ]
);
