import { editJournal, installEditJournal } from "@/bridge/edit-journal";
import type { GlobePickResult, SystemPick } from "@/bridge/globe-stage";
import {
  DEFAULT_PAINTER_OPTIONS,
  type OrogenPainterOptions,
  type OrogenPaletteId,
  type OrogenPhysicalLayer,
  type OrogenSeason
} from "@/bridge/orogen-layer-painter";
import { CivilizationRegenPipeline, OrogenGenerationPipeline } from "@/bridge/orogen-pipeline";
import { orogenService } from "@/bridge/orogen-service";
import {
  createDefaultOrogenSpec,
  type OrogenProgress,
  type OrogenQuality,
  type OrogenSpec,
  type OrogenTerrainDetail,
  type OrogenWorldData
} from "@/bridge/orogen-spec";
import { registerScriptPersistenceProvider } from "@/bridge/scripting/script-persistence";
import { defaultSkinSpec, type SkinArchetype, type SkinSpec } from "@/bridge/skin/skin-spec";
import {
  auditStoryBundleDependencies,
  compileStoryBundleForExport,
  type DependencyAuditIssue,
  registerStoryPersistenceProvider,
  type SectorDependencyContext,
  STORY_RECORD_PREFIX,
  withStoryOverride
} from "@/bridge/story-persistence";
import { applyAuthored, authoredKey, captureAuthored } from "@/bridge/system/authored-state";
import {
  parseSectorFile,
  type SectorChart,
  type SectorFile,
  type SectorSystem,
  type SectorWorldSnapshot
} from "@/bridge/system/sector-file";
import { type ChartToggles, DEFAULT_CHART_TOGGLES } from "@/bridge/system/system-chart-layout";
import type { SystemChartStage } from "@/bridge/system/system-chart-stage";
import type { SystemToggles } from "@/bridge/system/system-layer";
import {
  canvasToPngDataUrl,
  extractRegionTerrainRaster,
  gasGiantVariantFor,
  isGiantBody,
  paintGasGiantDisc,
  paintWorldCanvas,
  paintWorldDiscCanvas,
  projectEquirectToNaturalEarth1,
  projectEquirectToOrthographic,
  worldCenterLonDeg,
  worldPalette
} from "@/bridge/system/system-look";
import {
  type AddStructureInput,
  addModelBelt,
  addModelMoon,
  addModelPlanet,
  addModelStructure,
  adoptSystem,
  type BodyParamOverride,
  type BodyRegionPatch,
  isLandable,
  persistedSystemOverrides,
  removeModelBelt,
  removeModelBody,
  removeModelStructure,
  restoreProceduralBelts,
  type SystemModel,
  type SystemPortal,
  surfaceForBody,
  surfacePreviewKey,
  syncModelDockedVessels,
  syncModelSectorOrgs,
  updateModelBelt,
  updateModelBodyArchetype,
  updateModelBodyParams,
  updateModelBodyRegion,
  updateModelCharacters,
  updateModelOrbit,
  updateModelOrganizations,
  updateModelPortals,
  updateModelRegionPopulation,
  updateModelRegionPopulationShares,
  updateModelRoutes,
  updateModelSociety,
  updateModelStructure,
  updateModelSystemCultures,
  updateModelSystemPolities,
  updateModelSystemPopulationShares,
  updateModelSystemPopulations,
  updateModelSystemPopulationTotal
} from "@/bridge/system/system-model";
import { bodySpec } from "@/bridge/system/system-spec";
import { type CivOptions, engineVersions, type WorldRecipe, worldFingerprint } from "@/bridge/system/world-recipe";
import type { ViewportModeBridge, WorldViewportMode } from "@/bridge/viewport-mode-bridge";
import { isSkinWorld, type PlanetWorldData, type SkinWorldData, type Surface } from "@/bridge/world-data";
import { setActiveOrogenWorld } from "@/bridge/world-hydrator";
import {
  type AstralPersistenceEnvelope,
  type AstralSystemRecord,
  buildEnvelopeFromSkin,
  buildEnvelopeFromSpec,
  type EnvelopeExtras,
  registerAstralPersistenceProvider,
  withEnvelopeOverride
} from "@/bridge/world-persistence";
import { ASTRAL_DEFAULT_PRESET, ASTRAL_PRESETS } from "@/data/astral-layers";
import { CULTURE_SETS } from "@/data/culture-sets";
import { ASTRAL_ERAS, DEFAULT_ERAS, isSameEraList } from "@/data/development";
import { DEFAULT_DENSITY, getPointsNumber } from "@/data/graph-density";
import { STRUCTURES_BY_ID } from "@/data/kingmaker-structures";
import type { PremiseRules } from "@/data/premises";
import { getSettingEras, getSettingPack } from "@/data/settings";
import {
  advanceVesselTransit,
  createDefaultVessel,
  normalizeVessel,
  type SectorVessel,
  type VesselClass
} from "@/model/astral/sector-vessels";
import { DevelopmentEffects } from "@/model/economy/development-effects";
import { Goods } from "@/model/economy/goods-generator";
import { SystemEconomy } from "@/model/economy/system-economy";
import { Pack } from "@/model/graph/pack-generator";
import { registerMap } from "@/model/map-history";
import { Options } from "@/model/options/options-model";
import type { OptionsData } from "@/model/options/options-schema";
import { AUTO_BURG_LIMIT } from "@/model/options/options-schema";
import {
  isCoreOrCapital,
  modelHabitable,
  peopleOf,
  pointsForPeople,
  type SystemSocietyScaleMeta,
  setSystemSocietyResolver,
  starClassFor,
  systemHabitable
} from "@/model/physical/astral-naming";
import { spaceportTierFor } from "@/model/physical/astral-spaceports";
import type { Moon, Planet } from "@/model/physical/astral-system/planet";
import type { Belt } from "@/model/physical/astral-system/system";
import { Burgs, setBurgSeedRefreshHandler } from "@/model/political/burgs-generator";
import { Factions } from "@/model/political/factions-generator";
import { Kingdom } from "@/model/political/kingdom";
import { settlementHasWaterBorder } from "@/model/political/kingdom-settlements";
import { Styles } from "@/model/styles/styles";
import { resolveDevelopmentEffects, type SystemDevelopmentEffects } from "@/model/system/development-effects";
import {
  extractSystemOriginContext,
  preparePlanetaryGenerationConfig,
  systemOriginSummary
} from "@/model/system/planetary-polity";
import { summarizeSurfaceIntoRegions } from "@/model/system/region-bridge";
import { type CelestialBody, SolarSystem } from "@/model/system/solar-system";
import type { SystemCharacterRecord } from "@/model/system/system-characters";
import {
  type AddDevelopmentInput,
  addDevelopment,
  adoptLegacyInstallations,
  defaultSeededDevelopments,
  developmentDef,
  removeDevelopment,
  seedSystemDevelopments,
  updateDevelopment
} from "@/model/system/system-developments";
import { usesSystemEconomy } from "@/model/system/system-economy";
import { isTopDownPopulation } from "@/model/system/system-population";
import type { SystemRoute } from "@/model/system/system-routes";
import {
  type BeltSociety,
  type BodySociety,
  type CoreWorldsOption,
  defaultSystemCultureSetForRegime,
  isWildlandRegime,
  resolveSettingForRegime,
  resolveSystemRegime,
  type StructureSociety,
  type SystemCultureRecord,
  type SystemCultureRegime,
  type SystemSociety
} from "@/model/system/system-society";
import { societyTotals } from "@/model/system/system-society-readout";
import {
  aggregateSocietyProfile,
  measureBodyProfile,
  type StatView,
  setSystemStatResolver,
  statOwnership
} from "@/model/system/system-stats";
import type { BeltOverride, StructureAnchor, SystemStructure } from "@/model/system/system-structures";
import { reconcileSystemOffworldEconomy } from "@/model/system/wildland-economy";
import type { OrogenRegionRaster } from "@/model/system/world-regions";
import { setSectorVesselsProvider } from "@/renderers/astral/draw-vessels";
import { Hatches } from "@/renderers/hatches";
import { type LayerId, Layers, type LayersState } from "@/renderers/layers";
import { undraw } from "@/renderers/undraw";
import { setAstralView, setLivingWorld } from "@/renderers/view-mode";
import type { SystemDevelopment } from "@/types/development";
import type { Faction } from "@/types/factions";
import type { GridGraph } from "@/types/grid-graph";
import type { PackedGraph } from "@/types/packed-graph";
import type { SystemDowntimeState } from "@/types/pathfinder-downtime";
import type { PlanetaryArchetype, SystemOriginContext } from "@/types/planetary";
import type { ScriptWorkspaceBundle } from "@/types/scripting";
import type { StoryBundle } from "@/types/story";
import type { StylesData } from "@/types/styles";
import { applyGraphSize, fitMapToScreen } from "@/ui/map/canvas";
import { invokeActiveZooming, resetZoom } from "@/ui/map/zoom";
import { clearMainTip } from "@/ui/tooltips";
import { debounce } from "@/utils/common-utils";
import { downloadFile } from "@/utils/file-utils";
import { gunzipText, gzipText } from "@/utils/gzip";
import { notify } from "@/utils/notices";
import { formatBytes } from "@/utils/number-utils";
import { runSectorGeneratedScripts } from "./scripting/sector-events";
import { createShellScriptHost } from "./scripting/shell-host";
import { defaultStructureAnchor } from "./tabs/structure-editor-helpers";

const QUALITY_TIERS: readonly OrogenQuality[] = ["preview", "fast", "balanced", "high"];

export type ShellTabId = "create" | "layers" | "editors";
export type ViewScaleLevel = "sector" | "system" | "planet";
export type StoryShellMode = "off" | "cover" | "play" | "playtest";
export type SectorShapeId = "lowIsland" | "pangea" | "isthmus" | "oldWorld" | "fractious" | "verdant" | "galaxy";
export type SectorStylePresetId = "astral" | "astralSchematic";

export const SECTOR_SHAPES: Record<SectorShapeId, { label: string; template: string; biome?: string }> = {
  lowIsland: { label: "Core Cluster", template: "lowIsland" },
  pangea: { label: "Supercluster Sheet", template: "pangea" },
  isthmus: { label: "Stellar Filament", template: "isthmus" },
  oldWorld: { label: "Twin Arms", template: "oldWorld" },
  fractious: { label: "Shattered Drift", template: "fractious" },
  verdant: { label: "Its Full of Stars", template: "verdant", biome: "Temperate deciduous forest" },
  galaxy: { label: "Galaxy Silhouette", template: "galaxy", biome: "Temperate deciduous forest" }
};

/** Galaxy Silhouette's galaxy-sized defaults; every other sector shape fits the viewport at 2 ly/px. */
const GALAXY_SECTOR_DEFAULTS = { width: 1200, height: 1200, pixelDistance: 83 };
const OTHER_SECTOR_PIXEL_DISTANCE = 2;
const FALLBACK_SCREEN_SIZE = { width: 1280, height: 800 };

/** Screen-sized sector canvas for the non-galaxy shapes, clamped like the Size inputs. */
function screenSectorSize(): { width: number; height: number } {
  if (typeof window === "undefined") return { ...FALLBACK_SCREEN_SIZE };
  return {
    width: Math.max(240, Math.round(window.innerWidth || FALLBACK_SCREEN_SIZE.width)),
    height: Math.max(135, Math.round(window.innerHeight || FALLBACK_SCREEN_SIZE.height))
  };
}

export function sectorShapeDefaults(shape: SectorShapeId): {
  sectorMapWidth: number;
  sectorMapHeight: number;
  sectorPixelDistance: number;
} {
  if (shape === "galaxy") {
    return {
      sectorMapWidth: GALAXY_SECTOR_DEFAULTS.width,
      sectorMapHeight: GALAXY_SECTOR_DEFAULTS.height,
      sectorPixelDistance: GALAXY_SECTOR_DEFAULTS.pixelDistance
    };
  }
  const { width, height } = screenSectorSize();
  return { sectorMapWidth: width, sectorMapHeight: height, sectorPixelDistance: OTHER_SECTOR_PIXEL_DISTANCE };
}

type SectorGenerationModules = [
  typeof import("@/app/lifecycle"),
  typeof import("@/controllers"),
  typeof import("@/services/style-presets"),
  typeof import("@/ui/map/canvas"),
  typeof import("@/renderers/view-mode")
];
let sectorGenerationModules: Promise<SectorGenerationModules> | undefined;

function loadSectorGenerationModules(): Promise<SectorGenerationModules> {
  sectorGenerationModules ??= Promise.all([
    import("@/app/lifecycle"),
    import("@/controllers"),
    import("@/services/style-presets"),
    import("@/ui/map/canvas"),
    import("@/renderers/view-mode")
  ]);
  return sectorGenerationModules;
}

/** Start loading the modules sector generation needs while the boot prerequisites load in parallel. */
export function preloadSectorGenerationModules(): void {
  void loadSectorGenerationModules().catch(() => undefined);
}

/** The point or sibling the inspector is showing. */
export type InspectedPick = GlobePickResult | SystemPick;

/** One megastructure/station entry resolved with its host star system for sector-wide editing. */
export interface SectorStructureEntry {
  burgId: number;
  systemName: string;
  starClass: string;
  stateId: number;
  stateName: string;
  provinceName: string;
  model: SystemModel;
  structure: SystemStructure;
  society?: StructureSociety;
}

/** Unified entry for both stationary system structures and mobile sector vessels. */
export type SectorMegastructureEntry =
  | ({ entryKind: "structure" } & SectorStructureEntry)
  | {
      entryKind: "vessel";
      vessel: SectorVessel;
      burgId: number | null;
      systemName: string;
      starClass: string;
      stateId: number;
      stateName: string;
      provinceName: string;
      coords: { x: number; y: number } | null;
    };

export type AddVesselInput = Omit<Partial<SectorVessel>, "vesselClass"> & { vesselClass: VesselClass };

const nextUniqueVesselId = (existing: ReadonlySet<string>): string => {
  let index = 1;
  while (existing.has(`vessel-${index}`)) index += 1;
  return `vessel-${index}`;
};

const parseBurgIdFromSeed = (seed: string): number | null => {
  const match = /\/astral\/system\/(\d+)$/.exec(seed);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
};

/** A recipe or snapshot belongs to one system: body ids repeat across systems. */
const sectorKey = (systemKey: string, bodyId: string): string => `${systemKey}\u0000${bodyId}`;

/** The chart is saved as a plain `.map`: a world's Astral or Story trailer must not ride on it. */
const stripEnvelope = (map: string): string =>
  map
    .split(/\r?\n/)
    .filter(line => !line.startsWith("__ASTRAL_OROGEN_V1__:") && !line.startsWith(STORY_RECORD_PREFIX))
    .join("\r\n");

/** Parked 2D star sector map while visiting a system or standalone planet. */
interface ParkedSector {
  grid: GridGraph;
  pack: PackedGraph;
  options: OptionsData;
  styles: StylesData;
  layers?: LayersState;
  seed: string;
}

/** Parked system session per sector burg, preserving visited bodies across sector trips. */
interface ParkedSystemSession {
  model: SystemModel;
  activeBodyId: string;
  parked: Map<string, ParkedWorld>;
  originContext?: SystemOriginContext;
  pinned: string[];
}

/** The civ settings a parked body keeps while another body is open. */
type CivState = Pick<
  ShellState,
  | "civCultures"
  | "civStates"
  | "civReligions"
  | "civCultureSet"
  | "civSetting"
  | "civPremise"
  | "civDensity"
  | "civFreeBurgs"
  | "civProvincesRatio"
  | "civSizeVariety"
  | "civBurgs"
  | "realmSkyBurgs"
  | "realmUnderdarkBurgs"
  | "realmUnderwaterBurgs"
  | "realmTitanBurgs"
  | "realmHordeBurgs"
  | "wanderers"
  | "livingWorld"
>;

/** A world parked while another body is open: the ambient map data, its surface and its view. */
interface ParkedWorld {
  bodyId: string;
  world: PlanetWorldData;
  grid: GridGraph;
  pack: PackedGraph;
  options: OptionsData;
  styles: StylesData;
  painter: OrogenPainterOptions;
  spec: OrogenSpec;
  civ: CivState;
  center: [lonDeg: number, latDeg: number];
}

function systemOptionsFromRecord(record: AstralSystemRecord) {
  return {
    systemSeed: record.systemSeed,
    systemPoints: record.systemPoints,
    sectorProfile: record.sectorProfile,
    sectorPolicy: record.sectorPolicy,
    societySeed: record.societySeed,
    originEconomy: record.originEconomy,
    starClass: record.starClass,
    name: record.name,
    forceHabitable: record.forceHabitable,
    planetCount: record.planetCount,
    orbitScale: record.orbitScale,
    orbitOverrides: record.orbitOverrides,
    bodyArchetypes: record.bodyArchetypes,
    bodyOverrides: record.bodyOverrides,
    customBodies: record.customBodies,
    beltOverrides: record.beltOverrides,
    customBelts: record.customBelts,
    structures: record.structures,
    developments: record.developments,
    cultureRegime: record.cultureRegime,
    coreWorlds: record.coreWorlds,
    societyOverride: record.societyOverride,
    routesOverride: record.routesOverride,
    organizationsOverride: record.organizationsOverride,
    factionsOverride: record.factionsOverride,
    charactersOverride: record.charactersOverride,
    portals: record.portals,
    habitabilityBoost: record.habitabilityBoost,
    localCultures: record.localCultures
  };
}

/** The empire + sector line shown in the system header. */
function sectorBannerLine(context: SystemOriginContext | undefined, fallbackName = ""): string {
  const empire = context?.state?.fullName || context?.state?.name || "";
  const sector = context?.province?.fullName || context?.province?.name || "";
  return [empire, sector].filter(Boolean).join(", ") || fallbackName;
}

function pickCiv(state: ShellState): CivState {
  return {
    civCultures: state.civCultures,
    civStates: state.civStates,
    civReligions: state.civReligions,
    civCultureSet: state.civCultureSet,
    civSetting: state.civSetting,
    civPremise: structuredClone(state.civPremise),
    civDensity: state.civDensity,
    civFreeBurgs: state.civFreeBurgs,
    civProvincesRatio: state.civProvincesRatio,
    civSizeVariety: state.civSizeVariety,
    civBurgs: state.civBurgs,
    realmSkyBurgs: state.realmSkyBurgs,
    realmUnderdarkBurgs: state.realmUnderdarkBurgs,
    realmUnderwaterBurgs: state.realmUnderwaterBurgs,
    realmTitanBurgs: state.realmTitanBurgs,
    realmHordeBurgs: state.realmHordeBurgs,
    wanderers: state.wanderers,
    livingWorld: state.livingWorld
  };
}

/** A world's surface descriptor, for an envelope or a record. */
function surfaceOf(world: PlanetWorldData | SkinWorldData): Surface {
  return world.kind === "skin" ? { kind: "skin", spec: world.spec } : { kind: "orogen", spec: world.spec };
}

/** The same settings under the generation record's names. */
function civOptionsOf(civ: CivState): CivOptions {
  return {
    cultures: civ.civCultures,
    states: civ.civStates,
    religions: civ.civReligions,
    cultureSet: civ.civCultureSet,
    setting: civ.civSetting,
    premise: structuredClone(civ.civPremise),
    density: civ.civDensity,
    freeBurgs: civ.civFreeBurgs,
    provincesRatio: civ.civProvincesRatio,
    sizeVariety: civ.civSizeVariety,
    burgs: civ.civBurgs,
    realmSkyBurgs: civ.realmSkyBurgs,
    realmUnderdarkBurgs: civ.realmUnderdarkBurgs,
    realmUnderwaterBurgs: civ.realmUnderwaterBurgs,
    realmTitanBurgs: civ.realmTitanBurgs,
    realmHordeBurgs: civ.realmHordeBurgs,
    wanderers: civ.wanderers,
    livingWorld: civ.livingWorld
  };
}

/** The map settings that feed generation; presentation-only sections stay out of recipes. */
const RECIPE_MAP_SETTINGS = [
  "goods",
  "population",
  "military",
  "lore",
  "units",
  "burgs",
  "cultures",
  "eras",
  "transports",
  "astral",
  "climate",
  "coastline"
] as const;

function mapSettingsSnapshot(): Record<string, unknown> {
  const map = options.map as unknown as Record<string, unknown>;
  return Object.fromEntries(RECIPE_MAP_SETTINGS.map(key => [key, structuredClone(map[key])]));
}

function applyMapSettings(settings: Record<string, unknown>): void {
  const map = options.map as unknown as Record<string, unknown>;
  for (const key of RECIPE_MAP_SETTINGS) {
    if (key in settings) map[key] = structuredClone(settings[key]);
  }
}

/** A recipe's settings back on the shell state. */
function civStateFromOptions(civ: CivOptions): Partial<ShellState> {
  return {
    civCultures: civ.cultures,
    civStates: civ.states,
    civReligions: civ.religions,
    civCultureSet: civ.cultureSet,
    civSetting: civ.setting,
    civPremise: structuredClone(civ.premise),
    civDensity: civ.density,
    civFreeBurgs: civ.freeBurgs,
    civProvincesRatio: civ.provincesRatio,
    civSizeVariety: civ.sizeVariety,
    civBurgs: civ.burgs,
    realmSkyBurgs: civ.realmSkyBurgs,
    realmUnderdarkBurgs: civ.realmUnderdarkBurgs,
    realmUnderwaterBurgs: civ.realmUnderwaterBurgs,
    realmTitanBurgs: civ.realmTitanBurgs,
    realmHordeBurgs: civ.realmHordeBurgs,
    wanderers: civ.wanderers,
    livingWorld: civ.livingWorld
  };
}

export type WorldPresetId = "earthlike" | "continents" | "pangaea" | "archipelago" | "oceanWorld";

export const WORLD_PRESETS: Record<
  WorldPresetId,
  {
    label: string;
    plates: Partial<OrogenSpec["plates"]>;
  }
> = {
  earthlike: {
    label: "Earth-like",
    plates: { count: 80, continents: 4, continentSizeVariety: 0.35, landCoverage: 0.3 }
  },
  continents: {
    label: "Continents",
    plates: { count: 75, continents: 6, continentSizeVariety: 0.45, landCoverage: 0.35 }
  },
  pangaea: {
    label: "Pangaea",
    plates: { count: 60, continents: 1, continentSizeVariety: 0.2, landCoverage: 0.38 }
  },
  archipelago: {
    label: "Archipelago",
    plates: { count: 100, continents: 10, continentSizeVariety: 0.65, landCoverage: 0.22 }
  },
  oceanWorld: {
    label: "Ocean World",
    plates: { count: 85, continents: 5, continentSizeVariety: 0.5, landCoverage: 0.14 }
  }
};

export interface ShellState {
  activeTab: ShellTabId;
  drawerOpen: boolean;
  preset: WorldPresetId;
  spec: OrogenSpec;
  painter: OrogenPainterOptions;
  mode: WorldViewportMode;
  chartToggles: ChartToggles;
  cloudsEnabled: boolean;
  autoRotate: boolean;
  overlayOpacity: number;
  generating: boolean;
  progress: OrogenProgress | null;
  error: string | null;
  world: PlanetWorldData | null;
  inspectedPick: InspectedPick | null;
  /** the generated system around the active planet */
  system: SystemModel | null;
  /** the body whose world is open; null before a system exists */
  activeBodyId: string | null;
  viewLevel: ViewScaleLevel;
  /** the sector + dominant-polity line shown above the breadcrumb buttons */
  systemBanner: string;
  selectedBodyId: string | null;
  /** the hand-placed portal whose inspector row is open */
  selectedPortalId: string | null;
  /** placing a portal: the chart's next two world clicks create one */
  portalPlacing: boolean;
  survey: { done: number; total: number } | null;
  systemToggles: SystemToggles;
  /** the system clock: years since the system's epoch */
  systemTime: number;
  systemMotion: boolean;
  /** system generation options */
  systemForceHabitable: boolean;
  systemPlanetCount: number | null;
  systemOrbitScale: number;
  systemCultureRegime: SystemCultureRegime;
  systemCultureSet?: string;
  systemCoreWorlds: CoreWorldsOption;
  systemHabitabilityBoost: boolean | null;
  systemLocalCultures: boolean;
  /** sector generation & presentation state */
  sectorSeed: string;
  sectorShape: SectorShapeId;
  sectorMapWidth: number;
  sectorMapHeight: number;
  sectorPixelDistance: number;
  sectorStellarDensity: number;
  /** let sector culture/state expansion use rivers as hyperspace currents */
  sectorCurrents: boolean;
  sectorPreset: string;
  sectorStylePreset: SectorStylePresetId;
  hasSector: boolean;
  selectedSystemBurgId: number | null;
  activeSystemBurgId: number | null;
  /** planet creation type and skin parameters */
  planetType: PlanetaryArchetype;
  skinCratering: number;
  skinLiquids: number;
  /** the bodies pinned into the sector file; each is exported as a full snapshot */
  pinned: string[];
  /** the bodies whose world no longer matches its generated/saved fingerprint */
  dirty: string[];
  /** a modified, unpinned world about to be replaced: the UI asks keep or discard */
  leaveGuard: LeaveGuard | null;
  /** the last sector export, for the size report */
  sectorExport: SectorExport | null;
  civCultures: number;
  civStates: number;
  civReligions: number;
  civCultureSet: string;
  /** which setting pack names the rules and goods */
  civSetting: string;
  /** the generic sector premise rules; see docs/plans/sector-premises.md */
  civPremise: PremiseRules;
  civDensity: number;
  civFreeBurgs: number;
  civProvincesRatio: number;
  civSizeVariety: number;
  civBurgs: number;
  realmSkyBurgs: boolean;
  realmUnderdarkBurgs: boolean;
  realmUnderwaterBurgs: boolean;
  realmTitanBurgs: boolean;
  realmHordeBurgs: boolean;
  wanderers: number;
  livingWorld: boolean;
  storyBundle: StoryBundle | null;
  scriptWorkspace: ScriptWorkspaceBundle | null;
  storyMode: StoryShellMode;
}

export interface SectorGenerationRequest {
  seed: string;
  width: number;
  height: number;
  shape: SectorShapeId;
  pixelDistance: number;
  stellarDensity: number;
  currents: boolean;
  preset: string;
  stylePreset: SectorStylePresetId;
}

