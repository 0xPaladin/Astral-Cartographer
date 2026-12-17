import type { SectorVessel } from "@/model/astral/sector-vessels";
import { HI as computeHabitability } from "@/model/physical/astral-system/astrophysics";
import { generateMoon, generatePlanet, type Moon, type Planet } from "@/model/physical/astral-system/planet";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import { type Belt, recomputePlanetOrbit, type System } from "@/model/physical/astral-system/system";
import { resolveArchetype } from "@/model/physical/planetary-profile";
import type { CelestialBody } from "@/model/system/solar-system";
import { SolarSystem } from "@/model/system/solar-system";
import { generateSystemCharacters, type SystemCharacterRecord } from "@/model/system/system-characters";
import {
  type LegacyInstallationBurg,
  resolveDevelopments,
  seedSystemDevelopments
} from "@/model/system/system-developments";
import { distributeSystemEconomy, usesSystemEconomy } from "@/model/system/system-economy";
import {
  generateSystemOrganizations,
  migrateLegacySystemFactions,
  reconcileSectorOrgsForSystem,
  resolveAnchorNodeId,
  resolveMainWorldAnchor
} from "@/model/system/system-organizations";
import {
  allocateShares,
  isTopDownPopulation,
  normalizedShares,
  populationEntries,
  readPopulationShares,
  rebalanceShares,
  regionShares,
  splitBodyRegions
} from "@/model/system/system-population";
import { generateSystemRoutes, type SystemRoute } from "@/model/system/system-routes";
import {
  type BeltSociety,
  type BodyCultureShare,
  type BodySociety,
  buildBodyRegionMap,
  type CoreWorldsOption,
  generateSystemSociety,
  type StructureSociety,
  type SystemCultureRecord,
  type SystemCultureRegime,
  type SystemPolityRecord,
  type SystemSociety
} from "@/model/system/system-society";
import type { PolityPolicy, StatProfile } from "@/model/system/system-stats";
import {
  type BeltOverride,
  createDefaultStructure,
  isGeneratedStructureId,
  normalizeStructure,
  type StructureAnchor,
  type StructureKind,
  type StructureStatus,
  type SystemStructure,
  seedSystemStructures
} from "@/model/system/system-structures";
import { reconcileSystemOffworldEconomy, type SystemOffworldEconomy } from "@/model/system/wildland-economy";
import type { OrogenRegionRaster, RegionDetail, WorldRegionMap } from "@/model/system/world-regions";
import type { SystemDevelopment } from "@/types/development";
import type { Faction } from "@/types/factions";
import type { SystemDowntimeState, SystemOrgAnchor } from "@/types/pathfinder-downtime";
import type { OriginBurgEconomy, PlanetaryArchetype, SystemOriginContext } from "@/types/planetary";
import { hashOrogenSpec, type OrogenQuality } from "../orogen-spec";
import { defaultSkinSpec, hashSkinSpec, type SkinArchetype } from "../skin/skin-spec";
import type { Surface } from "../world-data";
import { isGiantBody } from "./system-look";
import { knownNodeIds } from "./system-nodes";
import { bodySpec, terraformBodySpec } from "./system-spec";

/** A hand-placed direct link between two worlds; user data, saved with the system. */
export interface SystemPortal {
  id: string;
  fromBodyId: string;
  toBodyId: string;
  name?: string;
  lock?: boolean;
}

/** Hand-authored overrides for cultures, polities/claims, belt syndicates, and structure holdings; saved when edited. */
export interface SystemSocietyOverride {
  cradleBodyId: string;
  cores: string[];
  cultures: SystemCultureRecord[];
  bodies: Record<string, BodySociety>;
  belts: Record<string, BeltSociety>;
  structures?: Record<string, StructureSociety>;
  profile?: StatProfile;
  policy?: PolityPolicy;
  offworld?: SystemOffworldEconomy;
}

/** Fine-grained per-body parameter overrides edited in the Planet / Moon table editors. */
export interface BodyParamOverride {
  name?: string;
  archetype?: PlanetaryArchetype;
  orbitAU?: number;
  eccentricity?: number;
  radius?: number;
  density?: number;
  hydrographics?: number;
  atmosphere?: string;
  HI?: number;
  /** tombstone a procedural body; pinned so it stays gone */
  removed?: boolean;
  lock?: boolean;
}

/** The generated system around the planet the session is on. */
export interface SystemModel {
  /** the user's system seed; the astro port reads `${systemSeed}/astral/system` */
  systemSeed: string;
  societySeed?: string;
  /** the sector burg's population points: the budget the system's worlds split */
  systemPoints?: number;
  /** whether the sector system has a habitable world: a void system's points keep only the void share */
  habitable?: boolean;
  /** the sector state's stat snapshot, used as the system's initial profile */
  sectorProfile?: StatProfile;
  /** the sector state's fiscal policy, used by top-down regimes */
  sectorPolicy?: PolityPolicy;
  starClass?: string;
  name?: string;
  forceHabitable?: boolean;
  planetCount?: number;
  orbitScale?: number;
  orbitOverrides?: Record<string, number>;
  bodyArchetypes?: Record<string, PlanetaryArchetype>;
  bodyOverrides?: Record<string, BodyParamOverride>;
  /** user-authored planets and moons, persisted by id like custom belts */
  customBodies?: CelestialBody[];
  cultureRegime?: SystemCultureRegime;
  cultureSet?: string;
  coreWorlds?: CoreWorldsOption;
  habitabilityBoost?: boolean;
  localCultures?: boolean;
  sectorSetting?: string;
  originContext?: SystemOriginContext;
  /** the burg economy snapshot copied down at adoption; never re-read from the sector */
  originEconomy?: OriginBurgEconomy;
  systemHook?: string;
  worldTags?: string[];
  isSolPreset?: boolean;
  society?: SystemSociety;
  /** non-empty only when the user manually edited cultures or polities */
  societyOverride?: SystemSocietyOverride;
  /** the delta-V lanes between settled planets; derived from the society unless manually edited */
  routes: SystemRoute[];
  /** non-empty only when the user manually edited system routes */
  routesOverride?: SystemRoute[];
  /** system-level 10x Pathfinder organizations and facilities (procedural + overrides) */
  organizations?: SystemDowntimeState;
  /** authored or locked system organizations persisted across reloads */
  organizationsOverride?: SystemDowntimeState;
  /** system-level characters (procedural + overrides) */
  characters?: SystemCharacterRecord[];
  /** authored or locked system characters persisted across reloads */
  charactersOverride?: SystemCharacterRecord[];
  /** the system's active asteroid belts (procedural + overrides + custom belts) */
  belts: System["belts"];
  beltOverrides?: Record<string, BeltOverride>;
  customBelts?: Belt[];
  /** user-authored or hook/tag-seeded stations, Orbitals, Ringworlds, and Dyson structures */
  structures: SystemStructure[];
  /** tombstones suppressing deleted generated structures across reloads */
  structureTombstones?: SystemStructure[];
  /** location-anchored installations: regions, belts, structures, body/stellar orbits */
  developments: SystemDevelopment[];
  /** tombstones suppressing deleted generated developments across reloads */
  developmentTombstones?: SystemDevelopment[];
  /** transient projection of docked sector megaships; persisted in SectorFile.vessels, never SystemOverrides */
  dockedVessels?: SectorVessel[];
  /** the user's hand-placed portals; saved with the system */
  portals: SystemPortal[];
  bodies: CelestialBody[];
  star: System["star"] | null;
  homeworldId: string;
  /** the planet the session started from, pinned as the homeworld */
  homeworldSurface: Surface;
}

export interface AdoptSystemOptions {
  systemSeed?: string;
  societySeed?: string;
  systemPoints?: number;
  habitable?: boolean;
  sectorProfile?: StatProfile;
  sectorPolicy?: PolityPolicy;
  starClass?: string;
  name?: string;
  forceHabitable?: boolean;
  planetCount?: number;
  orbitScale?: number;
  orbitOverrides?: Record<string, number>;
  bodyArchetypes?: Record<string, PlanetaryArchetype>;
  bodyOverrides?: Record<string, BodyParamOverride>;
  /** user-authored planets and moons, persisted by id like custom belts */
  customBodies?: CelestialBody[];
  cultureRegime?: SystemCultureRegime;
  cultureSet?: string;
  coreWorlds?: CoreWorldsOption;
  habitabilityBoost?: boolean;
  localCultures?: boolean;
  /** hand-authored society overrides persisted from system editors */
  societyOverride?: SystemSocietyOverride;
  /** hand-authored routes persisted from the system routes editor */
  routesOverride?: SystemRoute[];
  /** hand-authored or locked system organizations */
  organizationsOverride?: SystemDowntimeState;
  /** legacy pre-unification system factions override (auto-upgraded on adopt) */
  factionsOverride?: readonly Parameters<typeof migrateLegacySystemFactions>[0][number][];
  /** hand-authored or locked system characters */
  charactersOverride?: SystemCharacterRecord[];
  /** hand-placed portals; any whose worlds no longer exist are dropped on adopt */
  portals?: SystemPortal[];
  beltOverrides?: Record<string, BeltOverride>;
  customBelts?: Belt[];
  structures?: SystemStructure[];
  developments?: SystemDevelopment[];
  /** legacy sector burg installation flags passed at initial adopt/refresh */
  legacyBurg?: LegacyInstallationBurg;
  dockedVessels?: SectorVessel[];
  sectorSetting?: string;
  originContext?: SystemOriginContext;
  /** the burg economy snapshot; defaults to `originContext.economy` */
  originEconomy?: OriginBurgEconomy;
  /** sector burg id when adopted from a sector star system, used for Sector Org auto-population */
  sectorBurgId?: number;
  /** sector organizations snapshot used to mirror active HQ/outpost entries on the Main World */
  sectorFactions?: readonly Faction[];
  /** resolved system hook id (reason) */
  systemHook?: string;
  /** resolved world tag ids */
  worldTags?: string[];
  isSolPreset?: boolean;
}

/** Replace a system's hand-placed portals; pure, so the shell just swaps the model. */
export function updateModelPortals(model: SystemModel, portals: SystemPortal[]): SystemModel {
  const known = knownNodeIds(model);
  const valid = portals.filter(
    portal => portal.fromBodyId !== portal.toBodyId && known.has(portal.fromBodyId) && known.has(portal.toBodyId)
  );
  return { ...model, portals: valid };
}

function applyOrbitToBodies(
  bodies: CelestialBody[],
  star: StarSummary | null,
  bodyId: string,
  orbitAU: number,
  bodyArchetypes?: Record<string, PlanetaryArchetype>
): number | null {
  if (!star) return null;
  const index = bodies.findIndex(entry => entry.id === bodyId && entry.kind === "planet");
  if (index < 0) return null;
  const current = bodies[index]!;
  const astro = structuredClone(current.astro) as Planet;
  recomputePlanetOrbit(astro, star, orbitAU);
  const subtype = astro.subtype;
  const isGiant = current.archetype === "gas_giant" || subtype === "Neptune-like";
  bodies[index] = {
    ...current,
    astro,
    archetype: bodyArchetypes?.[bodyId] ?? (isGiant ? current.archetype : resolveArchetype(astro)),
    orbit: {
      ...current.orbit,
      semiMajorAxisAU: astro.orbit,
      periodDays: astro.periodDays ?? current.orbit.periodDays
    }
  };
  for (let i = 0; i < bodies.length; i += 1) {
    const moonBody = bodies[i]!;
    if (moonBody.kind !== "moon" || moonBody.parentId !== bodyId) continue;
    const moonAstro = astro.moons[moonBody.astro.i];
    if (!moonAstro) continue;
    bodies[i] = {
      ...moonBody,
      astro: moonAstro,
      archetype: bodyArchetypes?.[moonBody.id] ?? resolveArchetype(moonAstro)
    };
  }
  return astro.orbit;
}

