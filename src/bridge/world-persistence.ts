import { z } from "zod";
import type { PremiseRules } from "@/data/premises";
import { premiseRulesSchema } from "@/model/options/premise-schema";
import {
  BELT_COMPOSITIONS,
  BELT_DENSITIES,
  DYSON_VARIANTS,
  STATION_GRAVITIES,
  STATION_ROLES,
  STATION_TIERS,
  STRUCTURE_ANCHOR_ZONES,
  STRUCTURE_STATUSES
} from "@/model/system/system-structures";
import { DICE } from "@/types/character-actions";
import { DEVELOPMENT_STATUSES, DEVELOPMENT_TIERS } from "@/types/development";
import type { OrogenPainterOptions } from "./orogen-layer-painter";
import { orogenService } from "./orogen-service";
import { type OrogenSpec, OrogenSpecSchema } from "./orogen-spec";
import { type SkinSpec, SkinSpecSchema } from "./skin/skin-spec";
import { WorldRecipeSchema } from "./system/world-recipe";
import type { WorldViewportMode } from "./viewport-mode-bridge";
import { SurfaceSchema } from "./world-data";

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

const SystemCultureRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  base: z.string().min(1),
  color: z.string().min(1),
  ancestry: z.string().optional(),
  type: z.enum(["Generic", "Hunting", "Highland", "River", "Lake", "Naval", "Nomadic"]),
  alignment: z.enum(["good", "lawful", "neutral", "chaotic", "evil"]),
  values: z.array(z.string()),
  development: z.number(),
  belowFloor: z.boolean().optional(),
  shield: z.string(),
  parentCultureId: z.string().optional(),
  coParentCultureId: z.string().optional(),
  homeBodyId: z.string().min(1),
  dialectNote: z.string().optional(),
  lock: z.boolean().optional()
});

const LivingRowSchema = z.object({
  people: z.number().nonnegative(),
  needs: z.number(),
  comfort: z.number(),
  variety: z.number(),
  infrastructure: z.number(),
  prosperity: z.number()
});

const StatProfileSchema = z.object({
  people: z.number().nonnegative(),
  development: z.number().min(0).max(100),
  stability: z.number().min(0).max(1).nullable(),
  prosperity: z.number().min(0).max(1).nullable(),
  product: z.number().nonnegative(),
  productPerPerson: z.number().nonnegative(),
  taxBurden: z.number().nonnegative(),
  corruption: z.number().nonnegative(),
  treasury: z.number().optional(),
  stabilityParts: z.record(z.string(), z.number()).optional(),
  living: z.object({ urban: LivingRowSchema.nullable(), rural: LivingRowSchema.nullable() }).optional(),
  authority: z.enum(["sector", "system", "world", "estimate"]),
  measured: z.boolean()
});

const TariffRuleSchema = z.object({
  states: z.union([z.array(z.number()), z.literal("all")]),
  goods: z.union([z.array(z.number()), z.literal("all")]),
  rate: z.union([z.number(), z.literal("embargo")])
});

const PolityPolicySchema = z.object({
  form: z.string().optional(),
  salesTax: z.number(),
  pollTax: z.number(),
  marketFee: z.number(),
  budget: z.object({
    court: z.number(),
    administration: z.number(),
    infrastructure: z.number(),
    military: z.number(),
    corruption: z.number()
  }),
  corruption: z.number(),
  stabilityAdjustments: z.array(z.object({ name: z.string(), value: z.number() })),
  tariffs: z.array(TariffRuleSchema),
  treasury: z.number()
});

const SystemPolityRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["nation", "house", "charter", "freehold", "syndicate", "possession"]),
  cultureId: z.string().min(1),
  originBodyId: z.string().min(1),
  share: z.number().min(0).max(1),
  color: z.string().min(1),
  lock: z.boolean().optional(),
  profile: StatProfileSchema.optional()
});

const WorldRegionSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
  x: z.number(),
  y: z.number(),
  lon: z.number().optional(),
  lat: z.number().optional(),
  areaKm2: z.number().nonnegative(),
  suitability: z.number().min(0).max(100),
  terrain: z.enum(["coast", "plain", "forest", "highland", "desert", "ice", "sea", "sealed"]),
  economyRole: z.enum(["port", "mfg", "local", "rural"]).optional(),
  resource: z.string().optional(),
  produces: z.array(z.string()).optional(),
  needs: z.array(z.string()).optional(),
  exportGoods: z.array(z.string()).optional(),
  importGoods: z.array(z.string()).optional(),
  marketId: z.string().optional(),
  production: z.record(z.string(), z.number().nonnegative()).optional(),
  deposits: z.record(z.string(), z.number().nonnegative()).optional(),
  imports: z.record(z.string(), z.number().nonnegative()).optional(),
  exports: z.record(z.string(), z.number().nonnegative()).optional(),
  demand: z.record(z.string(), z.number().nonnegative()).optional(),
  stock: z.record(z.string(), z.number().nonnegative()).optional(),
  prosperity: z.number().min(0).max(1).optional(),
  corruption: z.number().min(0).max(1).optional(),
  offworldLinks: z.array(z.string()).optional(),
  product: z.number().nonnegative().optional(),
  neighbours: z.array(z.string()),
  cultureId: z.string().optional(),
  stateId: z.string().optional(),
  burgId: z.string().optional(),
  populationShare: z.number().min(0).max(1).optional(),
  population: z.number().nonnegative()
});

const WorldBurgSchema = z.object({
  id: z.string().min(1),
  regionId: z.string().min(1),
  name: z.string().min(1),
  population: z.number().nonnegative(),
  kind: z.enum(["capital", "city", "town", "port", "station", "outpost"]),
  cultureId: z.string().optional(),
  stateId: z.string().optional(),
  site: z.enum(["harbor", "river", "mine", "farmland", "crossroads", "sealed-habitat"]),
  production: z.record(z.string(), z.number().nonnegative()).optional(),
  demand: z.record(z.string(), z.number().nonnegative()).optional(),
  marketId: z.string().optional()
});

const WorldTradeFlowSchema = z.object({
  fromRegionId: z.string().min(1),
  toRegionId: z.string().min(1),
  goodId: z.string().min(1),
  units: z.number().nonnegative(),
  cost: z.number().nonnegative()
});

const RegionEconomySchema = z.object({
  regime: z.enum(["auto", "nearFuture", "swordAndPlanet", "sectorColony", "shattered"]),
  source: z.enum(["generated", "system", "wildland"]).optional(),
  goods: z.array(z.string()),
  markets: z.array(z.string()),
  trade: z.array(WorldTradeFlowSchema),
  measured: z.boolean()
});

const WorldRegionMapSchema = z.object({
  bodyId: z.string().min(1),
  seed: z.string().min(1),
  detail: z.enum(["sector", "standard", "authored"]),
  regions: z.array(WorldRegionSchema),
  burgs: z.array(WorldBurgSchema),
  cultures: z.array(z.string()),
  states: z.array(z.string()),
  routes: z.array(z.object({ from: z.string(), to: z.string(), kind: z.enum(["road", "sea", "orbital"]) })),
  economy: RegionEconomySchema.optional(),
  measured: z.boolean(),
  centerLonDeg: z.number().optional(),
  terrainSource: z.enum(["abstract", "orogen"]).optional(),
  landBias: z.number().min(0).max(1).optional()
});

const BodySocietySchema = z.object({
  bodyId: z.string().min(1),
  role: z.enum(["cradle", "colony_multi", "charter", "native_romantic", "outpost", "ruins"]),
  effectiveArchetype: z.enum(["terran", "lunar", "martian", "icy_moon", "titan", "volcanic", "gas_giant"]),
  effectiveHI: z.number(),
  cultures: z.array(
    z.object({
      cultureId: z.string().min(1),
      share: z.number().min(0).max(1),
      status: z.enum(["cradle", "dominant", "charter", "native", "synthesized"])
    })
  ),
  polities: z.array(SystemPolityRecordSchema),
  targetStates: z.number(),
  targetBurgs: z.number(),
  population: z.number().nonnegative().optional(),
  populationShare: z.number().min(0).max(1).optional(),
  landAreaKm2: z.number().nonnegative().optional(),
  profile: StatProfileSchema.optional(),
  policy: PolityPolicySchema.optional(),
  detail: z.enum(["sector", "standard", "authored"]).optional(),
  landBias: z.number().min(0).max(1).optional(),
  requestedBurgs: z.number().int().nonnegative().optional(),
  producedBurgs: z.number().int().nonnegative().optional(),
  requestedStates: z.number().int().nonnegative().optional(),
  producedStates: z.number().int().nonnegative().optional(),
  regionMap: WorldRegionMapSchema.optional(),
  regionMapAuthored: z.boolean().optional(),
  summary: z.string()
});

