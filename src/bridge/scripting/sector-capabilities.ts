import { z } from "zod";
import { PREMISE_PRESETS, type PremiseRules } from "@/data/premises";
import { Networks } from "@/model/astral/networks";
import {
  advanceVesselTransit,
  type SectorVessel,
  VESSEL_CLASSES,
  VESSEL_GOVERNANCES
} from "@/model/astral/sector-vessels";
import { premiseRulesSchema } from "@/model/options/premise-schema";
import type { CapabilityRegistry } from "@/model/scripting/registry";
import { Markers } from "@/model/story/markers-generator";
import type { StructureAnchor } from "@/model/system/system-structures";
import type { CapabilityContext, QueryDef, ScriptEntityKind, ScriptScale } from "@/types/scripting";
import type { AddSectorVesselInput, ScriptBridgeHost } from "./hosts";
import { type IndexedRecord, live, readPath } from "./records";

const SECTOR_SCOPES: readonly ScriptScale[] = ["sector"];

/** A preset id, a JSON ruleset, or a ruleset object passed programmatically */
const PremiseInputSchema = z.union([premiseRulesSchema, z.string().min(1)]);

/** Resolve a script's premise input; an unknown id is a helpful error, not a silent no-op */
function resolvePremise(input: PremiseRules | string): PremiseRules {
  if (typeof input !== "string") return input;
  const preset = PREMISE_PRESETS.find(entry => entry.id === input);
  if (preset) return structuredClone(preset.rules);
  try {
    return premiseRulesSchema.parse(JSON.parse(input));
  } catch {
    throw new Error(`Unknown premise '${input}': pass a preset id or a JSON ruleset`);
  }
}

const AnchorSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("star"), orbitAU: z.number().positive() }),
  z.object({ type: z.literal("body"), parentId: z.string().min(1), zone: z.enum(["low", "high", "lagrange"]) }),
  z.object({ type: z.literal("belt"), beltId: z.string().min(1) })
]);

const LocationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("system"), burgId: z.number().int().positive(), anchor: AnchorSchema }),
  z.object({ kind: z.literal("sector"), x: z.number(), y: z.number() }),
  z.object({
    kind: z.literal("transit"),
    fromBurgId: z.number().int().positive(),
    toBurgId: z.number().int().positive(),
    progress: z.number().min(0).max(1)
  })
]);

type AnchorInput = z.infer<typeof AnchorSchema>;

function hostOf(ctx: CapabilityContext): ScriptBridgeHost | undefined {
  return ctx.host as ScriptBridgeHost | undefined;
}

function vesselsOf(ctx: CapabilityContext): readonly SectorVessel[] {
  return hostOf(ctx)?.sector?.listVessels() ?? [];
}

function vesselOf(ctx: CapabilityContext, id: string): SectorVessel | undefined {
  return vesselsOf(ctx).find(vessel => vessel.id === id);
}

function patchVessel(ctx: CapabilityContext, id: string, patch: Partial<SectorVessel>): void {
  const sector = hostOf(ctx)?.sector;
  if (!sector?.updateVessel) throw new Error("Sector vessel editing is not attached");
  sector.updateVessel(id, patch);
}

function sectorQuery<T extends IndexedRecord>(
  id: string,
  kind: ScriptEntityKind,
  description: string,
  list: () => readonly (T | undefined)[]
): QueryDef<T> {
  return {
    id,
    scopes: SECTOR_SCOPES,
    entityKind: kind,
    description,
    list: () => live(list()),
    readField: (item, segments) => readPath(item, segments)
  };
}

function allFleets(): IndexedRecord[] {
  const fleets: IndexedRecord[] = [];
  for (const state of live(pack.states)) {
    for (const regiment of state.military ?? []) fleets.push({ ...regiment });
  }
  return fleets;
}