function extractSocietyOverride(society: SystemSociety): SystemSocietyOverride {
  const structures = Object.fromEntries(
    Object.entries(society.structures ?? {}).map(([id, entry]) => [
      id,
      {
        ...entry,
        cultures: entry.cultures.map(c => ({ ...c })),
        polities: entry.polities.map(p => ({ ...p }))
      }
    ])
  );
  return {
    cradleBodyId: society.cradleBodyId,
    cores: [...society.cores],
    cultures: society.cultures.map(c => ({ ...c, values: [...c.values] })),
    bodies: Object.fromEntries(
      Object.entries(society.bodies).map(([id, b]) => {
        const { regionMap, ...rest } = b;
        return [
          id,
          {
            ...rest,
            ...(b.regionMapAuthored && regionMap ? { regionMap } : {}),
            cultures: b.cultures.map(c => ({ ...c })),
            polities: b.polities.map(p => ({ ...p }))
          }
        ];
      })
    ),
    belts: Object.fromEntries(
      Object.entries(society.belts).map(([id, belt]) => [id, { ...belt, polities: belt.polities.map(p => ({ ...p })) }])
    ),
    ...(Object.keys(structures).length ? { structures } : {}),
    ...(society.profile ? { profile: structuredClone(society.profile) } : {}),
    ...(society.policy ? { policy: structuredClone(society.policy) } : {}),
    ...(society.offworld ? { offworld: structuredClone(society.offworld) } : {})
  };
}

function mergeById<T extends { id: string }>(base: readonly T[], locked: readonly T[]): T[] {
  const byId = new Map(locked.map(item => [item.id, item]));
  const merged = base.map(item => byId.get(item.id) ?? item);
  const seen = new Set(base.map(item => item.id));
  for (const item of locked) {
    if (!seen.has(item.id)) merged.push(item);
  }
  return merged;
}

function applySocietyOverride(base: SystemSociety, override: SystemSocietyOverride): SystemSociety {
  const knownNodes = new Set([...base.effectiveBodies.map(b => b.id), ...Object.keys(base.structures ?? {})]);
  const lockedOnlyCultures = override.cultures.length > 0 && override.cultures.every(c => c.lock);
  const cultures = override.cultures.length
    ? lockedOnlyCultures
      ? mergeById(base.cultures, override.cultures)
      : override.cultures
    : base.cultures;
  const knownCultures = new Set(cultures.map(c => c.id));
  const fallbackCultureId = cultures[0]?.id;
  const bodies: Record<string, BodySociety> = {};
  for (const bodyId of Object.keys(base.bodies)) {
    const custom = override.bodies[bodyId];
    const baseBody = base.bodies[bodyId]!;
    if (!custom) {
      bodies[bodyId] = {
        ...baseBody,
        cultures: baseBody.cultures.filter(entry => knownCultures.has(entry.cultureId)),
        polities: baseBody.polities.filter(entry => knownCultures.has(entry.cultureId))
      };
      continue;
    }
    const lockedOnlyPolities = custom.polities.length > 0 && custom.polities.every(p => p.lock);
    const rawPolities = lockedOnlyPolities ? mergeById(baseBody.polities, custom.polities) : custom.polities;
    const polities = rawPolities.filter(entry => knownCultures.has(entry.cultureId));
    bodies[bodyId] = {
      ...custom,
      population: custom.population ?? baseBody.population,
      populationShare: custom.populationShare ?? baseBody.populationShare,
      landAreaKm2: custom.landAreaKm2 ?? baseBody.landAreaKm2 ?? 0,
      detail: custom.detail ?? baseBody.detail,
      landBias: custom.landBias ?? baseBody.landBias,
      requestedBurgs: custom.requestedBurgs ?? baseBody.requestedBurgs,
      producedBurgs: custom.producedBurgs ?? baseBody.producedBurgs,
      requestedStates: custom.requestedStates ?? baseBody.requestedStates,
      producedStates: custom.producedStates ?? baseBody.producedStates,
      regionMap: custom.regionMap ?? baseBody.regionMap,
      regionMapAuthored: custom.regionMapAuthored ?? baseBody.regionMapAuthored,
      polities,
      cultures: lockedOnlyPolities
        ? syncCulturesFromPolities(bodyId, custom.cultures, polities, cultures, base.cradleBodyId)
        : custom.cultures.filter(entry => knownCultures.has(entry.cultureId))
    };
  }
  const belts: Record<string, BeltSociety> = {};
  for (const beltId of Object.keys(base.belts)) {
    const custom = override.belts[beltId];
    const baseBelt = base.belts[beltId]!;
    if (!custom) {
      belts[beltId] = {
        ...baseBelt,
        polities: baseBelt.polities.filter(entry => knownCultures.has(entry.cultureId))
      };
      continue;
    }
    const lockedOnlyPolities = custom.polities.length > 0 && custom.polities.every(p => p.lock);
    const rawPolities = lockedOnlyPolities ? mergeById(baseBelt.polities, custom.polities) : custom.polities;
    belts[beltId] = {
      ...custom,
      population: custom.population ?? baseBelt.population,
      populationShare: custom.populationShare ?? baseBelt.populationShare,
      polities: rawPolities.filter(entry => knownCultures.has(entry.cultureId))
    };
  }
  const structures: Record<string, StructureSociety> = {};
  for (const structureId of Object.keys(base.structures ?? {})) {
    const custom = override.structures?.[structureId];
    const baseStruct = base.structures[structureId]!;
    if (!custom) {
      structures[structureId] = {
        ...baseStruct,
        cultures: baseStruct.cultures.filter(entry => knownCultures.has(entry.cultureId)),
        polities: baseStruct.polities.filter(entry => knownCultures.has(entry.cultureId))
      };
      continue;
    }
    const lockedOnlyPolities = custom.polities.length > 0 && custom.polities.every(p => p.lock);
    const rawPolities = lockedOnlyPolities ? mergeById(baseStruct.polities, custom.polities) : custom.polities;
    const polities = rawPolities.filter(entry => knownCultures.has(entry.cultureId));
    structures[structureId] = {
      ...custom,
      population: custom.population ?? baseStruct.population,
      populationShare: custom.populationShare ?? baseStruct.populationShare,
      areaKm2: custom.areaKm2 ?? baseStruct.areaKm2,
      settledFraction: custom.settledFraction ?? baseStruct.settledFraction,
      polities,
      cultures: lockedOnlyPolities
        ? syncCulturesFromPolities(structureId, custom.cultures, polities, cultures, base.cradleBodyId)
        : custom.cultures.filter(entry => knownCultures.has(entry.cultureId))
    };
  }
  const cores = override.cores.filter(id => knownNodes.has(id));
  const cradleBodyId = knownNodes.has(override.cradleBodyId) ? override.cradleBodyId : base.cradleBodyId;
  if (!fallbackCultureId) return base;
  return {
    ...base,
    cradleBodyId,
    cores: cores.length ? cores : base.cores,
    cultures,
    bodies,
    belts,
    structures,
    ...(override.profile ? { profile: structuredClone(override.profile) } : {}),
    ...(override.policy ? { policy: structuredClone(override.policy) } : {}),
    ...(override.offworld ? { offworld: structuredClone(override.offworld) } : {})
  };
}

const KNOWN_ATMOSPHERES = new Set(["Breathable", "Filterable", "Inert", "Corrosive", "Toxic", "Trace", "Crushing"]);

function applyBodyParamOverrides(
  bodies: CelestialBody[],
  star: StarSummary | null,
  bodyOverrides?: Record<string, BodyParamOverride>,
  bodyArchetypes?: Record<string, PlanetaryArchetype>
): void {
  if (!bodyOverrides) return;
  for (let i = 0; i < bodies.length; i += 1) {
    const entry = bodies[i]!;
    const ov = bodyOverrides[entry.id];
    if (!ov) continue;
    if (entry.kind === "planet" && ov.orbitAU !== undefined) {
      applyOrbitToBodies(bodies, star, entry.id, ov.orbitAU, bodyArchetypes);
    }
    const current = bodies[i]!;
    const astro = structuredClone(current.astro);
    let recomputePhys = false;
    if (current.kind === "moon" && ov.orbitAU !== undefined) {
      astro.orbit = Math.max(0.1, ov.orbitAU);
    }
    if (ov.eccentricity !== undefined) astro.eccentricity = Math.min(0.9, Math.max(0, ov.eccentricity));
    if (ov.radius !== undefined) {
      astro.radius = Math.max(50, ov.radius);
      recomputePhys = true;
    }
    if (ov.density !== undefined) {
      astro.density = Math.max(0.1, ov.density);
      recomputePhys = true;
    }
    if (ov.hydrographics !== undefined) {
      astro.hydrographics = Math.min(100, Math.max(0, ov.hydrographics));
      recomputePhys = true;
    }
    if (ov.atmosphere !== undefined && KNOWN_ATMOSPHERES.has(ov.atmosphere)) {
      astro.atmosphere = ov.atmosphere;
      recomputePhys = true;
    }
    if (recomputePhys || ov.orbitAU !== undefined) {
      const atm = KNOWN_ATMOSPHERES.has(astro.atmosphere) ? astro.atmosphere : "Trace";
      const hab = computeHabitability(astro.insolation, astro.radius, astro.density, astro.hydrographics, atm);
      Object.assign(astro, hab);
    }
    if (ov.HI !== undefined) astro.HI = Math.min(6, Math.max(1, Math.round(ov.HI)));
    const nextOrbit = {
      ...current.orbit,
      ...(current.kind === "moon" && ov.orbitAU !== undefined ? { semiMajorAxisAU: astro.orbit } : {}),
      ...(ov.eccentricity !== undefined ? { eccentricity: astro.eccentricity } : {})
    };
    bodies[i] = {
      ...current,
      name: ov.name?.trim() || current.name,
      archetype: ov.archetype && isLandable(current) ? ov.archetype : current.archetype,
      astro,
      orbit: nextOrbit
    };
  }
}

/** A body without its generated surface state; persisted custom bodies rebuild on load. */
function stripRuntimeBody(body: CelestialBody): CelestialBody {
  const { snapshot: _snapshot, textureUrl: _textureUrl, ...rest } = body;
  return { ...rest, materialized: false };
}

/** Append authored bodies, replacing any procedural body with the same id. */
function mergeCustomBodies(bodies: CelestialBody[], customBodies?: readonly CelestialBody[]): CelestialBody[] {
  if (!customBodies?.length) return bodies;
  const byId = new Map(customBodies.map(body => [body.id, structuredClone(body)]));
  const merged = bodies.map(body => byId.get(body.id) ?? body);
  const present = new Set(merged.map(body => body.id));
  for (const body of customBodies) {
    if (!present.has(body.id)) merged.push(structuredClone(body));
  }
  return merged;
}

/** Drop tombstoned bodies and any moon whose parent is gone. */
function dropRemovedBodies(
  bodies: CelestialBody[],
  bodyOverrides?: Record<string, BodyParamOverride>
): CelestialBody[] {
  if (!bodyOverrides) return bodies;
  const removed = new Set(
    Object.entries(bodyOverrides)
      .filter(([, override]) => override.removed)
      .map(([id]) => id)
  );
  if (!removed.size) return bodies;
  return bodies.filter(body => !removed.has(body.id) && !(body.parentId && removed.has(body.parentId)));
}