const StructureSocietySchema = z.object({
  structureId: z.string().min(1),
  role: z.enum(["cradle", "colony_multi", "charter", "native_romantic", "outpost", "ruins"]),
  cultures: z.array(
    z.object({
      cultureId: z.string().min(1),
      share: z.number().min(0).max(1),
      status: z.enum(["cradle", "dominant", "charter", "native", "synthesized"])
    })
  ),
  polities: z.array(SystemPolityRecordSchema),
  population: z.number().nonnegative().optional(),
  populationShare: z.number().min(0).max(1).optional(),
  areaKm2: z.number().nonnegative().optional(),
  settledFraction: z.number().min(0).max(1).optional(),
  profile: StatProfileSchema.optional(),
  summary: z.string()
});

const OffworldGatewaySchema = z.object({
  nodeId: z.string().min(1),
  kind: z.enum(["body", "belt", "structure", "vessel"]),
  name: z.string(),
  orbitAU: z.number(),
  gravityCost: z.number().nonnegative(),
  offworldCapable: z.boolean(),
  gateReason: z.string(),
  gatewayRegionIds: z.array(z.string()),
  exports: z.array(z.string()),
  imports: z.array(z.string()),
  measured: z.boolean()
});

const OffworldTradeRouteSchema = z.object({
  fromId: z.string().min(1),
  toId: z.string().min(1),
  goodId: z.string().min(1),
  cost: z.number().nonnegative()
});

const SystemOffworldEconomySchema = z.object({
  gateways: z.record(z.string(), OffworldGatewaySchema),
  routes: z.array(OffworldTradeRouteSchema)
});

const SystemSocietyOverrideSchema = z.object({
  cradleBodyId: z.string().min(1),
  cores: z.array(z.string()),
  cultures: z.array(SystemCultureRecordSchema),
  bodies: z.record(z.string(), BodySocietySchema),
  belts: z.record(
    z.string(),
    z.object({
      beltId: z.string().min(1),
      polities: z.array(SystemPolityRecordSchema),
      population: z.number().nonnegative().optional(),
      populationShare: z.number().min(0).max(1).optional(),
      profile: StatProfileSchema.optional()
    })
  ),
  structures: z.record(z.string(), StructureSocietySchema).optional(),
  profile: StatProfileSchema.optional(),
  policy: PolityPolicySchema.optional(),
  offworld: SystemOffworldEconomySchema.optional()
});

const SystemRouteSchema = z.object({
  id: z.string().min(1),
  fromBodyId: z.string().min(1),
  toBodyId: z.string().min(1),
  kind: z.enum(["trunk", "feeder"]),
  deltaVMs: z.number().nonnegative(),
  transferDays: z.number().nonnegative(),
  synodicDays: z.number().nonnegative(),
  lock: z.boolean().optional()
});

const BodyParamOverrideSchema = z.object({
  name: z.string().optional(),
  archetype: z.enum(["terran", "lunar", "martian", "icy_moon", "titan", "volcanic"]).optional(),
  orbitAU: z.number().positive().optional(),
  eccentricity: z.number().min(0).max(0.9).optional(),
  radius: z.number().positive().optional(),
  density: z.number().positive().optional(),
  hydrographics: z.number().min(0).max(100).optional(),
  atmosphere: z.string().optional(),
  HI: z.number().int().min(1).max(6).optional(),
  removed: z.boolean().optional(),
  lock: z.boolean().optional()
});

const LayoutPositionSchema = z.object({
  au: z.number(),
  angleDeg: z.number(),
  x: z.number(),
  y: z.number()
});

const HabitabilityFields = {
  HI: z.number(),
  description: z.string(),
  g: z.string(),
  albedo: z.number(),
  tempC: z.string(),
  temp: z.string()
};

