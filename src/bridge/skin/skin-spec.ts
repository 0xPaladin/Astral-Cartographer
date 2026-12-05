import { z } from "zod";
import { fnv1aHex } from "../hash";

/** Engine generation for the cratered skins; bump when a change alters their look. */
export const SKIN_ENGINE_VERSION = 2;

export const SkinArchetypeSchema = z.enum(["lunar", "martian", "icy_moon", "titan", "volcanic"]);
export type SkinArchetype = z.infer<typeof SkinArchetypeSchema>;

export const SkinSpecSchema = z.object({
  archetype: SkinArchetypeSchema,
  seed: z.string().trim().min(1),
  /** how saturated the surface is with craters, 0..1 */
  cratering: z.number().min(0).max(1).default(0.6),
  /** how far the lowest ground floods, 0..1 */
  liquids: z.number().min(0).max(1).default(0),
  /** mean surface temperature, °C, and the equator-to-pole spread it widens by */
  tempC: z.number().min(-250).max(600).default(0),
  tempSpread: z.number().min(0).max(150).default(40)
});
export type SkinSpec = z.infer<typeof SkinSpecSchema>;

/** Per-archetype defaults at an Earth-like temperature; `defaultSkinSpec` tunes them from the body. */
export const SKIN_DEFAULTS: Record<SkinArchetype, { cratering: number; liquids: number }> = {
  lunar: { cratering: 1, liquids: 0 },
  martian: { cratering: 0.6, liquids: 0 },
  icy_moon: { cratering: 0.25, liquids: 0 },
  titan: { cratering: 0.15, liquids: 0.1 },
  volcanic: { cratering: 0.45, liquids: 0.12 }
};

/** Spread of equator over poles, as `planetary-profile` derives it from the atmosphere. */
function temperatureSpread(atmosphere: string | undefined): number {
  if (["Crushing", "Toxic", "Corrosive"].includes(atmosphere ?? "")) return 10;
  if (atmosphere === "Trace") return 40;
  return 23;
}

export function defaultSkinSpec(
  archetype: SkinArchetype,
  seed: string,
  astro?: { hydrographics?: number; tempC?: string; atmosphere?: string }
): SkinSpec {
  const defaults = SKIN_DEFAULTS[archetype];
  const hydro = Math.max(0, Math.min(100, astro?.hydrographics ?? 0));
  const liquids = archetype === "martian" ? Math.min(0.5, hydro / 200) : defaults.liquids;
  const tempC = Number(astro?.tempC);
  return SkinSpecSchema.parse({
    archetype,
    seed,
    cratering: defaults.cratering,
    liquids,
    tempC: Number.isFinite(tempC) ? Math.max(-250, Math.min(600, tempC)) : 0,
    tempSpread: temperatureSpread(astro?.atmosphere)
  });
}

export function normalizeSkinSpec(input: unknown): SkinSpec {
  return SkinSpecSchema.parse(input ?? {});
}

/** Deterministic cache key for a skin surface. */
export function hashSkinSpec(spec: SkinSpec): string {
  return fnv1aHex(
    JSON.stringify({
      v: SKIN_ENGINE_VERSION,
      kind: "skin",
      archetype: spec.archetype,
      seed: spec.seed,
      cratering: spec.cratering,
      liquids: spec.liquids,
      tempC: spec.tempC,
      tempSpread: spec.tempSpread
    })
  );
}