function rebuildModelSociety(
  bodies: CelestialBody[],
  star: SystemModel["star"],
  homeworldId: string,
  opts: Pick<
    SystemModel,
    | "systemSeed"
    | "societySeed"
    | "systemPoints"
    | "habitable"
    | "sectorProfile"
    | "sectorPolicy"
    | "cultureRegime"
    | "cultureSet"
    | "coreWorlds"
    | "habitabilityBoost"
    | "localCultures"
    | "belts"
    | "structures"
    | "dockedVessels"
    | "sectorSetting"
    | "originContext"
    | "systemHook"
    | "worldTags"
    | "isSolPreset"
    | "bodyArchetypes"
    | "societyOverride"
    | "routesOverride"
    | "organizationsOverride"
    | "charactersOverride"
  > & {
    factionsOverride?: AdoptSystemOptions["factionsOverride"];
    sectorBurgId?: AdoptSystemOptions["sectorBurgId"];
    sectorFactions?: AdoptSystemOptions["sectorFactions"];
  }
): {
  bodies: CelestialBody[];
  society: SystemSociety;
  routes: SystemRoute[];
  organizations: SystemDowntimeState;
  characters: SystemCharacterRecord[];
} {
  const generated = generateSystemSociety({
    systemSeed: opts.systemSeed,
    societySeed: opts.societySeed,
    systemPoints: opts.systemPoints,
    habitable: opts.habitable,
    sectorProfile: opts.sectorProfile,
    sectorPolicy: opts.sectorPolicy,
    bodies,
    homeworldId,
    regime: opts.cultureRegime,
    cultureSet: opts.cultureSet,
    coreWorlds: opts.coreWorlds,
    habitabilityBoost: opts.habitabilityBoost,
    localCultures: opts.localCultures,
    belts: opts.belts,
    structures: opts.structures,
    sectorSetting: opts.sectorSetting,
    originContext: opts.originContext,
    isSolPreset: opts.isSolPreset
  });
  const society = opts.societyOverride ? applySocietyOverride(generated, opts.societyOverride) : generated;
  if (!usesSystemEconomy(society.regime)) {
    reconcileSystemOffworldEconomy(society, {
      belts: opts.belts,
      structures: opts.structures,
      vessels: opts.dockedVessels
    });
  }
  const effectiveBodies = society.effectiveBodies.map(entry => {
    const manualArchetype = opts.bodyArchetypes?.[entry.id];
    return manualArchetype && isLandable(entry) ? { ...entry, archetype: manualArchetype } : entry;
  });
  const known = knownNodeIds({
    bodies: effectiveBodies,
    belts: opts.belts,
    structures: opts.structures,
    dockedVessels: opts.dockedVessels
  });
  const generatedRoutes = generateSystemRoutes(effectiveBodies, society, star, {
    belts: opts.belts,
    structures: opts.structures
  });
  let routes: SystemRoute[];
  if (opts.routesOverride) {
    const valid = opts.routesOverride.filter(
      r => r.fromBodyId !== r.toBodyId && known.has(r.fromBodyId) && known.has(r.toBodyId)
    );
    const lockedOnly = valid.length > 0 && valid.every(r => r.lock);
    routes = lockedOnly ? mergeById(generatedRoutes, valid) : valid;
  } else {
    routes = generatedRoutes;
  }

  const generatedOrgs = generateSystemOrganizations({
    systemSeed: opts.systemSeed,
    societySeed: opts.societySeed,
    society,
    belts: opts.belts,
    structures: opts.structures,
    systemHook: opts.systemHook,
    worldTags: opts.worldTags,
    isSolPreset: opts.isSolPreset
  });
  const sanitizeAnchor = (anchor: SystemOrgAnchor): SystemOrgAnchor => {
    const nodeId = resolveAnchorNodeId(anchor);
    if (!known.has(nodeId)) return { kind: "node", nodeId: homeworldId };
    if (anchor.kind === "region") {
      const hasReg = society.bodies[anchor.bodyId]?.regionMap?.regions.some(r => r.id === anchor.regionId);
      return hasReg ? anchor : { kind: "node", nodeId: anchor.bodyId };
    }
    return anchor;
  };
  let organizations: SystemDowntimeState;
  const rawOverride =
    opts.organizationsOverride ??
    (opts.factionsOverride?.length ? migrateLegacySystemFactions(opts.factionsOverride, society.settingId) : undefined);
  if (rawOverride) {
    const validOrgs = rawOverride.organizations.map(o => ({ ...o, anchor: sanitizeAnchor(o.anchor) }));
    const validBuildings = rawOverride.buildings.map(b => ({ ...b, anchor: sanitizeAnchor(b.anchor) }));
    const lockedOnly = validOrgs.length > 0 && validOrgs.every(o => o.lock || o.removed);
    organizations = lockedOnly
      ? {
          organizations: mergeById(generatedOrgs.organizations, validOrgs),
          buildings: mergeById(generatedOrgs.buildings, validBuildings),
          ...(rawOverride.capital ? { capital: rawOverride.capital } : {})
        }
      : {
          organizations: validOrgs,
          buildings: validBuildings,
          ...(rawOverride.capital ? { capital: rawOverride.capital } : {})
        };
  } else {
    organizations = generatedOrgs;
  }

  if (opts.sectorBurgId && opts.sectorFactions) {
    const mainWorldAnchor = resolveMainWorldAnchor({ homeworldId, society });
    const mainBodyId = resolveAnchorNodeId(mainWorldAnchor);
    const patronPolityId = society.bodies[mainBodyId]?.polities[0]?.id;
    organizations = reconcileSectorOrgsForSystem(organizations, {
      burgId: opts.sectorBurgId,
      sectorFactions: opts.sectorFactions,
      mainWorldAnchor,
      patronPolityId,
      settingId: society.settingId
    });
  }

  const generatedCharacters = generateSystemCharacters({
    systemSeed: opts.systemSeed,
    societySeed: opts.societySeed,
    society,
    organizations: organizations.organizations.filter(o => !o.removed)
  });
  let characters: SystemCharacterRecord[];
  if (opts.charactersOverride) {
    const valid = opts.charactersOverride.map(c => ({
      ...c,
      ...(c.locationNodeId && !known.has(c.locationNodeId) ? { locationNodeId: undefined } : {})
    }));
    const lockedOnly = valid.length > 0 && valid.every(c => c.lock || c.manual);
    characters = lockedOnly ? mergeById(generatedCharacters, valid) : valid;
  } else {
    characters = generatedCharacters;
  }

  return { bodies: effectiveBodies, society, routes, organizations, characters };
}

function normalizeBeltBounds(innerAU: number, outerAU: number): { innerAU: number; outerAU: number } {
  const safeInner = Math.max(0.05, Math.round(innerAU * 1000) / 1000);
  const safeOuter = Math.max(safeInner + 0.05, Math.round(outerAU * 1000) / 1000);
  return { innerAU: safeInner, outerAU: safeOuter };
}

function applyBeltPatch(belt: Belt, ov: BeltOverride): Belt {
  const bounds = normalizeBeltBounds(ov.innerAU ?? belt.innerAU, ov.outerAU ?? belt.outerAU);
  return {
    ...belt,
    name: ov.name?.trim() || belt.name,
    ...bounds,
    ...(ov.composition !== undefined ? { composition: ov.composition } : {}),
    ...(ov.density !== undefined ? { density: ov.density } : {}),
    ...(ov.lock !== undefined ? { lock: ov.lock } : {})
  };
}

function resolveBelts(
  baseBelts: readonly Belt[],
  beltOverrides?: Record<string, BeltOverride>,
  customBelts?: readonly Belt[]
): Belt[] {
  const resolved: Belt[] = [];
  const seen = new Set<string>();
  for (const belt of baseBelts) {
    const ov = beltOverrides?.[belt.id];
    if (ov?.removed) continue;
    const merged = ov ? applyBeltPatch(belt, ov) : { ...belt };
    resolved.push(merged);
    seen.add(merged.id);
  }
  for (const custom of customBelts ?? []) {
    if (seen.has(custom.id)) continue;
    const bounds = normalizeBeltBounds(custom.innerAU, custom.outerAU);
    resolved.push({
      ...custom,
      name: custom.name.trim() || "Custom Belt",
      ...bounds
    });
    seen.add(custom.id);
  }
  return resolved;
}

function isAnchorValid(anchor: StructureAnchor, bodies: readonly CelestialBody[], belts: readonly Belt[]): boolean {
  if (anchor.type === "star") return true;
  if (anchor.type === "body") return bodies.some(b => b.id === anchor.parentId);
  return belts.some(b => b.id === anchor.beltId);
}

function resolveStructures(
  structures: readonly SystemStructure[] | undefined,
  bodies: readonly CelestialBody[],
  belts: readonly Belt[]
): SystemStructure[] {
  if (!structures?.length) return [];
  const out: SystemStructure[] = [];
  const seen = new Set<string>();
  for (const entry of structures) {
    if (seen.has(entry.id)) continue;
    if (!isAnchorValid(entry.anchor, bodies, belts)) continue;
    seen.add(entry.id);
    out.push(normalizeStructure(entry));
  }
  return out;
}

