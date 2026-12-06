import type { Planet } from "@/model/physical/astral-system/planet";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import { recomputePlanetOrbit, type System } from "@/model/physical/astral-system/system";
import { resolveArchetype } from "@/model/physical/planetary-profile";
import type { CelestialBody } from "@/model/system/solar-system";
import { SolarSystem } from "@/model/system/solar-system";
import { generateSystemRoutes, type SystemRoute } from "@/model/system/system-routes";
import {
  type CoreWorldsOption,
  generateSystemSociety,
  type SystemCultureRegime,
  type SystemSociety
} from "@/model/system/system-society";
import type { PlanetaryArchetype, SystemOriginContext } from "@/types/planetary";
import type { OrogenQuality } from "../orogen-spec";
import { defaultSkinSpec, type SkinArchetype } from "../skin/skin-spec";
import type { Surface } from "../world-data";
import { bodySpec, terraformBodySpec } from "./system-spec";

/** A hand-placed direct link between two worlds; user data, saved with the system. */
export interface SystemPortal {
  id: string;
  fromBodyId: string;
  toBodyId: string;
  name?: string;
}

/** The generated system around the planet the session is on. */
export interface SystemModel {
  /** the user's system seed; the astro port reads `${systemSeed}/astral/system` */
  systemSeed: string;
  societySeed?: string;
  starClass?: string;
  name?: string;
  forceHabitable?: boolean;
  planetCount?: number;
  orbitScale?: number;
  orbitOverrides?: Record<string, number>;
  bodyArchetypes?: Record<string, PlanetaryArchetype>;
  cultureRegime?: SystemCultureRegime;
  coreWorlds?: CoreWorldsOption;
  habitabilityBoost?: boolean;
  sectorSetting?: string;
  originContext?: SystemOriginContext;
  isSolPreset?: boolean;
  society?: SystemSociety;
  /** the delta-V lanes between settled planets; derived from the society, never saved */
  routes: SystemRoute[];
  /** the system's asteroid belts, rolled with the seed; scenery, never bodies */
  belts: System["belts"];
  /** the user's hand-placed portals; the only chart data that is saved */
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
  starClass?: string;
  name?: string;
  forceHabitable?: boolean;
  planetCount?: number;
  orbitScale?: number;
  orbitOverrides?: Record<string, number>;
  bodyArchetypes?: Record<string, PlanetaryArchetype>;
  cultureRegime?: SystemCultureRegime;
  coreWorlds?: CoreWorldsOption;
  habitabilityBoost?: boolean;
  /** hand-placed portals; any whose worlds no longer exist are dropped on adopt */
  portals?: SystemPortal[];
  sectorSetting?: string;
  originContext?: SystemOriginContext;
  isSolPreset?: boolean;
}

