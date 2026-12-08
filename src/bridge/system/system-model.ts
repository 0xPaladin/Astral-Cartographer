import { HI as computeHabitability } from "@/model/physical/astral-system/astrophysics";
import type { Planet } from "@/model/physical/astral-system/planet";
import type { StarSummary } from "@/model/physical/astral-system/stars";
import { recomputePlanetOrbit, type System } from "@/model/physical/astral-system/system";
import { resolveArchetype } from "@/model/physical/planetary-profile";
import type { CelestialBody } from "@/model/system/solar-system";
import { SolarSystem } from "@/model/system/solar-system";
import { generateSystemRoutes, type SystemRoute } from "@/model/system/system-routes";
import {
  type BeltSociety,
  type BodyCultureShare,
  type BodySociety,
  type CoreWorldsOption,
  generateSystemSociety,
  type SystemCultureRecord,
  type SystemCultureRegime,
  type SystemPolityRecord,
  type SystemSociety
} from "@/model/system/system-society";
import type { PlanetaryArchetype, SystemOriginContext } from "@/types/planetary";
import { hashOrogenSpec, type OrogenQuality } from "../orogen-spec";
import { defaultSkinSpec, hashSkinSpec, type SkinArchetype } from "../skin/skin-spec";
import type { Surface } from "../world-data";
import { isGiantBody } from "./system-look";
import { bodySpec, terraformBodySpec } from "./system-spec";

/** A hand-placed direct link between two worlds; user data, saved with the system. */
export interface SystemPortal {
  id: string;
  fromBodyId: string;
  toBodyId: string;
  name?: string;
  lock?: boolean;
}