/** Build the catalog around the active planet, pinning it as the homeworld. */
export function adoptSystem(homeworldSurface: Surface, options: AdoptSystemOptions = {}): SystemModel {
  const systemSeed = options.systemSeed?.trim() || homeworldSurface.spec.seed;
  const systemHook = options.systemHook ?? options.originContext?.systemHook;
  const worldTags = options.worldTags ?? options.originContext?.worldTags;
  const sectorProfile = options.sectorProfile ?? options.originContext?.profile;
  const sectorPolicy = options.sectorPolicy ?? options.originContext?.policy;
  const originEconomy = options.originEconomy ?? options.originContext?.economy;
  const forceHabitable = options.forceHabitable ?? true;
  SolarSystem.initFromSeed(`${systemSeed}/astral/system`, {
    primaryType: options.starClass,
    systemName: options.name,
    forceHabitable,
    planetCount: options.planetCount,
    orbitScale: options.orbitScale
  });
  const bodies = [...SolarSystem.bodies];
  const star = SolarSystem.star;
  const beltOverrides = options.beltOverrides ? structuredClone(options.beltOverrides) : undefined;
  const customBelts = options.customBelts?.length ? structuredClone(options.customBelts) : undefined;
  const belts = resolveBelts(SolarSystem.belts, beltOverrides, customBelts);
  const orbitOverrides = options.orbitOverrides ? { ...options.orbitOverrides } : undefined;
  if (orbitOverrides) {
    for (const [bodyId, orbitAU] of Object.entries(orbitOverrides)) {
      const applied = applyOrbitToBodies(bodies, star, bodyId, orbitAU, options.bodyArchetypes);
      if (applied !== null) orbitOverrides[bodyId] = applied;
    }
  }
  const bodyArchetypes = options.bodyArchetypes ? { ...options.bodyArchetypes } : undefined;
  if (bodyArchetypes) {
    for (let i = 0; i < bodies.length; i += 1) {
      const entry = bodies[i]!;
      const override = bodyArchetypes[entry.id];
      if (override && isLandable(entry)) bodies[i] = { ...entry, archetype: override };
    }
  }
  const bodyOverrides = options.bodyOverrides ? structuredClone(options.bodyOverrides) : undefined;
  applyBodyParamOverrides(bodies, star, bodyOverrides, bodyArchetypes);
  const resolvedBodies = dropRemovedBodies(mergeCustomBodies(bodies, options.customBodies), bodyOverrides);
  bodies.splice(0, bodies.length, ...resolvedBodies);
  const preferredHomeworld = SolarSystem.homeworldId;
  const homeworldId =
    (preferredHomeworld && bodies.some(body => body.id === preferredHomeworld) ? preferredHomeworld : null) ??
    bodies.find(body => isLandable(body))?.id ??
    bodies[0]?.id ??
    "";
  const generatedStructures = seedSystemStructures({
    systemSeed,
    systemHook,
    worldTags,
    bodies,
    belts,
    homeworldId,
    isSolPreset: options.isSolPreset,
    isCore: options.originContext?.isCapital,
    population: options.systemPoints ?? options.originContext?.population
  });
  const inputStructures = options.structures;
  let mergedStructuresRaw: SystemStructure[];
  if (!inputStructures) {
    mergedStructuresRaw = generatedStructures;
  } else {
    const lockedOnly = inputStructures.length > 0 && inputStructures.every(entry => entry.lock || entry.removed);
    mergedStructuresRaw = lockedOnly ? mergeById(generatedStructures, inputStructures) : [...inputStructures];
  }
  const structureTombstoneMap = new Map<string, SystemStructure>();
  const liveStructureCandidates: SystemStructure[] = [];
  for (const entry of mergedStructuresRaw) {
    if (entry.removed) structureTombstoneMap.set(entry.id, { ...entry, removed: true, lock: true });
    else liveStructureCandidates.push(entry);
  }
  const structures = resolveStructures(liveStructureCandidates, bodies, belts);
  const structureTombstones = structureTombstoneMap.size ? [...structureTombstoneMap.values()] : undefined;
  const inputDevelopments = options.developments;
  const developments = resolveDevelopments(inputDevelopments);
  const rawDevTombstones = (inputDevelopments ?? []).filter(entry => entry.removed);
  const developmentTombstones = rawDevTombstones.length ? rawDevTombstones : undefined;
  // node ids are stable across rerolls, so surviving portals keep their endpoints; orphans drop
  const known = knownNodeIds({ bodies, belts, structures });
  const portals = (options.portals ?? []).filter(
    portal => known.has(portal.fromBodyId) && known.has(portal.toBodyId) && portal.fromBodyId !== portal.toBodyId
  );
  const {
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters
  } = rebuildModelSociety(bodies, star, homeworldId, {
    systemSeed,
    societySeed: options.societySeed,
    systemPoints: options.systemPoints,
    habitable: options.habitable,
    sectorProfile,
    sectorPolicy,
    cultureRegime: options.cultureRegime,
    cultureSet: options.cultureSet,
    coreWorlds: options.coreWorlds,
    habitabilityBoost: options.habitabilityBoost,
    localCultures: options.localCultures,
    belts,
    structures,
    dockedVessels: options.dockedVessels,
    sectorSetting: options.sectorSetting,
    originContext: options.originContext,
    systemHook,
    worldTags,
    isSolPreset: options.isSolPreset,
    bodyArchetypes,
    societyOverride: options.societyOverride,
    routesOverride: options.routesOverride,
    organizationsOverride: options.organizationsOverride,
    factionsOverride: options.factionsOverride,
    charactersOverride: options.charactersOverride,
    ...(options.sectorBurgId !== undefined ? { sectorBurgId: options.sectorBurgId } : {}),
    ...(options.sectorFactions !== undefined ? { sectorFactions: options.sectorFactions } : {})
  });
  const assembled: SystemModel = {
    systemSeed,
    ...(options.societySeed !== undefined ? { societySeed: options.societySeed } : {}),
    ...(options.systemPoints !== undefined ? { systemPoints: options.systemPoints } : {}),
    ...(options.habitable !== undefined ? { habitable: options.habitable } : {}),
    ...(sectorProfile ? { sectorProfile } : {}),
    ...(sectorPolicy ? { sectorPolicy } : {}),
    starClass: options.starClass,
    name: options.name,
    forceHabitable,
    ...(options.planetCount !== undefined ? { planetCount: options.planetCount } : {}),
    ...(options.orbitScale !== undefined ? { orbitScale: options.orbitScale } : {}),
    ...(orbitOverrides && Object.keys(orbitOverrides).length ? { orbitOverrides } : {}),
    ...(bodyArchetypes && Object.keys(bodyArchetypes).length ? { bodyArchetypes } : {}),
    ...(bodyOverrides && Object.keys(bodyOverrides).length ? { bodyOverrides } : {}),
    ...(options.customBodies?.length ? { customBodies: structuredClone(options.customBodies) } : {}),
    ...(beltOverrides && Object.keys(beltOverrides).length ? { beltOverrides } : {}),
    ...(customBelts?.length ? { customBelts } : {}),
    ...(options.cultureRegime !== undefined ? { cultureRegime: options.cultureRegime } : {}),
    ...(options.cultureSet !== undefined ? { cultureSet: options.cultureSet } : {}),
    ...(options.coreWorlds !== undefined ? { coreWorlds: options.coreWorlds } : {}),
    ...(options.habitabilityBoost !== undefined ? { habitabilityBoost: options.habitabilityBoost } : {}),
    ...(options.localCultures !== undefined ? { localCultures: options.localCultures } : {}),
    ...(options.sectorSetting !== undefined ? { sectorSetting: options.sectorSetting } : {}),
    ...(options.originContext !== undefined ? { originContext: options.originContext } : {}),
    ...(originEconomy ? { originEconomy } : {}),
    ...(systemHook ? { systemHook } : {}),
    ...(worldTags?.length ? { worldTags: [...worldTags] } : {}),
    ...(options.isSolPreset !== undefined ? { isSolPreset: options.isSolPreset } : {}),
    ...(options.societyOverride ? { societyOverride: options.societyOverride } : {}),
    ...(options.routesOverride ? { routesOverride: routes } : {}),
    ...(options.organizationsOverride || options.factionsOverride ? { organizationsOverride: organizations } : {}),
    ...(options.charactersOverride ? { charactersOverride: characters } : {}),
    portals,
    society,
    routes,
    organizations,
    characters,
    belts,
    structures,
    ...(structureTombstones ? { structureTombstones } : {}),
    developments,
    ...(developmentTombstones ? { developmentTombstones } : {}),
    ...(options.dockedVessels?.length ? { dockedVessels: options.dockedVessels } : {}),
    bodies: effectiveBodies,
    star,
    homeworldId,
    homeworldSurface
  };
  const shouldSeedDevelopments =
    !options.isSolPreset &&
    Boolean(systemHook || worldTags?.length) &&
    (inputDevelopments === undefined ||
      (inputDevelopments.length > 0 && inputDevelopments.every(entry => entry.lock || entry.removed)));
  return shouldSeedDevelopments ? seedSystemDevelopments(assembled, options.legacyBurg) : assembled;
}

export function persistedSystemOverrides(model: SystemModel): {
  orbitOverrides?: Record<string, number>;
  bodyArchetypes?: Record<string, PlanetaryArchetype>;
  bodyOverrides?: Record<string, BodyParamOverride>;
  customBodies?: CelestialBody[];
  beltOverrides?: Record<string, BeltOverride>;
  customBelts?: Belt[];
  structures?: SystemStructure[];
  developments?: SystemDevelopment[];
  /** legacy sector burg installation flags passed at initial adopt/refresh */
  legacyBurg?: LegacyInstallationBurg;
  societyOverride?: SystemSocietyOverride;
  routesOverride?: SystemRoute[];
  organizationsOverride?: SystemDowntimeState;
  charactersOverride?: SystemCharacterRecord[];
  portals: SystemPortal[];
} {
  const bodyOverrides: Record<string, BodyParamOverride> = {};
  for (const [id, ov] of Object.entries(model.bodyOverrides ?? {})) {
    if (ov.lock) bodyOverrides[id] = ov;
  }
  const bodyArchetypes: Record<string, PlanetaryArchetype> = {};
  for (const [id, arch] of Object.entries(model.bodyArchetypes ?? {})) {
    if (model.bodyOverrides?.[id]?.lock) bodyArchetypes[id] = arch;
  }
  const orbitOverrides: Record<string, number> = {};
  for (const [id, au] of Object.entries(model.orbitOverrides ?? {})) {
    if (model.bodyOverrides?.[id]?.lock || !model.bodyOverrides?.[id]) orbitOverrides[id] = au;
  }
  const beltOverrides: Record<string, BeltOverride> = {};
  for (const [id, ov] of Object.entries(model.beltOverrides ?? {})) {
    if (ov.lock) beltOverrides[id] = ov;
  }
  const customBelts = (model.customBelts ?? []).filter(belt => belt.lock);
  const structures = [...model.structures.filter(structure => structure.lock), ...(model.structureTombstones ?? [])];
  const liveOrDeletedDevs = (model.developments ?? []).filter(development => development.lock || development.removed);
  const developments = mergeById(liveOrDeletedDevs, model.developmentTombstones ?? []);
  let societyOverride: SystemSocietyOverride | undefined;
  if (model.societyOverride) {
    const cultures = model.societyOverride.cultures.filter(c => c.lock);
    const bodies: Record<string, BodySociety> = {};
    for (const [id, body] of Object.entries(model.societyOverride.bodies)) {
      const polities = body.polities.filter(p => p.lock);
      if (polities.length > 0 || (body.regionMap && body.regionMapAuthored)) {
        bodies[id] = { ...body, polities };
      }
    }
    const belts: Record<string, BeltSociety> = {};
    for (const [id, belt] of Object.entries(model.societyOverride.belts)) {
      const polities = belt.polities.filter(p => p.lock);
      if (polities.length > 0) belts[id] = { ...belt, polities };
    }
    const structures: Record<string, StructureSociety> = {};
    for (const [id, entry] of Object.entries(model.societyOverride.structures ?? {})) {
      const polities = entry.polities.filter(p => p.lock);
      if (polities.length > 0) structures[id] = { ...entry, polities };
    }
    if (cultures.length || Object.keys(bodies).length || Object.keys(belts).length || Object.keys(structures).length) {
      societyOverride = {
        ...model.societyOverride,
        cultures,
        bodies,
        belts,
        ...(Object.keys(structures).length ? { structures } : {})
      };
    }
  }
  const lockedRoutes = model.routesOverride?.filter(r => r.lock) ?? [];
  const lockedOrgs = model.organizationsOverride?.organizations.filter(o => o.lock || o.removed) ?? [];
  const lockedOrgBuildingIds = new Set(lockedOrgs.flatMap(o => o.buildingIds));
  const lockedBuildings = model.organizationsOverride?.buildings.filter(b => lockedOrgBuildingIds.has(b.id)) ?? [];
  const lockedOrganizations: SystemDowntimeState | undefined = lockedOrgs.length
    ? {
        organizations: lockedOrgs,
        buildings: lockedBuildings,
        ...(model.organizationsOverride?.capital ? { capital: model.organizationsOverride.capital } : {})
      }
    : undefined;
  const lockedCharacters = model.charactersOverride?.filter(c => c.lock || c.manual || c.removed) ?? [];
  const portals = model.portals.filter(p => p.lock);
  return {
    ...(Object.keys(orbitOverrides).length ? { orbitOverrides } : {}),
    ...(Object.keys(bodyArchetypes).length ? { bodyArchetypes } : {}),
    ...(Object.keys(bodyOverrides).length ? { bodyOverrides } : {}),
    ...(model.customBodies?.length ? { customBodies: model.customBodies.map(stripRuntimeBody) } : {}),
    ...(Object.keys(beltOverrides).length ? { beltOverrides } : {}),
    ...(customBelts.length ? { customBelts } : {}),
    ...(structures.length ? { structures } : {}),
    ...(developments.length ? { developments } : {}),
    ...(societyOverride ? { societyOverride } : {}),
    ...(lockedRoutes.length ? { routesOverride: lockedRoutes } : {}),
    ...(lockedOrganizations ? { organizationsOverride: lockedOrganizations } : {}),
    ...(lockedCharacters.length ? { charactersOverride: lockedCharacters } : {}),
    portals
  };
}