const MoonAstroSchema = z.object({
  kind: z.literal("moon"),
  parentSeed: z.string().nullable(),
  seed: z.string(),
  i: z.number(),
  orbit: z.number(),
  eccentricity: z.number(),
  minorAxis: z.number(),
  insolation: z.number(),
  rmin: z.number(),
  rmax: z.number(),
  ...HabitabilityFields,
  type: z.string(),
  color: z.string(),
  radius: z.number(),
  density: z.number(),
  hydrographics: z.number(),
  atmosphere: z.string(),
  pos: LayoutPositionSchema
});

const PlanetAstroSchema = z.object({
  kind: z.literal("planet"),
  parentSeed: z.string().nullable(),
  seed: z.string(),
  i: z.number(),
  orbit: z.number(),
  eccentricity: z.number(),
  minorAxis: z.number(),
  insolation: z.number(),
  rmin: z.number(),
  rmax: z.number(),
  ...HabitabilityFields,
  type: z.string(),
  radius: z.number(),
  density: z.number(),
  hydrographics: z.number(),
  atmosphere: z.string(),
  color: z.union([z.string(), z.array(z.string())]),
  orbits: z.array(z.number()),
  moons: z.array(MoonAstroSchema),
  moonHI: z.array(z.array(z.number())),
  periodDays: z.number().optional(),
  subtype: z.string().optional(),
  pos: LayoutPositionSchema.optional()
});

const CelestialBodySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["planet", "moon"]),
  parentId: z.string().nullable(),
  archetype: z.enum(["terran", "lunar", "martian", "icy_moon", "titan", "volcanic", "gas_giant"]),
  astro: z.discriminatedUnion("kind", [PlanetAstroSchema, MoonAstroSchema]),
  orbit: z.object({
    semiMajorAxisAU: z.number(),
    eccentricity: z.number(),
    angleRad: z.number(),
    periodDays: z.number()
  }),
  colonizable: z.boolean(),
  materialized: z.boolean()
});

const BeltCompositionSchema = z.enum(BELT_COMPOSITIONS);
const BeltDensitySchema = z.enum(BELT_DENSITIES);

const BeltOverrideSchema = z.object({
  name: z.string().optional(),
  innerAU: z.number().positive().optional(),
  outerAU: z.number().positive().optional(),
  composition: BeltCompositionSchema.optional(),
  density: BeltDensitySchema.optional(),
  removed: z.boolean().optional(),
  lock: z.boolean().optional()
});

const CustomBeltSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  innerAU: z.number().positive(),
  outerAU: z.number().positive(),
  composition: BeltCompositionSchema.optional(),
  density: BeltDensitySchema.optional(),
  lock: z.boolean().optional()
});

const StarAnchorSchema = z.object({
  type: z.literal("star"),
  orbitAU: z.number().positive()
});

export const StructureAnchorSchema = z.discriminatedUnion("type", [
  StarAnchorSchema,
  z.object({
    type: z.literal("body"),
    parentId: z.string().min(1),
    zone: z.enum(STRUCTURE_ANCHOR_ZONES)
  }),
  z.object({
    type: z.literal("belt"),
    beltId: z.string().min(1)
  })
]);

export const DevelopmentAnchorSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("region"),
    bodyId: z.string().min(1),
    regionId: z.string().min(1)
  }),
  z.object({
    type: z.literal("belt"),
    beltId: z.string().min(1)
  }),
  z.object({
    type: z.literal("structure"),
    structureId: z.string().min(1)
  }),
  z.object({
    type: z.literal("body"),
    bodyId: z.string().min(1),
    zone: z.enum(STRUCTURE_ANCHOR_ZONES)
  }),
  z.object({
    type: z.literal("star"),
    orbitAU: z.number().positive()
  })
]);

export const SystemDevelopmentSchema = z.object({
  id: z.string().min(1),
  defId: z.string().min(1),
  name: z.string().optional(),
  anchor: DevelopmentAnchorSchema,
  status: z.enum(DEVELOPMENT_STATUSES),
  tier: z.enum(DEVELOPMENT_TIERS).optional(),
  ownerPolityId: z.string().optional(),
  population: z.number().nonnegative().optional(),
  notes: z.string().optional(),
  lock: z.boolean().optional(),
  removed: z.boolean().optional(),
  source: z.enum(["manual", "kingdom", "generated", "legacy"]).optional(),
  kingdomLink: z
    .object({
      burgId: z.number().int().nonnegative(),
      structureInstanceId: z.string().min(1)
    })
    .optional()
});