export interface PipelineRunContext {
  originContext?: SystemOriginContext;
  systemSociety?: SystemSociety;
  bodySociety?: BodySociety;
  bodyAstro?: Planet | Moon;
  bodyName?: string;
}

export interface ShellControllerDeps {
  generatePlanet?: (
    spec: OrogenSpec,
    opts: { onProgress?: (progress: OrogenProgress) => void }
  ) => Promise<OrogenWorldData>;
  generateSkin?: (spec: SkinSpec, opts: { onProgress?: (progress: OrogenProgress) => void }) => Promise<SkinWorldData>;
  runFullPipeline?: (world: PlanetWorldData, civSeed?: string, context?: PipelineRunContext) => Promise<void>;
  runCivPipeline?: (world: PlanetWorldData, civSeed: string, context?: PipelineRunContext) => Promise<void>;
  generateSectorMap?: (req: SectorGenerationRequest) => Promise<void>;
  /** a saved `.map` for the ambient world; injected in tests */
  serializeMap?: () => string;
  /** unpack one pinned world's `.map` chunk into the live map; injected in tests */
  loadSectorChunk?: (mapText: string) => Promise<void>;
}

/** What a sector export cost, for the size report. */
export interface SectorExport {
  systems: number;
  worlds: number;
  pinned: number;
  bytes: number;
  compressed: number;
}

/** A modified world that is about to be replaced by opening another one. */
export interface LeaveGuard {
  bodyId: string;
  name: string;
  targetBodyId: string;
  terraform: boolean;
}

const DEFAULT_FMG_OVERLAY_LAYERS: LayerId[] = ["states", "borders", "routes", "burgIcons", "labels", "markers"];

export class AstralShellController {
  private state: ShellState;
  private readonly listeners = new Set<(state: ShellState) => void>();
  private viewportBridge: ViewportModeBridge | null = null;
  private unsubscribeLayers: (() => void) | null = null;
  private readonly parked = new Map<string, ParkedWorld>();
  /** the burg whose system model was hydrated for the editor tabs without entering the view */
  private systemModelBurgId: number | null = null;
  private lastChartSync: { model: SystemModel | null; mode: WorldViewportMode; mappedKeys: string } | null = null;
  /** painted chart thumbnails keyed by bodyId; rebuilt when a world's data object is replaced */
  private readonly thumbnailCache = new Map<string, { world: PlanetWorldData; url: string }>();
  /** painted orthographic thumbnails from fast background terrain previews */
  private readonly bodyPreviews = new Map<string, { key: string; url: string }>();
  /** 512x256 equirectangular canvases & terrain rasters from background previews */
  private readonly bodyEquirectPreviews = new Map<
    string,
    { key: string; canvas: HTMLCanvasElement; centerLonDeg: number; terrain?: OrogenRegionRaster }
  >();
  private readonly naturalEarthCache = new Map<string, string>();
  private readonly worldEquirectCache = new WeakMap<
    PlanetWorldData,
    { canvas: HTMLCanvasElement; centerLonDeg: number; terrain: OrogenRegionRaster }
  >();
  /** painted turbulent-band orthographic thumbnails for gas and ice giants */
  private readonly giantThumbnailCache = new Map<string, string>();
  /** the civ seed each opened world was generated with (defaults to the surface seed) */
  private readonly civSeeds = new Map<string, string>();
  /** the fingerprint each world had when it was generated or last written */
  private readonly baselines = new Map<string, string>();
  /** the journal revision each world had at the same moment */
  private readonly baselineRevisions = new Map<string, number>();
  /** pinned `.map` chunks from a loaded sector, unpacked when their world is opened */
  private sectorChunks = new Map<string, SectorWorldSnapshot>();
  /** systems restored from a sector file, kept until the session opens them */
  private importedSystems = new Map<string, SectorSystem>();
  /** pins per system key, restored with the file and kept while the session visits other systems */
  private pinnedBySystem = new Map<string, string[]>();
  /** the authored (RPG sheet and note) text each world's baseline was taken with */
  private readonly authoredBaselines = new Map<string, string>();
  /** the authored text of the worlds in the file being written, applied once the download succeeds */
  private readonly pendingAuthoredBaselines = new Map<string, string>();
  /** the manifest's recipes, used to rebuild worlds that have no snapshot */
  private sectorRecipes = new Map<string, WorldRecipe>();
  /** pins restored from a sector, reapplied after a chunk load adopts its own header */
  private pinnedIntent: string[] = [];
  /** a chunk load must keep the current sector's parks, pins and seeds */
  private preserveSectorOnRestore = false;
  /** set while the keep/discard guard resumes the requested body */
  private skipLeaveGuard = false;
  /** parked 2D star sector map while exploring a system or standalone planet */
  private sectorPark: ParkedSector | null = null;
  /** per-burg parked system sessions so revisiting a sector star restores its planets */
  private readonly systemParks = new Map<number, ParkedSystemSession>();
  /** per-system regime overrides chosen in the Star Systems overview */
  private readonly sectorSystemRegimes = new Map<number, SystemCultureRegime>();
  /** cache key for the development-effects registry sync */
  private developmentEffectsKey = "";
  /** per-system culture set overrides chosen for an explicit regime */
  private readonly sectorSystemCultureSets = new Map<number, string>();
  /** mobile mega-capital vessels tracked across the active star sector */
  private sectorVessels: SectorVessel[] = [];
  /** sector polity/culture/religion context bound to worlds opened from a star system */
  private activeOriginContext: SystemOriginContext | undefined;
  private readonly deps: Required<Omit<ShellControllerDeps, "serializeMap">> & {
    serializeMap?: () => string;
  };

  private readonly scheduleOverlayRefresh = debounce(() => {
    void this.viewportBridge?.refreshFmgLayers();
  }, 120);

  /** layer writes are the cheapest signal that the open world's content changed */
  private readonly scheduleDirtyRefresh = debounce(() => this.refreshDirtyState(), 350);

  constructor(deps: ShellControllerDeps = {}) {
    installEditJournal();
    setSystemSocietyResolver(burgId => this.getSystemSocietyMeta(burgId));
    setSystemStatResolver(burgId => this.getSystemStatView(burgId));
    setBurgSeedRefreshHandler(burgId => this.refreshSectorSystemSeeds(burgId));
    setSectorVesselsProvider(() =>
      this.sectorVessels.map(vessel => ({ vessel, pos: this.resolveVesselSectorPosition(vessel) }))
    );
    this.deps = {
      generatePlanet: deps.generatePlanet ?? ((spec, opts) => orogenService.generate(spec, opts)),
      generateSkin:
        deps.generateSkin ??
        ((spec, opts) => {
          return orogenService.generateSkin(spec, opts);
        }),
      runFullPipeline:
        deps.runFullPipeline ??
        (async (world, civSeed, context) => {
          await OrogenGenerationPipeline.run({ world, civSeed, ...context });
        }),
      runCivPipeline:
        deps.runCivPipeline ??
        (async (world, civSeed, context) => {
          await CivilizationRegenPipeline.run({ world, civSeed, ...context });
        }),
      generateSectorMap:
        deps.generateSectorMap ??
        (async req => {
          if (typeof document === "undefined" || !document.getElementById("map")) return;
          const [
            { generate },
            { Controllers },
            { StylePresetsService },
            { fitMapToScreen },
            { isAstralView, setAstralView: setAstralFlag }
          ] = await loadSectorGenerationModules();
          if (isAstralView()) {
            if (typeof grid !== "undefined" && grid?.cells) await Controllers.AstralMode.exit();
            else {
              setAstralFlag(false);
              options.map.astral = false;
            }
          }
          StylePresetsService.preloadSystem("astral");
          StylePresetsService.preloadSystem(req.stylePreset);
          await generate({
            seed: req.seed,
            width: req.width,
            height: req.height,
            applyOverrides: () => this.applySectorOptionsToFmg(req)
          });
          await Controllers.AstralMode.enter();
          if (req.stylePreset !== "astral") {
            const loaded = await StylePresetsService.load(req.stylePreset);
            if (!loaded.error) {
              Controllers.StylePresetsEditor.applyPreset(loaded.styles);
              options.map.style.preset = req.stylePreset;
              Options.persist();
            }
          }
          const presetLayers = ASTRAL_PRESETS[req.preset]?.layers;
          if (presetLayers) Layers.set(presetLayers);
          else Layers.drawAll();
          fitMapToScreen();
        }),
      serializeMap: deps.serializeMap,
      loadSectorChunk:
        deps.loadSectorChunk ??
        (async mapText => {
          const { Load } = await import("@/services/io/load");
          await Load.loadSectorChunk(mapText);
        })
    };

    const defaultSpec = createDefaultOrogenSpec("Astral-1", {
      quality: "preview",
      terrainDetail: "preview",
      plates: WORLD_PRESETS.earthlike.plates
    });
    const initialSectorDefaults = sectorShapeDefaults("oldWorld");

    this.state = {
      activeTab: "create",
      drawerOpen: true,
      preset: "earthlike",
      spec: defaultSpec,
      painter: { ...DEFAULT_PAINTER_OPTIONS },
      mode: "map2d",
      cloudsEnabled: true,
      autoRotate: false,
      overlayOpacity: 0.78,
      generating: false,
      progress: null,
      error: null,
      world: null,
      inspectedPick: null,
      system: null,
      activeBodyId: null,
      viewLevel: "sector",
      systemBanner: "",
      selectedBodyId: null,
      selectedPortalId: null,
      portalPlacing: false,
      survey: null,
      systemToggles: {
        orbits: true,
        labels: true,
        habitableZone: true,
        snowLine: true,
        moons: true,
        factions: true,
        characters: true
      },
      chartToggles: { ...DEFAULT_CHART_TOGGLES },
      systemTime: 0,
      systemMotion: false,
      systemForceHabitable: true,
      systemPlanetCount: null,
      systemOrbitScale: 1,
      systemCultureRegime: "auto",
      systemCultureSet: undefined,
      systemCoreWorlds: "auto",
      systemHabitabilityBoost: null,
      systemLocalCultures: false,
      sectorSeed: "Sector-1",
      sectorShape: "oldWorld",
      sectorMapWidth: initialSectorDefaults.sectorMapWidth,
      sectorMapHeight: initialSectorDefaults.sectorMapHeight,
      sectorPixelDistance: initialSectorDefaults.sectorPixelDistance,
      sectorStellarDensity: 100,
      sectorCurrents: true,
      sectorPreset: ASTRAL_DEFAULT_PRESET,
      sectorStylePreset: "astral",
      hasSector: false,
      selectedSystemBurgId: null,
      activeSystemBurgId: null,
      planetType: "terran",
      skinCratering: 0.45,
      skinLiquids: 0.2,
      pinned: [],
      dirty: [],
      leaveGuard: null,
      sectorExport: null,
      civCultures: 12,
      civStates: 20,
      civReligions: 7,
      civCultureSet: "astralTrek",
      civSetting: "astralTrek",
      civPremise: {},
      civDensity: DEFAULT_DENSITY,
      civFreeBurgs: 0,
      civProvincesRatio: 20,
      civSizeVariety: 4,
      civBurgs: AUTO_BURG_LIMIT,
      realmSkyBurgs: false,
      realmUnderdarkBurgs: false,
      realmUnderwaterBurgs: false,
      realmTitanBurgs: false,
      realmHordeBurgs: false,
      wanderers: 2,
      livingWorld: false,
      storyBundle: null,
      scriptWorkspace: null,
      storyMode: "off"
    };
  }

  getState(): ShellState {
    return this.state;
  }