/** Rebuild the system's society layer when regime, core worlds, or habitability options change. */
export function updateModelSociety(
  model: SystemModel,
  patch: {
    societySeed?: string;
    cultureRegime?: SystemCultureRegime;
    cultureSet?: string;
    coreWorlds?: CoreWorldsOption;
    habitabilityBoost?: boolean;
    localCultures?: boolean;
    sectorSetting?: string;
    originContext?: SystemOriginContext;
  }
): SystemModel {
  const locked = persistedSystemOverrides(model);
  const preservedStructures = [...model.structures, ...(model.structureTombstones ?? [])];
  const preservedDevelopments = [...(model.developments ?? []), ...(model.developmentTombstones ?? [])];
  const nextHook = "originContext" in patch ? patch.originContext?.systemHook : model.systemHook;
  const nextTags = "originContext" in patch ? patch.originContext?.worldTags : model.worldTags;
  return adoptSystem(model.homeworldSurface, {
    systemSeed: model.systemSeed,
    ...(model.systemPoints !== undefined ? { systemPoints: model.systemPoints } : {}),
    ...(model.habitable !== undefined ? { habitable: model.habitable } : {}),
    ...(model.sectorProfile ? { sectorProfile: model.sectorProfile } : {}),
    ...(model.sectorPolicy ? { sectorPolicy: model.sectorPolicy } : {}),
    societySeed: "societySeed" in patch ? patch.societySeed : model.societySeed,
    starClass: model.starClass,
    name: model.name,
    forceHabitable: model.forceHabitable,
    planetCount: model.planetCount,
    orbitScale: model.orbitScale,
    orbitOverrides: model.orbitOverrides,
    bodyArchetypes: model.bodyArchetypes,
    bodyOverrides: model.bodyOverrides,
    ...(model.customBodies?.length ? { customBodies: model.customBodies } : {}),
    ...(model.beltOverrides ? { beltOverrides: model.beltOverrides } : {}),
    ...(model.customBelts?.length ? { customBelts: model.customBelts } : {}),
    ...(preservedStructures.length ? { structures: preservedStructures } : {}),
    ...(nextHook ? { systemHook: nextHook } : {}),
    ...(nextTags?.length ? { worldTags: nextTags } : {}),
    ...(preservedDevelopments.length ? { developments: preservedDevelopments } : {}),
    ...(model.dockedVessels?.length ? { dockedVessels: model.dockedVessels } : {}),
    cultureRegime: "cultureRegime" in patch ? patch.cultureRegime : model.cultureRegime,
    cultureSet: "cultureSet" in patch ? patch.cultureSet : model.cultureSet,
    coreWorlds: "coreWorlds" in patch ? patch.coreWorlds : model.coreWorlds,
    habitabilityBoost: "habitabilityBoost" in patch ? patch.habitabilityBoost : model.habitabilityBoost,
    localCultures: "localCultures" in patch ? patch.localCultures : model.localCultures,
    sectorSetting: "sectorSetting" in patch ? patch.sectorSetting : model.sectorSetting,
    originContext: "originContext" in patch ? patch.originContext : model.originContext,
    ...(model.originEconomy ? { originEconomy: model.originEconomy } : {}),
    isSolPreset: model.isSolPreset,
    ...(locked.societyOverride ? { societyOverride: locked.societyOverride } : {}),
    ...(model.portals.length ? { portals: model.portals } : {}),
    ...(model.routesOverride ? { routesOverride: model.routesOverride } : {}),
    ...(locked.organizationsOverride ? { organizationsOverride: locked.organizationsOverride } : {}),
    ...(locked.charactersOverride ? { charactersOverride: locked.charactersOverride } : {})
  });
}

function syncCulturesFromPolities(
  nodeId: string,
  existingCultures: readonly BodyCultureShare[],
  polities: readonly SystemPolityRecord[],
  cultures: readonly SystemCultureRecord[],
  cradleBodyId: string
): BodyCultureShare[] {
  const byId = new Map<string, { share: number; status: BodyCultureShare["status"] }>();
  const existingStatus = new Map(existingCultures.map(c => [c.cultureId, c.status]));
  const totalPolityShare = polities.reduce((sum, p) => sum + Math.max(0, p.share), 0);
  if (totalPolityShare > 0) {
    for (const polity of polities) {
      const prev = byId.get(polity.cultureId);
      const nextShare = (prev?.share ?? 0) + Math.max(0, polity.share) / totalPolityShare;
      const defaultStatus: BodyCultureShare["status"] =
        nodeId === cradleBodyId ? "cradle" : polity.kind === "charter" ? "charter" : "dominant";
      byId.set(polity.cultureId, {
        share: nextShare,
        status: existingStatus.get(polity.cultureId) ?? defaultStatus
      });
    }
  } else {
    const kept = existingCultures.filter(entry => cultures.some(c => c.id === entry.cultureId));
    const sum = kept.reduce((acc, c) => acc + c.share, 0) || 1;
    for (const entry of kept) {
      byId.set(entry.cultureId, { share: entry.share / sum, status: entry.status });
    }
  }
  return [...byId.entries()].map(([cultureId, info]) => ({
    cultureId,
    share: Math.round(info.share * 10000) / 10000,
    status: info.status
  }));
}

function summarizeHoldings(
  role: string,
  nodeCultures: readonly BodyCultureShare[],
  polities: readonly SystemPolityRecord[],
  byId: ReadonlyMap<string, SystemCultureRecord>,
  emptyCultureLabel: string
): string {
  const primaryCultureName = byId.get(nodeCultures[0]?.cultureId ?? "")?.name ?? emptyCultureLabel;
  const politySummary = polities.length
    ? polities
        .slice(0, 2)
        .map(p => p.name)
        .join(" / ")
    : "Unclaimed frontier";
  return `${role.replace("_", " ")} · ${primaryCultureName} · ${politySummary}`;
}

/** Update the active system's authored cultures, propagating colors/removals across polities, bodies, belts, and structures. */
export function updateModelSystemCultures(model: SystemModel, nextCultures: SystemCultureRecord[]): SystemModel {
  if (!model.society || nextCultures.length === 0) return model;
  const cultures = nextCultures.map(c => ({ ...c, values: [...c.values] }));
  const byId = new Map(cultures.map(c => [c.id, c]));
  const bodies: Record<string, BodySociety> = {};
  for (const [bodyId, body] of Object.entries(model.society.bodies)) {
    const polities = body.polities
      .filter(p => byId.has(p.cultureId))
      .map(p => ({ ...p, color: byId.get(p.cultureId)!.color }));
    const nextCults = syncCulturesFromPolities(bodyId, body.cultures, polities, cultures, model.society.cradleBodyId);
    bodies[bodyId] = {
      ...body,
      polities,
      cultures: nextCults,
      summary: summarizeHoldings(body.role, nextCults, polities, byId, "Mixed")
    };
  }
  const belts: Record<string, BeltSociety> = {};
  for (const [beltId, belt] of Object.entries(model.society.belts)) {
    belts[beltId] = {
      ...belt,
      polities: belt.polities
        .filter(p => byId.has(p.cultureId))
        .map(p => ({ ...p, color: byId.get(p.cultureId)!.color }))
    };
  }
  const structures: Record<string, StructureSociety> = {};
  for (const [structureId, entry] of Object.entries(model.society.structures ?? {})) {
    const polities = entry.polities
      .filter(p => byId.has(p.cultureId))
      .map(p => ({ ...p, color: byId.get(p.cultureId)!.color }));
    const nextCults = syncCulturesFromPolities(
      structureId,
      entry.cultures,
      polities,
      cultures,
      model.society.cradleBodyId
    );
    structures[structureId] = {
      ...entry,
      polities,
      cultures: nextCults,
      summary: summarizeHoldings(entry.role, nextCults, polities, byId, "Unclaimed")
    };
  }
  const nextSociety: SystemSociety = { ...model.society, cultures, bodies, belts, structures };
  if (!usesSystemEconomy(nextSociety.regime)) {
    reconcileSystemOffworldEconomy(nextSociety, {
      belts: model.belts,
      structures: model.structures,
      vessels: model.dockedVessels
    });
  }
  const routes =
    model.routesOverride ??
    generateSystemRoutes(model.bodies, nextSociety, model.star, { belts: model.belts, structures: model.structures });
  return {
    ...model,
    society: nextSociety,
    societyOverride: extractSocietyOverride(nextSociety),
    routes
  };
}

/** Set an authored population for worlds, belts or structures; the estimate is the default. */
export function updateModelSystemPopulations(
  model: SystemModel,
  patch: {
    bodies?: Record<string, number>;
    belts?: Record<string, number>;
    structures?: Record<string, number>;
  }
): SystemModel {
  if (!model.society) return model;
  const bodies = { ...model.society.bodies };
  for (const [bodyId, people] of Object.entries(patch.bodies ?? {})) {
    const body = bodies[bodyId];
    if (!body) continue;
    bodies[bodyId] = { ...body, population: Math.max(0, Math.round(people)) };
  }
  const belts = { ...model.society.belts };
  for (const [beltId, people] of Object.entries(patch.belts ?? {})) {
    const belt = belts[beltId];
    if (!belt) continue;
    belts[beltId] = { ...belt, population: Math.max(0, Math.round(people)) };
  }
  const structures = { ...(model.society.structures ?? {}) };
  for (const [structureId, people] of Object.entries(patch.structures ?? {})) {
    const structure = structures[structureId];
    if (!structure) continue;
    structures[structureId] = { ...structure, population: Math.max(0, Math.round(people)) };
  }
  const nextSociety: SystemSociety = { ...model.society, bodies, belts, structures };
  const nextModel = { ...model, society: nextSociety, societyOverride: extractSocietyOverride(nextSociety) };
  return isTopDownPopulation(model.coreWorlds, model.society?.requestedRegime)
    ? nextModel
    : rebuildPopulationsBottomUp(nextModel);
}

/** Rebuild every derived population from the system total and a share per item. */
function rebuildPopulations(model: SystemModel, shares: number[], total: number): SystemModel {
  const society = model.society;
  if (!society) return model;
  const entries = populationEntries(society);
  const allocations = allocateShares(total, shares);
  const bodies = { ...society.bodies };
  const belts = { ...society.belts };
  const structures = { ...(society.structures ?? {}) };
  entries.forEach((entry, index) => {
    const share = Math.max(0, shares[index] ?? 0);
    const population = allocations[index] ?? 0;
    if (entry.kind === "body") {
      const body = bodies[entry.id];
      if (body) bodies[entry.id] = splitBodyRegions({ ...body, populationShare: share, population });
    } else if (entry.kind === "belt") {
      const belt = belts[entry.id];
      if (belt) belts[entry.id] = { ...belt, populationShare: share, population };
    } else {
      const structure = structures[entry.id];
      if (structure) structures[entry.id] = { ...structure, populationShare: share, population };
    }
  });
  const nextSociety: SystemSociety = {
    ...society,
    systemPopulation: Math.max(0, Math.round(total)),
    bodies,
    belts,
    structures
  };
  return { ...model, society: nextSociety, societyOverride: extractSocietyOverride(nextSociety) };
}

/** Recompute worlds from their regions, then every share and the system total from the head counts. */
function rebuildPopulationsBottomUp(model: SystemModel): SystemModel {
  const society = model.society;
  if (!society) return model;
  const bodies = { ...society.bodies };
  for (const [bodyId, body] of Object.entries(bodies)) {
    const map = body.regionMap;
    if (!map?.regions.length) continue;
    const populations = map.regions.map(region => Math.max(0, Math.round(region.population)));
    const shares = normalizedShares(populations);
    bodies[bodyId] = {
      ...body,
      population: populations.reduce((sum, people) => sum + people, 0),
      regionMap: {
        ...map,
        regions: map.regions.map((region, index) => ({
          ...region,
          population: populations[index] ?? 0,
          populationShare: shares[index] ?? 0
        }))
      }
    };
  }
  const belts = { ...society.belts };
  for (const [beltId, belt] of Object.entries(belts)) {
    belts[beltId] = { ...belt, population: Math.max(0, Math.round(belt.population ?? 0)) };
  }
  const structures = { ...(society.structures ?? {}) };
  for (const [structureId, structure] of Object.entries(structures)) {
    structures[structureId] = {
      ...structure,
      population: Math.max(0, Math.round(structure.population ?? 0))
    };
  }

  const entries = populationEntries({ ...society, bodies, belts, structures });
  const shares = normalizedShares(entries.map(entry => entry.population));
  const total = entries.reduce((sum, entry) => sum + entry.population, 0);
  entries.forEach((entry, index) => {
    const share = shares[index] ?? 0;
    if (entry.kind === "body") {
      const body = bodies[entry.id];
      if (body) bodies[entry.id] = { ...body, populationShare: share };
    } else if (entry.kind === "belt") {
      const belt = belts[entry.id];
      if (belt) belts[entry.id] = { ...belt, populationShare: share };
    } else {
      const structure = structures[entry.id];
      if (structure) structures[entry.id] = { ...structure, populationShare: share };
    }
  });

  const nextSociety: SystemSociety = {
    ...society,
    systemPopulation: total,
    bodies,
    belts,
    structures
  };
  return { ...model, society: nextSociety, societyOverride: extractSocietyOverride(nextSociety) };
}