const BaseStructureFields = {
  id: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(STRUCTURE_STATUSES),
  notes: z.string().optional(),
  lock: z.boolean().optional(),
  removed: z.boolean().optional()
};

const SystemStructureSchema = z.discriminatedUnion("kind", [
  z.object({
    ...BaseStructureFields,
    kind: z.literal("station"),
    anchor: StructureAnchorSchema,
    role: z.enum(STATION_ROLES),
    tier: z.enum(STATION_TIERS),
    gravity: z.enum(STATION_GRAVITIES)
  }),
  z.object({
    ...BaseStructureFields,
    kind: z.literal("orbital"),
    anchor: StarAnchorSchema,
    diameterKm: z.number().positive(),
    widthKm: z.number().positive(),
    gravityG: z.number().positive(),
    atmosphere: z.string().min(1),
    hydrographics: z.number().min(0).max(100),
    HI: z.number().int().min(1).max(6),
    mapTopology: z.literal("strip2d").optional()
  }),
  z.object({
    ...BaseStructureFields,
    kind: z.literal("ringworld"),
    anchor: StarAnchorSchema,
    widthKm: z.number().positive(),
    rimWallKm: z.number().positive(),
    shadowSquares: z.boolean(),
    atmosphere: z.string().min(1),
    hydrographics: z.number().min(0).max(100),
    HI: z.number().int().min(1).max(6),
    mapTopology: z.literal("strip2d").optional()
  }),
  z.object({
    ...BaseStructureFields,
    kind: z.literal("dyson"),
    anchor: StarAnchorSchema,
    variant: z.enum(DYSON_VARIANTS),
    completionPct: z.number().min(0).max(100)
  })
]);

const DemandCoverageSchema = z.object({
  food: z.number().optional(),
  utilities: z.number().optional(),
  construction: z.number().optional(),
  military: z.number().optional(),
  luxury: z.number().optional()
});

const OriginGoodRecordSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  unit: z.string(),
  kind: z.enum(["raw", "manufactured"]),
  tags: z.array(z.string()),
  value: z.number(),
  icon: z.string(),
  color: z.string(),
  flow: z.enum(["LOCAL", "BUY", "MFG", "SELL"]),
  produced: z.number().nonnegative(),
  bought: z.number().nonnegative(),
  sold: z.number().nonnegative(),
  price: z.number().nonnegative().optional(),
  stock: z.number().nonnegative().optional(),
  demand: DemandCoverageSchema.optional(),
  deposits: z.number().int().nonnegative().optional(),
  depositBiomes: z.record(z.string(), z.number().nonnegative()).optional()
});

const OriginBurgEconomySchema = z.object({
  burgId: z.number().int().nonnegative(),
  burgName: z.string(),
  goods: z.array(OriginGoodRecordSchema)
});

const FactionCategorySchema = z.enum(["commercial", "adventuring", "underworld", "religious", "political", "martial"]);
const FactionAllegianceSchema = z.enum(["state_arm", "chartered", "autonomous", "clandestine", "hostile"]);
const FactionRelationSchema = z.enum(["Ally", "Friendly", "Neutral", "Suspicion", "Rival", "Enemy"]);
const AlignmentSchema = z.enum(["good", "lawful", "neutral", "chaotic", "evil"]);

const SystemFactionRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: FactionCategorySchema,
  type: z.string().min(1),
  allegiance: FactionAllegianceSchema,
  alignment: AlignmentSchema,
  color: z.string().min(1),
  icon: z.string(),
  cultureId: z.string().optional(),
  patronPolityId: z.string().optional(),
  hqNodeId: z.string().min(1),
  hqInfluence: z.number(),
  hqSecrecy: z.number(),
  hqAssets: z.array(z.string()),
  outposts: z.array(
    z.object({
      nodeId: z.string().min(1),
      tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      influence: z.number(),
      secrecy: z.number(),
      assets: z.array(z.string()),
      pillaged: z.boolean().optional()
    })
  ),
  treasury: z.number(),
  influence: z.number(),
  forceStrength: z.number(),
  leaderId: z.string().optional(),
  memberIds: z.array(z.string()),
  relations: z.record(z.string(), FactionRelationSchema),
  note: z.string().optional(),
  lock: z.boolean().optional(),
  removed: z.boolean().optional()
});