export function registerSectorCapabilities(registry: CapabilityRegistry): void {
  registry.registerQuery(sectorQuery("systems", "system", "Star systems on the sector chart", () => pack.burgs));
  registry.registerQuery(sectorQuery("empires", "state", "Sector empires", () => pack.states));
  registry.registerQuery(sectorQuery("sectors", "province", "Galactic sectors", () => pack.provinces));
  registry.registerQuery(sectorQuery("hyperlanes", "route", "Sector hyperlanes", () => pack.routes));
  registry.registerQuery(sectorQuery("anomalies", "marker", "Sector anomalies", () => pack.markers));
  registry.registerQuery(sectorQuery("fleets", "regiment", "Sector fleets", allFleets));
  registry.registerQuery({
    id: "networks",
    scopes: SECTOR_SCOPES,
    entityKind: "systemRoute",
    description: "FTL networks",
    list: () => Networks.getAll(),
    readField: (item, segments) => readPath(item, segments)
  });
  registry.registerQuery({
    id: "vessels",
    scopes: SECTOR_SCOPES,
    entityKind: "vessel",
    description: "Mobile megaships",
    list: ctx => vesselsOf(ctx),
    readField: (item, segments) => readPath(item, segments)
  });

  registry.registerVerb<AddSectorVesselInput>({
    id: "sector.vessel.create",
    scopes: SECTOR_SCOPES,
    description: "Create a mobile megaship",
    mutates: true,
    argsSchema: z.object({
      id: z.string().min(1).optional(),
      name: z.string().min(1).optional(),
      vesselClass: z.enum(VESSEL_CLASSES),
      governance: z.enum(VESSEL_GOVERNANCES).optional(),
      location: LocationSchema.optional(),
      stateId: z.number().int().nonnegative().optional(),
      cultureId: z.number().int().nonnegative().optional(),
      notes: z.string().optional(),
      lock: z.boolean().optional()
    }),
    validate: (_args, ctx) =>
      hostOf(ctx)?.sector?.addVessel ? { ok: true } : { ok: false, reason: "Sector vessel editing is not attached" },
    apply(args: AddSectorVesselInput, ctx: CapabilityContext) {
      const sector = hostOf(ctx)?.sector;
      if (!sector?.addVessel) throw new Error("Sector vessel editing is not attached");
      return sector.addVessel(args);
    }
  });

  registry.registerVerb<{ vessel: string; patch: Partial<SectorVessel> }>({
    id: "sector.vessel.update",
    scopes: SECTOR_SCOPES,
    description: "Update a mobile megaship",
    mutates: true,
    argsSchema: z.object({
      vessel: z.string().min(1),
      patch: z.object({
        name: z.string().min(1).optional(),
        governance: z.enum(VESSEL_GOVERNANCES).optional(),
        commandName: z.string().optional(),
        stateId: z.number().int().nonnegative().optional(),
        cultureId: z.number().int().nonnegative().optional(),
        notes: z.string().optional(),
        lock: z.boolean().optional(),
        location: LocationSchema.optional()
      })
    }),
    validate: (args, ctx) =>
      vesselOf(ctx, args.vessel) ? { ok: true } : { ok: false, reason: `Unknown vessel '${args.vessel}'` },
    apply(args: { vessel: string; patch: Partial<SectorVessel> }, ctx: CapabilityContext) {
      patchVessel(ctx, args.vessel, args.patch);
    }
  });

  registry.registerVerb<{ vessel: string }>({
    id: "sector.vessel.remove",
    scopes: SECTOR_SCOPES,
    description: "Remove a mobile megaship",
    mutates: true,
    argsSchema: z.object({ vessel: z.string().min(1) }),
    validate: (args, ctx) =>
      vesselOf(ctx, args.vessel) ? { ok: true } : { ok: false, reason: `Unknown vessel '${args.vessel}'` },
    apply(args: { vessel: string }, ctx: CapabilityContext) {
      const sector = hostOf(ctx)?.sector;
      if (!sector?.removeVessel) throw new Error("Sector vessel editing is not attached");
      sector.removeVessel(args.vessel);
    }
  });

  registry.registerVerb<{ vessel: string; burgId: number; anchor?: AnchorInput }>({
    id: "sector.vessel.dock",
    scopes: SECTOR_SCOPES,
    description: "Dock a megaship in a star system",
    mutates: true,
    argsSchema: z.object({
      vessel: z.string().min(1),
      burgId: z.number().int().positive(),
      anchor: AnchorSchema.optional()
    }),
    validate: (args, ctx) =>
      vesselOf(ctx, args.vessel) ? { ok: true } : { ok: false, reason: `Unknown vessel '${args.vessel}'` },
    apply(args: { vessel: string; burgId: number; anchor?: AnchorInput }, ctx: CapabilityContext) {
      const anchor = (args.anchor ?? { type: "star", orbitAU: 1 }) as StructureAnchor;
      patchVessel(ctx, args.vessel, {
        location: { kind: "system", burgId: args.burgId, anchor }
      });
    }
  });

  registry.registerVerb<{ vessel: string; x: number; y: number }>({
    id: "sector.vessel.undock",
    scopes: SECTOR_SCOPES,
    description: "Place a megaship on the sector chart",
    mutates: true,
    argsSchema: z.object({ vessel: z.string().min(1), x: z.number(), y: z.number() }),
    validate: (args, ctx) =>
      vesselOf(ctx, args.vessel) ? { ok: true } : { ok: false, reason: `Unknown vessel '${args.vessel}'` },
    apply(args: { vessel: string; x: number; y: number }, ctx: CapabilityContext) {
      patchVessel(ctx, args.vessel, { location: { kind: "sector", x: args.x, y: args.y } });
    }
  });

  registry.registerVerb<{ vessel: string; toBurgId: number; fromBurgId?: number }>({
    id: "sector.vessel.plotCourse",
    scopes: SECTOR_SCOPES,
    description: "Send a megaship on a course",
    mutates: true,
    argsSchema: z.object({
      vessel: z.string().min(1),
      toBurgId: z.number().int().positive(),
      fromBurgId: z.number().int().positive().optional()
    }),
    validate: (args, ctx) => {
      const vessel = vesselOf(ctx, args.vessel);
      if (!vessel) return { ok: false, reason: `Unknown vessel '${args.vessel}'` };
      if (args.fromBurgId === undefined && vessel.location.kind === "sector") {
        return { ok: false, reason: "A sector-positioned vessel needs fromBurgId" };
      }
      return { ok: true };
    },
    apply(args: { vessel: string; toBurgId: number; fromBurgId?: number }, ctx: CapabilityContext) {
      const vessel = vesselOf(ctx, args.vessel);
      if (!vessel) return;
      const from =
        args.fromBurgId ??
        (vessel.location.kind === "system"
          ? vessel.location.burgId
          : (vessel.location as { toBurgId: number }).toBurgId);
      patchVessel(ctx, args.vessel, {
        location: { kind: "transit", fromBurgId: from, toBurgId: args.toBurgId, progress: 0 }
      });
    }
  });

  registry.registerVerb<{ vessel: string; progress: number }>({
    id: "sector.vessel.advance",
    scopes: SECTOR_SCOPES,
    description: "Advance an in-transit megaship",
    mutates: true,
    argsSchema: z.object({ vessel: z.string().min(1), progress: z.number().min(0).max(1) }),
    validate: (args, ctx) => {
      const vessel = vesselOf(ctx, args.vessel);
      if (!vessel) return { ok: false, reason: `Unknown vessel '${args.vessel}'` };
      if (vessel.location.kind !== "transit") return { ok: false, reason: "The vessel is not in transit" };
      return { ok: true };
    },
    apply(args: { vessel: string; progress: number }, ctx: CapabilityContext) {
      const vessel = vesselOf(ctx, args.vessel);
      if (!vessel) return;
      patchVessel(ctx, args.vessel, advanceVesselTransit(vessel, args.progress));
    }
  });

  registry.registerVerb<{ days: number; lyPerMapUnit?: number }>({
    id: "sector.vessel.advanceAll",
    scopes: SECTOR_SCOPES,
    description: "Advance every in-transit megaship",
    mutates: true,
    argsSchema: z.object({ days: z.number().positive(), lyPerMapUnit: z.number().positive().optional() }),
    validate: (_args, ctx) =>
      hostOf(ctx)?.sector?.advanceVessels
        ? { ok: true }
        : { ok: false, reason: "Sector vessel transit editing is not attached" },
    apply(args: { days: number; lyPerMapUnit?: number }, ctx: CapabilityContext) {
      const sector = hostOf(ctx)?.sector;
      if (!sector?.advanceVessels) throw new Error("Sector vessel transit editing is not attached");
      sector.advanceVessels(args.days, args.lyPerMapUnit);
    }
  });

  registry.registerVerb<Record<string, never>>({
    id: "sector.anomaly.revealAll",
    scopes: SECTOR_SCOPES,
    description: "Reveal every hidden anomaly",
    mutates: true,
    argsSchema: z.object({}),
    apply() {
      for (const marker of pack.markers ?? []) {
        if (marker?.i && marker.hidden) Markers.setHidden(marker.i, false);
      }
    }
  });

  registry.registerVerb<{ rules: PremiseRules | string }>({
    id: "sector.setPremise",
    scopes: SECTOR_SCOPES,
    description: "Apply a premise ruleset or preset to the sector",
    mutates: true,
    argsSchema: z.object({ rules: PremiseInputSchema }),
    validate: (_args, ctx) =>
      hostOf(ctx)?.sector?.setPremise ? { ok: true } : { ok: false, reason: "Sector generation is not attached" },
    apply(args, ctx) {
      const sector = hostOf(ctx)?.sector;
      if (!sector?.setPremise) throw new Error("Sector generation is not attached");
      sector.setPremise(resolvePremise(args.rules));
    }
  });

  registry.registerVerb<Record<string, never>>({
    id: "sector.generate",
    scopes: SECTOR_SCOPES,
    description: "Generate the sector from the current options and premise",
    mutates: true,
    argsSchema: z.object({}),
    validate: (_args, ctx) =>
      hostOf(ctx)?.sector?.generateSector ? { ok: true } : { ok: false, reason: "Sector generation is not attached" },
    apply(_args, ctx) {
      const sector = hostOf(ctx)?.sector;
      if (!sector?.generateSector) throw new Error("Sector generation is not attached");
      return sector.generateSector();
    }
  });
}