/** Edit one region's head count in a bottom-up system; every parent total and share is recalculated. */
export function updateModelRegionPopulation(
  model: SystemModel,
  bodyId: string,
  regionId: string,
  people: number
): SystemModel {
  if (isTopDownPopulation(model.coreWorlds, model.society?.requestedRegime)) return model;
  const society = model.society;
  const body = society?.bodies[bodyId];
  const map = body?.regionMap;
  if (!society || !body || !map) return model;
  const nextMap = {
    ...map,
    regions: map.regions.map(region =>
      region.id === regionId ? { ...region, population: Math.max(0, Math.round(people)) } : region
    )
  };
  const nextSociety: SystemSociety = {
    ...society,
    bodies: {
      ...society.bodies,
      [bodyId]: { ...body, regionMap: nextMap, regionMapAuthored: true }
    }
  };
  return rebuildPopulationsBottomUp({ ...model, society: nextSociety });
}

/** Edit one item's share; the others scale to keep the system at 100%. */
export function updateModelSystemPopulationShares(
  model: SystemModel,
  patch: { kind: "body" | "belt" | "structure"; id: string; share: number }
): SystemModel {
  if (!isTopDownPopulation(model.coreWorlds, model.society?.requestedRegime)) return model;
  const society = model.society;
  if (!society) return model;
  const entries = populationEntries(society);
  const index = entries.findIndex(entry => entry.kind === patch.kind && entry.id === patch.id);
  if (index < 0) return model;
  const shares = rebalanceShares(readPopulationShares(entries), index, patch.share);
  return rebuildPopulations(model, shares, society.systemPopulation);
}

/** Move the sector burg's total; every item keeps its share and is recalculated. */
export function updateModelSystemPopulationTotal(model: SystemModel, total: number): SystemModel {
  if (!isTopDownPopulation(model.coreWorlds, model.society?.requestedRegime)) return model;
  const society = model.society;
  if (!society) return model;
  return rebuildPopulations(model, readPopulationShares(populationEntries(society)), total);
}

/** Edit one region's share; the other regions of that world scale to keep 100%. */
export function updateModelRegionPopulationShares(
  model: SystemModel,
  bodyId: string,
  regionId: string,
  share: number
): SystemModel {
  if (!isTopDownPopulation(model.coreWorlds, model.society?.requestedRegime)) return model;
  const society = model.society;
  const body = society?.bodies[bodyId];
  const map = body?.regionMap;
  if (!society || !body || !map) return model;
  const index = map.regions.findIndex(region => region.id === regionId);
  if (index < 0) return model;
  const shares = rebalanceShares(regionShares(map.regions), index, share);
  const allocations = allocateShares(body.population ?? 0, shares);
  const nextMap = {
    ...map,
    regions: map.regions.map((region, regionIndex) => ({
      ...region,
      populationShare: shares[regionIndex] ?? 0,
      population: allocations[regionIndex] ?? 0
    }))
  };
  const nextSociety: SystemSociety = {
    ...society,
    bodies: {
      ...society.bodies,
      [bodyId]: { ...body, regionMap: nextMap, regionMapAuthored: true }
    }
  };
  return { ...model, society: nextSociety, societyOverride: extractSocietyOverride(nextSociety) };
}

/** Promote, re-key or replace one world's RegionMap; authored maps persist in the society override. */
export interface BodyRegionPatch {
  detail?: RegionDetail;
  burgs?: number;
  landBias?: number;
  orogen?: OrogenRegionRaster;
  regionMap?: WorldRegionMap;
  authored?: boolean;
}

export function updateModelBodyRegion(model: SystemModel, bodyId: string, patch: BodyRegionPatch): SystemModel {
  if (!model.society) return model;
  const body = model.bodies.find(entry => entry.id === bodyId);
  const current = model.society.bodies[bodyId];
  if (!body || !current) return model;

  const nextBody: BodySociety = { ...current };
  if (patch.regionMap) {
    nextBody.regionMap = structuredClone(patch.regionMap);
    nextBody.regionMapAuthored = patch.authored ?? true;
  } else if (
    !nextBody.regionMap ||
    patch.detail !== undefined ||
    patch.burgs !== undefined ||
    patch.landBias !== undefined ||
    patch.orogen !== undefined
  ) {
    buildBodyRegionMap(
      nextBody,
      body,
      model.systemSeed,
      patch.detail ?? nextBody.detail ?? "sector",
      patch.burgs ?? nextBody.targetBurgs,
      Object.fromEntries(model.society.cultures.map(culture => [culture.id, culture.base])),
      model.society.regime,
      patch.orogen,
      patch.landBias ?? nextBody.landBias
    );
    if (patch.authored ?? true) nextBody.regionMapAuthored = true;
  }
  if (patch.authored) nextBody.regionMapAuthored = true;
  // a regenerated map has populations but no shares yet
  if (nextBody.regionMap) nextBody.regionMap = splitBodyRegions(nextBody).regionMap;

  if (usesSystemEconomy(model.society.regime)) {
    distributeSystemEconomy({
      bodies: { ...model.society.bodies, [bodyId]: nextBody },
      snapshot: model.originEconomy ?? model.originContext?.economy,
      cradleBodyId: model.society.cradleBodyId,
      ...(model.sectorProfile?.prosperity !== undefined && model.sectorProfile?.prosperity !== null
        ? { prosperity: model.sectorProfile.prosperity }
        : {})
    });
  }

  const nextSociety: SystemSociety = {
    ...model.society,
    bodies: { ...model.society.bodies, [bodyId]: nextBody }
  };
  if (!usesSystemEconomy(nextSociety.regime)) {
    reconcileSystemOffworldEconomy(nextSociety, {
      belts: model.belts,
      structures: model.structures,
      vessels: model.dockedVessels
    });
  }
  const nextModel = { ...model, society: nextSociety, societyOverride: extractSocietyOverride(nextSociety) };
  return isTopDownPopulation(model.coreWorlds, model.society?.requestedRegime)
    ? nextModel
    : rebuildPopulationsBottomUp(nextModel);
}

/** Project docked sector megaships onto a system model and reconcile its wildland economy. */
export function syncModelDockedVessels(model: SystemModel, dockedVessels: SectorVessel[]): SystemModel {
  const society = model.society ? structuredClone(model.society) : model.society;
  if (society && !usesSystemEconomy(society.regime)) {
    reconcileSystemOffworldEconomy(society, {
      belts: model.belts,
      structures: model.structures,
      vessels: dockedVessels
    });
  }
  const { dockedVessels: _prev, ...rest } = model;
  return {
    ...rest,
    ...(society ? { society } : {}),
    ...(dockedVessels.length ? { dockedVessels: [...dockedVessels] } : {})
  };
}

/** Reconcile active Sector Organizations onto a system model's Main World entries without disturbing locked/split rows. */
export function syncModelSectorOrgs(
  model: SystemModel,
  burgId: number,
  sectorFactions: readonly Faction[]
): SystemModel {
  if (!burgId) return model;
  const cur: SystemDowntimeState = model.organizations ?? { organizations: [], buildings: [] };
  const mainWorldAnchor = resolveMainWorldAnchor({ homeworldId: model.homeworldId, society: model.society });
  const mainBodyId = resolveAnchorNodeId(mainWorldAnchor);
  const patronPolityId = model.society?.bodies[mainBodyId]?.polities[0]?.id;
  const next = reconcileSectorOrgsForSystem(cur, {
    burgId,
    sectorFactions,
    mainWorldAnchor,
    patronPolityId,
    settingId: model.sectorSetting
  });
  if (JSON.stringify(next) === JSON.stringify(cur)) return model;
  return { ...model, organizations: next };
}

/** Update polities/claims on system bodies, belts, or structures and keep culture shares & lanes aligned. */
export function updateModelSystemPolities(
  model: SystemModel,
  patch: {
    bodies?: Record<string, BodySociety>;
    belts?: Record<string, BeltSociety>;
    structures?: Record<string, StructureSociety>;
  }
): SystemModel {
  if (!model.society) return model;
  const byId = new Map(model.society.cultures.map(c => [c.id, c]));
  const bodies: Record<string, BodySociety> = { ...model.society.bodies };
  if (patch.bodies) {
    for (const [bodyId, body] of Object.entries(patch.bodies)) {
      const polities: SystemPolityRecord[] = body.polities.map(p => ({
        ...p,
        color: byId.get(p.cultureId)?.color ?? p.color
      }));
      const cultures = syncCulturesFromPolities(
        bodyId,
        body.cultures,
        polities,
        model.society.cultures,
        model.society.cradleBodyId
      );
      bodies[bodyId] = {
        ...body,
        polities,
        cultures,
        targetStates: Math.max(polities.length ? 1 : 0, polities.length),
        summary: summarizeHoldings(body.role, cultures, polities, byId, "Unclaimed")
      };
    }
  }
  const belts: Record<string, BeltSociety> = { ...model.society.belts };
  if (patch.belts) {
    for (const [beltId, belt] of Object.entries(patch.belts)) {
      belts[beltId] = {
        ...belt,
        polities: belt.polities.map(p => ({ ...p, color: byId.get(p.cultureId)?.color ?? p.color }))
      };
    }
  }
  const structures: Record<string, StructureSociety> = { ...(model.society.structures ?? {}) };
  if (patch.structures) {
    for (const [structureId, entry] of Object.entries(patch.structures)) {
      const polities: SystemPolityRecord[] = entry.polities.map(p => ({
        ...p,
        color: byId.get(p.cultureId)?.color ?? p.color
      }));
      const cultures = syncCulturesFromPolities(
        structureId,
        entry.cultures,
        polities,
        model.society.cultures,
        model.society.cradleBodyId
      );
      structures[structureId] = {
        ...entry,
        polities,
        cultures,
        summary: summarizeHoldings(entry.role, cultures, polities, byId, "Unclaimed")
      };
    }
  }
  const nextSociety: SystemSociety = { ...model.society, bodies, belts, structures };
  if (!usesSystemEconomy(nextSociety.regime)) {
    reconcileSystemOffworldEconomy(nextSociety, {
      belts: model.belts,
      structures: model.structures,
      vessels: model.dockedVessels
    });
  }
  const routes =
    model.routesOverride ??
    generateSystemRoutes(model.bodies, nextSociety, model.star, { belts: model.belts, structures: model.structures });
  return {
    ...model,
    society: nextSociety,
    societyOverride: extractSocietyOverride(nextSociety),
    routes
  };
}

/** Replace manual system delta-V routes, or pass null to reset back to procedural lanes. */
export function updateModelRoutes(model: SystemModel, routes: SystemRoute[] | null): SystemModel {
  if (routes === null) {
    const next = model.society
      ? generateSystemRoutes(model.bodies, model.society, model.star, {
          belts: model.belts,
          structures: model.structures
        })
      : [];
    const { routesOverride: _dropped, ...rest } = model;
    return { ...rest, routes: next };
  }
  const known = knownNodeIds(model);
  const cleaned = routes.filter(r => r.fromBodyId !== r.toBodyId && known.has(r.fromBodyId) && known.has(r.toBodyId));
  return { ...model, routesOverride: cleaned, routes: cleaned };
}