  subscribe(listener: (state: ShellState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  registerPersistence(): () => void {
    const unregAstral = registerAstralPersistenceProvider({
      getEnvelope: () => this.getPersistenceEnvelope(),
      applyLoadedEnvelope: async envelope => {
        if (envelope) {
          await this.restoreFromPersistence(envelope);
        } else {
          await this.clearOrogenWorld();
        }
      }
    });
    const unregStory = registerStoryPersistenceProvider({
      getStory: () => this.state.storyBundle,
      applyLoadedStory: bundle => {
        if (this.preserveSectorOnRestore && !bundle) return;
        this.setStoryBundle(bundle, bundle?.meta.playOnly ? "cover" : "off");
      }
    });
    const unregScripts = registerScriptPersistenceProvider({
      getWorkspace: () => this.state.scriptWorkspace,
      applyLoadedWorkspace: workspace => {
        if (this.preserveSectorOnRestore && !workspace) return;
        this.update({ scriptWorkspace: workspace });
      }
    });
    return () => {
      unregScripts();
      unregStory();
      unregAstral();
    };
  }

  getPersistenceEnvelope(): AstralPersistenceEnvelope | null {
    const world = this.state.world;
    if (!world) return null;
    const model = this.state.system;
    const activeBodyId = this.state.activeBodyId ?? model?.homeworldId;
    const system =
      model && activeBodyId
        ? this.buildSystemRecord(model, activeBodyId, {
            recipes: this.buildSystemWorlds(model, activeBodyId),
            pinned: this.state.pinned
          })
        : undefined;
    const extras: EnvelopeExtras = {
      painter: this.state.painter,
      mode: this.state.mode === "chart2d" ? "globe3d" : this.state.mode,
      cloudsEnabled: this.state.cloudsEnabled,
      overlayOpacity: this.state.overlayOpacity,
      civCultures: this.state.civCultures,
      civStates: this.state.civStates,
      civReligions: this.state.civReligions,
      civCultureSet: this.state.civCultureSet,
      civSetting: this.state.civSetting,
      civPremise: structuredClone(this.state.civPremise),
      civDensity: this.state.civDensity,
      civFreeBurgs: this.state.civFreeBurgs,
      civProvincesRatio: this.state.civProvincesRatio,
      civSizeVariety: this.state.civSizeVariety,
      civBurgs: this.state.civBurgs,
      realmSkyBurgs: this.state.realmSkyBurgs,
      realmUnderdarkBurgs: this.state.realmUnderdarkBurgs,
      realmUnderwaterBurgs: this.state.realmUnderwaterBurgs,
      realmTitanBurgs: this.state.realmTitanBurgs,
      realmHordeBurgs: this.state.realmHordeBurgs,
      wanderers: this.state.wanderers,
      livingWorld: this.state.livingWorld,
      ...(system ? { system } : {})
    };
    if (world.kind === "skin") return buildEnvelopeFromSkin(world.spec, extras);
    const resolvedSpec: OrogenSpec = {
      ...world.spec,
      antimeridianLon: world.antimeridianLon
    };
    return buildEnvelopeFromSpec(resolvedSpec, extras);
  }

  async restoreFromPersistence(envelope: AstralPersistenceEnvelope): Promise<PlanetWorldData | null> {
    if (!this.preserveSectorOnRestore) this.resetSystemState();
    editJournal.detach();
    const painter: OrogenPainterOptions = { ...DEFAULT_PAINTER_OPTIONS, ...envelope.painter };
    const cloudsEnabled = envelope.cloudsEnabled ?? this.state.cloudsEnabled;
    const overlayOpacity = envelope.overlayOpacity ?? this.state.overlayOpacity;

    this.update({
      ...(envelope.orogenSpec ? { spec: envelope.orogenSpec } : {}),
      painter,
      cloudsEnabled,
      overlayOpacity,
      ...(envelope.civCultures !== undefined ? { civCultures: envelope.civCultures } : {}),
      ...(envelope.civStates !== undefined ? { civStates: envelope.civStates } : {}),
      ...(envelope.civReligions !== undefined ? { civReligions: envelope.civReligions } : {}),
      ...(envelope.civCultureSet !== undefined ? { civCultureSet: envelope.civCultureSet } : {}),
      ...(envelope.civSetting !== undefined ? { civSetting: envelope.civSetting } : {}),
      ...(envelope.civPremise !== undefined ? { civPremise: structuredClone(envelope.civPremise) } : {}),
      ...(envelope.civDensity !== undefined ? { civDensity: envelope.civDensity } : {}),
      ...(envelope.civFreeBurgs !== undefined ? { civFreeBurgs: envelope.civFreeBurgs } : {}),
      ...(envelope.civProvincesRatio !== undefined ? { civProvincesRatio: envelope.civProvincesRatio } : {}),
      ...(envelope.civSizeVariety !== undefined ? { civSizeVariety: envelope.civSizeVariety } : {}),
      ...(envelope.civBurgs !== undefined ? { civBurgs: envelope.civBurgs } : {}),
      ...(envelope.realmSkyBurgs !== undefined ? { realmSkyBurgs: envelope.realmSkyBurgs } : {}),
      ...(envelope.realmUnderdarkBurgs !== undefined ? { realmUnderdarkBurgs: envelope.realmUnderdarkBurgs } : {}),
      ...(envelope.realmUnderwaterBurgs !== undefined ? { realmUnderwaterBurgs: envelope.realmUnderwaterBurgs } : {}),
      ...(envelope.realmTitanBurgs !== undefined ? { realmTitanBurgs: envelope.realmTitanBurgs } : {}),
      ...(envelope.realmHordeBurgs !== undefined ? { realmHordeBurgs: envelope.realmHordeBurgs } : {}),
      ...(envelope.wanderers !== undefined ? { wanderers: envelope.wanderers } : {}),
      ...(envelope.livingWorld !== undefined ? { livingWorld: envelope.livingWorld } : {}),
      generating: true,
      error: null,
      progress: { stage: "cache", pct: 15, label: "Restoring planet from cache..." }
    });

    if (envelope.livingWorld !== undefined) {
      setLivingWorld(envelope.livingWorld);
    }

    try {
      const world = envelope.skin
        ? await this.deps.generateSkin(envelope.skin, {
            onProgress: progress => this.update({ progress })
          })
        : await this.deps.generatePlanet(envelope.orogenSpec!, {
            onProgress: progress => this.update({ progress })
          });

      this.viewportBridge?.setWorld(world, painter);
      this.viewportBridge?.getGlobeStage().setClouds(cloudsEnabled);
      this.viewportBridge?.getGlobeStage().setOverlayOptions({ opacity: overlayOpacity, visible: true });
      await this.viewportBridge?.refreshFmgLayers();

      if (envelope.mode && envelope.mode !== this.state.mode) {
        await this.setMode(envelope.mode);
      }

      this.update({
        world,
        viewLevel: "planet",
        planetType: world.kind === "skin" ? world.spec.archetype : "terran",
        generating: false,
        progress: { stage: "done", pct: 100, label: "World restored" }
      });

      const record = envelope.system;
      let activeRecipe: WorldRecipe | undefined;
      if (record) {
        const current: Surface | null = envelope.orogenSpec
          ? { kind: "orogen", spec: envelope.orogenSpec }
          : envelope.skin
            ? { kind: "skin", spec: envelope.skin }
            : null;
        const homeSurface = record.homeworld?.surface ?? current;
        if (homeSurface) {
          const model = adoptSystem(homeSurface, {
            ...systemOptionsFromRecord(record),
            sectorSetting: this.state.civSetting,
            originContext: this.activeOriginContext
          });
          const activeBodyId = model.bodies.some(body => body.id === record.activeBodyId)
            ? record.activeBodyId
            : model.homeworldId;
          activeRecipe = record.worlds?.find(recipe => recipe.bodyId === activeBodyId);
          for (const recipe of record.worlds ?? []) this.civSeeds.set(recipe.surface.spec.seed, recipe.civSeed);
          if (record.worlds?.length) {
            this.sectorRecipes = new Map(
              record.worlds.map(recipe => [sectorKey(record.systemSeed, recipe.bodyId), recipe])
            );
          }
          const pinned = (record.pinned ?? []).filter(bodyId => model.bodies.some(body => body.id === bodyId));
          // a preserved chunk load must not overwrite the sector's pins with its header's empty list
          if (!this.preserveSectorOnRestore) this.pinnedIntent = [...pinned];
          this.update({
            system: model,
            activeBodyId,
            viewLevel: "planet",
            ...(record.cultureRegime !== undefined ? { systemCultureRegime: record.cultureRegime } : {}),
            ...(record.coreWorlds !== undefined ? { systemCoreWorlds: record.coreWorlds } : {}),
            ...(record.habitabilityBoost !== undefined ? { systemHabitabilityBoost: record.habitabilityBoost } : {}),
            ...(record.localCultures !== undefined ? { systemLocalCultures: record.localCultures } : {}),
            pinned: this.preserveSectorOnRestore ? [...this.pinnedIntent] : pinned,
            dirty: this.state.dirty.filter(id => id !== activeBodyId)
          });
          this.viewportBridge?.getGlobeStage().setSystem(model, activeBodyId);
        }
      }
      this.attachJournal(world, activeRecipe, { base: activeRecipe ? "recipe" : "snapshot" });
      this.markBaseline(world);
      return world;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.update({ generating: false, error: message, progress: null });
      return null;
    }
  }

  async clearOrogenWorld(): Promise<void> {
    this.resetSystemState();
    this.viewportBridge?.clearWorld();
    this.update({
      world: null,
      inspectedPick: null,
      progress: null,
      error: null
    });
    if (this.state.mode === "globe3d") {
      await this.setMode("map2d");
    }
  }

  attachViewportBridge(bridge: ViewportModeBridge): void {
    this.viewportBridge = bridge;
    bridge.getGlobeStage().setClouds(this.state.cloudsEnabled);
    bridge.getGlobeStage().setAutoRotate(this.state.autoRotate);
    bridge.getGlobeStage().setOverlayOptions({ opacity: this.state.overlayOpacity, visible: true });

    if (!this.unsubscribeLayers && typeof Layers !== "undefined") {
      this.unsubscribeLayers = Layers.subscribe(() => {
        if (this.state.world && !this.state.generating) {
          this.scheduleOverlayRefresh();
          this.scheduleDirtyRefresh();
        }
      });
    }
  }

  getViewportBridge(): ViewportModeBridge | null {
    return this.viewportBridge;
  }

  setTab(tab: ShellTabId): void {
    this.update({ activeTab: tab, drawerOpen: true });
    // the Display tab shows the Modified badge and the Save Sector state
    if (tab === "layers") this.refreshDirtyState();
  }

  setDrawerOpen(open: boolean): void {
    this.update({ drawerOpen: open });
  }

  toggleDrawer(): void {
    this.update({ drawerOpen: !this.state.drawerOpen });
  }

  setPreset(preset: WorldPresetId): void {
    const patch = WORLD_PRESETS[preset].plates;
    this.update({
      preset,
      spec: {
        ...this.state.spec,
        plates: { ...this.state.spec.plates, ...patch }
      }
    });
  }

  updateSpec(patch: {
    seed?: string;
    quality?: OrogenQuality;
    terrainDetail?: OrogenTerrainDetail;
    plates?: Partial<OrogenSpec["plates"]>;
    sculpt?: Partial<OrogenSpec["sculpt"]>;
    climate?: Partial<OrogenSpec["climate"]>;
  }): void {
    this.update({
      spec: {
        ...this.state.spec,
        ...(patch.seed !== undefined ? { seed: patch.seed } : {}),
        ...(patch.quality !== undefined ? { quality: patch.quality } : {}),
        ...(patch.terrainDetail !== undefined ? { terrainDetail: patch.terrainDetail } : {}),
        plates: { ...this.state.spec.plates, ...patch.plates },
        sculpt: { ...this.state.spec.sculpt, ...patch.sculpt },
        climate: { ...this.state.spec.climate, ...patch.climate }
      }
    });
  }

  updateCivilizationOptions(patch: {
    cultures?: number;
    states?: number;
    religions?: number;
    cultureSet?: string;
    setting?: string;
    premise?: PremiseRules;
    density?: number;
    freeBurgs?: number;
    provincesRatio?: number;
    sizeVariety?: number;
    burgs?: number;
    realmSkyBurgs?: boolean;
    realmUnderdarkBurgs?: boolean;
    realmUnderwaterBurgs?: boolean;
    realmTitanBurgs?: boolean;
    realmHordeBurgs?: boolean;
    wanderers?: number;
    livingWorld?: boolean;
  }): void {
    this.update({
      ...(patch.cultures !== undefined ? { civCultures: patch.cultures } : {}),
      ...(patch.states !== undefined ? { civStates: patch.states } : {}),
      ...(patch.religions !== undefined ? { civReligions: patch.religions } : {}),
      ...(patch.cultureSet !== undefined ? { civCultureSet: patch.cultureSet } : {}),
      ...(patch.setting !== undefined
        ? {
            civSetting: patch.setting,
            civCultureSet: getSettingPack(patch.setting).cultureSet ?? this.state.civCultureSet
          }
        : {}),
      ...(patch.premise !== undefined ? { civPremise: structuredClone(patch.premise) } : {}),
      ...(patch.density !== undefined ? { civDensity: patch.density } : {}),
      ...(patch.freeBurgs !== undefined ? { civFreeBurgs: patch.freeBurgs } : {}),
      ...(patch.provincesRatio !== undefined ? { civProvincesRatio: patch.provincesRatio } : {}),
      ...(patch.sizeVariety !== undefined ? { civSizeVariety: patch.sizeVariety } : {}),
      ...(patch.burgs !== undefined ? { civBurgs: patch.burgs } : {}),
      ...(patch.realmSkyBurgs !== undefined ? { realmSkyBurgs: patch.realmSkyBurgs } : {}),
      ...(patch.realmUnderdarkBurgs !== undefined ? { realmUnderdarkBurgs: patch.realmUnderdarkBurgs } : {}),
      ...(patch.realmUnderwaterBurgs !== undefined ? { realmUnderwaterBurgs: patch.realmUnderwaterBurgs } : {}),
      ...(patch.realmTitanBurgs !== undefined ? { realmTitanBurgs: patch.realmTitanBurgs } : {}),
      ...(patch.realmHordeBurgs !== undefined ? { realmHordeBurgs: patch.realmHordeBurgs } : {}),
      ...(patch.wanderers !== undefined ? { wanderers: patch.wanderers } : {}),
      ...(patch.livingWorld !== undefined ? { livingWorld: patch.livingWorld } : {})
    });
    if (patch.livingWorld !== undefined) {
      setLivingWorld(patch.livingWorld);
    }
  }

  randomizeSeed(): string {
    const seed = `Astral-${Math.floor(100000 + Math.random() * 900000)}`;
    this.updateSpec({ seed });
    return seed;
  }

  setInspectedPick(pick: InspectedPick | null): void {
    this.update({ inspectedPick: pick });
  }

  setPhysicalLayer(patch: Partial<OrogenPainterOptions>): void {
    const painter = { ...this.state.painter, ...patch };
    this.update({ painter });
    this.viewportBridge?.updatePhysicalOptions(painter);
  }

  setPhysicalLayerId(layer: OrogenPhysicalLayer): void {
    this.setPhysicalLayer({ layer });
  }

  setPalette(palette: OrogenPaletteId): void {
    this.setPhysicalLayer({ palette });
  }

  setSeason(season: OrogenSeason): void {
    this.setPhysicalLayer({ season });
  }

  setCloudsEnabled(enabled: boolean): void {
    this.update({ cloudsEnabled: enabled });
    this.viewportBridge?.getGlobeStage().setClouds(enabled);
  }

  setAutoRotate(enabled: boolean): void {
    this.update({ autoRotate: enabled });
    this.viewportBridge?.getGlobeStage().setAutoRotate(enabled);
  }

  setOverlayOpacity(opacity: number): void {
    const clamped = Math.max(0, Math.min(1, opacity));
    this.update({ overlayOpacity: clamped });
    this.viewportBridge?.getGlobeStage().setOverlayOptions({ opacity: clamped });
  }

  toggleFmgLayer(layerId: LayerId): void {
    if (typeof Layers === "undefined") return;
    Layers.toggle(layerId);
    void this.viewportBridge?.refreshFmgLayers();
    this.emit();
  }

  setFmgOverlaysVisible(visible: boolean): void {
    if (typeof Layers !== "undefined") {
      if (visible) {
        Layers.show(...DEFAULT_FMG_OVERLAY_LAYERS);
      } else {
        for (const id of DEFAULT_FMG_OVERLAY_LAYERS) Layers.hide(id);
      }
    }
    this.viewportBridge?.getGlobeStage().setOverlayOptions({ visible });
    void this.viewportBridge?.refreshFmgLayers();
    this.emit();
  }

  async setMode(mode: WorldViewportMode): Promise<void> {
    if (this.state.mode === mode) return;
    if (mode === "chart2d") {
      // the chart is a system-scale view: ignored anywhere else
      if (this.state.viewLevel !== "system" || !this.state.system || this.state.generating) return;
      this.update({ mode });
      await this.viewportBridge?.setMode(mode);
      return;
    }
    if (this.state.mode === "chart2d") {
      // leaving the chart always returns to the orrery; no world is needed
      this.update({ mode });
      await this.viewportBridge?.setMode(mode);
      return;
    }
    if (mode === "map2d" && this.state.viewLevel === "system") {
      if (!this.state.world) {
        const target = this.state.selectedBodyId ?? this.state.activeBodyId ?? this.state.system?.homeworldId;
        if (target) await this.openBody(target);
        if (!this.state.world) return;
      } else {
        this.returnToPlanet();
      }
    }
    this.update({ mode });
    await this.viewportBridge?.setMode(mode);
  }

  /** Build the system around the active planet on first use, and hand it to the stage. */
  ensureSystem(): SystemModel | null {
    if (this.state.system) return this.state.system;
    const world = this.state.world;
    if (!world) return null;
    const surface: Surface =
      world.kind === "skin" ? { kind: "skin", spec: world.spec } : { kind: "orogen", spec: world.spec };
    const model = adoptSystem(surface, {
      sectorSetting: this.state.civSetting,
      originContext: this.activeOriginContext,
      cultureRegime: this.state.systemCultureRegime,
      coreWorlds: this.state.systemCoreWorlds,
      ...(this.state.systemHabitabilityBoost !== null ? { habitabilityBoost: this.state.systemHabitabilityBoost } : {}),
      ...(this.state.systemLocalCultures ? { localCultures: true } : {})
    });
    this.update({ system: model, activeBodyId: model.homeworldId });
    this.viewportBridge?.getGlobeStage().setSystem(model);
    return model;
  }

  async zoomToSystem(): Promise<void> {
    if (!this.state.world || this.state.generating) return;
    if (this.state.mode !== "globe3d") await this.setMode("globe3d");
    const model = this.ensureSystem();
    if (!model) return;
    this.viewportBridge?.getGlobeStage().flyToSystem();
    clearMainTip(); // the planet map's bottom banner does not belong to the system view
    const mapName = typeof options !== "undefined" ? options?.map?.lore?.name : undefined;
    this.update({
      viewLevel: "system",
      systemBanner: this.state.systemBanner || sectorBannerLine(this.activeOriginContext, mapName ?? ""),
      selectedBodyId: this.state.activeBodyId || model.homeworldId || null,
      inspectedPick: null
    });
  }

  returnToPlanet(): void {
    if (this.state.viewLevel !== "system") return;
    if (this.state.mode === "chart2d") {
      this.update({ mode: "globe3d" });
      void this.viewportBridge?.setMode("globe3d");
    }
    if (!this.state.world) {
      const target = this.state.selectedBodyId ?? this.state.activeBodyId ?? this.state.system?.homeworldId;
      if (target) void this.openBody(target);
      return;
    }
    this.viewportBridge?.getGlobeStage().returnToPlanet();
    this.update({ viewLevel: "planet", selectedBodyId: null });
  }

  /**
   * Travel to a sibling: generate its world (or restore the parked one), install it as the open
   * map, and re-anchor the system around it. Gas and ice giants are refused with a tip.
   */
  async openBody(bodyId: string, settings: { terraform?: boolean } = {}): Promise<void> {
    const skipGuard = this.skipLeaveGuard;
    this.skipLeaveGuard = false;
    if (this.state.mode === "chart2d") {
      this.update({ mode: "globe3d" });
      await this.viewportBridge?.setMode("globe3d");
    }
    const model = this.state.system ?? this.ensureSystem();
    if (!model || this.state.generating) return;
    const body = model.bodies.find(entry => entry.id === bodyId);
    if (!body) return;
    if (!isLandable(body)) {
      this.update({ selectedBodyId: bodyId, inspectedPick: null });
      notify(`${body.name} has no solid surface to land on`, "warn", 3500);
      return;
    }
    if (bodyId === this.state.activeBodyId && this.state.world) {
      if (this.state.viewLevel === "system") this.returnToPlanet();
      return;
    }

    const currentId = this.state.activeBodyId ?? model.homeworldId;
    if (
      !skipGuard &&
      this.state.world &&
      currentId !== bodyId &&
      this.currentWorldIsDirty() &&
      !this.state.pinned.includes(currentId) &&
      !this.currentWorldCanRebuild()
    ) {
      const current = model.bodies.find(entry => entry.id === currentId);
      this.update({
        leaveGuard: {
          bodyId: currentId,
          name: current?.name ?? "This world",
          targetBodyId: bodyId,
          terraform: Boolean(settings.terraform)
        }
      });
      return;
    }
    this.update({ selectedBodyId: bodyId, inspectedPick: null });

    const surface: Surface | null =
      bodyId === model.homeworldId
        ? model.homeworldSurface
        : surfaceForBody(model, body, this.state.spec.quality, settings.terraform ? "terraform" : "native");
    if (!surface) return;

    this.parkCurrent(this.state.activeBodyId ?? model.homeworldId);
    editJournal.detach();
    this.update({
      generating: true,
      error: null,
      progress: { stage: "starting", pct: 1, label: `Opening ${body.name}...` }
    });

    try {
      // this session's own state wins over the imported chunk
      const parked = this.parked.get(surface.spec.seed);
      const chunk = this.sectorChunks.get(sectorKey(model.systemSeed, bodyId));
      if (parked && parked.bodyId === bodyId) {
        this.restoreParked(parked);
      } else if (chunk) {
        this.update({ progress: { stage: "cache", pct: 20, label: `Unpacking ${body.name}...` } });
        this.preserveSectorOnRestore = true;
        try {
          await this.deps.loadSectorChunk(chunk.map);
        } finally {
          this.preserveSectorOnRestore = false;
        }
        // the chunk's own header has no recipe list; keep the sector's pins
        this.update({ pinned: [...this.pinnedIntent] });
        if (this.state.world) {
          const recipe = this.sectorRecipes.get(sectorKey(model.systemSeed, bodyId));
          this.attachJournal(this.state.world, recipe, { base: recipe ? "recipe" : "snapshot" });
          this.markBaseline(this.state.world);
        }
        this.clearDirty(bodyId);
      } else {
        // an imported unpinned world rebuilds from its recipe: same settings and civ seed
        const recipe = this.sectorRecipes.get(sectorKey(model.systemSeed, bodyId));
        if (recipe) this.update(civStateFromOptions(recipe.civ));
        this.applyCivOptionsToFmg();
        if (recipe?.settings) applyMapSettings(recipe.settings);
        if (recipe?.generation) {
          // the snapshot wins over whatever the session's generation panel says now
          Object.assign(options.generation, structuredClone(recipe.generation));
        }
        const systemSociety = model.society;
        const bodySociety = systemSociety?.bodies[bodyId];
        const hasAuthoredSystemSociety = Boolean(
          this.activeOriginContext ||
            model.cultureRegime !== undefined ||
            model.habitabilityBoost !== undefined ||
            model.societySeed !== undefined
        );
        const useBodySociety = Boolean(bodySociety && (!recipe || hasAuthoredSystemSociety));
        if (!recipe?.generation && (useBodySociety || surface.kind === "skin") && typeof options !== "undefined") {
          preparePlanetaryGenerationConfig(
            options,
            body.astro,
            this.activeOriginContext,
            useBodySociety ? { bodySociety, systemSociety } : undefined
          );
        }
        const world =
          surface.kind === "skin"
            ? await this.deps.generateSkin(surface.spec, { onProgress: progress => this.update({ progress }) })
            : await this.deps.generatePlanet(surface.spec, { onProgress: progress => this.update({ progress }) });
        this.update({ progress: { stage: "fmg", pct: 94, label: "Generating civilizations & RPG world..." } });
        const civSeed = recipe?.civSeed ?? this.civSeeds.get(surface.spec.seed);
        await this.runWithDomSync(async () => {
          if (this.activeOriginContext || useBodySociety) {
            await this.deps.runFullPipeline(world, civSeed, {
              ...(this.activeOriginContext ? { originContext: this.activeOriginContext } : {}),
              ...(useBodySociety ? { systemSociety, bodySociety } : {}),
              bodyAstro: body.astro,
              bodyName: body.name
            });
          } else {
            await this.deps.runFullPipeline(world, civSeed);
          }
        });
        const nextPainter = this.defaultPainterFor(world);
        this.viewportBridge?.setWorld(world, nextPainter);
        await this.viewportBridge?.refreshFmgLayers();
        this.update({
          world,
          painter: nextPainter,
          ...(surface.kind === "orogen" ? { spec: surface.spec } : {})
        });
        this.hydrateRegionMapFromWorld(bodyId, world);
        this.syncWildlandSurface(bodyId, false);
        this.attachJournal(world, recipe, { base: "recipe", replay: true });
        if (recipe?.unjournaled) {
          notify(`${body.name} rebuilt from its recipe: snapshot-only edits are not in this world`, "warn", 4500);
        }
        this.markBaseline(world);
        this.clearDirty(bodyId);
      }

      this.update({
        activeBodyId: bodyId,
        viewLevel: "planet",
        planetType: body.archetype === "gas_giant" ? "terran" : body.archetype,
        selectedBodyId: null,
        generating: false,
        progress: { stage: "done", pct: 100, label: "World ready" },
        inspectedPick: null
      });

      const globeStage = this.viewportBridge?.getGlobeStage();
      if (globeStage) {
        const textures = new Map<string, HTMLCanvasElement>();
        for (const parkedWorld of this.parked.values()) {
          if (parkedWorld.bodyId !== bodyId) {
            textures.set(parkedWorld.bodyId, paintWorldCanvas(parkedWorld.world, 512));
          }
        }
        globeStage.setSystem(this.state.system ?? model, bodyId, textures);
        globeStage.landOnBody();
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        this.update({ generating: false, progress: null });
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      this.update({ generating: false, error: message, progress: null });
    }
  }

  /** Rebuild the star and its siblings around the pinned planet; the planet itself never changes. */
  async rerollSystem(
    patch: {
      systemSeed?: string;
      starClass?: string;
      name?: string;
      forceHabitable?: boolean;
      planetCount?: number | null;
      orbitScale?: number;
      cultureRegime?: SystemCultureRegime;
      cultureSet?: string;
      coreWorlds?: CoreWorldsOption;
      habitabilityBoost?: boolean | null;
      localCultures?: boolean;
    } = {}
  ): Promise<void> {
    if (this.state.generating || (!this.state.world && !this.state.system)) return;
    const stayInSystem = this.state.viewLevel === "system";
    let model = this.state.system;
    if (this.state.world && model && (this.state.activeBodyId ?? model.homeworldId) !== model.homeworldId) {
      // reroll discards parked siblings anyway: do not block on a modified one
      this.skipLeaveGuard = true;
      await this.openBody(model.homeworldId);
      model = this.state.system;
    }
    const world = this.state.world;
    const current: Surface | undefined = world
      ? world.kind === "skin"
        ? { kind: "skin", spec: world.spec }
        : { kind: "orogen", spec: world.spec }
      : model?.homeworldSurface;
    if (!current) return;
    const planetCount = patch.planetCount === null ? undefined : (patch.planetCount ?? model?.planetCount);
    const forceHabitable = patch.forceHabitable ?? model?.forceHabitable ?? this.state.systemForceHabitable;
    const systemSeed = patch.systemSeed?.trim() || model?.systemSeed || current.spec.seed;
    const starClass = patch.starClass ?? model?.starClass;
    const habitable = modelHabitable(`${systemSeed}/astral/system`, starClass, forceHabitable);
    const orbitScale = patch.orbitScale ?? model?.orbitScale ?? this.state.systemOrbitScale;
    const cultureRegime = patch.cultureRegime ?? model?.cultureRegime ?? this.state.systemCultureRegime;
    const cultureSet = patch.cultureSet ?? model?.cultureSet ?? this.state.systemCultureSet;
    const coreWorlds = patch.coreWorlds ?? model?.coreWorlds ?? this.state.systemCoreWorlds;
    const portals = model?.portals;
    const habitabilityBoost =
      patch.habitabilityBoost === null
        ? undefined
        : (patch.habitabilityBoost ?? model?.habitabilityBoost ?? this.state.systemHabitabilityBoost ?? undefined);
    const localCultures = patch.localCultures ?? model?.localCultures ?? this.state.systemLocalCultures;
    const next = adoptSystem(model?.homeworldSurface ?? current, {
      systemSeed,
      ...(model?.systemPoints !== undefined ? { systemPoints: model.systemPoints } : {}),
      ...(model?.sectorProfile ? { sectorProfile: model.sectorProfile } : {}),
      ...(model?.sectorPolicy ? { sectorPolicy: model.sectorPolicy } : {}),
      starClass,
      name: patch.name ?? model?.name,
      forceHabitable,
      habitable,
      planetCount,
      orbitScale,
      cultureRegime,
      ...(cultureSet !== undefined ? { cultureSet } : {}),
      coreWorlds,
      ...(portals?.length ? { portals } : {}),
      ...(habitabilityBoost !== undefined ? { habitabilityBoost } : {}),
      ...(localCultures ? { localCultures } : {}),
      sectorSetting: this.state.civSetting,
      originContext: this.activeOriginContext
    });
    this.parked.clear();
    // the catalog changes with the seed: imported chunks and recipes belong to the old one
    this.sectorChunks.clear();
    this.sectorRecipes.clear();
    this.pinnedIntent = this.state.pinned.filter(bodyId => bodyId === next.homeworldId);
    const rerolledBurg = this.state.activeSystemBurgId;
    if (rerolledBurg && pack?.burgs?.[rerolledBurg]) Burgs.setHabitable(rerolledBurg, habitable);
    if (model && next.homeworldId) this.parkCurrent(next.homeworldId);
    this.update({
      system: next,
      activeBodyId: next.homeworldId || null,
      viewLevel: stayInSystem ? "system" : "planet",
      systemForceHabitable: forceHabitable,
      systemPlanetCount: planetCount ?? null,
      systemOrbitScale: orbitScale,
      systemCultureRegime: cultureRegime,
      systemCultureSet: cultureSet,
      systemCoreWorlds: coreWorlds,
      systemHabitabilityBoost: habitabilityBoost ?? null,
      systemLocalCultures: localCultures,
      selectedPortalId: null,
      portalPlacing: false,
      selectedBodyId: null,
      pinned: [...this.pinnedIntent],
      dirty: this.state.dirty.filter(bodyId => bodyId === next.homeworldId),
      survey: null
    });
    this.viewportBridge?.getGlobeStage().setSystem(next, next.homeworldId);
  }

  updateSystemGenOptions(patch: {
    forceHabitable?: boolean;
    planetCount?: number | null;
    orbitScale?: number;
    cultureRegime?: SystemCultureRegime;
    cultureSet?: string | null;
    coreWorlds?: CoreWorldsOption;
    habitabilityBoost?: boolean | null;
    localCultures?: boolean;
  }): void {
    this.update({
      ...(patch.forceHabitable !== undefined ? { systemForceHabitable: patch.forceHabitable } : {}),
      ...(patch.planetCount !== undefined ? { systemPlanetCount: patch.planetCount } : {}),
      ...(patch.orbitScale !== undefined ? { systemOrbitScale: patch.orbitScale } : {}),
      ...(patch.cultureRegime !== undefined ? { systemCultureRegime: patch.cultureRegime } : {}),
      ...(patch.cultureSet !== undefined
        ? { systemCultureSet: patch.cultureSet === null ? undefined : patch.cultureSet }
        : {}),
      ...(patch.coreWorlds !== undefined ? { systemCoreWorlds: patch.coreWorlds } : {}),
      ...(patch.habitabilityBoost !== undefined ? { systemHabitabilityBoost: patch.habitabilityBoost } : {}),
      ...(patch.localCultures !== undefined ? { systemLocalCultures: patch.localCultures } : {})
    });
  }

  /** Resolve the effective Culture Regime, Culture Set, and population scale for a sector star system burg. */
  getSystemSocietyMeta(burgId: number): SystemSocietyScaleMeta | undefined {
    if (this.state.viewLevel !== "sector") return undefined;
    const parked = this.systemParks.get(burgId)?.model;
    const active = this.state.activeSystemBurgId === burgId ? this.state.system : null;
    const requestedRegime: SystemCultureRegime =
      this.sectorSystemRegimes.get(burgId) ??
      active?.cultureRegime ??
      parked?.cultureRegime ??
      this.state.systemCultureRegime;
    const originContext =
      active?.originContext ??
      parked?.originContext ??
      (typeof pack !== "undefined" ? systemOriginSummary(pack, burgId) : undefined);
    const isSolPreset = active?.isSolPreset ?? parked?.isSolPreset;
    const sectorSetting = this.state.civSetting;
    const resolvedRegime = resolveSystemRegime(requestedRegime, { sectorSetting, originContext, isSolPreset });
    const settingId = resolveSettingForRegime(resolvedRegime, sectorSetting);
    const explicitSet =
      active?.cultureSet ??
      parked?.cultureSet ??
      this.sectorSystemCultureSets.get(burgId) ??
      this.state.systemCultureSet;
    const cultureSet =
      requestedRegime === "auto" || !explicitSet
        ? defaultSystemCultureSetForRegime(requestedRegime, {
            sectorSetting,
            originContext,
            isSolPreset,
            fallback: this.state.civCultureSet
          })
        : explicitSet;
    const regimeLabels: Record<string, string> = {
      nearFuture: "Near Future",
      swordAndPlanet: "Sword and Planet",
      sectorColony: "Sector Imperial",
      shattered: "Remnant"
    };
    return {
      settingId,
      regime: resolvedRegime,
      requestedRegime: requestedRegime === "sectorColony" ? "auto" : requestedRegime,
      cultureSet,
      cultureRegimeLabel: requestedRegime === "auto" ? "Auto" : (regimeLabels[resolvedRegime] ?? resolvedRegime),
      cultureSetLabel: CULTURE_SETS[cultureSet]?.name ?? cultureSet
    };
  }

  /** The system's core-world choice; with the requested regime it decides top-down vs bottom-up. */
  getSystemCoreWorlds(burgId: number): CoreWorldsOption {
    const active = this.state.activeSystemBurgId === burgId ? this.state.system : null;
    const parked = this.systemParks.get(burgId)?.model;
    return active?.coreWorlds ?? parked?.coreWorlds ?? this.state.systemCoreWorlds;
  }

  getSystemRequestedRegime(burgId: number): SystemCultureRegime {
    const active = this.state.activeSystemBurgId === burgId ? this.state.system : null;
    const parked = this.systemParks.get(burgId)?.model;
    return (
      this.sectorSystemRegimes.get(burgId) ??
      active?.society?.requestedRegime ??
      parked?.society?.requestedRegime ??
      this.state.systemCultureRegime
    );
  }

  isSystemPopulationTopDown(burgId: number): boolean {
    return isTopDownPopulation(this.getSystemCoreWorlds(burgId), this.getSystemRequestedRegime(burgId));
  }

  /** Effective profile for a sector system: the sector target for top-down regimes, the world aggregate for bottom-up. */
  getSystemStatView(burgId: number): StatView | undefined {
    if (this.state.viewLevel !== "sector") return undefined;
    const parked = this.systemParks.get(burgId)?.model;
    const active = this.state.activeSystemBurgId === burgId ? this.state.system : null;
    const society = active?.society ?? parked?.society;
    if (!society?.profile) return undefined;
    if (isWildlandRegime(society.requestedRegime)) return undefined;
    const topDown = statOwnership(society.regime).stability === "sector";
    const target = topDown ? society.profile : undefined;
    const local = topDown ? aggregateSocietyProfile(society) : society.profile;
    return { profile: target ?? local, ...(target ? { target } : {}), ...(local ? { local } : {}) };
  }

  /** Set a sector system's requested regime from the Star Systems overview. */
  setSectorSystemRegime(burgId: number, regime: SystemCultureRegime): void {
    this.setSectorSystemSocietyOptions(burgId, { cultureRegime: regime });
  }

  /** Change a sector system's regime or culture set, regenerate its model, and refresh the economy. */
  setSectorSystemSocietyOptions(
    burgId: number,
    patch: { cultureRegime?: SystemCultureRegime; cultureSet?: string | null }
  ): void {
    const sectorPack = this.getSectorPack() ?? (typeof pack === "undefined" ? undefined : pack);
    if (!sectorPack?.burgs?.[burgId] || sectorPack.burgs[burgId]!.removed) return;
    const active = this.state.activeSystemBurgId === burgId ? this.state.system : null;
    const parked = this.systemParks.get(burgId)?.model;
    const requestedRegime =
      patch.cultureRegime ??
      this.sectorSystemRegimes.get(burgId) ??
      active?.cultureRegime ??
      parked?.cultureRegime ??
      this.state.systemCultureRegime;
    this.sectorSystemRegimes.set(burgId, requestedRegime);
    const switchingRegime = patch.cultureRegime !== undefined;
    if (requestedRegime === "auto" || patch.cultureSet === null) {
      this.sectorSystemCultureSets.delete(burgId);
    } else if (patch.cultureSet !== undefined) {
      this.sectorSystemCultureSets.set(burgId, patch.cultureSet);
    } else if (switchingRegime) {
      this.sectorSystemCultureSets.delete(burgId);
    }
    const originContext = active?.originContext ?? parked?.originContext ?? systemOriginSummary(sectorPack, burgId);
    const isSolPreset = active?.isSolPreset ?? parked?.isSolPreset;
    const cultureSet =
      requestedRegime === "auto"
        ? null
        : (this.sectorSystemCultureSets.get(burgId) ??
          defaultSystemCultureSetForRegime(requestedRegime, {
            sectorSetting: this.state.civSetting,
            originContext,
            isSolPreset,
            fallback: this.state.civCultureSet
          }));
    if (requestedRegime !== "auto" && cultureSet) this.sectorSystemCultureSets.set(burgId, cultureSet);
    this.refreshSectorSystemSeeds(burgId, { cultureRegime: requestedRegime, cultureSet });
    Pack.markChanged();
    SystemEconomy.refresh();
  }

  /** Update the active system's culture regime, core worlds, or habitability and recompute its society live. */
  setSystemSocietyOptions(patch: {
    societySeed?: string;
    cultureRegime?: SystemCultureRegime;
    cultureSet?: string | null;
    coreWorlds?: CoreWorldsOption;
    habitabilityBoost?: boolean | null;
    localCultures?: boolean;
  }): void {
    this.updateSystemGenOptions({
      ...(patch.cultureRegime !== undefined ? { cultureRegime: patch.cultureRegime } : {}),
      ...(patch.cultureSet !== undefined ? { cultureSet: patch.cultureSet } : {}),
      ...(patch.coreWorlds !== undefined ? { coreWorlds: patch.coreWorlds } : {}),
      ...(patch.habitabilityBoost !== undefined ? { habitabilityBoost: patch.habitabilityBoost } : {}),
      ...(patch.localCultures !== undefined ? { localCultures: patch.localCultures } : {})
    });
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateModelSociety(model, {
      ...(patch.societySeed !== undefined ? { societySeed: patch.societySeed } : {}),
      ...(patch.cultureRegime !== undefined ? { cultureRegime: patch.cultureRegime } : {}),
      ...(patch.cultureSet !== undefined
        ? { cultureSet: patch.cultureSet === null ? undefined : patch.cultureSet }
        : {}),
      ...(patch.coreWorlds !== undefined ? { coreWorlds: patch.coreWorlds } : {}),
      ...(patch.habitabilityBoost !== undefined
        ? { habitabilityBoost: patch.habitabilityBoost === null ? undefined : patch.habitabilityBoost }
        : {}),
      ...(patch.localCultures !== undefined ? { localCultures: patch.localCultures } : {})
    });
    const activeBodyId = this.state.activeBodyId ?? next.homeworldId;
    this.update({ system: next });
    this.viewportBridge?.getGlobeStage().setSystem(next, activeBodyId);
  }

  /** Re-synthesize cultures and polities for the active system without regenerating its orbits or planets. */
  rerollSystemSociety(): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const societySeed = `${model.systemSeed}/rev/${Math.floor(100000 + Math.random() * 900000)}`;
    this.setSystemSocietyOptions({ societySeed });
  }

  /** Adjust a planet's semi-major axis (AU), updating Kepler period, insolation, HI, and the 3D scene. */
  setBodyOrbitAU(bodyId: string, orbitAU: number): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateModelOrbit(model, bodyId, orbitAU);
    if (next === model) return;
    this.update({ system: next });
    const activeId = this.state.activeBodyId ?? next.homeworldId;
    this.viewportBridge?.getGlobeStage().setSystem(next, activeId);
  }

  setPlanetType(planetType: PlanetaryArchetype): void {
    this.update({ planetType });
  }

  updateSkinOptions(patch: { cratering?: number; liquids?: number }): void {
    this.update({
      ...(patch.cratering !== undefined ? { skinCratering: Math.max(0, Math.min(1, patch.cratering)) } : {}),
      ...(patch.liquids !== undefined ? { skinLiquids: Math.max(0, Math.min(1, patch.liquids)) } : {})
    });
  }

  updateSectorOptions(patch: {
    seed?: string;
    shape?: SectorShapeId;
    mapWidth?: number;
    mapHeight?: number;
    pixelDistance?: number;
    stellarDensity?: number;
    currents?: boolean;
  }): void {
    const shapeDefaults = patch.shape !== undefined ? sectorShapeDefaults(patch.shape) : undefined;
    const mapWidth = patch.mapWidth ?? shapeDefaults?.sectorMapWidth;
    const mapHeight = patch.mapHeight ?? shapeDefaults?.sectorMapHeight;
    const pixelDistance = patch.pixelDistance ?? shapeDefaults?.sectorPixelDistance;
    this.update({
      ...(patch.seed !== undefined ? { sectorSeed: patch.seed } : {}),
      ...(patch.shape !== undefined ? { sectorShape: patch.shape } : {}),
      ...(mapWidth !== undefined ? { sectorMapWidth: Math.max(240, Math.round(mapWidth)) } : {}),
      ...(mapHeight !== undefined ? { sectorMapHeight: Math.max(135, Math.round(mapHeight)) } : {}),
      ...(pixelDistance !== undefined ? { sectorPixelDistance: Math.max(0.01, Math.min(200, pixelDistance)) } : {}),
      ...(patch.stellarDensity !== undefined
        ? { sectorStellarDensity: Math.max(0, Math.min(500, Math.round(patch.stellarDensity))) }
        : {}),
      ...(patch.currents !== undefined ? { sectorCurrents: patch.currents } : {})
    });
    if (pixelDistance !== undefined && typeof options !== "undefined" && options?.map?.units?.distance) {
      options.map.units.distance.scale = Math.max(0.01, Math.min(200, pixelDistance));
      if (this.state.viewLevel === "sector" && typeof Layers !== "undefined") Layers.draw("scaleBar");
    }
    if (patch.stellarDensity !== undefined && typeof options !== "undefined" && options?.map?.climate) {
      options.map.climate.precipitation = Math.max(0, Math.min(500, Math.round(patch.stellarDensity)));
    }
  }

  randomizeSectorSeed(): string {
    const seed = `Sector-${Math.floor(100000 + Math.random() * 900000)}`;
    this.update({ sectorSeed: seed });
    return seed;
  }

  setSelectedSystemBurg(burgId: number | null): void {
    this.update({ selectedSystemBurgId: burgId });
  }

  async setSectorPreset(preset: string): Promise<void> {
    this.update({ sectorPreset: preset });
    if (this.state.viewLevel !== "sector") return;
    const layers = ASTRAL_PRESETS[preset]?.layers;
    if (layers && typeof Layers !== "undefined") Layers.set(layers);
  }

  async setSectorStylePreset(stylePreset: SectorStylePresetId): Promise<void> {
    this.update({ sectorStylePreset: stylePreset });
    if (this.state.viewLevel !== "sector" || typeof document === "undefined") return;
    const [{ Controllers }, { StylePresetsService }] = await Promise.all([
      import("@/controllers"),
      import("@/services/style-presets")
    ]);
    const loaded = await StylePresetsService.load(stylePreset);
    if (!loaded.error) {
      Controllers.StylePresetsEditor.applyPreset(loaded.styles);
      options.map.style.preset = stylePreset;
      Options.persist();
      Layers.drawAll();
    }
  }

  /** Generate a new 2D Astral Star Sector chart (the default boot scale). */
  async generateSector(seedOverride?: string): Promise<boolean> {
    if (this.state.generating) return false;
    const seed = seedOverride?.trim() || this.state.sectorSeed.trim() || "Sector-1";
    this.resetSystemState();
    this.systemParks.clear();
    this.importedSystems.clear();
    this.pinnedBySystem.clear();
    this.sectorVessels = [];
    this.activeOriginContext = undefined;
    this.sectorPark = null;

    this.viewportBridge?.clearWorld();
    if (this.state.mode !== "map2d") this.update({ mode: "map2d" });
    // the chart is 2D: hide the globe even if the bridge was never told the shell's mode
    await this.viewportBridge?.setMode("map2d");

    const req: SectorGenerationRequest = {
      seed,
      width: this.state.sectorMapWidth,
      height: this.state.sectorMapHeight,
      shape: this.state.sectorShape,
      pixelDistance: this.state.sectorPixelDistance,
      stellarDensity: this.state.sectorStellarDensity,
      currents: this.state.sectorCurrents,
      preset: this.state.sectorPreset,
      stylePreset: this.state.sectorStylePreset
    };
    this.applySectorOptionsToFmg(req);

    this.update({
      sectorSeed: seed,
      viewLevel: "sector",
      mode: "map2d",
      world: null,
      activeSystemBurgId: null,
      selectedSystemBurgId: null,
      inspectedPick: null,
      systemBanner: "",
      generating: true,
      error: null,
      progress: { stage: "sector", pct: 20, label: "Generating star sector..." }
    });

    try {
      await this.deps.generateSectorMap(req);
      setAstralView(true);
      this.update({
        hasSector: true,
        generating: false,
        progress: { stage: "done", pct: 100, label: "Sector ready" }
      });
      this.deliverSectorGenerated();
      if (!this.state.generating) this.captureSectorPark();
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.update({ generating: false, error: message, progress: null });
      return false;
    }
  }

  /** A finished chart tells pinned scripts, which may shape the next premise or regenerate */
  private deliverSectorGenerated(): void {
    const packages = this.state.scriptWorkspace?.packages ?? [];
    if (!packages.length) return;
    const world = typeof pack === "undefined" ? undefined : pack;
    runSectorGeneratedScripts(packages, createShellScriptHost(this), {
      seed: this.state.sectorSeed,
      systems: (world?.burgs ?? []).filter(burg => burg?.i && !burg.removed).length,
      empires: (world?.states ?? []).filter(state => state?.i && !state.removed).length,
      zones: (world?.zones ?? []).filter(zone => zone?.i).length
    });
  }

  /** Enter a star system from the 2D Sector chart, mounting its 3D Solar System Orrery. */
  async enterSystemFromSector(burgId: number, opts: { mode?: WorldViewportMode } = {}): Promise<void> {
    if (this.state.generating) return;
    if (typeof pack === "undefined" || !pack?.burgs?.[burgId] || pack.burgs[burgId]!.removed) return;
    // the 2D chart is the default landing view; callers can ask for the orrery explicitly
    const landingMode: WorldViewportMode = opts.mode ?? "chart2d";

    const burg = pack.burgs[burgId]!;
    if (this.state.viewLevel === "sector") this.captureSectorPark();

    const parkedSession = this.systemParks.get(burgId);
    if (parkedSession) {
      const syncedModel = syncModelSectorOrgs(
        syncModelDockedVessels(parkedSession.model, this.dockedVesselsForBurg(burgId)),
        burgId,
        pack.factions ?? []
      );
      parkedSession.model = syncedModel;
      this.parked.clear();
      for (const [key, value] of parkedSession.parked) this.parked.set(key, value);
      this.activeOriginContext = parkedSession.originContext;
      const parkedWorld = [...this.parked.values()].find(entry => entry.bodyId === parkedSession.activeBodyId);
      setAstralView(false);
      await this.setHaloSafe(false);
      if (this.state.mode !== "globe3d") {
        this.update({ mode: "globe3d" });
        await this.viewportBridge?.setMode("globe3d");
      }
      if (parkedWorld) this.restoreParked(parkedWorld);
      else this.viewportBridge?.clearWorld();
      this.viewportBridge?.getGlobeStage().setSystem(syncedModel, parkedSession.activeBodyId);
      this.viewportBridge?.getGlobeStage().flyToSystem();
      clearMainTip(); // the sector map's bottom banner does not belong to the system view
      this.update({
        ...(parkedWorld ? {} : { world: null }),
        system: syncedModel,
        activeBodyId: parkedSession.activeBodyId,
        activeSystemBurgId: burgId,
        selectedSystemBurgId: burgId,
        viewLevel: "system",
        mode: "globe3d",
        systemBanner: sectorBannerLine(parkedSession.originContext),
        selectedBodyId: parkedSession.activeBodyId || syncedModel.homeworldId || null,
        selectedPortalId: null,
        portalPlacing: false,
        inspectedPick: null,
        pinned: [...parkedSession.pinned],
        systemForceHabitable: syncedModel.forceHabitable ?? true,
        systemPlanetCount: syncedModel.planetCount ?? null,
        systemOrbitScale: syncedModel.orbitScale ?? 1
      });
      if (landingMode !== "globe3d") await this.setMode(landingMode);
      return;
    }

    // a model hydrated for the editor tabs already exists: keep it (and its edits), just enter
    const reuseExisting = Boolean(this.state.system) && this.systemModelBurgId === burgId;
    const built = reuseExisting ? null : this.buildSystemModelForBurg(burgId, pack);
    if (!reuseExisting && !built) return;
    const originContext = built ? built.originContext : extractSystemOriginContext(pack, burgId);
    const systemSeed = built ? built.model.systemSeed : this.state.system!.systemSeed;
    const saved = this.importedSystems.get(systemSeed);
    const anchorBody = reuseExisting
      ? (this.state.system!.bodies.find(
          body => body.id === (this.state.activeBodyId ?? this.state.system!.homeworldId)
        ) ?? null)
      : built!.anchorBody;
    const homeworldSurface: Surface = reuseExisting
      ? { kind: "orogen", spec: this.state.spec }
      : built!.homeworldSurface;
    const model = reuseExisting ? syncModelSectorOrgs(this.state.system!, burgId, pack.factions ?? []) : built!.model;
    const forceHabitable = model.forceHabitable ?? isCoreOrCapital(burg);
    const cultureRegime = model.cultureRegime ?? this.state.systemCultureRegime;
    const cultureSet = model.cultureSet;
    const coreWorlds = model.coreWorlds ?? this.state.systemCoreWorlds;
    const habitabilityBoost = model.habitabilityBoost;
    const localCultures = model.localCultures ?? this.state.systemLocalCultures;
    const systemName = model.name ?? burg.name ?? undefined;
    if (reuseExisting) this.systemModelBurgId = null; // the model is now the live session

    this.resetSystemState();
    this.pinnedIntent = [...(this.pinnedBySystem.get(systemSeed) ?? [])];
    this.viewportBridge?.clearWorld();
    this.activeOriginContext = originContext;
    setAstralView(false);
    await this.setHaloSafe(false);
    if (this.state.mode !== "globe3d") {
      this.update({ mode: "globe3d" });
      await this.viewportBridge?.setMode("globe3d");
    }

    const activeBodyId = anchorBody?.id ?? model.homeworldId;
    const effectiveAnchor = model.bodies.find(body => body.id === activeBodyId) ?? anchorBody;
    this.update({
      world: null,
      ...(homeworldSurface.kind === "orogen" ? { spec: homeworldSurface.spec } : {}),
      planetType: (effectiveAnchor?.archetype === "gas_giant" ? "terran" : effectiveAnchor?.archetype) ?? "terran",
      system: model,
      activeBodyId: activeBodyId || null,
      activeSystemBurgId: burgId,
      selectedSystemBurgId: burgId,
      systemForceHabitable: forceHabitable,
      systemPlanetCount: saved?.options.planetCount ?? null,
      systemOrbitScale: saved?.options.orbitScale ?? 1,
      systemCultureRegime: cultureRegime,
      systemCultureSet: cultureSet,
      systemCoreWorlds: coreWorlds,
      systemHabitabilityBoost: habitabilityBoost ?? null,
      systemLocalCultures: localCultures,
      pinned: [...this.pinnedIntent],
      viewLevel: "system",
      mode: "globe3d",
      systemBanner: sectorBannerLine(originContext),
      selectedBodyId: activeBodyId || null,
      selectedPortalId: null,
      portalPlacing: false,
      inspectedPick: null,
      generating: false,
      progress: { stage: "done", pct: 100, label: `${systemName ?? "System"} ready` }
    });

    const stage = this.viewportBridge?.getGlobeStage();
    if (stage) {
      stage.setSystem(model, activeBodyId);
      stage.flyToSystem();
    }
    if (landingMode !== "globe3d") await this.setMode(landingMode);
    clearMainTip(); // the sector map's bottom banner does not belong to the system view
  }

  private getSectorPack(): PackedGraph | undefined {
    if (this.state.viewLevel === "sector") return typeof pack !== "undefined" ? pack : undefined;
    return this.sectorPark?.pack;
  }

  /** Run a global-pack model operation against the parked sector chart. */
  private withSectorPack<T>(fn: () => T): T {
    const sector = this.getSectorPack();
    if (!sector || sector === globalThis.pack) return fn();
    const previous = globalThis.pack;
    globalThis.pack = sector;
    try {
      return fn();
    } finally {
      globalThis.pack = previous;
    }
  }

  /** Settlements and structures available for development links, across the sector chart. */
  listSettlementStructures(): Array<{
    burgId: number;
    name: string;
    structures: Array<{ id: string; structureId: string }>;
  }> {
    const sector = this.getSectorPack();
    if (!sector) return [];
    return (sector.burgs ?? [])
      .filter(burg => !burg.removed && burg.state && sector.states[burg.state]?.kingdom)
      .map(burg => ({
        burgId: burg.i,
        name: burg.name ?? `Burg ${burg.i}`,
        structures: (burg.kingdom?.structures ?? []).map(instance => ({
          id: instance.id,
          structureId: instance.structureId
        }))
      }));
  }

  /** Regenerate unlocked structures, developments, and organizations for a burg after its Reason or Tags change. */
  refreshSectorSystemSeeds(
    burgId: number,
    overrides?: { cultureRegime?: SystemCultureRegime; cultureSet?: string | null }
  ): void {
    if (this.state.generating) return;
    const sectorPack = this.getSectorPack();
    const burg = sectorPack?.burgs?.[burgId];
    if (!sectorPack || !burg || burg.removed) return;

    const originContext = extractSystemOriginContext(sectorPack, burgId);
    const rebuildPreservingLocked = (current: SystemModel): SystemModel => {
      const locked = persistedSystemOverrides(current);
      const nextOriginContext = originContext ?? current.originContext;
      const nextHook = nextOriginContext?.systemHook;
      const nextTags = nextOriginContext?.worldTags;
      const cultureRegime = overrides?.cultureRegime ?? current.cultureRegime;
      const cultureSet = overrides?.cultureSet === null ? undefined : (overrides?.cultureSet ?? current.cultureSet);
      return adoptSystem(current.homeworldSurface, {
        systemSeed: current.systemSeed,
        ...(current.societySeed !== undefined ? { societySeed: current.societySeed } : {}),
        ...(current.systemPoints !== undefined ? { systemPoints: current.systemPoints } : {}),
        ...(current.habitable !== undefined ? { habitable: current.habitable } : {}),
        ...(current.sectorProfile ? { sectorProfile: current.sectorProfile } : {}),
        ...(current.sectorPolicy ? { sectorPolicy: current.sectorPolicy } : {}),
        starClass: current.starClass,
        name: current.name,
        forceHabitable: current.forceHabitable,
        planetCount: current.planetCount,
        orbitScale: current.orbitScale,
        ...(locked.orbitOverrides ? { orbitOverrides: locked.orbitOverrides } : {}),
        ...(locked.bodyArchetypes ? { bodyArchetypes: locked.bodyArchetypes } : {}),
        ...(locked.bodyOverrides ? { bodyOverrides: locked.bodyOverrides } : {}),
        ...(locked.customBodies ? { customBodies: locked.customBodies } : {}),
        ...(locked.beltOverrides ? { beltOverrides: locked.beltOverrides } : {}),
        ...(locked.customBelts ? { customBelts: locked.customBelts } : {}),
        ...(locked.structures ? { structures: locked.structures } : {}),
        ...(locked.developments ? { developments: locked.developments } : {}),
        ...(locked.societyOverride ? { societyOverride: locked.societyOverride } : {}),
        ...(locked.routesOverride ? { routesOverride: locked.routesOverride } : {}),
        ...(locked.organizationsOverride ? { organizationsOverride: locked.organizationsOverride } : {}),
        ...(locked.charactersOverride ? { charactersOverride: locked.charactersOverride } : {}),
        ...(locked.portals.length ? { portals: locked.portals } : {}),
        ...(current.dockedVessels?.length ? { dockedVessels: current.dockedVessels } : {}),
        cultureRegime,
        ...(cultureSet !== undefined ? { cultureSet } : {}),
        coreWorlds: current.coreWorlds,
        habitabilityBoost: current.habitabilityBoost,
        localCultures: current.localCultures,
        sectorSetting: current.sectorSetting,
        ...(nextOriginContext ? { originContext: nextOriginContext } : {}),
        ...(current.originEconomy ? { originEconomy: current.originEconomy } : {}),
        ...(nextHook ? { systemHook: nextHook } : {}),
        ...(nextTags?.length ? { worldTags: nextTags } : {}),
        legacyBurg: burg,
        sectorBurgId: burgId,
        sectorFactions: sectorPack.factions ?? [],
        ...(current.isSolPreset !== undefined ? { isSolPreset: current.isSolPreset } : {})
      });
    };

    const isActiveMatch =
      Boolean(this.state.system) && (this.state.activeSystemBurgId === burgId || this.systemModelBurgId === burgId);
    if (isActiveMatch && this.state.system) {
      const nextModel = rebuildPreservingLocked(this.state.system);
      if (originContext && this.activeOriginContext) this.activeOriginContext = originContext;
      const activeBodyId =
        this.state.activeBodyId && nextModel.bodies.some(body => body.id === this.state.activeBodyId)
          ? this.state.activeBodyId
          : nextModel.homeworldId;
      this.update({
        system: nextModel,
        ...(originContext ? { systemBanner: sectorBannerLine(originContext) } : {})
      });
      this.viewportBridge?.getGlobeStage().setSystem(nextModel, activeBodyId);
    }

    const parkedSession = this.systemParks.get(burgId);
    if (parkedSession) {
      const nextModel = rebuildPreservingLocked(parkedSession.model);
      this.systemParks.set(burgId, {
        ...parkedSession,
        model: nextModel,
        ...(originContext ? { originContext } : {})
      });
    }

    const sectorSeed =
      this.sectorPark?.seed ||
      (typeof options !== "undefined" ? options?.map?.seed : undefined) ||
      this.state.sectorSeed;
    const systemSeed = `${sectorSeed}/astral/system/${burgId}`;
    const saved = this.importedSystems.get(systemSeed);
    if (saved) {
      const filterLocked = <T extends { lock?: boolean; removed?: boolean }>(items?: readonly T[]): T[] | undefined => {
        const kept = items?.filter(item => item.lock || item.removed);
        return kept?.length ? [...kept] : undefined;
      };
      const structures = filterLocked(saved.options.structures);
      const developments = filterLocked(saved.options.developments);
      const lockedOrgs =
        saved.options.organizationsOverride?.organizations.filter(org => org.lock || org.removed) ?? [];
      const lockedBldIds = new Set(lockedOrgs.flatMap(org => org.buildingIds));
      const organizationsOverride = lockedOrgs.length
        ? {
            organizations: lockedOrgs,
            buildings: (saved.options.organizationsOverride?.buildings ?? []).filter(b => lockedBldIds.has(b.id)),
            ...(saved.options.organizationsOverride?.capital
              ? { capital: saved.options.organizationsOverride.capital }
              : {})
          }
        : undefined;
      const {
        structures: _s,
        developments: _d,
        organizationsOverride: _o,
        cultureRegime: savedRegime,
        cultureSet: savedSet,
        ...restOptions
      } = saved.options;
      const cultureRegime = overrides?.cultureRegime ?? savedRegime;
      const cultureSet = overrides?.cultureSet === null ? undefined : (overrides?.cultureSet ?? savedSet);
      this.importedSystems.set(systemSeed, {
        ...saved,
        options: {
          ...restOptions,
          ...(cultureRegime !== undefined ? { cultureRegime } : {}),
          ...(cultureSet !== undefined ? { cultureSet } : {}),
          ...(structures ? { structures } : {}),
          ...(developments ? { developments } : {}),
          ...(organizationsOverride ? { organizationsOverride } : {})
        }
      });
    }
    this.syncDevelopmentEffects();
  }

  private buildSystemModelForBurg(
    burgId: number,
    sectorPack: PackedGraph | undefined = this.getSectorPack()
  ): {
    model: SystemModel;
    anchorBody: CelestialBody | null;
    activeBodyId: string;
    homeworldSurface: Surface;
    originContext: SystemOriginContext | undefined;
    saved: SectorSystem | undefined;
  } | null {
    const burg = sectorPack?.burgs?.[burgId];
    if (!burg || burg.removed || !sectorPack) return null;
    const originContext = extractSystemOriginContext(sectorPack, burgId);
    const sectorSeed =
      this.sectorPark?.seed ||
      (typeof options !== "undefined" ? options?.map?.seed : undefined) ||
      this.state.sectorSeed;
    const systemSeed = `${sectorSeed}/astral/system/${burgId}`;
    const saved = this.importedSystems.get(systemSeed);
    const originEconomy = saved?.options.originEconomy ?? originContext?.economy;
    const forceHabitable = saved?.options.forceHabitable ?? isCoreOrCapital(burg);
    const starClass = saved?.options.starClass ?? (forceHabitable ? undefined : starClassFor(burg).class);
    const systemName = saved?.name ?? burg.name ?? undefined;

    SolarSystem.initFromSeed(`${systemSeed}/astral/system`, {
      primaryType: starClass,
      systemName,
      forceHabitable,
      ...(saved?.options.planetCount !== undefined ? { planetCount: saved.options.planetCount } : {}),
      ...(saved?.options.orbitScale !== undefined ? { orbitScale: saved.options.orbitScale } : {})
    });
    const anchorBody = SolarSystem.homeworld ?? SolarSystem.bodies.find(body => isLandable(body)) ?? null;
    const homeworldSurface: Surface =
      !anchorBody || anchorBody.archetype === "terran"
        ? {
            kind: "orogen",
            spec: anchorBody
              ? bodySpec(
                  systemSeed,
                  anchorBody,
                  "preview",
                  SolarSystem.star?.primary.spectral,
                  anchorBody.orbit.periodDays
                )
              : createDefaultOrogenSpec(systemSeed, {
                  quality: "preview",
                  terrainDetail: "preview"
                })
          }
        : {
            kind: "skin",
            spec: defaultSkinSpec(
              anchorBody.archetype as SkinArchetype,
              `${systemSeed}/${anchorBody.id}`,
              anchorBody.astro
            )
          };

    const cultureRegime =
      this.sectorSystemRegimes.get(burgId) ?? saved?.options.cultureRegime ?? this.state.systemCultureRegime;
    const explicitCultureSet =
      this.sectorSystemCultureSets.get(burgId) ?? saved?.options.cultureSet ?? this.state.systemCultureSet;
    const cultureSet =
      cultureRegime === "auto"
        ? undefined
        : (explicitCultureSet ??
          defaultSystemCultureSetForRegime(cultureRegime, {
            sectorSetting: this.state.civSetting,
            originContext,
            fallback: this.state.civCultureSet
          }));
    const coreWorlds = saved?.options.coreWorlds ?? this.state.systemCoreWorlds;
    const habitabilityBoost =
      saved?.options.habitabilityBoost ??
      (this.state.systemHabitabilityBoost !== null ? this.state.systemHabitabilityBoost : undefined);
    const localCultures = saved?.options.localCultures ?? this.state.systemLocalCultures;
    const rawModel = adoptSystem(homeworldSurface, {
      systemSeed,
      systemPoints: burg.population,
      starClass,
      name: systemName,
      forceHabitable,
      habitable: systemHabitable(burg),
      cultureRegime,
      ...(cultureSet !== undefined ? { cultureSet } : {}),
      coreWorlds,
      ...(habitabilityBoost !== undefined ? { habitabilityBoost } : {}),
      ...(localCultures ? { localCultures } : {}),
      sectorSetting: this.state.civSetting,
      originContext,
      ...(originEconomy ? { originEconomy } : {}),
      ...(saved?.options.planetCount !== undefined ? { planetCount: saved.options.planetCount } : {}),
      ...(saved?.options.orbitScale !== undefined ? { orbitScale: saved.options.orbitScale } : {}),
      ...(saved?.options.orbitOverrides ? { orbitOverrides: saved.options.orbitOverrides } : {}),
      ...(saved?.options.bodyArchetypes ? { bodyArchetypes: saved.options.bodyArchetypes } : {}),
      ...(saved?.options.bodyOverrides ? { bodyOverrides: saved.options.bodyOverrides } : {}),
      ...(saved?.options.customBodies ? { customBodies: saved.options.customBodies } : {}),
      ...(saved?.options.beltOverrides ? { beltOverrides: saved.options.beltOverrides } : {}),
      ...(saved?.options.customBelts ? { customBelts: saved.options.customBelts } : {}),
      ...(saved?.options.structures ? { structures: saved.options.structures } : {}),
      ...(saved?.options.developments ? { developments: saved.options.developments } : {}),
      legacyBurg: burg,
      dockedVessels: this.dockedVesselsForBurg(burgId),
      ...(saved?.options.societySeed !== undefined ? { societySeed: saved.options.societySeed } : {}),
      ...(saved?.options.societyOverride !== undefined ? { societyOverride: saved.options.societyOverride } : {}),
      ...(saved?.options.routesOverride !== undefined ? { routesOverride: saved.options.routesOverride } : {}),
      ...(saved?.options.organizationsOverride !== undefined
        ? { organizationsOverride: saved.options.organizationsOverride }
        : {}),
      ...(saved?.options.factionsOverride !== undefined ? { factionsOverride: saved.options.factionsOverride } : {}),
      ...(saved?.options.charactersOverride !== undefined
        ? { charactersOverride: saved.options.charactersOverride }
        : {}),
      sectorBurgId: burgId,
      sectorFactions: sectorPack.factions ?? [],
      ...(saved?.options.portals?.length ? { portals: saved.options.portals } : {})
    });
    const model =
      rawModel.developments.length > 0 || rawModel.developmentTombstones?.length || saved?.options.developments
        ? rawModel
        : seedSystemDevelopments(rawModel, { ...burg, spaceportTier: spaceportTierFor(burg) });
    const activeBodyId = anchorBody?.id ?? model.homeworldId;
    return { model, anchorBody, activeBodyId, homeworldSurface, originContext, saved };
  }

  private parkActiveSectorHydratedModel(nextBurgId: number): void {
    if (
      this.state.viewLevel !== "sector" ||
      !this.state.system ||
      this.state.activeSystemBurgId === null ||
      this.state.activeSystemBurgId === nextBurgId
    ) {
      return;
    }
    const prevId = this.state.activeSystemBurgId;
    const existing = this.systemParks.get(prevId);
    this.systemParks.set(prevId, {
      model: this.state.system,
      activeBodyId: existing?.activeBodyId ?? this.state.activeBodyId ?? this.state.system.homeworldId,
      parked: existing?.parked ?? new Map(this.parked),
      originContext: existing?.originContext ?? this.activeOriginContext,
      pinned: existing?.pinned ?? [...this.state.pinned]
    });
  }

  /**
   * Build the system model for a burg without leaving the current view: the System Editor's table
   * tabs read it while the sector map stays put. The next enterSystemFromSector reuses this model,
   * keeping any edits made through the tabs.
   */
  ensureSystemModel(burgId: number): void {
    if (this.state.generating) return;
    if (this.state.system && this.state.activeSystemBurgId === burgId) return; // already hydrated
    if (typeof pack === "undefined" || !pack?.burgs?.[burgId] || pack.burgs[burgId]!.removed) return;
    this.parkActiveSectorHydratedModel(burgId);

    // a parked session owns a model for this system already: the next entry restores it fully
    const parkedSession = this.systemParks.get(burgId);
    if (parkedSession) {
      const syncedModel = syncModelSectorOrgs(
        syncModelDockedVessels(parkedSession.model, this.dockedVesselsForBurg(burgId)),
        burgId,
        pack.factions ?? []
      );
      parkedSession.model = syncedModel;
      this.systemModelBurgId = burgId;
      this.update({
        system: syncedModel,
        activeBodyId: parkedSession.activeBodyId || syncedModel.homeworldId || null,
        activeSystemBurgId: burgId,
        systemBanner: sectorBannerLine(parkedSession.originContext)
      });
      return;
    }

    const built = this.buildSystemModelForBurg(burgId, pack);
    if (!built) return;
    const { model, anchorBody, activeBodyId, homeworldSurface, originContext, saved } = built;
    const effectiveAnchor = model.bodies.find(body => body.id === activeBodyId) ?? anchorBody;
    const forceHabitable = model.forceHabitable ?? true;
    const cultureRegime = model.cultureRegime ?? this.state.systemCultureRegime;
    const cultureSet = model.cultureSet;
    const coreWorlds = model.coreWorlds ?? this.state.systemCoreWorlds;
    const habitabilityBoost = model.habitabilityBoost ?? null;
    const localCultures = model.localCultures ?? this.state.systemLocalCultures;
    this.systemModelBurgId = burgId;
    this.update({
      ...(homeworldSurface.kind === "orogen" ? { spec: homeworldSurface.spec } : {}),
      planetType: (effectiveAnchor?.archetype === "gas_giant" ? "terran" : effectiveAnchor?.archetype) ?? "terran",
      system: model,
      activeBodyId: activeBodyId || null,
      activeSystemBurgId: burgId,
      systemForceHabitable: forceHabitable,
      systemPlanetCount: saved?.options.planetCount ?? null,
      systemOrbitScale: saved?.options.orbitScale ?? 1,
      systemCultureRegime: cultureRegime,
      systemCultureSet: cultureSet,
      systemCoreWorlds: coreWorlds,
      systemHabitabilityBoost: habitabilityBoost,
      systemLocalCultures: localCultures,
      systemBanner: sectorBannerLine(originContext)
    });
  }

  /** Return to the 2D Star Sector chart, parking the active system session if any. */
  async returnToSector(): Promise<void> {
    if (this.state.generating) return;
    if (this.state.viewLevel === "sector") return;
    const returningBurgId = this.state.activeSystemBurgId;
    if (this.state.mode === "chart2d") {
      this.update({ mode: "globe3d" });
      await this.viewportBridge?.setMode("globe3d");
    }

    if (this.state.activeSystemBurgId !== null && this.state.system) {
      const activeId = this.state.activeBodyId ?? this.state.system.homeworldId;
      if (activeId && this.state.world) this.parkCurrent(activeId);
      this.systemParks.set(this.state.activeSystemBurgId, {
        model: this.state.system,
        activeBodyId: activeId,
        parked: new Map(this.parked),
        originContext: this.activeOriginContext,
        pinned: [...this.state.pinned]
      });
    }

    if (!this.sectorPark) {
      await this.generateSector();
      return;
    }

    const park = this.sectorPark;
    this.viewportBridge?.getGlobeStage().clearSystem();
    this.viewportBridge?.clearWorld();
    if (this.state.mode !== "map2d") this.update({ mode: "map2d" });
    await this.viewportBridge?.setMode("map2d");

    const hasDom = typeof document !== "undefined" && Boolean(document.getElementById("map"));
    if (hasDom) {
      resetZoom(0);
      undraw();
    }
    globalThis.grid = park.grid;
    globalThis.pack = park.pack;
    globalThis.options = park.options;
    globalThis.styles = park.styles;
    const system = this.state.system;
    // auto systems are top-down: world/region edits never write back to the sector burg
    const autoSystem = (system?.coreWorlds ?? "auto") === "auto";
    if (!autoSystem && system?.societyOverride && system.society && returningBurgId !== null) {
      const totals = societyTotals(system.society);
      const burg = globalThis.pack.burgs?.[returningBurgId];
      if (burg) {
        const points = pointsForPeople(burg, totals.people, system.society.settingId, system.society.regime);
        burg.population = Math.round(points * 1e4) / 1e4;
        system.systemPoints = burg.population;
        Pack.markChanged();
      }
    }
    setAstralView(true);
    await this.setHaloSafe(true);
    if (hasDom) {
      Styles.set(park.styles);
      Styles.writeAll();
      if (park.layers && typeof Layers !== "undefined") Layers.restore(park.layers);
      applyGraphSize();
      Hatches.sync();
      Layers.drawAll();
      fitMapToScreen();
      invokeActiveZooming();
    }

    this.update({
      viewLevel: "sector",
      mode: "map2d",
      world: null,
      system: null,
      activeBodyId: null,
      selectedBodyId: null,
      inspectedPick: null,
      systemBanner: "",
      hasSector: true
    });
  }

  /** Jump directly to a standalone 3D Orogen V2 planet workflow, bypassing or parking the sector. */
  async focusOnSingleWorld(): Promise<void> {
    if (this.state.generating) return;
    if (this.state.viewLevel === "sector" && typeof pack !== "undefined" && pack?.burgs?.length) {
      this.captureSectorPark();
    }
    this.activeOriginContext = undefined;
    setAstralView(false);
    await this.setHaloSafe(false);
    this.update({
      viewLevel: "planet",
      mode: "globe3d",
      activeSystemBurgId: null,
      planetType: "terran",
      inspectedPick: null
    });
    await this.viewportBridge?.setMode("globe3d");
    await this.generateWorld();
  }

  /** Navigate directly via the drawer scale bar (`Sector ▸ System ▸ World`). */
  async setScale(target: ViewScaleLevel): Promise<void> {
    if (target === this.state.viewLevel || this.state.generating) return;
    if (target === "sector") {
      await this.returnToSector();
      return;
    }
    if (target === "system") {
      if (this.state.viewLevel === "sector") {
        if (this.state.selectedSystemBurgId !== null) {
          await this.enterSystemFromSector(this.state.selectedSystemBurgId);
        } else if (this.state.activeSystemBurgId !== null) {
          await this.enterSystemFromSector(this.state.activeSystemBurgId);
        }
        return;
      }
      await this.zoomToSystem();
      return;
    }
    if (this.state.viewLevel === "system") {
      const targetId = this.state.selectedBodyId ?? this.state.activeBodyId ?? this.state.system?.homeworldId;
      const target = targetId ? this.state.system?.bodies.find(b => b.id === targetId) : undefined;
      if (this.state.world && (!target || target.id === this.state.activeBodyId)) {
        this.returnToPlanet();
      } else if (target && isLandable(target)) {
        await this.openBody(target.id);
      } else if (this.state.system?.homeworldId) {
        await this.openBody(this.state.system.homeworldId);
      }
      return;
    }
    await this.focusOnSingleWorld();
  }

  private captureSectorPark(): void {
    if (typeof grid === "undefined" || typeof pack === "undefined" || typeof options === "undefined") return;
    this.sectorPark = {
      grid: globalThis.grid,
      pack: globalThis.pack,
      options: structuredClone(options),
      styles: structuredClone(globalThis.styles ?? ({} as StylesData)),
      layers: typeof Layers !== "undefined" ? Layers.state : undefined,
      seed: options.map?.seed || this.state.sectorSeed
    };
  }

  private async setHaloSafe(on: boolean): Promise<void> {
    if (typeof document === "undefined") return;
    const { setHaloOwnedByBorders } = await import("@/renderers/performance");
    setHaloOwnedByBorders(on);
  }

  setSystemToggle(patch: Partial<SystemToggles>): void {
    const systemToggles = { ...this.state.systemToggles, ...patch };
    this.update({ systemToggles });
    this.viewportBridge?.getGlobeStage().setSystemToggles(systemToggles);
  }

  /** Scrub the system clock (years since the epoch). */
  setSystemTime(years: number): void {
    const clamped = Math.max(0, Math.min(100, years));
    this.update({ systemTime: clamped });
    this.viewportBridge?.getGlobeStage().setSystemTime(clamped);
  }

  /** The layer's clock, reported while motion runs; it is the source, so no stage call. */
  syncSystemTime(years: number): void {
    this.update({ systemTime: years });
  }

  setSystemMotion(on: boolean): void {
    this.update({ systemMotion: on });
    this.viewportBridge?.getGlobeStage().setSystemMotion(on);
  }

  setChartToggle(patch: Partial<ChartToggles>): void {
    const chartToggles = { ...this.state.chartToggles, ...patch };
    this.update({ chartToggles });
    this.chartStage()?.setToggles(chartToggles);
  }

  fitChart(): void {
    this.chartStage()?.fit();
  }

  /** Clear whatever the chart had selected: a background click. */
  clearChartSelection(): void {
    this.update({ selectedBodyId: null, selectedPortalId: null, inspectedPick: null });
  }

  /** The chart stage, when the bridge provides one; test bridges may not. */
  private chartStage(): SystemChartStage | undefined {
    const bridge = this.viewportBridge as { getChartStage?: () => SystemChartStage | undefined } | null | undefined;
    return bridge && typeof bridge.getChartStage === "function" ? bridge.getChartStage() : undefined;
  }

  /** Feed the chart stage the current model and the real maps that are loaded right now. */
  private syncChart(): void {
    const stage = this.chartStage();
    if (!stage) return;
    const model = this.state.system;
    const packs = this.loadedWorldPacks();
    const mappedKeys = [...packs.keys()].sort().join(",");
    if (
      this.lastChartSync?.model !== model ||
      this.lastChartSync?.mode !== this.state.mode ||
      this.lastChartSync?.mappedKeys !== mappedKeys
    ) {
      this.lastChartSync = { model, mode: this.state.mode, mappedKeys };
      if (model) stage.setModel(model, packs);
    }
    // painted on demand and cached; the stage re-renders only when a thumbnail actually changed
    stage.setThumbnails(this.chartThumbnails(model, packs));
    stage.setSelection(this.state.selectedBodyId);
    stage.setSelectedPortal(this.state.selectedPortalId);
    stage.setPlacing(this.state.portalPlacing);
  }

  /** Receive a baked 2:1 equirectangular preview from the 3D survey and project its orthographic disc for the 2D chart. */
  setBodyPreview(
    systemSeed: string,
    bodyId: string,
    equirectCanvas: HTMLCanvasElement,
    centerLonDeg: number,
    previewKey: string,
    terrain?: OrogenRegionRaster
  ): void {
    const key = sectorKey(systemSeed, bodyId);
    this.bodyEquirectPreviews.delete(key);
    this.bodyEquirectPreviews.set(key, { key: previewKey, canvas: equirectCanvas, centerLonDeg, terrain });
    if (this.bodyEquirectPreviews.size > 64) {
      const oldest = this.bodyEquirectPreviews.keys().next().value;
      if (oldest !== undefined) this.bodyEquirectPreviews.delete(oldest);
    }

    const disc = projectEquirectToOrthographic(equirectCanvas, 128, { centerLonDeg, tiltDeg: 12 });
    const url = canvasToPngDataUrl(disc);
    if (url) {
      this.bodyPreviews.delete(key);
      this.bodyPreviews.set(key, { key: previewKey, url });
      if (this.bodyPreviews.size > 96) {
        const oldest = this.bodyPreviews.keys().next().value;
        if (oldest !== undefined) this.bodyPreviews.delete(oldest);
      }
    }

    if (terrain && this.state.system?.systemSeed === systemSeed) {
      const bodySociety = this.state.system.society?.bodies[bodyId];
      if (
        bodySociety &&
        !bodySociety.regionMapAuthored &&
        !bodySociety.regionMap?.measured &&
        bodySociety.regionMap?.terrainSource !== "orogen"
      ) {
        const next = updateModelBodyRegion(this.state.system, bodyId, { orogen: terrain, authored: false });
        if (next !== this.state.system) this.update({ system: next });
      }
    }
    if (this.state.system?.systemSeed === systemSeed) this.syncChart();
  }

  private materializedWorldFor(bodyId: string): PlanetWorldData | undefined {
    if (this.state.world && this.state.activeBodyId === bodyId) return this.state.world;
    return this.parked.get(bodyId)?.world;
  }

  private cachedEquirectForWorld(world: PlanetWorldData): {
    canvas: HTMLCanvasElement;
    centerLonDeg: number;
    terrain: OrogenRegionRaster;
  } {
    const existing = this.worldEquirectCache.get(world);
    if (existing) return existing;
    const entry = {
      canvas: paintWorldCanvas(world, 512),
      centerLonDeg: worldCenterLonDeg(world),
      terrain: extractRegionTerrainRaster(world)
    };
    this.worldEquirectCache.set(world, entry);
    return entry;
  }

  private hydrateRegionMapFromWorld(bodyId: string, world: PlanetWorldData): void {
    const model = this.state.system;
    const bodySociety = model?.society?.bodies[bodyId];
    if (
      !model ||
      !bodySociety ||
      bodySociety.regionMapAuthored ||
      bodySociety.regionMap?.measured ||
      bodySociety.regionMap?.terrainSource === "orogen"
    ) {
      return;
    }
    const next = updateModelBodyRegion(model, bodyId, {
      orogen: this.cachedEquirectForWorld(world).terrain,
      authored: false
    });
    if (next !== model) this.update({ system: next });
  }

  /** Cached Orogen terrain raster for `bodyId` (materialized world or 512px background survey). */
  getBodyTerrainRaster(bodyId: string): OrogenRegionRaster | undefined {
    const world = this.materializedWorldFor(bodyId);
    if (world) return this.cachedEquirectForWorld(world).terrain;
    const systemSeed = this.state.system?.systemSeed;
    if (!systemSeed) return undefined;
    return this.bodyEquirectPreviews.get(sectorKey(systemSeed, bodyId))?.terrain;
  }

  /** Project the cached 512px equirectangular preview onto Natural Earth 1 for the Region Map. */
  getRegionBackgroundUrl(bodyId: string, width = 620, height = 320): string | undefined {
    const world = this.materializedWorldFor(bodyId);
    let source: { key: string; canvas: HTMLCanvasElement; centerLonDeg: number } | undefined;
    if (world) {
      const entry = this.cachedEquirectForWorld(world);
      source = { key: world.cacheKey, canvas: entry.canvas, centerLonDeg: entry.centerLonDeg };
    } else {
      const systemSeed = this.state.system?.systemSeed;
      if (systemSeed) source = this.bodyEquirectPreviews.get(sectorKey(systemSeed, bodyId));
    }
    if (!source) return undefined;
    const cacheKey = `${source.key}:${Math.round(source.centerLonDeg * 100)}:${width}x${height}`;
    const cached = this.naturalEarthCache.get(cacheKey);
    if (cached) return cached;
    const projected = projectEquirectToNaturalEarth1(source.canvas, width, height, {
      centerLonDeg: source.centerLonDeg
    });
    const url = canvasToPngDataUrl(projected);
    if (!url) return undefined;
    this.naturalEarthCache.set(cacheKey, url);
    if (this.naturalEarthCache.size > 64) {
      const oldest = this.naturalEarthCache.keys().next().value;
      if (oldest !== undefined) this.naturalEarthCache.delete(oldest);
    }
    return url;
  }

  /** Painted orthographic disc thumbnails for the chart: mapped worlds, gas/ice giants, and terrain-only previews. */
  private chartThumbnails(model: SystemModel | null, packs: Map<string, PackedGraph>): Map<string, string> {
    const worlds = new Map<string, PlanetWorldData>();
    if (this.state.world && this.state.activeBodyId) worlds.set(this.state.activeBodyId, this.state.world);
    for (const parked of this.parked.values()) worlds.set(parked.bodyId, parked.world);

    const thumbnails = new Map<string, string>();
    for (const [bodyId, world] of worlds) {
      if (!packs.has(bodyId)) continue;
      const cached = this.thumbnailCache.get(bodyId);
      let url: string | null | undefined = cached?.world === world ? cached.url : undefined;
      if (!url) {
        url = canvasToPngDataUrl(paintWorldDiscCanvas(world, 128));
        if (!url) continue; // no 2D canvas in this DOM (unit tests); the swatch disc stands in
        this.thumbnailCache.set(bodyId, { world, url });
      }
      thumbnails.set(bodyId, url);
    }
    for (const bodyId of this.thumbnailCache.keys()) {
      if (!thumbnails.has(bodyId)) this.thumbnailCache.delete(bodyId);
    }

    if (model) {
      for (const body of model.bodies) {
        if (thumbnails.has(body.id)) continue;
        if (isGiantBody(body)) {
          const variant = gasGiantVariantFor(body);
          const cacheKey = `${body.id}:${variant}`;
          let url: string | null | undefined = this.giantThumbnailCache.get(cacheKey);
          if (!url) {
            url = canvasToPngDataUrl(paintGasGiantDisc(body.id, variant, 128));
            if (url) this.giantThumbnailCache.set(cacheKey, url);
          }
          if (url) thumbnails.set(body.id, url);
          continue;
        }
        if (!isLandable(body)) continue;
        const preview = this.bodyPreviews.get(sectorKey(model.systemSeed, body.id));
        if (!preview) continue;
        const surface = surfaceForBody(model, body, "preview");
        if (surface && surfacePreviewKey(surface) === preview.key) {
          thumbnails.set(body.id, preview.url);
        }
      }
    }
    return thumbnails;
  }

  /** The real maps loaded right now: the active world's ambient pack and every parked world. */
  private loadedWorldPacks(): Map<string, PackedGraph> {
    const packs = new Map<string, PackedGraph>();
    if (this.state.world && this.state.activeBodyId && typeof pack !== "undefined" && pack?.cells) {
      packs.set(this.state.activeBodyId, pack);
    }
    for (const [bodyId, parked] of this.parked) packs.set(bodyId, parked.pack);
    return packs;
  }

  setSurveyProgress(done: number, total: number): void {
    this.update({ survey: total > 0 ? { done, total } : null });
  }

  setSelectedBody(bodyId: string | null): void {
    this.update({ selectedBodyId: bodyId });
  }

  setStoryBundle(bundle: StoryBundle | null, mode?: StoryShellMode): void {
    const nextMode = mode ?? (bundle ? (bundle.meta.playOnly ? "cover" : this.state.storyMode) : "off");
    this.update({ storyBundle: bundle, storyMode: nextMode });
  }

  setScriptWorkspace(workspace: ScriptWorkspaceBundle | null): void {
    this.update({ scriptWorkspace: workspace });
  }

  setStoryMode(mode: StoryShellMode): void {
    this.update({ storyMode: mode });
  }

  /** Select a body in the 3D System Orrery, show its card, and fly the camera to it without generating it. */
  focusBody(bodyId: string): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const body = model.bodies.find(entry => entry.id === bodyId);
    if (!body) return;
    this.update({ selectedBodyId: body.id, inspectedPick: null });
    if (this.state.mode === "chart2d") return; // the chart selects; nothing flies
    this.viewportBridge?.getGlobeStage().focusSystemBody(body.id);
  }