const DowntimeCapitalTypeSchema = z.enum(["gp", "goods", "influence", "labor", "magic"]);
const DowntimeCapitalPoolSchema = z.object({
  gp: z.number(),
  goods: z.number(),
  influence: z.number(),
  labor: z.number(),
  magic: z.number()
});
const SystemOrgAnchorSchema = z.union([
  z.object({ kind: z.literal("region"), bodyId: z.string().min(1), regionId: z.string().min(1) }),
  z.object({ kind: z.literal("node"), nodeId: z.string().min(1) })
]);
const ManagerAssignmentSchema = z.object({
  id: z.string().min(1),
  managerId: z.string().min(1),
  customName: z.string().optional(),
  wageGp: z.number().optional(),
  active: z.boolean(),
  characterId: z.union([z.string(), z.number()]).optional()
});
const SystemOrganizationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  templateId: z.string().optional(),
  scale: z.union([z.literal(1), z.literal(10), z.literal(100), z.literal(1000), z.literal(10000)]).optional(),
  anchor: SystemOrgAnchorSchema,
  parentOrgId: z.string().optional(),
  sectorFactionId: z.number().int().positive().optional(),
  sectorShare: z.number().min(0).max(100).optional(),
  teams: z.array(
    z.object({
      id: z.string().min(1),
      teamId: z.string().min(1),
      customName: z.string().optional(),
      targetCapital: DowntimeCapitalTypeSchema,
      count: z.number().positive().optional(),
      private: z.boolean().optional()
    })
  ),
  buildingIds: z.array(z.string()),
  private: z.boolean().optional(),
  syncToEconomy: z.boolean().optional(),
  treasury: DowntimeCapitalPoolSchema.optional(),
  managers: z.array(ManagerAssignmentSchema).optional(),
  note: z.string().optional(),
  color: z.string().optional(),
  icon: z.string().optional(),
  allegiance: FactionAllegianceSchema.optional(),
  patronPolityId: z.string().optional(),
  relations: z.record(z.string(), FactionRelationSchema).optional(),
  remitPercent: z.number().optional(),
  alignment: AlignmentSchema.optional(),
  tags: z.array(z.string()).optional(),
  lock: z.boolean().optional(),
  removed: z.boolean().optional()
});
const SystemBuildingSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  templateId: z.string().optional(),
  anchor: SystemOrgAnchorSchema,
  rooms: z.array(
    z.object({
      id: z.string().min(1),
      roomId: z.string().min(1),
      customName: z.string().optional(),
      targetCapital: DowntimeCapitalTypeSchema,
      private: z.boolean().optional(),
      furnished: z.boolean().optional(),
      fortified: z.boolean().optional(),
      broken: z.boolean().optional()
    })
  ),
  private: z.boolean().optional(),
  broken: z.boolean().optional(),
  managers: z.array(ManagerAssignmentSchema).optional(),
  vehicle: z
    .object({
      kind: z.enum(["ship", "caravan"]),
      status: z.enum(["docked", "traveling", "away"]),
      currentBurgId: z.number().optional(),
      currentNodeId: z.string().optional(),
      currentRegionId: z.string().optional()
    })
    .optional(),
  note: z.string().optional()
});
const SystemDowntimeStateSchema = z.object({
  organizations: z.array(SystemOrganizationSchema),
  buildings: z.array(SystemBuildingSchema),
  capital: DowntimeCapitalPoolSchema.optional()
});

const DieSchema = z.enum(DICE);
const HeroActionsSchema = z.object({
  strike: DieSchema,
  guard: DieSchema,
  maneuver: DieSchema,
  scout: DieSchema,
  infiltrate: DieSchema,
  survive: DieSchema,
  investigate: DieSchema,
  craft: DieSchema,
  treat: DieSchema,
  persuade: DieSchema,
  deceive: DieSchema,
  command: DieSchema
});