/** Replace or reset system-level 10x Pathfinder organizations; `null` regenerates unlocked entries from society. */
export function updateModelOrganizations(model: SystemModel, nextState: SystemDowntimeState | null): SystemModel {
  if (nextState === null) {
    const curOrgs = model.organizations?.organizations ?? [];
    const curBuildings = model.organizations?.buildings ?? [];
    const lockedOrgs = curOrgs.filter(o => o.lock || o.removed);
    const lockedBldIds = new Set(lockedOrgs.flatMap(o => o.buildingIds));
    const lockedBuildings = curBuildings.filter(b => lockedBldIds.has(b.id));
    const generated = model.society
      ? generateSystemOrganizations({
          systemSeed: model.systemSeed,
          societySeed: model.societySeed,
          society: model.society,
          belts: model.belts,
          structures: model.structures,
          systemHook: model.systemHook,
          worldTags: model.worldTags,
          isSolPreset: model.isSolPreset
        })
      : { organizations: [], buildings: [] };
    const organizations: SystemDowntimeState = lockedOrgs.length
      ? {
          organizations: mergeById(generated.organizations, lockedOrgs),
          buildings: mergeById(generated.buildings, lockedBuildings),
          ...(model.organizations?.capital ? { capital: model.organizations.capital } : {})
        }
      : generated;
    if (!lockedOrgs.length) {
      const { organizationsOverride: _dropped, ...rest } = model;
      return { ...rest, organizations };
    }
    const organizationsOverride: SystemDowntimeState = { organizations: lockedOrgs, buildings: lockedBuildings };
    return { ...model, organizationsOverride, organizations };
  }
  const known = knownNodeIds(model);
  const fixAnchor = (anchor: SystemOrgAnchor): SystemOrgAnchor => {
    const nodeId = resolveAnchorNodeId(anchor);
    if (!known.has(nodeId)) return { kind: "node", nodeId: model.homeworldId };
    if (anchor.kind === "region") {
      const hasReg = model.society?.bodies[anchor.bodyId]?.regionMap?.regions.some(r => r.id === anchor.regionId);
      return hasReg ? anchor : { kind: "node", nodeId: anchor.bodyId };
    }
    return anchor;
  };
  const cleaned: SystemDowntimeState = {
    organizations: nextState.organizations.map(o => ({ ...o, anchor: fixAnchor(o.anchor) })),
    buildings: nextState.buildings.map(b => ({ ...b, anchor: fixAnchor(b.anchor) })),
    ...(nextState.capital ? { capital: nextState.capital } : {})
  };
  return { ...model, organizationsOverride: cleaned, organizations: cleaned };
}

/** Replace or reset system-level characters; `null` regenerates unlocked entries from society/organizations. */
export function updateModelCharacters(model: SystemModel, characters: SystemCharacterRecord[] | null): SystemModel {
  if (characters === null) {
    const locked = (model.characters ?? []).filter(c => c.lock || c.manual || c.removed);
    const generated = model.society
      ? generateSystemCharacters({
          systemSeed: model.systemSeed,
          societySeed: model.societySeed,
          society: model.society,
          organizations: (model.organizations?.organizations ?? []).filter(o => !o.removed)
        })
      : [];
    const next = locked.length ? mergeById(generated, locked) : generated;
    if (!locked.length) {
      const { charactersOverride: _dropped, ...rest } = model;
      return { ...rest, characters: next };
    }
    return { ...model, charactersOverride: locked, characters: next };
  }
  const known = knownNodeIds(model);
  const cleaned = characters.map(c => ({
    ...c,
    ...(c.locationNodeId && !known.has(c.locationNodeId) ? { locationNodeId: undefined } : {})
  }));
  return { ...model, charactersOverride: cleaned, characters: cleaned };
}