  /** Select any system node (body, belt, structure, or docked vessel), focusing its body or host body when applicable. */
  focusNode(nodeId: string): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    if (model.bodies.some(entry => entry.id === nodeId)) {
      this.focusBody(nodeId);
      return;
    }
    const structure = model.structures.find(entry => entry.id === nodeId);
    const vessel = model.dockedVessels?.find(entry => entry.id === nodeId && entry.location.kind === "system");
    const isBelt = model.belts.some(entry => entry.id === nodeId);
    if (!structure && !vessel && !isBelt) return;
    this.update({ selectedBodyId: nodeId, selectedPortalId: null, inspectedPick: null });
    const bodyHostId =
      structure?.anchor.type === "body"
        ? structure.anchor.parentId
        : vessel?.location.kind === "system" && vessel.location.anchor.type === "body"
          ? vessel.location.anchor.parentId
          : null;
    if (this.state.mode !== "chart2d" && bodyHostId) {
      this.viewportBridge?.getGlobeStage().focusSystemBody(bodyHostId);
    }
  }

  /** Open a portal's inspector row: rename or remove the chord. */
  setSelectedPortal(portalId: string | null): void {
    this.update({ selectedPortalId: portalId, selectedBodyId: null, inspectedPick: null });
  }

  /** Start or stop two-click portal placement on the chart. */
  setPortalPlacing(on: boolean): void {
    if (on && (this.state.viewLevel !== "system" || this.state.mode !== "chart2d" || this.state.generating)) return;
    this.update({ portalPlacing: on, selectedPortalId: null });
    this.viewportBridge?.getChartStage()?.setPlacing(on);
  }

  addPortal(fromBodyId: string, toBodyId: string, opts: { lock?: boolean } = {}): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const known = (id: string) => model.bodies.some(body => body.id === id);
    if (!known(fromBodyId) || !known(toBodyId) || fromBodyId === toBodyId) return;
    const duplicate = model.portals.some(
      portal =>
        (portal.fromBodyId === fromBodyId && portal.toBodyId === toBodyId) ||
        (portal.fromBodyId === toBodyId && portal.toBodyId === fromBodyId)
    );
    if (duplicate) return;
    const portal: SystemPortal = {
      id: `portal-${Math.random().toString(36).slice(2, 8)}`,
      fromBodyId,
      toBodyId,
      ...((opts.lock ?? true) ? { lock: true } : {})
    };
    this.update({ system: updateModelPortals(model, [...model.portals, portal]), portalPlacing: false });
    this.viewportBridge?.getChartStage()?.setPlacing(false);
  }

  renamePortal(portalId: string, name: string): void {
    this.updatePortal(portalId, { name });
  }

  updatePortal(
    portalId: string,
    patch: { fromBodyId?: string; toBodyId?: string; name?: string; lock?: boolean }
  ): void {
    const model = this.state.system;
    if (!model) return;
    const known = new Set(model.bodies.map(b => b.id));
    this.update({
      system: updateModelPortals(
        model,
        model.portals.map(portal => {
          if (portal.id !== portalId) return portal;
          const fromBodyId = patch.fromBodyId && known.has(patch.fromBodyId) ? patch.fromBodyId : portal.fromBodyId;
          const toBodyId = patch.toBodyId && known.has(patch.toBodyId) ? patch.toBodyId : portal.toBodyId;
          if (fromBodyId === toBodyId) return portal;
          const trimmed = patch.name !== undefined ? patch.name.trim() : portal.name;
          const lock = patch.lock !== undefined ? patch.lock : portal.lock;
          return {
            id: portal.id,
            fromBodyId,
            toBodyId,
            ...(trimmed ? { name: trimmed } : {}),
            ...(lock ? { lock: true } : {})
          };
        })
      )
    });
  }

  removePortal(portalId: string): void {
    const model = this.state.system;
    if (!model) return;
    this.update({
      system: updateModelPortals(
        model,
        model.portals.filter(portal => portal.id !== portalId)
      ),
      selectedPortalId: null
    });
  }

  /** Apply fine-grained physical/orbital parameter edits to one planet or moon in the active system. */
  setSystemBodyParams(bodyId: string, patch: BodyParamOverride): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateModelBodyParams(model, bodyId, patch);
    if (next === model) return;
    const activeBodyId = this.state.activeBodyId ?? next.homeworldId;
    this.update({ system: next });
    this.viewportBridge?.getGlobeStage().setSystem(next, activeBodyId);
  }

  /** Apply authored culture edits to the active system and redraw the chart/inspector. */
  setSystemCultures(cultures: SystemCultureRecord[]): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateModelSystemCultures(model, cultures);
    this.update({ system: next });
  }

  /** Apply authored polity/claim edits on system bodies, belts, or structures. */
  setSystemPolities(patch: {
    bodies?: Record<string, BodySociety>;
    belts?: Record<string, BeltSociety>;
    structures?: Record<string, StructureSociety>;
  }): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateModelSystemPolities(model, patch);
    this.update({ system: next });
  }

  /** Replace or reset system-level 10x Pathfinder organizations; `null` regenerates unlocked entries. */
  setSystemOrganizations(organizations: SystemDowntimeState | null): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    let next = updateModelOrganizations(model, organizations);
    if (organizations === null) {
      const burgId = this.state.activeSystemBurgId ?? next.originContext?.burgId ?? null;
      const sectorPack = this.getSectorPack();
      if (burgId && sectorPack) {
        next = syncModelSectorOrgs(next, burgId, sectorPack.factions ?? []);
      }
    }
    this.update({ system: next });
    const activeBodyId = this.state.activeBodyId ?? next.homeworldId;
    this.viewportBridge?.getGlobeStage().setSystem(next, activeBodyId);
  }

  /** Reconcile active Sector Organizations onto the current system model's unlocked Main World entries. */
  syncSystemSectorOrgs(): void {
    const model = this.state.system;
    const burgId = this.state.activeSystemBurgId ?? model?.originContext?.burgId ?? null;
    const sectorPack = this.getSectorPack();
    if (!model || !burgId || !sectorPack || this.state.generating) return;
    const next = syncModelSectorOrgs(model, burgId, sectorPack.factions ?? []);
    if (next === model) return;
    this.update({ system: next });
  }

  /** Return Sector Organizations from the active Sector pack (`[]` outside sector/world contexts). */
  getSectorFactions(): readonly Faction[] {
    return this.getSectorPack()?.factions ?? [];
  }

  /** Add a Sector Organization to the parked Sector pack while a system view is active. */
  createSectorFaction(params: Partial<Faction>): Faction | undefined {
    if (!this.getSectorPack()) return undefined;
    return this.withSectorPack(() => Factions.add(params));
  }

  /** Replace or reset system-level characters; `null` regenerates unlocked entries. */
  setSystemCharacters(characters: SystemCharacterRecord[] | null): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateModelCharacters(model, characters);
    this.update({ system: next });
    const activeBodyId = this.state.activeBodyId ?? next.homeworldId;
    this.viewportBridge?.getGlobeStage().setSystem(next, activeBodyId);
  }

  /** Override the estimated population of worlds, belts or structures. */
  setSystemPopulations(patch: {
    bodies?: Record<string, number>;
    belts?: Record<string, number>;
    structures?: Record<string, number>;
  }): void {
    const model = this.state.system;
    if (!model || this.state.generating || isTopDownPopulation(model.coreWorlds, model.society?.requestedRegime))
      return;
    const next = updateModelSystemPopulations(model, patch);
    this.update({ system: next });
  }

  /** Edit one world's, belt's or structure's share of the system population. */
  setSystemPopulationShare(patch: { kind: "body" | "belt" | "structure"; id: string; share: number }): void {
    const model = this.state.system;
    if (
      !model?.society ||
      this.state.generating ||
      !isTopDownPopulation(model.coreWorlds, model.society.requestedRegime)
    )
      return;
    const next = updateModelSystemPopulationShares(model, {
      ...patch,
      share: Math.max(0, Math.min(1, patch.share))
    });
    if (next !== model) this.update({ system: next });
  }

  /** Move the sector burg's total; every world, belt, structure and region keeps its share. */
  setSystemPopulationTotal(burgId: number, people: number): void {
    if (!Number.isFinite(people) || people < 0) return;
    if (typeof pack === "undefined" || !pack?.burgs?.[burgId]) return;
    if (!this.isSystemPopulationTopDown(burgId)) return;
    const current = this.state.system;
    const active = this.state.activeSystemBurgId === burgId;
    const meta = this.getSystemSocietyMeta(burgId);
    const settingId = active ? current?.society?.settingId : meta?.settingId;
    const regime = active ? current?.society?.regime : meta?.regime;
    const burg = pack.burgs[burgId]!;
    const points = pointsForPeople(burg, people, settingId, regime);
    burg.population = Math.round(points * 1e4) / 1e4;
    Pack.markChanged();
    this.ensureSystemModel(burgId);
    const model = this.state.system;
    if (!model?.society) return;
    const total = peopleOf(burg, model.society.settingId, model.society.regime);
    this.update({
      system: updateModelSystemPopulationTotal({ ...model, systemPoints: burg.population }, total)
    });
  }

  /** Edit one region's share of its world's population. */
  setSystemRegionPopulationShare(bodyId: string, regionId: string, share: number): void {
    const model = this.state.system;
    if (
      !model?.society ||
      this.state.generating ||
      !isTopDownPopulation(model.coreWorlds, model.society.requestedRegime)
    )
      return;
    const next = updateModelRegionPopulationShares(model, bodyId, regionId, Math.max(0, Math.min(1, share)));
    if (next !== model) this.update({ system: next });
  }

  /** Edit one region's head count in a bottom-up system; every parent total and share follows. */
  setSystemRegionPopulation(bodyId: string, regionId: string, people: number): void {
    const model = this.state.system;
    if (
      !model?.society ||
      this.state.generating ||
      isTopDownPopulation(model.coreWorlds, model.society.requestedRegime)
    )
      return;
    if (!Number.isFinite(people) || people < 0) return;
    const next = updateModelRegionPopulation(model, bodyId, regionId, people);
    if (next !== model) this.update({ system: next });
  }

  /** Promote, regenerate or author one world's RegionMap. */
  setSystemBodyRegion(bodyId: string, patch: BodyRegionPatch): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const needsTerrain =
      patch.orogen === undefined &&
      (patch.detail !== undefined || patch.burgs !== undefined || patch.landBias !== undefined);
    const effectivePatch = needsTerrain ? { ...patch, orogen: this.getBodyTerrainRaster(bodyId) } : patch;
    const next = updateModelBodyRegion(model, bodyId, effectivePatch);
    if (next !== model) this.update({ system: next });
  }

  /** Append a user-authored planet to the active system. */
  addSystemPlanet(): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = addModelPlanet(model);
    if (next !== model) this.applySystemNodeChange(next, next.bodies.at(-1)?.id ?? null);
  }

  /** Append a user-authored moon to `parentId`. */
  addSystemMoon(parentId: string): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = addModelMoon(model, parentId);
    if (next !== model) this.applySystemNodeChange(next, next.bodies.at(-1)?.id ?? null);
  }

  /** Delete a planet or moon; the homeworld is protected. */
  removeSystemBody(bodyId: string): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = removeModelBody(model, bodyId);
    if (next === model) return;
    const activeBodyId =
      this.state.activeBodyId && this.state.activeBodyId !== bodyId ? this.state.activeBodyId : next.homeworldId;
    const selectedBodyId = this.state.selectedBodyId === bodyId ? next.homeworldId : this.state.selectedBodyId;
    this.update({ system: next, activeBodyId, selectedBodyId });
    this.viewportBridge?.getGlobeStage().setSystem(next, activeBodyId);
  }

  /** Replace the active system's delta-V routes, or pass null to reset back to procedural lanes. */
  setSystemRoutes(routes: SystemRoute[] | null): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateModelRoutes(model, routes);
    this.update({ system: next });
  }

  private applySystemNodeChange(next: SystemModel, fallbackSelectId?: string | null): void {
    const activeBodyId = this.state.activeBodyId ?? next.homeworldId;
    const selectedBodyId = fallbackSelectId !== undefined ? fallbackSelectId : this.state.selectedBodyId;
    this.update({ system: next, selectedBodyId });
    this.viewportBridge?.getGlobeStage().setSystem(next, activeBodyId);
  }

  /** Add a custom asteroid belt to the active system. */
  addSystemBelt(input: Omit<Belt, "id"> & { id?: string }): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = addModelBelt(model, input);
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Update a procedural or custom asteroid belt's parameters. */
  updateSystemBelt(beltId: string, patch: BeltOverride): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateModelBelt(model, beltId, patch);
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Remove a custom belt or tombstone a procedural belt. */
  removeSystemBelt(beltId: string): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = removeModelBelt(model, beltId);
    if (next !== model) {
      const clearSel = this.state.selectedBodyId === beltId ? null : undefined;
      this.applySystemNodeChange(next, clearSel);
    }
  }

  /** Restore any tombstoned procedural asteroid belts. */
  restoreSystemBelts(): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = restoreProceduralBelts(model);
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Add a user-authored station, Orbital, Ringworld, or Dyson structure. */
  addSystemStructure(input: AddStructureInput): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = addModelStructure(model, input);
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Update an existing artificial structure in the active system. */
  updateSystemStructure(
    structureId: string,
    patch: Partial<SystemStructure> | ((current: SystemStructure) => SystemStructure)
  ): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateModelStructure(model, structureId, patch);
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Remove an artificial structure from the active system. */
  removeSystemStructure(structureId: string): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = removeModelStructure(model, structureId);
    if (next !== model) {
      const clearSel = this.state.selectedBodyId === structureId ? null : undefined;
      this.applySystemNodeChange(next, clearSel);
    }
  }

  /** Add a location-anchored development to the active system. */
  addSystemDevelopment(input: AddDevelopmentInput): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = addDevelopment(model, input);
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Update a development in the active system. */
  updateSystemDevelopment(id: string, patch: Partial<Omit<SystemDevelopment, "id">>): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateDevelopment(model, id, patch);
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Remove a development from the active system. */
  removeSystemDevelopment(id: string): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = removeDevelopment(model, id);
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Adopt a system burg's legacy FMG installation flags as development records. */
  adoptLegacySystemDevelopments(burgId: number): void {
    const model = this.state.system;
    const burg = this.getSectorPack()?.burgs[burgId];
    if (!model || !burg || this.state.generating) return;
    const next = adoptLegacyInstallations(model, { ...burg, spaceportTier: spaceportTierFor(burg) });
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Link one development to an existing PF2e settlement structure. */
  linkSystemDevelopment(developmentId: string, burgId: number, structureInstanceId: string): string | null {
    const model = this.state.system;
    const burg = this.getSectorPack()?.burgs[burgId];
    if (!model) return "No active system";
    if (!burg?.kingdom?.structures.some(structure => structure.id === structureInstanceId)) {
      return "Unknown settlement structure";
    }
    const next = updateDevelopment(model, developmentId, {
      kingdomLink: { burgId, structureInstanceId }
    });
    if (next === model) return "Could not link that development";
    this.applySystemNodeChange(next);
    return null;
  }

  /** Clear a development's optional settlement link. */
  unlinkSystemDevelopment(developmentId: string): void {
    const model = this.state.system;
    if (!model || this.state.generating) return;
    const next = updateDevelopment(model, developmentId, { kingdomLink: undefined });
    if (next !== model) this.applySystemNodeChange(next);
  }

  /** Create the development's suggested PF2e structure in a settlement, then link it. */
  createSettlementStructureForDevelopment(developmentId: string, burgId: number): string | null {
    const model = this.state.system;
    const development = model?.developments.find(entry => entry.id === developmentId);
    const def = development ? developmentDef(development.defId) : undefined;
    const structureId = def?.kingdomStructureId;
    if (!model || !development) return "Unknown development";
    if (!structureId) return "This development has no settlement structure mapping";
    const sector = this.getSectorPack();
    const burg = sector?.burgs[burgId];
    const state = burg?.state ? sector?.states[burg.state] : undefined;
    if (!burg) return "Unknown settlement";
    if (!state?.kingdom) return "Found a kingdom first";
    const structure = STRUCTURES_BY_ID[structureId];
    if (!structure) return "Unknown settlement structure";
    const settlement = this.withSectorPack(() => Kingdom.ensureSettlement(burgId));
    if (!settlement) return "Cannot create the settlement grid";
    if (structure.flags?.requiresWaterBorder && !settlementHasWaterBorder(settlement)) {
      return `${structure.name} requires a water border`;
    }
    if (structure.flags?.capitalOnly && state.capital !== burgId) {
      return `${structure.name} can only be built in the capital`;
    }
    const result = this.withSectorPack(() => Kingdom.buildStructure(burgId, structureId));
    if (typeof result === "string") return result;
    if (!result.instanceId) return "The structure was built but not identified";
    const next = updateDevelopment(model, developmentId, {
      kingdomLink: { burgId, structureInstanceId: result.instanceId }
    });
    if (next === model) return "The structure was built but the development could not be linked";
    this.applySystemNodeChange(next);
    return null;
  }

  private ensureParkedSystemModel(burgId: number, sectorPack = this.getSectorPack()): SystemModel | null {
    const existing = this.systemParks.get(burgId);
    if (existing) return existing.model;
    const built = this.buildSystemModelForBurg(burgId, sectorPack);
    if (!built) return null;
    this.systemParks.set(burgId, {
      model: built.model,
      activeBodyId: built.activeBodyId,
      parked: new Map(),
      originContext: built.originContext,
      pinned: [...(this.pinnedBySystem.get(built.model.systemSeed) ?? [])]
    });
    this.syncDevelopmentEffects();
    return built.model;
  }

  private mutateSectorSystem(burgId: number, updater: (model: SystemModel) => SystemModel): SystemModel | null {
    if (this.state.generating) return null;
    if (this.state.system && this.state.activeSystemBurgId === burgId) {
      const next = updater(this.state.system);
      if (next !== this.state.system) {
        const park = this.systemParks.get(burgId);
        if (park) this.systemParks.set(burgId, { ...park, model: next });
        if (this.state.viewLevel === "system") this.applySystemNodeChange(next);
        else this.update({ system: next });
      }
      return next;
    }
    const base = this.ensureParkedSystemModel(burgId);
    if (!base) return null;
    const next = updater(base);
    if (next !== base) {
      const park = this.systemParks.get(burgId)!;
      this.systemParks.set(burgId, { ...park, model: next });
      this.syncDevelopmentEffects();
      this.emit();
    }
    return next;
  }

  /** Collect every structure/megastructure across active, parked, and imported sector systems. */
  listSectorStructures(): SectorStructureEntry[] {
    const sectorPack = this.getSectorPack();
    const models = new Map<number, SystemModel>();
    const isAlive = (burgId: number): boolean => {
      if (!sectorPack?.burgs?.length) return true;
      const burg = sectorPack.burgs[burgId];
      return Boolean(burg && !burg.removed);
    };

    if (this.state.system && this.state.activeSystemBurgId !== null && isAlive(this.state.activeSystemBurgId)) {
      models.set(this.state.activeSystemBurgId, this.state.system);
    }
    for (const [burgId, session] of this.systemParks) {
      if (!models.has(burgId) && isAlive(burgId)) models.set(burgId, session.model);
    }
    for (const saved of this.importedSystems.values()) {
      if (!saved.options.structures?.some(structure => !structure.removed)) continue;
      const burgId = saved.burgId ?? parseBurgIdFromSeed(saved.key);
      if (burgId === null || models.has(burgId) || !isAlive(burgId)) continue;
      const hydrated = this.ensureParkedSystemModel(burgId, sectorPack);
      if (hydrated) models.set(burgId, hydrated);
    }

    const entries: SectorStructureEntry[] = [];
    for (const [burgId, model] of models) {
      if (!model.structures.length) continue;
      const burg = sectorPack?.burgs?.[burgId];
      const systemName = model.name ?? burg?.name ?? `System #${burgId}`;
      const starClass = model.star?.primary.spectral ?? (burg ? starClassFor(burg).class : "");
      const stateId = burg?.state ?? 0;
      const stateName = stateId ? (sectorPack?.states?.[stateId]?.name ?? "") : "";
      const provId = burg ? (sectorPack?.cells?.province?.[burg.cell] ?? 0) : 0;
      const provinceName = provId ? (sectorPack?.provinces?.[provId]?.name ?? "") : "";
      for (const structure of model.structures) {
        entries.push({
          burgId,
          systemName,
          starClass,
          stateId,
          stateName,
          provinceName,
          model,
          structure,
          society: model.society?.structures?.[structure.id]
        });
      }
    }
    return entries;
  }

  /** Add an artificial structure/megastructure to any sector star system. */
  addSectorStructure(burgId: number, input: AddStructureInput): SystemStructure | null {
    let added: SystemStructure | null = null;
    this.mutateSectorSystem(burgId, model => {
      const resolved =
        ("anchor" in input && input.anchor) ||
        "role" in input ||
        "diameterKm" in input ||
        "rimWallKm" in input ||
        "variant" in input
          ? input
          : { ...input, anchor: defaultStructureAnchor(model, input.kind) };
      const next = addModelStructure(model, resolved);
      if (next !== model) added = next.structures.at(-1) ?? null;
      return next;
    });
    return added;
  }

  /** Update an artificial structure/megastructure in any sector star system. */
  updateSectorStructure(
    burgId: number,
    structureId: string,
    patch: Partial<SystemStructure> | ((current: SystemStructure) => SystemStructure)
  ): void {
    this.mutateSectorSystem(burgId, model => updateModelStructure(model, structureId, patch));
  }

  /** Remove an artificial structure/megastructure from any sector star system. */
  removeSectorStructure(burgId: number, structureId: string): void {
    const next = this.mutateSectorSystem(burgId, model => removeModelStructure(model, structureId));
    if (next && this.state.selectedBodyId === structureId) {
      this.update({ selectedBodyId: null });
    }
  }

  /** Edit one structure's share of its host system population from the sector level. */
  setSectorStructurePopulationShare(burgId: number, structureId: string, share: number): void {
    const clamped = Math.max(0, Math.min(1, share));
    this.mutateSectorSystem(burgId, model => {
      if (!model.society) return model;
      return updateModelSystemPopulationShares(model, { kind: "structure", id: structureId, share: clamped });
    });
  }

  private dockedVesselsForBurg(burgId: number): SectorVessel[] {
    return this.sectorVessels.filter(vessel => vessel.location.kind === "system" && vessel.location.burgId === burgId);
  }

  private syncDockedVesselsIntoSystemModels(): boolean {
    for (const [burgId, session] of this.systemParks) {
      session.model = syncModelDockedVessels(session.model, this.dockedVesselsForBurg(burgId));
    }
    if (!this.state.system || this.state.activeSystemBurgId === null) return false;
    const nextDocked = this.dockedVesselsForBurg(this.state.activeSystemBurgId);
    const nextSystem = syncModelDockedVessels(this.state.system, nextDocked);
    const prevWasVessel = Boolean(
      this.state.selectedBodyId && this.state.system.dockedVessels?.some(v => v.id === this.state.selectedBodyId)
    );
    const stillDocked = Boolean(this.state.selectedBodyId && nextDocked.some(v => v.id === this.state.selectedBodyId));
    const clearSel = prevWasVessel && !stillDocked ? null : undefined;
    if (this.state.viewLevel === "system") {
      this.applySystemNodeChange(nextSystem, clearSel);
    } else {
      this.update({
        system: nextSystem,
        ...(clearSel === null ? { selectedBodyId: null } : {})
      });
    }
    return true;
  }

  private syncVesselsLayer(showIfMissing = false): void {
    if (this.state.viewLevel !== "sector" || typeof Layers === "undefined" || typeof document === "undefined") return;
    if (!document.getElementById("vessels")) return;
    if (showIfMissing && !Layers.isOn("vessels")) {
      Layers.show("vessels");
      return;
    }
    if (Layers.isOn("vessels")) Layers.draw("vessels");
  }

  /** List all mobile megaships tracked in the current star sector. */
  listSectorVessels(): SectorVessel[] {
    return this.sectorVessels.map(vessel => ({
      ...vessel,
      capabilities: [...vessel.capabilities]
    }));
  }

  /** Add a new mobile megaship to the current star sector. */
  addSectorVessel(input: AddVesselInput): SectorVessel {
    const usedIds = new Set(this.sectorVessels.map(v => v.id));
    const id = input.id && !usedIds.has(input.id) ? input.id : nextUniqueVesselId(usedIds);
    const base = createDefaultVessel(input.vesselClass, {
      id,
      name: input.name,
      subClass: input.subClass,
      status: input.status,
      location: input.location,
      governance: input.governance,
      commandName: input.commandName,
      stateId: input.stateId,
      cultureId: input.cultureId,
      notes: input.notes,
      lock: input.lock ?? true
    });
    const merged = normalizeVessel({
      ...base,
      ...input,
      id,
      lock: input.lock ?? true
    });
    this.sectorVessels = [...this.sectorVessels, merged];
    this.syncVesselsLayer(true);
    if (!this.syncDockedVesselsIntoSystemModels()) this.emit();
    return merged;
  }

  /** Update a mobile megaship in place and notify subscribers. */
  updateSectorVessel(vesselId: string, patch: Partial<SectorVessel> | ((cur: SectorVessel) => SectorVessel)): void {
    const index = this.sectorVessels.findIndex(v => v.id === vesselId);
    if (index < 0) return;
    const current = this.sectorVessels[index]!;
    const raw = typeof patch === "function" ? patch(current) : { ...current, ...patch, id: current.id };
    const updated = normalizeVessel({ ...raw, id: current.id });
    this.sectorVessels = this.sectorVessels.map(v => (v.id === vesselId ? updated : v));
    this.syncVesselsLayer(false);
    if (!this.syncDockedVesselsIntoSystemModels()) this.emit();
  }

  /** Remove a mobile megaship from the current star sector. */
  removeSectorVessel(vesselId: string): void {
    if (!this.sectorVessels.some(v => v.id === vesselId)) return;
    this.sectorVessels = this.sectorVessels.filter(v => v.id !== vesselId);
    this.syncVesselsLayer(false);
    if (!this.syncDockedVesselsIntoSystemModels()) this.emit();
  }

  /** Advance all active in-transit megaships by `days` according to their speed and route distance. */
  advanceVesselTransits(days: number, lyPerMapUnit = 0.5): void {
    if (!Number.isFinite(days) || days <= 0) return;
    const burgs = this.getSectorPack()?.burgs;
    let changed = false;
    this.sectorVessels = this.sectorVessels.map(vessel => {
      if (vessel.location.kind !== "transit" || vessel.status !== "active" || vessel.speedLyPerDay <= 0) return vessel;
      const from = burgs?.[vessel.location.fromBurgId];
      const to = burgs?.[vessel.location.toBurgId];
      const distLy =
        from && !from.removed && to && !to.removed
          ? Math.max(0.01, Math.hypot(to.x - from.x, to.y - from.y) * Math.max(0.01, lyPerMapUnit))
          : 10;
      const deltaProgress = (vessel.speedLyPerDay * days) / distLy;
      const next = advanceVesselTransit(vessel, deltaProgress);
      if (next !== vessel) changed = true;
      return next;
    });
    if (!changed) return;
    this.syncVesselsLayer(false);
    if (!this.syncDockedVesselsIntoSystemModels()) this.emit();
  }

  /** Dock or station a mobile megaship inside a sector star system. */
  relocateVesselToSystem(
    vesselId: string,
    burgId: number,
    anchor: StructureAnchor = { type: "star", orbitAU: 1 }
  ): void {
    const sectorPack = this.getSectorPack();
    const burg = sectorPack?.burgs?.[burgId];
    if (sectorPack?.burgs?.length && (!burg || burg.removed)) return;
    this.updateSectorVessel(vesselId, { location: { kind: "system", burgId, anchor } });
  }

  /** Plot an interstellar transit vector between two sector star systems. */
  plotVesselTransit(vesselId: string, fromBurgId: number, toBurgId: number, progress = 0): void {
    const sectorPack = this.getSectorPack();
    if (sectorPack?.burgs?.length) {
      const from = sectorPack.burgs[fromBurgId];
      const to = sectorPack.burgs[toBurgId];
      if (!from || from.removed || !to || to.removed) return;
    }
    this.updateSectorVessel(vesselId, {
      location: { kind: "transit", fromBurgId, toBurgId, progress: Math.min(1, Math.max(0, progress)) }
    });
  }

  /** Place a mobile megaship in deep space at sector chart coordinates. */
  placeVesselInDeepSpace(vesselId: string, x: number, y: number): void {
    this.updateSectorVessel(vesselId, { location: { kind: "sector", x, y } });
  }

  /** Resolve a mobile megaship's 2D sector chart coordinates (docked, deep space, or interpolated transit). */
  resolveVesselSectorPosition(vessel: SectorVessel): { x: number; y: number } | null {
    const sectorPack = this.getSectorPack();
    const { location } = vessel;
    if (location.kind === "sector") return { x: location.x, y: location.y };
    if (location.kind === "system") {
      const burg = sectorPack?.burgs?.[location.burgId];
      return burg && !burg.removed ? { x: burg.x, y: burg.y } : null;
    }
    const from = sectorPack?.burgs?.[location.fromBurgId];
    const to = sectorPack?.burgs?.[location.toBurgId];
    if (!from || from.removed || !to || to.removed) return null;
    const t = Math.min(1, Math.max(0, location.progress));
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }

  /** Unified sector-wide view of all stationary system structures and mobile megaships. */
  listSectorMegastructures(): SectorMegastructureEntry[] {
    const sectorPack = this.getSectorPack();
    const structures: SectorMegastructureEntry[] = this.listSectorStructures().map(entry => ({
      entryKind: "structure" as const,
      ...entry
    }));
    const vessels: SectorMegastructureEntry[] = this.sectorVessels.map(vessel => {
      const { location } = vessel;
      const dockedBurgId = location.kind === "system" ? location.burgId : null;
      const dockedBurg =
        dockedBurgId !== null && sectorPack?.burgs?.[dockedBurgId] && !sectorPack.burgs[dockedBurgId]!.removed
          ? sectorPack.burgs[dockedBurgId]!
          : null;
      const burgId = dockedBurg ? dockedBurgId : null;
      const model =
        burgId !== null
          ? this.state.system && this.state.activeSystemBurgId === burgId
            ? this.state.system
            : this.systemParks.get(burgId)?.model
          : undefined;
      let systemName = "Deep Space";
      if (dockedBurg) {
        systemName = model?.name ?? dockedBurg.name ?? `System #${burgId}`;
      } else if (location.kind === "system") {
        systemName = `System #${location.burgId}`;
      } else if (location.kind === "transit") {
        const fromName = sectorPack?.burgs?.[location.fromBurgId]?.name ?? `System #${location.fromBurgId}`;
        const toName = sectorPack?.burgs?.[location.toBurgId]?.name ?? `System #${location.toBurgId}`;
        systemName = `${fromName} → ${toName}`;
      }
      const starClass = model?.star?.primary.spectral ?? (dockedBurg ? starClassFor(dockedBurg).class : "");
      const stateId = vessel.stateId ?? dockedBurg?.state ?? 0;
      const stateName = stateId ? (sectorPack?.states?.[stateId]?.name ?? "") : "";
      const provId = dockedBurg ? (sectorPack?.cells?.province?.[dockedBurg.cell] ?? 0) : 0;
      const provinceName = provId ? (sectorPack?.provinces?.[provId]?.name ?? "") : "";
      return {
        entryKind: "vessel" as const,
        vessel,
        burgId,
        systemName,
        starClass,
        stateId,
        stateName,
        provinceName,
        coords: this.resolveVesselSectorPosition(vessel)
      };
    });
    return [...structures, ...vessels];
  }

  async sync2dToGlobe(): Promise<void> {
    await this.viewportBridge?.refreshFmgLayers();
  }

  nextUpscaleTier(
    quality: OrogenQuality = this.state.spec.quality,
    terrainDetail: OrogenTerrainDetail = this.state.spec.terrainDetail
  ): OrogenQuality | null {
    const idx = Math.min(QUALITY_TIERS.indexOf(quality), QUALITY_TIERS.indexOf(terrainDetail));
    if (idx < 0 || idx >= QUALITY_TIERS.length - 1) return null;
    return QUALITY_TIERS[idx + 1] ?? null;
  }

  /** Re-bake the current Earth-like world at a higher Orogen resolution, keeping seed, plates, and system context. */
  async upscaleWorld(target?: OrogenQuality): Promise<PlanetWorldData | null> {
    if (this.state.generating || this.state.planetType !== "terran") return null;
    const nextTier = target ?? this.nextUpscaleTier();
    if (!nextTier) return null;
    this.updateSpec({ quality: nextTier, terrainDetail: nextTier });
    return this.generateWorld();
  }

  async generateWorld(seedOverride?: string): Promise<PlanetWorldData | null> {
    if (this.state.generating) return null;

    const keepSystem = Boolean(this.state.system && this.state.activeBodyId && seedOverride === undefined);
    if (!keepSystem) this.resetSystemState();
    if (seedOverride !== undefined) {
      this.updateSpec({ seed: seedOverride });
    }

    setAstralView(false);
    await this.setHaloSafe(false);
    if (this.state.mode !== "globe3d") {
      this.update({ mode: "globe3d" });
      await this.viewportBridge?.setMode("globe3d");
    }

    this.applyCivOptionsToFmg();
    this.update({
      viewLevel: "planet",
      mode: "globe3d",
      generating: true,
      error: null,
      progress: { stage: "starting", pct: 1, label: "Loading Engine" }
    });

    try {
      const planetType = this.state.planetType;
      const world: PlanetWorldData =
        planetType === "terran"
          ? await this.deps.generatePlanet(this.state.spec, {
              onProgress: progress => this.update({ progress })
            })
          : await this.deps.generateSkin(
              {
                ...defaultSkinSpec(planetType as SkinArchetype, this.state.spec.seed),
                cratering: this.state.skinCratering,
                liquids: this.state.skinLiquids
              },
              { onProgress: progress => this.update({ progress }) }
            );

      this.update({ progress: { stage: "fmg", pct: 94, label: "Generating civilizations & RPG world..." } });
      const activeBody = keepSystem
        ? this.state.system?.bodies.find(body => body.id === this.state.activeBodyId)
        : undefined;
      const systemSociety = keepSystem ? this.state.system?.society : undefined;
      const bodySociety =
        keepSystem && this.state.activeBodyId ? systemSociety?.bodies[this.state.activeBodyId] : undefined;
      if (keepSystem && bodySociety && typeof options !== "undefined" && activeBody) {
        preparePlanetaryGenerationConfig(options, activeBody.astro, this.activeOriginContext, {
          bodySociety,
          systemSociety
        });
      }
      await this.runWithDomSync(async () => {
        if (keepSystem && (this.activeOriginContext || bodySociety)) {
          await this.deps.runFullPipeline(world, undefined, {
            ...(this.activeOriginContext ? { originContext: this.activeOriginContext } : {}),
            ...(bodySociety ? { systemSociety, bodySociety } : {}),
            bodyAstro: activeBody?.astro,
            bodyName: activeBody?.name
          });
        } else {
          await this.deps.runFullPipeline(world);
        }
      });

      const nextPainter = this.defaultPainterFor(world);
      this.viewportBridge?.setWorld(world, nextPainter);
      await this.viewportBridge?.refreshFmgLayers();

      let nextSystem = this.state.system;
      if (keepSystem && nextSystem && this.state.activeBodyId) {
        nextSystem = updateModelBodyArchetype(nextSystem, this.state.activeBodyId, planetType);
        if (this.state.activeBodyId === nextSystem.homeworldId) {
          nextSystem = { ...nextSystem, homeworldSurface: surfaceOf(world) };
        }
        this.viewportBridge?.getGlobeStage().setSystem(nextSystem, this.state.activeBodyId);
      }

      this.update({
        world,
        painter: nextPainter,
        system: nextSystem,
        viewLevel: "planet",
        generating: false,
        progress: { stage: "done", pct: 100, label: "World ready" }
      });
      if (keepSystem && this.state.activeBodyId) this.syncWildlandSurface(this.state.activeBodyId, false);
      this.attachJournal(world, undefined, { base: "recipe" });
      this.markBaseline(world);
      return world;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        this.update({ generating: false, progress: null });
        return null;
      }
      const message = error instanceof Error ? error.message : String(error);
      this.update({ generating: false, error: message, progress: null });
      return null;
    }
  }

  /** Whether a body is pinned into the sector file (it is saved as a full snapshot). */
  isPinned(bodyId: string): boolean {
    return this.state.pinned.includes(bodyId);
  }

  /** Only a body whose world is open, parked or carried as a sector chunk can be pinned. */
  canPinBody(bodyId: string): boolean {
    const model = this.state.system;
    if (!model) return false;
    const body = model.bodies.find(entry => entry.id === bodyId);
    if (!body || !isLandable(body)) return false;
    if (bodyId === (this.state.activeBodyId ?? model.homeworldId)) return Boolean(this.state.world);
    return this.parkedForBody(bodyId) !== null || this.sectorChunks.has(bodyId);
  }

  /** Pin or unpin a world; pinning means its full `.map` snapshot goes into the sector file. */
  togglePin(bodyId: string): void {
    if (this.state.pinned.includes(bodyId)) {
      this.pinnedIntent = this.state.pinned.filter(id => id !== bodyId);
      this.update({ pinned: [...this.pinnedIntent] });
      return;
    }
    if (!this.canPinBody(bodyId)) {
      notify("Open the world first, then pin it", "warn", 3000);
      return;
    }
    this.pinnedIntent = [...this.state.pinned, bodyId];
    this.update({ pinned: [...this.pinnedIntent] });
  }

  /** Re-check the open world for unsaved changes; the Display tab calls this when it opens. */
  refreshDirtyState(): void {
    const bodyId = this.state.activeBodyId ?? this.state.system?.homeworldId;
    if (bodyId && this.state.world) this.refreshDirty(bodyId);
  }

  /** Keep a modified world (pin it) or accept the session state, then open the requested body. */
  resolveLeave(keep: boolean): void {
    const guard = this.state.leaveGuard;
    if (!guard) return;
    this.update({ leaveGuard: null });
    if (keep) {
      if (!this.state.pinned.includes(guard.bodyId)) {
        this.pinnedIntent = [...this.state.pinned, guard.bodyId];
        this.update({ pinned: [...this.pinnedIntent] });
        notify(`${guard.name} pinned: Save Sector keeps its snapshot`, "info", 4000);
      }
    } else {
      const world = this.state.world;
      if (world) {
        this.baselines.set(world.spec.seed, this.fingerprintOf(world));
        this.baselineRevisions.set(world.spec.seed, editJournal.revision(world.spec.seed));
      }
      this.clearDirty(guard.bodyId);
    }
    this.skipLeaveGuard = true;
    void this.openBody(guard.targetBodyId, { terraform: guard.terraform });
  }

  cancelLeave(): void {
    if (this.state.leaveGuard) this.update({ leaveGuard: null });
  }

  /**
   * Load a `.sector.gz`: restore the chart when it carries one, adopt every system's recipes and
   * pins, and (for an old single-system file) open its active world.
   */
  async importSector(file: Blob): Promise<void> {
    if (this.state.generating) {
      notify("Wait for the current world to finish generating", "warn", 3000);
      return;
    }
    this.update({
      generating: true,
      error: null,
      progress: { stage: "cache", pct: 5, label: "Reading sector..." }
    });

    try {
      const sector = parseSectorFile(await gunzipText(file));
      this.resetSystemState();
      this.systemParks.clear();
      this.baselines.clear();
      this.baselineRevisions.clear();
      this.authoredBaselines.clear();
      this.viewportBridge?.clearWorld();
      this.installSectorCaches(sector);

      if (sector.chart) {
        // the chart is a plain `.map`; loading it clears the caches, so install them again after
        await this.deps.loadSectorChunk(sector.chart.map);
        this.installSectorCaches(sector);
        this.captureSectorPark();
        setAstralView(options.map.astral === true);
        if (this.sectorVessels.length) this.syncVesselsLayer(true);
        this.update({
          sectorSeed: sector.chart.seed,
          sectorCurrents: options.map.sectorCurrents ?? true,
          hasSector: true,
          viewLevel: "sector",
          mode: "map2d",
          world: null,
          system: null,
          activeBodyId: null,
          activeSystemBurgId: null,
          selectedSystemBurgId: null,
          selectedBodyId: null,
          inspectedPick: null,
          systemBanner: "",
          generating: false,
          pinned: [],
          dirty: [],
          leaveGuard: null,
          sectorExport: null,
          storyBundle: sector.story ?? null,
          scriptWorkspace: sector.scripts ?? null,
          storyMode: sector.story?.meta.playOnly ? "cover" : "off",
          progress: { stage: "done", pct: 100, label: "Sector loaded" }
        });
        notify(`Sector loaded: ${sector.systems.length} systems · chart restored`, "success", 4000);
        return;
      }

      // an old file has no chart: open its single system's active world as before
      const first = sector.systems[0];
      if (!first) throw new Error("The sector file has no system");
      const model = adoptSystem(this.sectorHomeSurface(first), {
        systemSeed: first.key,
        ...first.options,
        ...(first.name ? { name: first.name } : {}),
        sectorSetting: this.state.civSetting
      });
      if (first.homeworld && first.homeworld.bodyId !== model.homeworldId) {
        throw new Error("The sector file's homeworld does not match its system seed");
      }
      const activeBodyId =
        first.options.activeBodyId && model.bodies.some(body => body.id === first.options.activeBodyId)
          ? first.options.activeBodyId
          : model.homeworldId;

      this.pinnedIntent = [...first.pinned];
      this.update({
        world: null,
        system: model,
        activeBodyId: null,
        viewLevel: "planet",
        systemForceHabitable: model.forceHabitable ?? true,
        systemPlanetCount: model.planetCount ?? null,
        systemOrbitScale: model.orbitScale ?? 1,
        systemCultureRegime: model.cultureRegime ?? "auto",
        systemCoreWorlds: model.coreWorlds ?? "auto",
        systemHabitabilityBoost: model.habitabilityBoost ?? null,
        selectedBodyId: null,
        inspectedPick: null,
        generating: false,
        pinned: [...this.pinnedIntent],
        sectorExport: null,
        storyBundle: sector.story ?? null,
        scriptWorkspace: sector.scripts ?? null,
        storyMode: sector.story?.meta.playOnly ? "cover" : "off",
        progress: { stage: "cache", pct: 15, label: "Opening the sector's active world..." }
      });

      await this.openBody(activeBodyId);
      if (!this.state.world) throw new Error("The sector's active world could not be opened");
      notify(`Sector loaded: ${model.bodies.length} bodies · ${this.state.pinned.length} pinned`, "success", 4000);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.update({ generating: false, error: message, progress: null });
      notify(`Cannot load sector: ${message}`, "error", 6000);
    }
  }

  /** Hold a parsed file's systems, recipes, chunks and pins for this session. */
  private installSectorCaches(sector: SectorFile): void {
    this.importedSystems = new Map(sector.systems.map(system => [system.key, system]));
    this.pinnedBySystem = new Map(sector.systems.map(system => [system.key, [...system.pinned]]));
    this.sectorVessels = (sector.vessels ?? []).map(normalizeVessel);
    this.sectorRecipes = new Map();
    this.sectorChunks = new Map();
    for (const system of sector.systems) {
      for (const recipe of system.recipes) {
        this.sectorRecipes.set(sectorKey(system.key, recipe.bodyId), recipe);
        this.civSeeds.set(recipe.surface.spec.seed, recipe.civSeed);
      }
    }
    for (const world of sector.worlds) this.sectorChunks.set(sectorKey(world.systemKey, world.bodyId), world);
    const active = sector.systems.find(system => system.options.activeBodyId);
    this.pinnedIntent = [...(active?.pinned ?? [])];
  }

  /** The surface a legacy file's single system rebuilds from. */
  private sectorHomeSurface(system: SectorSystem): Surface {
    if (system.homeworld) return system.homeworld.surface;
    const recipe = system.recipes.find(entry => entry.bodyId === system.options.activeBodyId) ?? system.recipes[0];
    if (recipe) return recipe.surface;
    const prefix = `${system.key}\u0000`;
    const chunk = [...this.sectorChunks.entries()].find(([key]) => key.startsWith(prefix))?.[1];
    if (chunk) return chunk.surface;
    throw new Error("The sector file has no world surface to rebuild from");
  }

  async exportSector(): Promise<void> {
    // an explicit save includes an open world that cannot be rebuilt from its recipe
    const activeId = this.state.activeBodyId ?? this.state.system?.homeworldId;
    if (
      activeId &&
      this.state.world &&
      this.currentWorldIsDirty() &&
      !this.state.pinned.includes(activeId) &&
      !this.currentWorldCanRebuild()
    ) {
      this.pinnedIntent = [...this.state.pinned, activeId];
      this.update({ pinned: [...this.pinnedIntent] });
    }
    if (this.state.system) this.update({ pinned: [...this.pinnedIntent] });
    const built = await this.buildSectorFile();
    if (!built) {
      notify("Generate or open a sector before saving", "warn", 3000);
      return;
    }
    const recipeCount = built.file.systems.reduce((count, system) => count + system.recipes.length, 0);
    const pinnedCount = built.file.systems.reduce((count, system) => count + system.pinned.length, 0);
    const blob = await gzipText(built.text);
    const missing = pinnedCount - built.file.worlds.length;
    downloadFile(blob, built.filename, "application/gzip");
    this.update({
      sectorExport: {
        systems: built.file.systems.length,
        worlds: built.file.worlds.length,
        pinned: pinnedCount,
        bytes: new TextEncoder().encode(built.text).length,
        compressed: blob.size
      }
    });
    // the written recipes and chunks are the new baselines: those worlds are no longer modified
    const savedBodies = new Set(built.file.worlds.map(snapshot => snapshot.bodyId));
    for (const [seed, authored] of this.pendingAuthoredBaselines) this.authoredBaselines.set(seed, authored);
    for (const snapshot of built.file.worlds) {
      this.baselines.set(snapshot.surface.spec.seed, snapshot.hash);
      this.baselineRevisions.set(snapshot.surface.spec.seed, editJournal.revision(snapshot.surface.spec.seed));
    }
    for (const system of built.file.systems) {
      for (const recipe of system.recipes) {
        this.baselines.set(recipe.surface.spec.seed, recipe.hash);
        this.baselineRevisions.set(recipe.surface.spec.seed, editJournal.revision(recipe.surface.spec.seed));
        if (this.state.dirty.includes(recipe.bodyId) && editJournal.canRebuild(recipe.surface.spec.seed)) {
          savedBodies.add(recipe.bodyId);
        }
      }
    }
    if (savedBodies.size) {
      this.update({ dirty: this.state.dirty.filter(id => !savedBodies.has(id)) });
    }
    notify(
      `Sector saved: ${built.file.systems.length} systems · ${recipeCount} recipe ${
        recipeCount === 1 ? "world" : "worlds"
      }${built.file.worlds.length ? ` · ${built.file.worlds.length} snapshots` : ""} · ${formatBytes(blob.size)}${
        missing ? ` · ${missing} pinned without a snapshot` : ""
      }`,
      "success",
      4500
    );
  }

  /**
   * The sector file: the chart itself plus every visited system's recipes and pinned snapshots.
   * The file grows with what the user authored, not with what they visited.
   */
  async buildSectorFile(
    storyOverride?: StoryBundle | null
  ): Promise<{ filename: string; file: SectorFile; text: string } | null> {
    const model = this.state.system;
    const activeId = this.state.activeBodyId ?? model?.homeworldId;
    if (activeId && this.state.world) this.parkCurrent(activeId);

    const serialize = this.deps.serializeMap ?? (await import("@/services/io/save")).Save.prepareMapData;
    const chart = this.buildChartRecord(serialize);
    const systems = this.buildSectorSystems(model && activeId ? { model, activeId } : null);
    const vessels = this.sectorVessels.filter(vessel => vessel.lock !== false);
    if (!chart && !systems.length && !vessels.length) return null;

    this.pendingAuthoredBaselines.clear();
    for (const system of systems) {
      for (const recipe of system.recipes) {
        this.pendingAuthoredBaselines.set(recipe.surface.spec.seed, authoredKey(recipe.authored));
      }
    }

    const worlds: SectorWorldSnapshot[] = [];
    for (const system of systems) {
      const session = [...this.systemParks.values()].find(entry => entry.model.systemSeed === system.key);
      const systemModel = model?.systemSeed === system.key ? model : session?.model;
      if (!systemModel) continue;

      for (const bodyId of system.pinned) {
        const body = systemModel.bodies.find(entry => entry.id === bodyId);
        if (!body) continue;
        const parked =
          systemModel === model
            ? this.parkedForBody(bodyId)
            : [...(session?.parked.values() ?? [])].find(entry => entry.bodyId === bodyId);
        const stored = this.sectorChunks.get(sectorKey(system.key, bodyId));
        if (!parked) {
          // an imported chunk that has not been opened this session stays exactly as it came in
          if (stored) worlds.push({ ...stored, systemKey: system.key });
          continue;
        }
        const surface = surfaceOf(parked.world);
        const extras: EnvelopeExtras = {
          painter: parked.painter,
          mode: this.state.mode === "chart2d" ? "globe3d" : this.state.mode,
          ...parked.civ,
          // the manifest is authoritative; a chunk carries only the way home
          system: this.buildSystemRecord(systemModel, bodyId)
        };
        const envelope =
          surface.kind === "skin"
            ? buildEnvelopeFromSkin(surface.spec, extras)
            : buildEnvelopeFromSpec({ ...surface.spec, antimeridianLon: parked.world.antimeridianLon }, extras);
        const map = this.withParkedGlobals(parked, () => withEnvelopeOverride(envelope, serialize));
        this.pendingAuthoredBaselines.set(parked.world.spec.seed, authoredKey(captureAuthored(parked.pack)));
        worlds.push({
          systemKey: system.key,
          bodyId,
          name: parked.world.spec.seed.includes("/terraformed") ? `${body.name} (terraformed)` : body.name,
          surface,
          hash: this.withParkedGlobals(parked, () =>
            worldFingerprint({
              world: parked.world,
              civSeed: this.civSeeds.get(parked.world.spec.seed) ?? parked.world.spec.seed,
              grid: globalThis.grid,
              pack: globalThis.pack
            })
          ),
          map
        });
      }
    }

    const story = storyOverride !== undefined ? storyOverride : this.state.storyBundle;
    const scripts = this.state.scriptWorkspace;
    const file: SectorFile = {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      ...(chart ? { chart } : {}),
      systems,
      worlds,
      ...(vessels.length ? { vessels } : {}),
      ...(story ? { story } : {}),
      ...(scripts ? { scripts } : {})
    };
    const seed = chart?.seed ?? this.state.sectorSeed;
    const filename = `sector-${seed.replace(/[^a-z0-9_-]+/gi, "-")}.sector.gz`;
    return { filename, file, text: JSON.stringify(file) };
  }

  auditStoryBundle(bundle: StoryBundle): DependencyAuditIssue[] {
    return auditStoryBundleDependencies(bundle, this.buildSectorDependencyContext());
  }

  async exportStoryCartridge(
    bundle: StoryBundle,
    opts: { playOnly?: boolean; compiledOnly?: boolean } = {}
  ): Promise<void> {
    const prepared = compileStoryBundleForExport(bundle, opts);
    if (this.state.hasSector || this.state.system) {
      const built = await this.buildSectorFile(prepared);
      if (built) {
        const blob = await gzipText(built.text);
        const name = prepared.meta.playOnly
          ? built.filename.replace(/\.sector\.gz$/, "-play.sector.gz")
          : built.filename;
        downloadFile(blob, name, "application/gzip");
        notify(`Exported story cartridge (${formatBytes(blob.size)})`, "success", 3500);
        return;
      }
    }
    const serialize = this.deps.serializeMap ?? (await import("@/services/io/save")).Save.prepareMapData;
    const mapText = withStoryOverride(prepared, () => serialize());
    const slug = (prepared.meta.title || prepared.meta.id).replace(/[^a-z0-9_-]+/gi, "-").toLowerCase() || "story";
    const filename = `${slug}${prepared.meta.playOnly ? "-play" : ""}.map`;
    downloadFile(mapText, filename, "text/plain;charset=utf-8");
    notify(`Exported ${filename}`, "success", 3500);
  }

  private buildSectorDependencyContext(): SectorDependencyContext | undefined {
    if (!this.state.hasSector && !this.state.system) return undefined;
    const knownSystemBurgIds = new Set<number>();
    if (this.sectorPark) {
      for (const b of this.sectorPark.pack.burgs ?? []) {
        if (b && !b.removed) knownSystemBurgIds.add(b.i);
      }
    } else if (this.state.viewLevel === "sector" && typeof pack !== "undefined") {
      for (const b of pack.burgs ?? []) {
        if (b && !b.removed) knownSystemBurgIds.add(b.i);
      }
    }
    const resolveModel = (systemBurgId: number): SystemModel | undefined => {
      if (this.state.activeSystemBurgId === systemBurgId && this.state.system) return this.state.system;
      return this.systemParks.get(systemBurgId)?.model;
    };
    return {
      hasSector: this.state.hasSector,
      knownSystemBurgIds,
      hasSystemBody: (systemBurgId, bodyId) => {
        const model = resolveModel(systemBurgId);
        if (!model || !bodyId) return true;
        return model.bodies.some(b => b.id === bodyId);
      },
      isWorldStable: (systemBurgId, bodyId) => {
        const model = resolveModel(systemBurgId);
        if (!model || !bodyId) return true;
        const body = model.bodies.find(b => b.id === bodyId);
        if (!body) return false;
        if (this.state.system === model && this.state.pinned.includes(bodyId)) return true;
        const parkedSession = this.systemParks.get(systemBurgId);
        if (parkedSession?.pinned.includes(bodyId)) return true;
        const seed = surfaceForBody(model, body, this.state.spec.quality)?.spec.seed;
        if (!seed) return true;
        return !this.state.dirty.includes(bodyId) || editJournal.canRebuild(seed);
      }
    };
  }

  /** The chart's own `.map`, written from the parked chart globals and stripped of a world envelope. */
  private buildChartRecord(serialize: () => string): SectorChart | undefined {
    const park = this.sectorPark;
    // a standalone world (Focus on 1 World) has no chart to save
    if (!park && this.state.viewLevel !== "sector") return undefined;
    const seed = park?.seed || (typeof options !== "undefined" ? options.map.seed : "") || this.state.sectorSeed;
    if (!seed) return undefined;
    const map = park ? this.withSectorGlobals(park, () => stripEnvelope(serialize())) : stripEnvelope(serialize());
    return map.includes("|") ? { seed, map } : undefined;
  }

  private buildSectorSystems(active: { model: SystemModel; activeId: string } | null): SectorSystem[] {
    const systems = new Map(this.importedSystems);

    const save = (
      model: SystemModel,
      burgId: number | undefined,
      recipes: WorldRecipe[],
      pinned: string[],
      activeBodyId: string
    ) => {
      const existing = systems.get(model.systemSeed);
      const locked = persistedSystemOverrides(model);
      systems.set(model.systemSeed, {
        key: model.systemSeed,
        ...(burgId ? { burgId } : {}),
        ...(model.name ? { name: model.name } : {}),
        options: {
          ...(model.starClass !== undefined ? { starClass: model.starClass } : {}),
          ...(model.forceHabitable !== undefined ? { forceHabitable: model.forceHabitable } : {}),
          ...(model.planetCount !== undefined ? { planetCount: model.planetCount } : {}),
          ...(model.orbitScale !== undefined ? { orbitScale: model.orbitScale } : {}),
          ...(locked.orbitOverrides ? { orbitOverrides: locked.orbitOverrides } : {}),
          ...(locked.bodyArchetypes ? { bodyArchetypes: locked.bodyArchetypes } : {}),
          ...(locked.bodyOverrides ? { bodyOverrides: locked.bodyOverrides } : {}),
          ...(locked.customBodies ? { customBodies: locked.customBodies } : {}),
          ...(locked.beltOverrides ? { beltOverrides: locked.beltOverrides } : {}),
          ...(locked.customBelts ? { customBelts: locked.customBelts } : {}),
          ...(locked.structures ? { structures: locked.structures } : {}),
          ...(locked.developments ? { developments: locked.developments } : {}),
          ...(model.cultureRegime !== undefined ? { cultureRegime: model.cultureRegime } : {}),
          ...(model.cultureSet !== undefined ? { cultureSet: model.cultureSet } : {}),
          ...(model.coreWorlds !== undefined ? { coreWorlds: model.coreWorlds } : {}),
          ...(locked.societyOverride !== undefined ? { societyOverride: locked.societyOverride } : {}),
          ...(locked.routesOverride !== undefined ? { routesOverride: locked.routesOverride } : {}),
          ...(locked.organizationsOverride !== undefined
            ? { organizationsOverride: locked.organizationsOverride }
            : {}),
          ...(locked.charactersOverride !== undefined ? { charactersOverride: locked.charactersOverride } : {}),
          ...(locked.portals.length ? { portals: locked.portals } : {}),
          ...(model.habitabilityBoost !== undefined ? { habitabilityBoost: model.habitabilityBoost } : {}),
          ...(model.localCultures !== undefined ? { localCultures: model.localCultures } : {}),
          ...(model.societySeed !== undefined ? { societySeed: model.societySeed } : {}),
          ...(model.systemPoints !== undefined ? { systemPoints: model.systemPoints } : {}),
          ...(model.sectorProfile ? { sectorProfile: model.sectorProfile } : {}),
          ...(model.sectorPolicy ? { sectorPolicy: model.sectorPolicy } : {}),
          ...(model.originEconomy ? { originEconomy: model.originEconomy } : {}),
          activeBodyId
        },
        homeworld: existing?.homeworld ?? { bodyId: model.homeworldId, surface: model.homeworldSurface },
        recipes,
        pinned
      });
    };

    if (active) {
      save(
        active.model,
        this.state.activeSystemBurgId ?? undefined,
        this.buildSystemWorlds(active.model, active.activeId),
        [...this.state.pinned],
        active.activeId
      );
    }
    for (const [burgId, session] of this.systemParks) {
      if (active && session.model.systemSeed === active.model.systemSeed) continue;
      save(session.model, burgId, this.buildSessionWorlds(session), [...session.pinned], session.activeBodyId);
    }
    return [...systems.values()];
  }

  /** The recipes of a system parked before this save: its parked worlds plus any it has not opened. */
  private buildSessionWorlds(session: ParkedSystemSession): WorldRecipe[] {
    const recipes = new Map<string, WorldRecipe>();
    for (const parked of session.parked.values()) {
      const recipe = this.withParkedGlobals(parked, () => this.recipeFor(parked.bodyId, parked.world, parked.civ));
      recipes.set(`${parked.bodyId}|${parked.world.spec.seed}`, recipe);
    }
    const prefix = `${session.model.systemSeed}\u0000`;
    for (const [key, recipe] of this.sectorRecipes) {
      if (!key.startsWith(prefix)) continue;
      const seen = `${recipe.bodyId}|${recipe.surface.spec.seed}`;
      if (!recipes.has(seen)) recipes.set(seen, recipe);
    }
    return [...recipes.values()];
  }

  /** Run a serialization with the parked sector chart's ambient map data in place, then put ours back. */
  private withSectorGlobals<T>(park: ParkedSector, run: () => T): T {
    const previous = {
      grid: globalThis.grid,
      pack: globalThis.pack,
      options: globalThis.options,
      styles: globalThis.styles
    };
    globalThis.grid = park.grid;
    globalThis.pack = park.pack;
    globalThis.options = park.options;
    globalThis.styles = park.styles;
    try {
      return run();
    } finally {
      globalThis.grid = previous.grid;
      globalThis.pack = previous.pack;
      globalThis.options = previous.options;
      globalThis.styles = previous.styles;
    }
  }

  private buildSystemRecord(
    model: SystemModel,
    activeBodyId: string,
    options: { recipes?: WorldRecipe[]; pinned?: string[] } = {}
  ): AstralSystemRecord {
    const locked = persistedSystemOverrides(model);
    const record: AstralSystemRecord = {
      systemSeed: model.systemSeed,
      ...(model.starClass !== undefined ? { starClass: model.starClass } : {}),
      ...(model.name !== undefined ? { name: model.name } : {}),
      ...(model.forceHabitable !== undefined ? { forceHabitable: model.forceHabitable } : {}),
      ...(model.planetCount !== undefined ? { planetCount: model.planetCount } : {}),
      ...(model.orbitScale !== undefined ? { orbitScale: model.orbitScale } : {}),
      ...(locked.orbitOverrides ? { orbitOverrides: locked.orbitOverrides } : {}),
      ...(locked.bodyArchetypes ? { bodyArchetypes: locked.bodyArchetypes } : {}),
      ...(locked.bodyOverrides ? { bodyOverrides: locked.bodyOverrides } : {}),
      ...(locked.customBodies ? { customBodies: locked.customBodies } : {}),
      ...(locked.beltOverrides ? { beltOverrides: locked.beltOverrides } : {}),
      ...(locked.customBelts ? { customBelts: locked.customBelts } : {}),
      ...(locked.structures ? { structures: locked.structures } : {}),
      ...(locked.developments ? { developments: locked.developments } : {}),
      ...(model.cultureRegime !== undefined ? { cultureRegime: model.cultureRegime } : {}),
      ...(model.cultureSet !== undefined ? { cultureSet: model.cultureSet } : {}),
      ...(model.coreWorlds !== undefined ? { coreWorlds: model.coreWorlds } : {}),
      ...(locked.societyOverride !== undefined ? { societyOverride: locked.societyOverride } : {}),
      ...(model.originEconomy ? { originEconomy: model.originEconomy } : {}),
      ...(locked.routesOverride !== undefined ? { routesOverride: locked.routesOverride } : {}),
      ...(locked.organizationsOverride !== undefined ? { organizationsOverride: locked.organizationsOverride } : {}),
      ...(locked.charactersOverride !== undefined ? { charactersOverride: locked.charactersOverride } : {}),
      ...(locked.portals.length ? { portals: locked.portals } : {}),
      ...(model.habitabilityBoost !== undefined ? { habitabilityBoost: model.habitabilityBoost } : {}),
      ...(model.localCultures !== undefined ? { localCultures: model.localCultures } : {}),
      ...(model.societySeed !== undefined ? { societySeed: model.societySeed } : {}),
      activeBodyId,
      ...(activeBodyId !== model.homeworldId
        ? { homeworld: { bodyId: model.homeworldId, surface: model.homeworldSurface } }
        : {})
    };
    if (options.recipes?.length) record.worlds = options.recipes;
    if (options.pinned?.length) record.pinned = options.pinned;
    return record;
  }

  /** The recipe of every world the session has opened, active body included; no world data. */
  private buildSystemWorlds(model: SystemModel, activeBodyId: string): WorldRecipe[] {
    const recipes: WorldRecipe[] = [];
    const seen = new Set<string>();
    // the open world first, so it wins over an older park of the same surface
    const world = this.state.world;
    if (world) {
      seen.add(`${activeBodyId}|${world.spec.seed}`);
      recipes.push(this.recipeFor(activeBodyId, world, pickCiv(this.state)));
    }
    for (const parked of this.parked.values()) {
      if (!model.bodies.some(body => body.id === parked.bodyId)) continue;
      const key = `${parked.bodyId}|${parked.world.spec.seed}`;
      if (seen.has(key)) continue;
      seen.add(key);
      recipes.push(this.withParkedGlobals(parked, () => this.recipeFor(parked.bodyId, parked.world, parked.civ)));
    }
    // keep the manifest's recipes for imported worlds that have not been opened this session
    const prefix = `${model.systemSeed}\u0000`;
    for (const [key, recipe] of this.sectorRecipes) {
      if (!key.startsWith(prefix)) continue;
      if (!model.bodies.some(body => body.id === recipe.bodyId)) continue;
      const seenKey = `${recipe.bodyId}|${recipe.surface.spec.seed}`;
      if (seen.has(seenKey)) continue;
      seen.add(seenKey);
      recipes.push(recipe);
    }
    return recipes;
  }

  private recipeFor(bodyId: string, world: PlanetWorldData | SkinWorldData, civ: CivState): WorldRecipe {
    const civSeed = this.civSeeds.get(world.spec.seed) ?? world.spec.seed;
    const journal = editJournal.snapshot(world.spec.seed);
    return {
      bodyId,
      surface: surfaceOf(world),
      civSeed,
      civ: civOptionsOf(civ),
      engine: engineVersions(),
      hash: worldFingerprint({ world, civSeed, grid: globalThis.grid, pack: globalThis.pack }),
      generation: structuredClone(options.generation) as Record<string, unknown>,
      settings: mapSettingsSnapshot(),
      authored: captureAuthored(globalThis.pack),
      ...(journal?.entries.length ? { journal: journal.entries } : {}),
      ...(journal?.unjournaled ? { unjournaled: true } : {})
    };
  }

  /**
   * Bind the journal to a world. A recipe rebuild replays its stored edits; a chunk or a plain
   * `.map` is a snapshot base and cannot be reproduced from the recipe alone.
   */
  private attachJournal(
    world: PlanetWorldData | SkinWorldData,
    recipe: WorldRecipe | undefined,
    options: { base: "recipe" | "snapshot"; replay?: boolean }
  ): void {
    const trusted = recipe ? !recipe.unjournaled : true;
    const base = trusted ? options.base : "snapshot";
    const entries = trusted ? (recipe?.journal ?? []) : [];
    if (options.replay && base === "recipe") {
      if (entries.length) editJournal.suspend(() => editJournal.replay(entries));
      // sheets and notes are data, not replayable setter calls: put them back after the base is built
      applyAuthored(globalThis.pack, recipe?.authored);
    }
    editJournal.attach(world.spec.seed, {
      base,
      entries,
      unjournaled: base === "snapshot" || Boolean(recipe?.unjournaled)
    });
  }

  private parkedForBody(bodyId: string): ParkedWorld | null {
    let found: ParkedWorld | null = null;
    for (const parked of this.parked.values()) if (parked.bodyId === bodyId) found = parked;
    return found;
  }

  /** Run a serialization with a parked body's ambient map data in place, then put ours back. */
  private withParkedGlobals<T>(parked: ParkedWorld, run: () => T): T {
    const previous = {
      grid: globalThis.grid,
      pack: globalThis.pack,
      options: globalThis.options,
      styles: globalThis.styles
    };
    globalThis.grid = parked.grid;
    globalThis.pack = parked.pack;
    globalThis.options = parked.options;
    globalThis.styles = parked.styles;
    try {
      return run();
    } finally {
      globalThis.grid = previous.grid;
      globalThis.pack = previous.pack;
      globalThis.options = previous.options;
      globalThis.styles = previous.styles;
    }
  }

  async regenerateCivilization(civSeed?: string): Promise<void> {
    const world = this.state.world;
    if (!world || this.state.generating) return;

    this.applyCivOptionsToFmg();
    const seed = civSeed ?? `${world.spec.seed}:${Date.now()}`;
    this.update({
      generating: true,
      error: null,
      progress: { stage: "civ", pct: 50, label: "Regenerating cultures, realms & RPG world..." }
    });

    try {
      const systemSociety = this.state.system?.society;
      const bodySociety =
        this.state.system && this.state.activeBodyId ? systemSociety?.bodies[this.state.activeBodyId] : undefined;
      const activeBody =
        this.state.system && this.state.activeBodyId
          ? this.state.system.bodies.find(body => body.id === this.state.activeBodyId)
          : undefined;
      if (bodySociety && activeBody && typeof options !== "undefined") {
        preparePlanetaryGenerationConfig(options, activeBody.astro, this.activeOriginContext, {
          bodySociety,
          systemSociety
        });
      }
      await this.runWithDomSync(async () => {
        if (this.activeOriginContext || bodySociety) {
          await this.deps.runCivPipeline(world, seed, {
            ...(this.activeOriginContext ? { originContext: this.activeOriginContext } : {}),
            ...(bodySociety ? { systemSociety, bodySociety } : {}),
            bodyAstro: activeBody?.astro,
            bodyName: activeBody?.name
          });
        } else {
          await this.deps.runCivPipeline(world, seed);
        }
      });
      this.civSeeds.set(world.spec.seed, seed);
      if (this.state.activeBodyId) this.syncWildlandSurface(this.state.activeBodyId, false);
      await this.viewportBridge?.refreshFmgLayers();
      this.update({
        generating: false,
        progress: { stage: "done", pct: 100, label: "Civilization updated" }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.update({ generating: false, error: message, progress: null });
    }
  }

  private applySectorOptionsToFmg(
    req?: Pick<SectorGenerationRequest, "shape" | "width" | "height" | "pixelDistance" | "stellarDensity" | "currents">
  ): void {
    if (typeof options === "undefined" || !options?.generation) return;
    this.applyCivOptionsToFmg();
    options.map.politicalModel = "sector";
    options.map.sectorCurrents = req?.currents ?? this.state.sectorCurrents;
    if (getSettingPack(this.state.civSetting).sciFi && !Goods.isAstralCatalogue()) {
      Goods.switchToAstralGoods();
    }
    const shape = req?.shape ?? this.state.sectorShape;
    const width = req?.width ?? this.state.sectorMapWidth;
    const height = req?.height ?? this.state.sectorMapHeight;
    const pixelDistance = req?.pixelDistance ?? this.state.sectorPixelDistance;
    const stellarDensity = req?.stellarDensity ?? this.state.sectorStellarDensity;
    const sectorShape = SECTOR_SHAPES[shape];
    options.generation.template = sectorShape.template;
    if (sectorShape.biome) options.generation.biome = sectorShape.biome;
    else delete options.generation.biome;
    options.generation.graph.width = width;
    options.generation.graph.height = height;
    // Pin sector placement to Tropical latitudes (~29.7°N..29.7°S) so climate/biomes favor habitable worlds.
    options.generation.geography = { mapSize: 33, latitude: 50, longitude: 50 };
    options.map.extents = "tropical";
    options.map.units.distance.scale = pixelDistance;
    options.map.climate.precipitation = stellarDensity;
    options.map.graph.width = width;
    options.map.graph.height = height;
    options.map.graph.points = getPointsNumber(options.generation.graph.density);
    Options.capCultures();
    options.map.cultures.set = options.generation.cultures.set;
  }

  private defaultPainterFor(world: PlanetWorldData): OrogenPainterOptions {
    if (isSkinWorld(world)) {
      return { ...this.state.painter, layer: "terrain", palette: worldPalette(world) };
    }
    const skinPalettes = new Set<OrogenPaletteId>(["grey", "arid", "frozen", "alien", "volcanic"]);
    if (skinPalettes.has(this.state.painter.palette)) {
      return { ...this.state.painter, palette: DEFAULT_PAINTER_OPTIONS.palette };
    }
    return this.state.painter;
  }

  private applyCivOptionsToFmg(): void {
    if (typeof options === "undefined") return;
    const generation = options.generation;
    delete generation.biome; // a sector shape sets its own after this; planets keep the climate
    generation.cultures.limit = this.state.civCultures;
    generation.cultures.set = this.state.civCultureSet;
    generation.setting = this.state.civSetting;
    generation.premise = structuredClone(this.state.civPremise);
    const settingEras = getSettingEras(this.state.civSetting);
    if (
      !options.map.eras?.length ||
      isSameEraList(options.map.eras, DEFAULT_ERAS) ||
      isSameEraList(options.map.eras, ASTRAL_ERAS)
    ) {
      options.map.eras = settingEras;
    }
    generation.cultures.sizeVariety = this.state.civSizeVariety;
    generation.graph.density = this.state.civDensity;
    generation.states.limit = this.state.civStates;
    generation.states.freeBurgs = this.state.civFreeBurgs;
    generation.states.sizeVariety = this.state.civSizeVariety;
    generation.provinces.ratio = this.state.civProvincesRatio;
    generation.religions.limit = this.state.civReligions;
    generation.burgs.limit = this.state.civBurgs;
    const population = options.map.population;
    population.skyBurgs = this.state.realmSkyBurgs;
    population.underdarkBurgs = this.state.realmUnderdarkBurgs;
    population.underwaterBurgs = this.state.realmUnderwaterBurgs;
    population.titanBurgs = this.state.realmTitanBurgs;
    population.hordeBurgs = this.state.realmHordeBurgs;
    population.wanderers = this.state.wanderers;
    setLivingWorld(this.state.livingWorld);
  }

  private async runWithDomSync(task: () => Promise<void>): Promise<void> {
    const hasDom = typeof document !== "undefined" && Boolean(document.getElementById("map"));
    if (hasDom) {
      resetZoom(0);
      undraw();
    }

    await task();

    if (hasDom) this.syncDomAfterWorld();
  }

  /** After the world's map data is in place: rebuild the 2D DOM and the layers. */
  private syncDomAfterWorld(): void {
    applyGraphSize();
    Hatches.sync();
    Options.persist();
    if (document.getElementById("optionsContent")) {
      void import("@/app/chrome/tabs/options-tab").then(({ syncOptionInputs }) => syncOptionInputs());
    }
    registerMap();
    if (!Layers.state.active.length) {
      Layers.show(...DEFAULT_FMG_OVERLAY_LAYERS);
    }
    Layers.drawAll();
    fitMapToScreen();
    invokeActiveZooming();
  }

  /** Bottom-up systems aggregate their worlds; top-down systems keep the sector target. */
  private syncSystemProfile(): void {
    const model = this.state.system;
    if (!model?.society) return;
    if (statOwnership(model.society.regime).stability !== "world") return;
    model.society.profile = aggregateSocietyProfile(model.society);
  }

  /** Reconcile a promoted wildland world's surface changes back into its region map and offworld partners. */
  private syncWildlandSurface(bodyId: string, summarize = true): void {
    const model = this.state.system;
    if (!model?.society || usesSystemEconomy(model.society.regime)) return;
    const body = model.society.bodies[bodyId];
    if (!body?.regionMap) return;
    if (summarize && typeof globalThis.pack !== "undefined" && globalThis.pack?.cells?.i) {
      measureBodyProfile(globalThis.pack, body);
      summarizeSurfaceIntoRegions(globalThis.pack, body, model.society.settingId, {
        preservePopulation: (model.coreWorlds ?? "auto") === "auto"
      });
    }
    reconcileSystemOffworldEconomy(model.society, {
      belts: model.belts,
      structures: model.structures,
      vessels: model.dockedVessels
    });
    this.syncSystemProfile();
  }

  /** Park the open world by its surface seed, so opening that exact world again is instant and lossless. */
  private parkCurrent(bodyId: string): void {
    const world = this.state.world;
    if (!world) return;
    this.syncWildlandSurface(bodyId, true);
    this.refreshDirty(bodyId);
    this.parked.set(world.spec.seed, {
      bodyId,
      world,
      grid: globalThis.grid,
      pack: globalThis.pack,
      options: structuredClone(options),
      styles: structuredClone(globalThis.styles ?? ({} as StylesData)),
      painter: this.state.painter,
      spec: this.state.spec,
      civ: pickCiv(this.state),
      center: this.viewportBridge?.getGlobeStage().getCenterLonLat() ?? [0, 0]
    });
  }

  private fingerprintOf(world: PlanetWorldData | SkinWorldData): string {
    return worldFingerprint({
      world,
      civSeed: this.civSeeds.get(world.spec.seed) ?? world.spec.seed,
      grid: globalThis.grid,
      pack: globalThis.pack
    });
  }

  /** Remember the state a world was generated or last saved in. */
  private markBaseline(world: PlanetWorldData | SkinWorldData): void {
    this.baselines.set(world.spec.seed, this.fingerprintOf(world));
    this.baselineRevisions.set(world.spec.seed, editJournal.revision(world.spec.seed));
    this.authoredBaselines.set(world.spec.seed, authoredKey(captureAuthored(globalThis.pack)));
  }

  /** Sheets and notes ride in the recipe, so a change to them alone still rebuilds exactly. */
  private authoredChanged(world: PlanetWorldData | SkinWorldData): boolean {
    const baseline = this.authoredBaselines.get(world.spec.seed);
    return baseline !== undefined && authoredKey(captureAuthored(globalThis.pack)) !== baseline;
  }

  /** A journaled or explicitly unjournaled change since the baseline, even if the hash misses it. */
  private revisionChanged(world: PlanetWorldData | SkinWorldData): boolean {
    const baseline = this.baselineRevisions.get(world.spec.seed);
    return baseline !== undefined && editJournal.revision(world.spec.seed) !== baseline;
  }

  private clearDirty(bodyId: string): void {
    if (this.state.dirty.includes(bodyId)) {
      this.update({ dirty: this.state.dirty.filter(id => id !== bodyId) });
    }
  }

  /** Recompute the departing world's badge before its data is parked. */
  private refreshDirty(bodyId: string): void {
    const world = this.state.world;
    if (!world) return;
    if (!this.baselines.has(world.spec.seed)) {
      this.markBaseline(world);
      return;
    }
    const hashChanged = this.fingerprintOf(world) !== this.baselines.get(world.spec.seed);
    // content changed without a journal entry: it cannot be replayed, so escalate to a snapshot
    // (authored sheets and notes are the exception: the recipe carries them)
    if (hashChanged && !this.revisionChanged(world) && !this.authoredChanged(world)) editJournal.markUnjournaled();
    const dirty = hashChanged || this.revisionChanged(world);
    const known = this.state.dirty.includes(bodyId);
    if (dirty === known) return;
    this.update({
      dirty: dirty ? [...this.state.dirty, bodyId] : this.state.dirty.filter(id => id !== bodyId)
    });
  }

  /** Whether the open world differs from its baseline; no state change beyond the escalation. */
  private currentWorldIsDirty(): boolean {
    const world = this.state.world;
    if (!world) return false;
    const baseline = this.baselines.get(world.spec.seed);
    const hashChanged = Boolean(baseline && this.fingerprintOf(world) !== baseline);
    if (hashChanged && !this.revisionChanged(world) && !this.authoredChanged(world)) editJournal.markUnjournaled();
    return hashChanged || this.revisionChanged(world);
  }

  /** Whether the open world's edits can be rebuilt from its recipe and journal alone. */
  private currentWorldCanRebuild(): boolean {
    const world = this.state.world;
    return Boolean(world && editJournal.canRebuild(world.spec.seed));
  }

  /** Put a parked body's world back: its map data, its surface, and its view. */
  private restoreParked(parked: ParkedWorld): void {
    const hasDom = typeof document !== "undefined" && Boolean(document.getElementById("map"));
    if (hasDom) {
      resetZoom(0);
      undraw();
    }
    globalThis.grid = parked.grid;
    globalThis.pack = parked.pack;
    globalThis.options = parked.options;
    globalThis.styles = parked.styles;
    setActiveOrogenWorld(parked.world);
    editJournal.resume(parked.world.spec.seed);
    this.update({
      world: parked.world,
      painter: parked.painter,
      spec: parked.spec,
      planetType: parked.world.kind === "skin" ? parked.world.spec.archetype : "terran",
      ...parked.civ
    });
    this.viewportBridge?.setWorld(parked.world, parked.painter);
    if (!this.baselines.has(parked.world.spec.seed)) this.markBaseline(parked.world);
    if (hasDom) {
      Styles.set(parked.styles);
      Styles.writeAll();
      this.syncDomAfterWorld();
    }
    void this.viewportBridge?.refreshFmgLayers();
  }

  private update(patch: Partial<ShellState>): void {
    const affectsSystems =
      "system" in patch ||
      "activeSystemBurgId" in patch ||
      "viewLevel" in patch ||
      "hasSector" in patch ||
      "sectorSeed" in patch ||
      "civSetting" in patch;
    this.state = { ...this.state, ...patch };
    if (affectsSystems) this.syncDevelopmentEffects();
    this.syncChart();
    this.emit();
  }

  /** Keep the per-burg development-effects registry in sync with active, parked, saved and unopened systems. */
  private syncDevelopmentEffects(): void {
    const sectorPack = this.getSectorPack();
    const burgs = sectorPack?.burgs ?? [];
    if (!sectorPack || !burgs.length) {
      if (!this.developmentEffectsKey) return;
      this.developmentEffectsKey = "";
      DevelopmentEffects.clear();
      return;
    }

    const models = new Map<number, SystemModel>();
    if (this.state.system && this.state.activeSystemBurgId !== null) {
      models.set(this.state.activeSystemBurgId, this.state.system);
    }
    for (const [burgId, session] of this.systemParks) {
      if (!models.has(burgId)) models.set(burgId, session.model);
    }

    const savedByBurg = new Map<number, SectorSystem>();
    for (const saved of this.importedSystems.values()) {
      const burgId = saved.burgId ?? parseBurgIdFromSeed(saved.key);
      if (burgId !== null && !savedByBurg.has(burgId)) savedByBurg.set(burgId, saved);
    }

    const entries: Array<[number, SystemDevelopmentEffects]> = [];
    for (const burg of burgs) {
      if (!burg?.i || burg.removed) continue;
      const model = models.get(burg.i);
      if (model) {
        entries.push([burg.i, resolveDevelopmentEffects(model.developments)]);
        continue;
      }
      const saved = savedByBurg.get(burg.i);
      const savedDevelopments = saved?.options.developments;
      if (savedDevelopments?.length) {
        entries.push([burg.i, resolveDevelopmentEffects(savedDevelopments)]);
        continue;
      }
      const seeded = defaultSeededDevelopments({ ...burg, spaceportTier: spaceportTierFor(burg) });
      entries.push([burg.i, resolveDevelopmentEffects(seeded)]);
    }

    const key = JSON.stringify(entries);
    if (key === this.developmentEffectsKey) return;
    this.developmentEffectsKey = key;
    DevelopmentEffects.clear();
    for (const [burgId, summary] of entries) DevelopmentEffects.set(burgId, summary);
  }

  private resetSystemState(): void {
    editJournal.reset();
    if (!this.state.system && this.state.viewLevel === "planet" && !this.state.survey && !this.state.activeBodyId) {
      return;
    }
    this.viewportBridge?.getGlobeStage().clearSystem();
    this.parked.clear();
    this.civSeeds.clear();
    this.baselines.clear();
    this.baselineRevisions.clear();
    this.authoredBaselines.clear();
    this.sectorChunks.clear();
    this.sectorRecipes.clear();
    this.pinnedIntent = [];
    this.preserveSectorOnRestore = false;
    this.skipLeaveGuard = false;
    this.systemModelBurgId = null;
    this.update({
      system: null,
      activeBodyId: null,
      viewLevel: "planet",
      selectedBodyId: null,
      survey: null,
      systemTime: 0,
      systemMotion: false,
      pinned: [],
      dirty: [],
      leaveGuard: null,
      sectorExport: null
    });
    this.viewportBridge?.getGlobeStage().setSystemMotion(false);
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}

export const astralShell = new AstralShellController();
