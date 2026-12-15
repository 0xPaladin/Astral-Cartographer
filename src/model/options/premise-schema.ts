import { z } from "zod";
import type { PremiseRules } from "@/data/premises";
import { ratio } from "@/utils/schema-utils";

/** The generic premise rules; see docs/plans/sector-premises.md */
export const premiseRulesSchema = z.strictObject({
  oneCulturePerEmpire: z.boolean().optional(),
  oneEmpirePerCulture: z.boolean().optional(),
  dominantPower: z.strictObject({ share: ratio }).optional(),
  atWar: z.strictObject({ share: ratio }).optional(),
  neutralZone: z
    .strictObject({
      between: z.enum(["largest-borders", "largest-pair", "every-border"]),
      width: z.number().int().min(1).max(5),
      systems: z.enum(["independent", "uninhabited"]),
      development: z.union([z.literal("border"), z.literal("feral"), z.number().min(0).max(100)]),
      name: z.string().min(1).optional()
    })
    .optional()
}) satisfies z.ZodType<PremiseRules>;