function nextUniqueId(prefix: string, existing: ReadonlySet<string>): string {
  let index = 1;
  while (existing.has(`${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}

function pruneOrphanLinks(
  model: SystemModel,
  belts: Belt[],
  structures: SystemStructure[]
): { portals: SystemPortal[]; routesOverride?: SystemRoute[] } {
  const known = knownNodeIds({ bodies: model.bodies, belts, structures });
  const portals = model.portals.filter(
    portal => portal.fromBodyId !== portal.toBodyId && known.has(portal.fromBodyId) && known.has(portal.toBodyId)
  );
  const routesOverride = model.routesOverride?.filter(
    route => route.fromBodyId !== route.toBodyId && known.has(route.fromBodyId) && known.has(route.toBodyId)
  );
  return { portals, ...(routesOverride ? { routesOverride } : {}) };
}

function rebuildBeltsAndStructures(
  model: SystemModel,
  belts: Belt[],
  structures: SystemStructure[],
  beltOverrides: Record<string, BeltOverride> | undefined,
  customBelts: Belt[] | undefined,
  structureTombstones: SystemStructure[] | undefined = model.structureTombstones
): SystemModel {
  const validStructures = resolveStructures(structures, model.bodies, belts);
  const { portals, routesOverride } = pruneOrphanLinks(model, belts, validStructures);
  const {
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters
  } = rebuildModelSociety(model.bodies, model.star, model.homeworldId, {
    ...model,
    belts,
    structures: validStructures,
    ...(routesOverride ? { routesOverride } : {})
  });
  const next: SystemModel = {
    ...model,
    belts,
    structures: validStructures,
    portals,
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters
  };
  if (beltOverrides && Object.keys(beltOverrides).length) next.beltOverrides = beltOverrides;
  else delete next.beltOverrides;
  if (customBelts?.length) next.customBelts = customBelts;
  else delete next.customBelts;
  if (structureTombstones?.length) next.structureTombstones = structureTombstones;
  else delete next.structureTombstones;
  if (routesOverride) next.routesOverride = routesOverride;
  return next;
}

/** Add a user-authored asteroid belt to the system (pinned by default). */
export function addModelBelt(model: SystemModel, input: Omit<Belt, "id"> & { id?: string }): SystemModel {
  const usedIds = new Set([...model.belts.map(b => b.id), ...Object.keys(model.beltOverrides ?? {})]);
  const id = input.id && !usedIds.has(input.id) ? input.id : nextUniqueId("belt-custom", usedIds);
  const bounds = normalizeBeltBounds(input.innerAU, input.outerAU);
  const belt: Belt = {
    ...input,
    id,
    name: input.name.trim() || "Custom Belt",
    ...bounds,
    lock: input.lock ?? true
  };
  const customBelts = [...(model.customBelts ?? []), belt];
  const belts = [...model.belts, belt];
  return rebuildBeltsAndStructures(model, belts, model.structures, model.beltOverrides, customBelts);
}

/** Update a procedural or custom asteroid belt's name, bounds, composition, density, or lock. */
export function updateModelBelt(model: SystemModel, beltId: string, patch: BeltOverride): SystemModel {
  const index = model.belts.findIndex(b => b.id === beltId);
  if (index < 0 && !model.beltOverrides?.[beltId]) return model;
  if (patch.removed) return removeModelBelt(model, beltId);

  const customIdx = (model.customBelts ?? []).findIndex(b => b.id === beltId);
  if (customIdx >= 0) {
    const customBelts = [...(model.customBelts ?? [])];
    const updated = applyBeltPatch(customBelts[customIdx]!, patch);
    customBelts[customIdx] = updated;
    const belts = model.belts.map(b => (b.id === beltId ? updated : b));
    return rebuildBeltsAndStructures(model, belts, model.structures, model.beltOverrides, customBelts);
  }

  const belt = model.belts[index];
  if (!belt) return model;
  const beltOverrides: Record<string, BeltOverride> = {
    ...model.beltOverrides,
    [beltId]: { ...model.beltOverrides?.[beltId], ...patch }
  };
  const updated = applyBeltPatch(belt, patch);
  const belts = model.belts.map(b => (b.id === beltId ? updated : b));
  return rebuildBeltsAndStructures(model, belts, model.structures, beltOverrides, model.customBelts);
}

/** Remove a custom belt or tombstone a procedural belt (cleaning anchored structures & links). */
export function removeModelBelt(model: SystemModel, beltId: string): SystemModel {
  const customIdx = (model.customBelts ?? []).findIndex(b => b.id === beltId);
  if (customIdx >= 0) {
    const customBelts = (model.customBelts ?? []).filter(b => b.id !== beltId);
    const belts = model.belts.filter(b => b.id !== beltId);
    return rebuildBeltsAndStructures(model, belts, model.structures, model.beltOverrides, customBelts);
  }
  if (!model.belts.some(b => b.id === beltId)) return model;
  const beltOverrides: Record<string, BeltOverride> = {
    ...model.beltOverrides,
    [beltId]: { ...model.beltOverrides?.[beltId], removed: true, lock: true }
  };
  const belts = model.belts.filter(b => b.id !== beltId);
  return rebuildBeltsAndStructures(model, belts, model.structures, beltOverrides, model.customBelts);
}

/** Restore any procedurally rolled belts that were tombstoned with `removed: true`. */
export function restoreProceduralBelts(model: SystemModel): SystemModel {
  if (!model.beltOverrides) return model;
  const beltOverrides: Record<string, BeltOverride> = {};
  for (const [id, ov] of Object.entries(model.beltOverrides)) {
    const { removed: _removed, ...rest } = ov;
    if (Object.keys(rest).length > 0) beltOverrides[id] = rest;
  }
  const locked = persistedSystemOverrides(model);
  return adoptSystem(model.homeworldSurface, {
    systemSeed: model.systemSeed,
    ...(model.systemPoints !== undefined ? { systemPoints: model.systemPoints } : {}),
    ...(model.habitable !== undefined ? { habitable: model.habitable } : {}),
    ...(model.sectorProfile ? { sectorProfile: model.sectorProfile } : {}),
    ...(model.sectorPolicy ? { sectorPolicy: model.sectorPolicy } : {}),
    societySeed: model.societySeed,
    starClass: model.starClass,
    name: model.name,
    forceHabitable: model.forceHabitable,
    planetCount: model.planetCount,
    orbitScale: model.orbitScale,
    orbitOverrides: model.orbitOverrides,
    bodyArchetypes: model.bodyArchetypes,
    bodyOverrides: model.bodyOverrides,
    ...(model.customBodies?.length ? { customBodies: model.customBodies } : {}),
    ...(Object.keys(beltOverrides).length ? { beltOverrides } : {}),
    ...(model.customBelts?.length ? { customBelts: model.customBelts } : {}),
    ...(model.structures.length ? { structures: model.structures } : {}),
    ...(model.developments?.length ? { developments: model.developments } : {}),
    cultureRegime: model.cultureRegime,
    ...(model.cultureSet !== undefined ? { cultureSet: model.cultureSet } : {}),
    coreWorlds: model.coreWorlds,
    habitabilityBoost: model.habitabilityBoost,
    localCultures: model.localCultures,
    sectorSetting: model.sectorSetting,
    originContext: model.originContext,
    isSolPreset: model.isSolPreset,
    ...(locked.societyOverride ? { societyOverride: locked.societyOverride } : {}),
    ...(model.portals.length ? { portals: model.portals } : {}),
    ...(model.routesOverride ? { routesOverride: model.routesOverride } : {}),
    ...(locked.organizationsOverride ? { organizationsOverride: locked.organizationsOverride } : {}),
    ...(locked.charactersOverride ? { charactersOverride: locked.charactersOverride } : {})
  });
}

export type AddStructureInput =
  | SystemStructure
  | {
      id?: string;
      kind: StructureKind;
      name?: string;
      anchor?: StructureAnchor;
      status?: StructureStatus;
      lock?: boolean;
    };

/** Add a user-authored station, Orbital, Ringworld, or Dyson structure to the system. */
export function addModelStructure(model: SystemModel, input: AddStructureInput): SystemModel {
  const existingIds = new Set(model.structures.map(s => s.id));
  const id = input.id && !existingIds.has(input.id) ? input.id : nextUniqueId("struct", existingIds);
  const candidate: SystemStructure =
    "role" in input || "diameterKm" in input || "rimWallKm" in input || "variant" in input
      ? { ...input, id, lock: input.lock ?? true }
      : createDefaultStructure(input.kind, {
          id,
          name: input.name,
          anchor: input.anchor,
          status: input.status,
          lock: input.lock ?? true
        });
  if (!isAnchorValid(candidate.anchor, model.bodies, model.belts)) return model;
  const structures = [...model.structures, normalizeStructure(candidate)];
  const structureTombstones = model.structureTombstones?.filter(entry => entry.id !== candidate.id);
  return rebuildBeltsAndStructures(
    model,
    model.belts,
    structures,
    model.beltOverrides,
    model.customBelts,
    structureTombstones
  );
}

/** Update an existing artificial structure (accepts partial fields or a full replacement). */
export function updateModelStructure(
  model: SystemModel,
  structureId: string,
  patch: Partial<SystemStructure> | ((current: SystemStructure) => SystemStructure)
): SystemModel {
  const index = model.structures.findIndex(s => s.id === structureId);
  if (index < 0) return model;
  const current = model.structures[index]!;
  const updatedRaw =
    typeof patch === "function" ? patch(current) : ({ ...current, ...patch, id: current.id } as SystemStructure);
  const updated = normalizeStructure(updatedRaw);
  if (!isAnchorValid(updated.anchor, model.bodies, model.belts)) return model;
  const structures = model.structures.map(s => (s.id === structureId ? updated : s));
  return rebuildBeltsAndStructures(model, model.belts, structures, model.beltOverrides, model.customBelts);
}

/** Remove an artificial structure and prune any portals or manual routes referencing it. */
export function removeModelStructure(model: SystemModel, structureId: string): SystemModel {
  const target = model.structures.find(s => s.id === structureId);
  if (!target) return model;
  const structures = model.structures.filter(s => s.id !== structureId);
  const structureTombstones = isGeneratedStructureId(target.id)
    ? mergeById(model.structureTombstones ?? [], [{ ...target, removed: true, lock: true }])
    : model.structureTombstones;
  return rebuildBeltsAndStructures(
    model,
    model.belts,
    structures,
    model.beltOverrides,
    model.customBelts,
    structureTombstones
  );
}

const MAX_SYSTEM_PLANETS = 12;
const EARTH_DENSITY_GCC = 5.51;
const EARTH_RADIUS_KM = 6371;
const AU_IN_KM = 149_598_000;

/** Rebuild the model around an explicit body list, keeping links and the homeworld valid. */
function rebuildSystemBodies(model: SystemModel, bodies: CelestialBody[], customBodies: CelestialBody[]): SystemModel {
  const homeworldId = bodies.some(body => body.id === model.homeworldId)
    ? model.homeworldId
    : (bodies.find(isLandable)?.id ?? bodies[0]?.id ?? "");
  const { portals, routesOverride } = pruneOrphanLinks({ ...model, bodies }, model.belts, model.structures);
  const {
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters
  } = rebuildModelSociety(bodies, model.star, homeworldId, {
    ...model,
    ...(routesOverride ? { routesOverride } : {})
  });
  const next: SystemModel = {
    ...model,
    homeworldId,
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters,
    portals
  };
  if (customBodies.length) next.customBodies = customBodies;
  else delete next.customBodies;
  if (routesOverride) next.routesOverride = routesOverride;
  else delete next.routesOverride;
  return next;
}

function moonPeriodDays(planet: Planet, moon: Moon): number {
  const massSolar = ((planet.density / EARTH_DENSITY_GCC) * (planet.radius / EARTH_RADIUS_KM) ** 3) / 332946;
  const orbitAU = Math.max((moon.orbit * planet.radius) / AU_IN_KM, 1e-8);
  return +Math.max(365.25 * Math.sqrt(orbitAU ** 3 / Math.max(massSolar, 1e-12)), 0.01).toFixed(2);
}

/** Add a user-authored rocky planet beyond the current outermost orbit. */
export function addModelPlanet(model: SystemModel): SystemModel {
  if (!model.star) return model;
  const planets = model.bodies.filter(body => body.kind === "planet");
  if (planets.length >= MAX_SYSTEM_PLANETS || !planets.length) return model;
  const used = new Set([...model.bodies.map(body => body.id), ...Object.keys(model.bodyOverrides ?? {})]);
  const id = nextUniqueId("custom-planet", used);
  const outer = Math.max(...planets.map(body => body.orbit.semiMajorAxisAU), 0.2);
  const orbitAU = +(outer + Math.max(0.6, outer * 0.4)).toFixed(3);
  const astro = generatePlanet(
    { seed: `${model.systemSeed}/custom/${id}`, star: model.star, orbits: [orbitAU] },
    { i: planets.length, classification: "rocky", orbit: orbitAU, moons: 0 }
  );
  const body: CelestialBody = {
    id,
    name: `New Planet ${planets.length + 1}`,
    kind: "planet",
    parentId: null,
    archetype: resolveArchetype(astro),
    astro,
    orbit: {
      semiMajorAxisAU: astro.orbit,
      eccentricity: astro.eccentricity,
      angleRad: (planets.length * 137.508 * Math.PI) / 180,
      periodDays: astro.periodDays ?? 365.25
    },
    colonizable: true,
    materialized: false
  };
  return rebuildSystemBodies(model, [...model.bodies, body], [...(model.customBodies ?? []), body]);
}

/** Add a user-authored moon around `parentId`, after its existing moons. */
export function addModelMoon(model: SystemModel, parentId: string): SystemModel {
  if (!model.star) return model;
  const parent = model.bodies.find(body => body.id === parentId && body.kind === "planet");
  if (!parent) return model;
  const parentAstro = parent.astro as Planet;
  const used = new Set([...model.bodies.map(body => body.id), ...Object.keys(model.bodyOverrides ?? {})]);
  const id = nextUniqueId(`${parentId}-custom-moon`, used);
  const moons = parentAstro.moons ?? [];
  const orbit = moons.length ? Math.max(...moons.map(moon => moon.orbit)) + 0.4 : parentAstro.rmin + 0.4;
  const astro = generateMoon(
    { seed: parentAstro.seed, orbits: [orbit], insolation: parentAstro.insolation, type: parentAstro.type },
    { i: moons.length, orbit, isMinor: false, insolation: parentAstro.insolation }
  );
  parentAstro.moons = [...moons, astro];
  recomputePlanetOrbit(parentAstro, model.star, parent.orbit.semiMajorAxisAU);
  const body: CelestialBody = {
    id,
    name: `New Moon ${moons.length + 1}`,
    kind: "moon",
    parentId,
    archetype: resolveArchetype(astro),
    astro,
    orbit: {
      semiMajorAxisAU: astro.orbit,
      eccentricity: astro.eccentricity,
      angleRad: (moons.length * 137.508 * Math.PI) / 180,
      periodDays: moonPeriodDays(parentAstro, astro)
    },
    colonizable: true,
    materialized: false
  };
  const bodies = model.bodies.map(body => (body.id === parentId ? { ...body, astro: parentAstro } : body));
  bodies.push(body);
  return rebuildSystemBodies(model, bodies, [...(model.customBodies ?? []), body]);
}

/** Remove a body; a planet takes its moons with it, and the homeworld can never be removed. */
export function removeModelBody(model: SystemModel, bodyId: string): SystemModel {
  const target = model.bodies.find(body => body.id === bodyId);
  if (!target || bodyId === model.homeworldId) return model;
  const bodyOverrides: Record<string, BodyParamOverride> = {
    ...model.bodyOverrides,
    [bodyId]: { ...model.bodyOverrides?.[bodyId], removed: true, lock: true }
  };
  const customBodies = (model.customBodies ?? []).filter(body => body.id !== bodyId && body.parentId !== bodyId);
  const bodies = model.bodies.filter(
    body => body.id !== bodyId && !(target.kind === "planet" && body.parentId === bodyId)
  );
  const next = rebuildSystemBodies(model, bodies, customBodies);
  return {
    ...next,
    bodyOverrides,
    customBodies: next.customBodies?.filter(body => body.id !== bodyId && body.parentId !== bodyId)
  };
}

/** Update a planet's semi-major axis (AU) in the system model, recomputing insolation, period, and HI. */
export function updateModelOrbit(model: SystemModel, bodyId: string, orbitAU: number): SystemModel {
  const bodies = [...model.bodies];
  const applied = applyOrbitToBodies(bodies, model.star, bodyId, orbitAU, model.bodyArchetypes);
  if (applied === null) return model;
  const {
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters
  } = rebuildModelSociety(bodies, model.star, model.homeworldId, model);
  return {
    ...model,
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters,
    orbitOverrides: { ...model.orbitOverrides, [bodyId]: applied }
  };
}

/** Override a landable body's surface archetype in the system model (e.g. terran <-> martian/lunar). */
export function updateModelBodyArchetype(
  model: SystemModel,
  bodyId: string,
  archetype: PlanetaryArchetype
): SystemModel {
  const index = model.bodies.findIndex(entry => entry.id === bodyId);
  if (index < 0 || !isLandable(model.bodies[index]!)) return model;
  const bodies = [...model.bodies];
  bodies[index] = { ...bodies[index]!, archetype };
  const bodyArchetypes = { ...model.bodyArchetypes, [bodyId]: archetype };
  const {
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters
  } = rebuildModelSociety(bodies, model.star, model.homeworldId, {
    ...model,
    bodyArchetypes
  });
  return {
    ...model,
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters,
    bodyArchetypes
  };
}

/** Update fine-grained physical/orbital parameters for one planet or moon and rebuild society/routes cleanly. */
export function updateModelBodyParams(model: SystemModel, bodyId: string, patch: BodyParamOverride): SystemModel {
  if (!model.bodies.some(b => b.id === bodyId)) return model;
  const bodyOverrides: Record<string, BodyParamOverride> = {
    ...model.bodyOverrides,
    [bodyId]: { ...model.bodyOverrides?.[bodyId], ...patch }
  };
  const bodyArchetypes = patch.archetype
    ? { ...model.bodyArchetypes, [bodyId]: patch.archetype }
    : model.bodyArchetypes;
  const bodies = model.bodies.map(b => ({ ...b, astro: structuredClone(b.astro), orbit: { ...b.orbit } }));
  applyBodyParamOverrides(bodies, model.star, { [bodyId]: bodyOverrides[bodyId]! }, bodyArchetypes);
  const {
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters
  } = rebuildModelSociety(bodies, model.star, model.homeworldId, {
    ...model,
    bodyArchetypes
  });
  return {
    ...model,
    bodies: effectiveBodies,
    society,
    routes,
    organizations,
    characters,
    bodyOverrides,
    ...(bodyArchetypes ? { bodyArchetypes } : {})
  };
}

/** Gas and ice giants cannot be landed on: the shader shows them, nothing opens them. */
export function isLandable(body: CelestialBody): boolean {
  return body.colonizable && !isGiantBody(body);
}

/** Stable surface recipe key for caching lo-res previews across parameter/archetype edits. */
export function surfacePreviewKey(surface: Surface): string {
  return surface.kind === "skin" ? hashSkinSpec(surface.spec) : hashOrogenSpec(surface.spec);
}

/**
 * The recipe a body's surface opens with. The pinned homeworld keeps its own surface unless its
 * archetype was overridden; a terran body gets an Orogen world from its astrophysics; any other
 * rocky body a cratered skin, or — when asked to terraform — an Earth-like Orogen world.
 */
export function surfaceForBody(
  model: SystemModel,
  body: CelestialBody,
  quality: OrogenQuality,
  mode: "native" | "terraform" = "native"
): Surface | null {
  if (!isLandable(body)) return null;
  const archetype = model.bodyArchetypes?.[body.id] ?? body.archetype;
  if (body.id === model.homeworldId && mode === "native") {
    const matchesHome =
      archetype === "terran"
        ? model.homeworldSurface.kind === "orogen"
        : model.homeworldSurface.kind === "skin" && model.homeworldSurface.spec.archetype === archetype;
    if (matchesHome) return model.homeworldSurface;
  }
  const spectral = model.star?.primary.spectral;
  const parent = body.parentId ? model.bodies.find(entry => entry.id === body.parentId) : null;
  const yearLengthDays = (parent ?? body).orbit.periodDays ?? 365.25;
  if (mode === "terraform") {
    return { kind: "orogen", spec: terraformBodySpec(model.systemSeed, body, quality, yearLengthDays) };
  }
  if (archetype === "terran") {
    return { kind: "orogen", spec: bodySpec(model.systemSeed, body, quality, spectral, yearLengthDays) };
  }
  return {
    kind: "skin",
    spec: defaultSkinSpec(archetype as SkinArchetype, `${model.systemSeed}/${body.id}`, body.astro)
  };
}