/** Hand-authored overrides for cultures, polities/claims, and belt syndicates; saved when edited. */
export interface SystemSocietyOverride {
  cradleBodyId: string;
  cores: string[];
  cultures: SystemCultureRecord[];
  bodies: Record<string, BodySociety>;
  belts: Record<string, BeltSociety>;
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
  lock?: boolean;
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
  bodyOverrides?: Record<string, BodyParamOverride>;
  cultureRegime?: SystemCultureRegime;
  coreWorlds?: CoreWorldsOption;
  habitabilityBoost?: boolean;
  localCultures?: boolean;
  sectorSetting?: string;
  originContext?: SystemOriginContext;
  isSolPreset?: boolean;
  society?: SystemSociety;
  /** non-empty only when the user manually edited cultures or polities */
  societyOverride?: SystemSocietyOverride;
  /** the delta-V lanes between settled planets; derived from the society unless manually edited */
  routes: SystemRoute[];
  /** non-empty only when the user manually edited system routes */
  routesOverride?: SystemRoute[];
  /** the system's asteroid belts, rolled with the seed; scenery, never bodies */
  belts: System["belts"];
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
  starClass?: string;
  name?: string;
  forceHabitable?: boolean;
  planetCount?: number;
  orbitScale?: number;
  orbitOverrides?: Record<string, number>;
  bodyArchetypes?: Record<string, PlanetaryArchetype>;
  bodyOverrides?: Record<string, BodyParamOverride>;
  cultureRegime?: SystemCultureRegime;
  coreWorlds?: CoreWorldsOption;
  habitabilityBoost?: boolean;
  localCultures?: boolean;
  /** hand-authored society overrides persisted from system editors */
  societyOverride?: SystemSocietyOverride;
  /** hand-authored routes persisted from the system routes editor */
  routesOverride?: SystemRoute[];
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

function extractSocietyOverride(society: SystemSociety): SystemSocietyOverride {
  return {
    cradleBodyId: society.cradleBodyId,
    cores: [...society.cores],
    cultures: society.cultures.map(c => ({ ...c, values: [...c.values] })),
    bodies: Object.fromEntries(
      Object.entries(society.bodies).map(([id, b]) => [
        id,
        {
          ...b,
          cultures: b.cultures.map(c => ({ ...c })),
          polities: b.polities.map(p => ({ ...p }))
        }
      ])
    ),
    belts: Object.fromEntries(
      Object.entries(society.belts).map(([id, belt]) => [id, { ...belt, polities: belt.polities.map(p => ({ ...p })) }])
    )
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
  const knownBodies = new Set(base.effectiveBodies.map(b => b.id));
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
      polities,
      cultures: lockedOnlyPolities
        ? syncBodyCulturesFromPolities({ ...custom, polities }, cultures, base.cradleBodyId)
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
      polities: rawPolities.filter(entry => knownCultures.has(entry.cultureId))
    };
  }
  const cores = override.cores.filter(id => knownBodies.has(id));
  const cradleBodyId = knownBodies.has(override.cradleBodyId) ? override.cradleBodyId : base.cradleBodyId;
  if (!fallbackCultureId) return base;
  return {
    ...base,
    cradleBodyId,
    cores: cores.length ? cores : base.cores,
    cultures,
    bodies,
    belts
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
    | "localCultures"
    | "belts"
    | "sectorSetting"
    | "originContext"
    | "isSolPreset"
    | "bodyArchetypes"
    | "societyOverride"
    | "routesOverride"
  >
): { bodies: CelestialBody[]; society: SystemSociety; routes: SystemRoute[] } {
  const generated = generateSystemSociety({
    systemSeed: opts.systemSeed,
    societySeed: opts.societySeed,
    bodies,
    homeworldId,
    regime: opts.cultureRegime,
    coreWorlds: opts.coreWorlds,
    habitabilityBoost: opts.habitabilityBoost,
    localCultures: opts.localCultures,
    belts: opts.belts,
    sectorSetting: opts.sectorSetting,
    originContext: opts.originContext,
    isSolPreset: opts.isSolPreset
  });
  const society = opts.societyOverride ? applySocietyOverride(generated, opts.societyOverride) : generated;
  const effectiveBodies = society.effectiveBodies.map(entry => {
    const manualArchetype = opts.bodyArchetypes?.[entry.id];
    return manualArchetype && isLandable(entry) ? { ...entry, archetype: manualArchetype } : entry;
  });
  const known = new Set(effectiveBodies.map(b => b.id));
  const generatedRoutes = generateSystemRoutes(effectiveBodies, society, star);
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
  return { bodies: effectiveBodies, society, routes };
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
  const bodyOverrides = options.bodyOverrides ? structuredClone(options.bodyOverrides) : undefined;
  applyBodyParamOverrides(bodies, star, bodyOverrides, bodyArchetypes);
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
    localCultures: options.localCultures,
    belts,
    sectorSetting: options.sectorSetting,
    originContext: options.originContext,
    isSolPreset: options.isSolPreset,
    bodyArchetypes,
    societyOverride: options.societyOverride,
    routesOverride: options.routesOverride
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
    ...(bodyOverrides && Object.keys(bodyOverrides).length ? { bodyOverrides } : {}),
    ...(options.cultureRegime !== undefined ? { cultureRegime: options.cultureRegime } : {}),
    ...(options.coreWorlds !== undefined ? { coreWorlds: options.coreWorlds } : {}),
    ...(options.habitabilityBoost !== undefined ? { habitabilityBoost: options.habitabilityBoost } : {}),
    ...(options.localCultures !== undefined ? { localCultures: options.localCultures } : {}),
    ...(options.sectorSetting !== undefined ? { sectorSetting: options.sectorSetting } : {}),
    ...(options.originContext !== undefined ? { originContext: options.originContext } : {}),
    ...(options.isSolPreset !== undefined ? { isSolPreset: options.isSolPreset } : {}),
    ...(options.societyOverride ? { societyOverride: options.societyOverride } : {}),
    ...(options.routesOverride ? { routesOverride: routes } : {}),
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

export function persistedSystemOverrides(model: SystemModel): {
  orbitOverrides?: Record<string, number>;
  bodyArchetypes?: Record<string, PlanetaryArchetype>;
  bodyOverrides?: Record<string, BodyParamOverride>;
  societyOverride?: SystemSocietyOverride;
  routesOverride?: SystemRoute[];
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
  let societyOverride: SystemSocietyOverride | undefined;
  if (model.societyOverride) {
    const cultures = model.societyOverride.cultures.filter(c => c.lock);
    const bodies: Record<string, BodySociety> = {};
    for (const [id, body] of Object.entries(model.societyOverride.bodies)) {
      const polities = body.polities.filter(p => p.lock);
      if (polities.length > 0) bodies[id] = { ...body, polities };
    }
    const belts: Record<string, BeltSociety> = {};
    for (const [id, belt] of Object.entries(model.societyOverride.belts)) {
      const polities = belt.polities.filter(p => p.lock);
      if (polities.length > 0) belts[id] = { ...belt, polities };
    }
    if (cultures.length || Object.keys(bodies).length || Object.keys(belts).length) {
      societyOverride = { ...model.societyOverride, cultures, bodies, belts };
    }
  }
  const lockedRoutes = model.routesOverride?.filter(r => r.lock) ?? [];
  const portals = model.portals.filter(p => p.lock);
  return {
    ...(Object.keys(orbitOverrides).length ? { orbitOverrides } : {}),
    ...(Object.keys(bodyArchetypes).length ? { bodyArchetypes } : {}),
    ...(Object.keys(bodyOverrides).length ? { bodyOverrides } : {}),
    ...(societyOverride ? { societyOverride } : {}),
    ...(lockedRoutes.length ? { routesOverride: lockedRoutes } : {}),
    portals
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
    localCultures?: boolean;
    sectorSetting?: string;
    originContext?: SystemOriginContext;
  }
): SystemModel {
  const locked = persistedSystemOverrides(model);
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
    bodyOverrides: model.bodyOverrides,
    cultureRegime: "cultureRegime" in patch ? patch.cultureRegime : model.cultureRegime,
    coreWorlds: "coreWorlds" in patch ? patch.coreWorlds : model.coreWorlds,
    habitabilityBoost: "habitabilityBoost" in patch ? patch.habitabilityBoost : model.habitabilityBoost,
    localCultures: "localCultures" in patch ? patch.localCultures : model.localCultures,
    sectorSetting: "sectorSetting" in patch ? patch.sectorSetting : model.sectorSetting,
    originContext: "originContext" in patch ? patch.originContext : model.originContext,
    isSolPreset: model.isSolPreset,
    ...(locked.societyOverride ? { societyOverride: locked.societyOverride } : {}),
    ...(model.portals.length ? { portals: model.portals } : {}),
    ...(model.routesOverride ? { routesOverride: model.routesOverride } : {})
  });
}