/** Replace a system's hand-placed portals; pure, so the shell just swaps the model. */
export function updateModelPortals(model: SystemModel, portals: SystemPortal[]): SystemModel {
  return { ...model, portals };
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

function rebuildModelSociety(
  bodies: CelestialBody[],
  star: SystemModel["star"],
  homeworldId: string,
  opts: Pick<
    SystemModel,
    | "systemSeed"
    | "societySeed"
    | "cultureRegime"
    | "coreWorlds"
    | "habitabilityBoost"
    | "belts"
    | "sectorSetting"
    | "originContext"
    | "isSolPreset"
    | "bodyArchetypes"
  >
): { bodies: CelestialBody[]; society: SystemSociety; routes: SystemRoute[] } {
  const society = generateSystemSociety({
    systemSeed: opts.systemSeed,
    societySeed: opts.societySeed,
    bodies,
    homeworldId,
    regime: opts.cultureRegime,
    coreWorlds: opts.coreWorlds,
    habitabilityBoost: opts.habitabilityBoost,
    belts: opts.belts,
    sectorSetting: opts.sectorSetting,
    originContext: opts.originContext,
    isSolPreset: opts.isSolPreset
  });
  const effectiveBodies = society.effectiveBodies.map(entry => {
    const manualArchetype = opts.bodyArchetypes?.[entry.id];
    return manualArchetype && isLandable(entry) ? { ...entry, archetype: manualArchetype } : entry;
  });
  return { bodies: effectiveBodies, society, routes: generateSystemRoutes(effectiveBodies, society, star) };
}

/** Build the catalog around the active planet, pinning it as the homeworld. */
export function adoptSystem(homeworldSurface: Surface, options: AdoptSystemOptions = {}): SystemModel {
  const systemSeed = options.systemSeed?.trim() || homeworldSurface.spec.seed;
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
  const belts = SolarSystem.belts;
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
  const homeworldId = SolarSystem.homeworldId ?? bodies.find(body => isLandable(body))?.id ?? bodies[0]?.id ?? "";
  // body ids are stable across rerolls, so surviving portals keep their worlds; orphans drop
  const known = new Set(bodies.map(body => body.id));
  const portals = (options.portals ?? []).filter(
    portal => known.has(portal.fromBodyId) && known.has(portal.toBodyId) && portal.fromBodyId !== portal.toBodyId
  );
  const {
    bodies: effectiveBodies,
    society,
    routes
  } = rebuildModelSociety(bodies, star, homeworldId, {
    systemSeed,
    societySeed: options.societySeed,
    cultureRegime: options.cultureRegime,
    coreWorlds: options.coreWorlds,
    habitabilityBoost: options.habitabilityBoost,
    belts,
    sectorSetting: options.sectorSetting,
    originContext: options.originContext,
    isSolPreset: options.isSolPreset,
    bodyArchetypes
  });
  return {
    systemSeed,
    ...(options.societySeed !== undefined ? { societySeed: options.societySeed } : {}),
    starClass: options.starClass,
    name: options.name,
    forceHabitable,
    ...(options.planetCount !== undefined ? { planetCount: options.planetCount } : {}),
    ...(options.orbitScale !== undefined ? { orbitScale: options.orbitScale } : {}),
    ...(orbitOverrides && Object.keys(orbitOverrides).length ? { orbitOverrides } : {}),
    ...(bodyArchetypes && Object.keys(bodyArchetypes).length ? { bodyArchetypes } : {}),
    ...(options.cultureRegime !== undefined ? { cultureRegime: options.cultureRegime } : {}),
    ...(options.coreWorlds !== undefined ? { coreWorlds: options.coreWorlds } : {}),
    ...(options.habitabilityBoost !== undefined ? { habitabilityBoost: options.habitabilityBoost } : {}),
    ...(options.sectorSetting !== undefined ? { sectorSetting: options.sectorSetting } : {}),
    ...(options.originContext !== undefined ? { originContext: options.originContext } : {}),
    ...(options.isSolPreset !== undefined ? { isSolPreset: options.isSolPreset } : {}),
    portals,
    society,
    routes,
    belts,
    bodies: effectiveBodies,
    star,
    homeworldId,
    homeworldSurface
  };
}

/** Rebuild the system's society layer when regime, core worlds, or habitability options change. */
export function updateModelSociety(
  model: SystemModel,
  patch: {
    societySeed?: string;
    cultureRegime?: SystemCultureRegime;
    coreWorlds?: CoreWorldsOption;
    habitabilityBoost?: boolean;
    sectorSetting?: string;
    originContext?: SystemOriginContext;
  }
): SystemModel {
  return adoptSystem(model.homeworldSurface, {
    systemSeed: model.systemSeed,
    societySeed: "societySeed" in patch ? patch.societySeed : model.societySeed,
    starClass: model.starClass,
    name: model.name,
    forceHabitable: model.forceHabitable,
    planetCount: model.planetCount,
    orbitScale: model.orbitScale,
    orbitOverrides: model.orbitOverrides,
    bodyArchetypes: model.bodyArchetypes,
    cultureRegime: "cultureRegime" in patch ? patch.cultureRegime : model.cultureRegime,
    coreWorlds: "coreWorlds" in patch ? patch.coreWorlds : model.coreWorlds,
    habitabilityBoost: "habitabilityBoost" in patch ? patch.habitabilityBoost : model.habitabilityBoost,
    sectorSetting: "sectorSetting" in patch ? patch.sectorSetting : model.sectorSetting,
    originContext: "originContext" in patch ? patch.originContext : model.originContext,
    isSolPreset: model.isSolPreset
  });
}

/** Update a planet's semi-major axis (AU) in the system model, recomputing insolation, period, and HI. */
export function updateModelOrbit(model: SystemModel, bodyId: string, orbitAU: number): SystemModel {
  const bodies = [...model.bodies];
  const applied = applyOrbitToBodies(bodies, model.star, bodyId, orbitAU, model.bodyArchetypes);
  if (applied === null) return model;
  const {
    bodies: effectiveBodies,
    society,
    routes
  } = rebuildModelSociety(bodies, model.star, model.homeworldId, model);
  return {
    ...model,
    bodies: effectiveBodies,
    society,
    routes,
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
    routes
  } = rebuildModelSociety(bodies, model.star, model.homeworldId, {
    ...model,
    bodyArchetypes
  });
  return {
    ...model,
    bodies: effectiveBodies,
    society,
    routes,
    bodyArchetypes
  };
}

/** Gas and ice giants cannot be landed on: the shader shows them, nothing opens them. */
export function isLandable(body: CelestialBody): boolean {
  const subtype = body.astro.kind === "planet" ? body.astro.subtype : undefined;
  return body.colonizable && body.archetype !== "gas_giant" && subtype !== "Neptune-like";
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