const HeroSheetSchema = z.object({
  archetype: z
    .enum(["warden", "ranger", "scholar", "priest", "shadow", "factor", "envoy", "alchemist", "warlock", "freeblade"])
    .optional(),
  attributes: z.object({
    might: z.number(),
    agility: z.number(),
    wits: z.number(),
    presence: z.number()
  }),
  actions: HeroActionsSchema,
  abilities: z.array(z.string()).optional(),
  inventory: z.array(z.string()).optional(),
  xp: z.number(),
  progression: z
    .object({
      appliedLevel: z.number().optional(),
      pendingChoices: z.number().optional(),
      picks: z.array(z.string()).optional(),
      choiceSinceTick: z.number().optional()
    })
    .optional(),
  condition: z
    .object({
      resolve: z.number(),
      stamina: z.number(),
      maxResolve: z.number(),
      maxStamina: z.number(),
      injuries: z.array(z.object({ kind: z.enum(["wounded", "shaken", "lost"]), untilTick: z.number().optional() })),
      downUntilTick: z.number().optional(),
      push: z.boolean().optional()
    })
    .optional(),
  doctrine: z.enum(["hunt_lairs", "hunt_troubles", "excavate", "support", "patrol", "manual"]).optional(),
  temperament: z
    .object({ boldness: z.number(), caution: z.number(), teamplay: z.number(), greed: z.number() })
    .optional(),
  cooldownUntil: z.number().optional()
});

const SystemCharacterRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  cultureId: z.string().optional(),
  birth: z.number(),
  death: z.number().optional(),
  gender: z.string().optional(),
  alignment: AlignmentSchema.optional(),
  virtues: z.array(z.string()).optional(),
  vices: z.array(z.string()).optional(),
  locationNodeId: z.string().optional(),
  roles: z.array(
    z.object({
      type: z.enum(["ruler", "general", "prophet", "rebel", "adventurer", "specialist", "agent"]),
      targetKind: z.enum(["polity", "body", "belt", "structure", "faction", "culture"]),
      targetId: z.string().min(1),
      from: z.number(),
      to: z.number().optional(),
      specialty: z.string().optional()
    })
  ),
  factionIds: z.array(z.string()),
  relations: z.record(z.string(), FactionRelationSchema).optional(),
  powerTier: z.number().int().min(0).max(6).optional(),
  hero: HeroSheetSchema.optional(),
  tags: z.array(z.string()).optional(),
  note: z.string().optional(),
  manual: z.boolean().optional(),
  lock: z.boolean().optional(),
  removed: z.boolean().optional()
});

/** The generated system a saved world belongs to; bodies rebuild from `systemSeed`. */
export const AstralSystemRecordSchema = z.object({
  systemSeed: z.string().trim().min(1),
  systemPoints: z.number().nonnegative().optional(),
  sectorProfile: StatProfileSchema.optional(),
  sectorPolicy: PolityPolicySchema.optional(),
  starClass: z.string().optional(),
  name: z.string().optional(),
  forceHabitable: z.boolean().optional(),
  planetCount: z.number().int().min(0).max(12).optional(),
  orbitScale: z.number().min(0.25).max(4).optional(),
  orbitOverrides: z.record(z.string(), z.number().positive()).optional(),
  bodyArchetypes: z
    .record(z.string(), z.enum(["terran", "lunar", "martian", "icy_moon", "titan", "volcanic"]))
    .optional(),
  bodyOverrides: z.record(z.string(), BodyParamOverrideSchema).optional(),
  customBodies: z.array(CelestialBodySchema).optional(),
  beltOverrides: z.record(z.string(), BeltOverrideSchema).optional(),
  customBelts: z.array(CustomBeltSchema).optional(),
  structures: z.array(SystemStructureSchema).optional(),
  developments: z.array(SystemDevelopmentSchema).optional(),
  cultureRegime: z.enum(["auto", "nearFuture", "swordAndPlanet", "sectorColony", "shattered"]).optional(),
  cultureSet: z.string().optional(),
  coreWorlds: z.enum(["one", "several", "auto"]).optional(),
  habitabilityBoost: z.boolean().optional(),
  localCultures: z.boolean().optional(),
  societySeed: z.string().min(1).optional(),
  societyOverride: SystemSocietyOverrideSchema.optional(),
  /** the burg economy copied down when the system was adopted */
  originEconomy: OriginBurgEconomySchema.optional(),
  routesOverride: z.array(SystemRouteSchema).optional(),
  organizationsOverride: SystemDowntimeStateSchema.optional(),
  factionsOverride: z.array(SystemFactionRecordSchema).optional(),
  charactersOverride: z.array(SystemCharacterRecordSchema).optional(),
  /** hand-placed portal chords on the system chart, keyed by stable body ids */
  portals: z
    .array(
      z.object({
        id: z.string().min(1),
        fromBodyId: z.string().min(1),
        toBodyId: z.string().min(1),
        name: z.string().optional(),
        lock: z.boolean().optional()
      })
    )
    .optional(),
  activeBodyId: z.string(),
  /** the pinned planet, when the active body is not it */
  homeworld: z.object({ bodyId: z.string(), surface: SurfaceSchema }).optional(),
  /** the recipe of every world the session has opened; none of the world's data */
  worlds: z.array(WorldRecipeSchema).optional(),
  /** the worlds the user pinned to the sector file */
  pinned: z.array(z.string()).optional()
});
export type AstralSystemRecord = z.infer<typeof AstralSystemRecordSchema>;

