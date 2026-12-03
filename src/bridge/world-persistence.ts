import { z } from "zod";
import type { OrogenPainterOptions } from "./orogen-layer-painter";
import { orogenService } from "./orogen-service";
import { type OrogenSpec, OrogenSpecSchema } from "./orogen-spec";
import type { WorldViewportMode } from "./viewport-mode-bridge";

export const ASTRAL_PERSISTENCE_VERSION = 1 as const;
export const ASTRAL_RECORD_PREFIX = "__ASTRAL_OROGEN_V1__:";

const PainterPartialSchema = z
  .object({
    layer: z
      .enum([
        "terrain",
        "satellite",
        "heightmap",
        "koppen",
        "temperature",
        "rain",
        "wind",
        "currents",
        "pressure",
        "geoRocks",
        "geoDeposits",
        "geoAges",
        "farmLand",
        "farmSoil",
        "farmStaple",
        "farmLife",
        "farmPeople",
        "farmSeason"
      ])
      .optional(),
    palette: z
      .enum([
        "relief",
        "natural",
        "topographic",
        "swiss",
        "satellite",
        "school",
        "etopo",
        "dem",
        "scientific",
        "grey",
        "arid",
        "frozen",
        "lush",
        "alien",
        "volcanic",
        "antique"
      ])
      .optional(),
    season: z.enum(["year", "jan", "jul"]).optional(),
    shaded: z.boolean().optional(),
    water: z.boolean().optional(),
    byRegime: z.boolean().optional(),
    riverQ: z.number().optional(),
    grid: z.boolean().optional(),
    gridStep: z.number().optional(),
    depositPick: z.string().optional(),
    age: z.string().optional(),
    ageRes: z.string().optional()
  })
  .optional();

export const AstralPersistenceEnvelopeSchema = z.object({
  schemaVersion: z.literal(ASTRAL_PERSISTENCE_VERSION),
  orogenSpec: OrogenSpecSchema,
  painter: PainterPartialSchema,
  mode: z.enum(["globe3d", "map2d"]).optional(),
  cloudsEnabled: z.boolean().optional(),
  overlayOpacity: z.number().min(0).max(1).optional(),
  civCultures: z.number().int().min(0).optional(),
  civStates: z.number().int().min(0).optional(),
  civReligions: z.number().int().min(0).optional(),
  civCultureSet: z.string().optional(),
  civDensity: z.number().int().optional(),
  civFreeBurgs: z.number().optional(),
  civProvincesRatio: z.number().optional(),
  civSizeVariety: z.number().optional(),
  civBurgs: z.number().optional(),
  realmSkyBurgs: z.boolean().optional(),
  realmUnderdarkBurgs: z.boolean().optional(),
  realmUnderwaterBurgs: z.boolean().optional(),
  realmTitanBurgs: z.boolean().optional(),
  realmHordeBurgs: z.boolean().optional(),
  wanderers: z.number().int().min(0).max(5).optional(),
  livingWorld: z.boolean().optional()
});

export type AstralPersistenceEnvelope = z.infer<typeof AstralPersistenceEnvelopeSchema>;

export interface ActiveAstralStateProvider {
  getEnvelope: () => AstralPersistenceEnvelope | null;
  applyLoadedEnvelope: (envelope: AstralPersistenceEnvelope | null) => Promise<void> | void;
}

let activeProvider: ActiveAstralStateProvider | null = null;

export function registerAstralPersistenceProvider(provider: ActiveAstralStateProvider): () => void {
  activeProvider = provider;
  return () => {
    if (activeProvider === provider) activeProvider = null;
  };
}

export function serializeAstralEnvelope(envelope: AstralPersistenceEnvelope): string {
  const validated = AstralPersistenceEnvelopeSchema.parse(envelope);
  return `${ASTRAL_RECORD_PREFIX}${JSON.stringify(validated)}`;
}

export function parseAstralRecord(line: string): AstralPersistenceEnvelope | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith(ASTRAL_RECORD_PREFIX)) return null;
  const rawJson = trimmed.slice(ASTRAL_RECORD_PREFIX.length);
  try {
    const parsed = AstralPersistenceEnvelopeSchema.safeParse(JSON.parse(rawJson));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function extractAstralEnvelopeFromMapLines(lines: readonly string[]): {
  cleanLines: string[];
  astral: AstralPersistenceEnvelope | null;
} {
  let astral: AstralPersistenceEnvelope | null = null;
  const cleanLines: string[] = [];

  for (const line of lines) {
    if (line.trimStart().startsWith(ASTRAL_RECORD_PREFIX)) {
      const parsed = parseAstralRecord(line);
      if (parsed) astral = parsed;
      continue;
    }
    cleanLines.push(line);
  }

  return { cleanLines, astral };
}

export function buildEnvelopeFromSpec(
  spec: OrogenSpec,
  extras?: Partial<{
    painter: Partial<OrogenPainterOptions>;
    mode: WorldViewportMode;
    cloudsEnabled: boolean;
    overlayOpacity: number;
    civCultures: number;
    civStates: number;
    civReligions: number;
    civCultureSet: string;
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
  }>
): AstralPersistenceEnvelope {
  return AstralPersistenceEnvelopeSchema.parse({
    schemaVersion: ASTRAL_PERSISTENCE_VERSION,
    orogenSpec: spec,
    ...extras
  });
}

export function serializeCurrentAstralRecord(): string | null {
  const provided = activeProvider?.getEnvelope() ?? null;
  if (provided) return serializeAstralEnvelope(provided);

  const world = orogenService.getCurrentWorld();
  if (!world) return null;

  const resolvedSpec: OrogenSpec = {
    ...world.spec,
    antimeridianLon: world.antimeridianLon
  };
  return serializeAstralEnvelope(buildEnvelopeFromSpec(resolvedSpec));
}

export async function notifyLoadedAstralEnvelope(astral: AstralPersistenceEnvelope | null): Promise<void> {
  if (activeProvider) {
    await activeProvider.applyLoadedEnvelope(astral);
    return;
  }
  if (astral) {
    await orogenService.generate(astral.orogenSpec);
  }
}

/** Keep temporary 2D Orogen backdrop PNG data URLs out of the saved SVG snapshot. */
export function sanitizeMapCloneForSave(cloneEl: SVGSVGElement): void {
  cloneEl.querySelector("#orogenBackdrop")?.remove();
}
