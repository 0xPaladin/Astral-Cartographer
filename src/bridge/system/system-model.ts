import type { System } from "@/model/physical/astral-system/system";
import { type CelestialBody, SolarSystem } from "@/model/system/solar-system";
import type { OrogenQuality } from "../orogen-spec";
import { defaultSkinSpec, type SkinArchetype } from "../skin/skin-spec";
import type { Surface } from "../world-data";
import { bodySpec, terraformBodySpec } from "./system-spec";

/** The generated system around the planet the session is on. */
export interface SystemModel {
  /** the user's system seed; the astro port reads `${systemSeed}/astral/system` */
  systemSeed: string;
  starClass?: string;
  name?: string;
  bodies: CelestialBody[];
  star: System["star"] | null;
  homeworldId: string;
  /** the planet the session started from, pinned as the homeworld */
  homeworldSurface: Surface;
}

export interface AdoptSystemOptions {
  systemSeed?: string;
  starClass?: string;
  name?: string;
}

/** Build the catalog around the active planet, pinning it as the homeworld. */
export function adoptSystem(homeworldSurface: Surface, options: AdoptSystemOptions = {}): SystemModel {
  const systemSeed = options.systemSeed?.trim() || homeworldSurface.spec.seed;
  SolarSystem.initFromSeed(`${systemSeed}/astral/system`, {
    primaryType: options.starClass,
    systemName: options.name
  });
  const homeworldId = SolarSystem.homeworldId ?? SolarSystem.bodies.find(body => body.colonizable)?.id;
  if (!homeworldId) throw new Error(`System ${systemSeed} has no homeworld`);
  return {
    systemSeed,
    starClass: options.starClass,
    name: options.name,
    bodies: [...SolarSystem.bodies],
    star: SolarSystem.star,
    homeworldId,
    homeworldSurface
  };
}

/** Gas and ice giants cannot be landed on: the shader shows them, nothing opens them. */
export function isLandable(body: CelestialBody): boolean {
  const subtype = body.astro.kind === "planet" ? body.astro.subtype : undefined;
  return body.colonizable && body.archetype !== "gas_giant" && subtype !== "Neptune-like";
}

/**
 * The recipe a body's surface opens with. The pinned homeworld keeps its own surface; a terran
 * body gets an Orogen world from its astrophysics; any other rocky body a cratered skin, or — when
 * asked to terraform — an Earth-like Orogen world. Giants have none.
 */
export function surfaceForBody(
  model: SystemModel,
  body: CelestialBody,
  quality: OrogenQuality,
  mode: "native" | "terraform" = "native"
): Surface | null {
  if (!isLandable(body)) return null;
  if (body.id === model.homeworldId) return model.homeworldSurface;
  const spectral = model.star?.primary.spectral;
  const parent = body.parentId ? model.bodies.find(entry => entry.id === body.parentId) : null;
  const yearLengthDays = (parent ?? body).orbit.periodDays ?? 365.25;
  if (mode === "terraform") {
    return { kind: "orogen", spec: terraformBodySpec(model.systemSeed, body, quality, yearLengthDays) };
  }
  if (body.archetype === "terran") {
    return { kind: "orogen", spec: bodySpec(model.systemSeed, body, quality, spectral, yearLengthDays) };
  }
  return {
    kind: "skin",
    spec: defaultSkinSpec(body.archetype as SkinArchetype, `${model.systemSeed}/${body.id}`, body.astro)
  };
}