export const AstralPersistenceEnvelopeSchema = z
  .object({
    schemaVersion: z.literal(ASTRAL_PERSISTENCE_VERSION),
    orogenSpec: OrogenSpecSchema.optional(),
    skin: SkinSpecSchema.optional(),
    painter: PainterPartialSchema,
    mode: z.enum(["globe3d", "map2d"]).optional(),
    cloudsEnabled: z.boolean().optional(),
    overlayOpacity: z.number().min(0).max(1).optional(),
    civCultures: z.number().int().min(0).optional(),
    civStates: z.number().int().min(0).optional(),
    civReligions: z.number().int().min(0).optional(),
    civCultureSet: z.string().optional(),
    civSetting: z.string().optional(),
    civPremise: premiseRulesSchema.optional(),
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
    livingWorld: z.boolean().optional(),
    system: AstralSystemRecordSchema.optional()
  })
  .refine(envelope => Boolean(envelope.orogenSpec || envelope.skin), {
    message: "an Astral envelope carries either an orogenSpec or a skin"
  });

export type AstralPersistenceEnvelope = z.infer<typeof AstralPersistenceEnvelopeSchema>;

export interface ActiveAstralStateProvider {
  getEnvelope: () => AstralPersistenceEnvelope | null;
  applyLoadedEnvelope: (envelope: AstralPersistenceEnvelope | null) => Promise<void> | void;
}

export type EnvelopeExtras = Partial<{
  painter: Partial<OrogenPainterOptions>;
  mode: WorldViewportMode;
  cloudsEnabled: boolean;
  overlayOpacity: number;
  civCultures: number;
  civStates: number;
  civReligions: number;
  civCultureSet: string;
  civSetting: string;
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
  system: AstralSystemRecord;
}>;

let activeProvider: ActiveAstralStateProvider | null = null;
let envelopeOverride: AstralPersistenceEnvelope | null = null;

/**
 * Run a serialization with `envelope` as the record, for exporting a parked world that is not the
 * one the shell state describes.
 */
export function withEnvelopeOverride<T>(envelope: AstralPersistenceEnvelope, run: () => T): T {
  const previous = envelopeOverride;
  envelopeOverride = envelope;
  try {
    return run();
  } finally {
    envelopeOverride = previous;
  }
}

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

export function buildEnvelopeFromSpec(spec: OrogenSpec, extras?: EnvelopeExtras): AstralPersistenceEnvelope {
  return AstralPersistenceEnvelopeSchema.parse({
    schemaVersion: ASTRAL_PERSISTENCE_VERSION,
    orogenSpec: spec,
    ...extras
  });
}

export function buildEnvelopeFromSkin(spec: SkinSpec, extras?: EnvelopeExtras): AstralPersistenceEnvelope {
  return AstralPersistenceEnvelopeSchema.parse({
    schemaVersion: ASTRAL_PERSISTENCE_VERSION,
    skin: spec,
    ...extras
  });
}

export function serializeCurrentAstralRecord(): string | null {
  const provided = envelopeOverride ?? activeProvider?.getEnvelope() ?? null;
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
  if (astral?.orogenSpec) {
    await orogenService.generate(astral.orogenSpec);
  } else if (astral?.skin) {
    await orogenService.generateSkin(astral.skin);
  }
}

/** Keep temporary 2D Orogen backdrop PNG data URLs out of the saved SVG snapshot. */
export function sanitizeMapCloneForSave(cloneEl: SVGSVGElement): void {
  cloneEl.querySelector("#orogenBackdrop")?.remove();
}