function syncBodyCulturesFromPolities(
  body: BodySociety,
  cultures: SystemCultureRecord[],
  cradleBodyId: string
): BodyCultureShare[] {
  const byId = new Map<string, { share: number; status: BodyCultureShare["status"] }>();
  const existingStatus = new Map(body.cultures.map(c => [c.cultureId, c.status]));
  const totalPolityShare = body.polities.reduce((sum, p) => sum + Math.max(0, p.share), 0);
  if (totalPolityShare > 0) {
    for (const polity of body.polities) {
      const prev = byId.get(polity.cultureId);
      const nextShare = (prev?.share ?? 0) + Math.max(0, polity.share) / totalPolityShare;
      const defaultStatus: BodyCultureShare["status"] =
        body.bodyId === cradleBodyId ? "cradle" : polity.kind === "charter" ? "charter" : "dominant";
      byId.set(polity.cultureId, {
        share: nextShare,
        status: existingStatus.get(polity.cultureId) ?? defaultStatus
      });
    }
  } else {
    const kept = body.cultures.filter(entry => cultures.some(c => c.id === entry.cultureId));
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

/** Update the active system's authored cultures, propagating colors/removals across polities and bodies. */
export function updateModelSystemCultures(model: SystemModel, nextCultures: SystemCultureRecord[]): SystemModel {
  if (!model.society || nextCultures.length === 0) return model;
  const cultures = nextCultures.map(c => ({ ...c, values: [...c.values] }));
  const byId = new Map(cultures.map(c => [c.id, c]));
  const bodies: Record<string, BodySociety> = {};
  for (const [bodyId, body] of Object.entries(model.society.bodies)) {
    const polities = body.polities
      .filter(p => byId.has(p.cultureId))
      .map(p => ({ ...p, color: byId.get(p.cultureId)!.color }));
    const nextBody: BodySociety = {
      ...body,
      polities,
      cultures: syncBodyCulturesFromPolities({ ...body, polities }, cultures, model.society.cradleBodyId)
    };
    const primaryCultureName = byId.get(nextBody.cultures[0]?.cultureId ?? "")?.name ?? "Mixed";
    const politySummary = polities.length
      ? polities
          .slice(0, 2)
          .map(p => p.name)
          .join(" / ")
      : "Unclaimed frontier";
    bodies[bodyId] = {
      ...nextBody,
      summary: `${nextBody.role.replace("_", " ")} · ${primaryCultureName} · ${politySummary}`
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
  const nextSociety: SystemSociety = { ...model.society, cultures, bodies, belts };
  const routes = model.routesOverride ?? generateSystemRoutes(model.bodies, nextSociety, model.star);
  return {
    ...model,
    society: nextSociety,
    societyOverride: extractSocietyOverride(nextSociety),
    routes
  };
}

/** Update polities/claims on system bodies or asteroid belts and keep culture shares & lanes aligned. */
export function updateModelSystemPolities(
  model: SystemModel,
  patch: { bodies?: Record<string, BodySociety>; belts?: Record<string, BeltSociety> }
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
      const cultures = syncBodyCulturesFromPolities(
        { ...body, polities },
        model.society.cultures,
        model.society.cradleBodyId
      );
      const primaryCultureName = byId.get(cultures[0]?.cultureId ?? "")?.name ?? "Unclaimed";
      const politySummary = polities.length
        ? polities
            .slice(0, 2)
            .map(p => p.name)
            .join(" / ")
        : "Unclaimed frontier";
      bodies[bodyId] = {
        ...body,
        polities,
        cultures,
        targetStates: Math.max(polities.length ? 1 : 0, polities.length),
        summary: `${body.role.replace("_", " ")} · ${primaryCultureName} · ${politySummary}`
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
  const nextSociety: SystemSociety = { ...model.society, bodies, belts };
  const routes = model.routesOverride ?? generateSystemRoutes(model.bodies, nextSociety, model.star);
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
    const next = model.society ? generateSystemRoutes(model.bodies, model.society, model.star) : [];
    const { routesOverride: _dropped, ...rest } = model;
    return { ...rest, routes: next };
  }
  const known = new Set(model.bodies.map(b => b.id));
  const cleaned = routes.filter(r => r.fromBodyId !== r.toBodyId && known.has(r.fromBodyId) && known.has(r.toBodyId));
  return { ...model, routesOverride: cleaned, routes: cleaned };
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
