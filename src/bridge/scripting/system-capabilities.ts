import { z } from "zod";
import type { CapabilityRegistry } from "@/model/scripting/registry";
import { SolarSystem } from "@/model/system/solar-system";
import type { SystemCultureRecord, SystemPolityRecord } from "@/model/system/system-society";
import { STRUCTURE_STATUSES, type SystemStructure } from "@/model/system/system-structures";
import type { CapabilityContext, QueryDef, ScriptScale } from "@/types/scripting";
import type { ScriptBridgeHost, SystemScriptModel } from "./hosts";
import { readPath } from "./records";

const SYSTEM_SCOPES: readonly ScriptScale[] = ["system"];

interface ScopedPolity extends SystemPolityRecord {
  scopeId: string;
}

function hostOf(ctx: CapabilityContext): ScriptBridgeHost | undefined {
  return ctx.host as ScriptBridgeHost | undefined;
}

function modelOf(ctx: CapabilityContext): SystemScriptModel | null {
  return hostOf(ctx)?.system?.getModel() ?? null;
}

function bodiesOf(ctx: CapabilityContext): SystemScriptModel["bodies"] {
  return modelOf(ctx)?.bodies ?? SolarSystem.bodies;
}

function beltsOf(ctx: CapabilityContext): SystemScriptModel["belts"] {
  return modelOf(ctx)?.belts ?? SolarSystem.belts;
}

function politiesOf(model: SystemScriptModel | null): ScopedPolity[] {
  const out: ScopedPolity[] = [];
  for (const [scopeId, body] of Object.entries(model?.society?.bodies ?? {})) {
    for (const polity of body.polities) out.push({ ...polity, scopeId });
  }
  for (const [scopeId, belt] of Object.entries(model?.society?.belts ?? {})) {
    for (const polity of belt.polities) out.push({ ...polity, scopeId });
  }
  for (const [scopeId, structure] of Object.entries(model?.society?.structures ?? {})) {
    for (const polity of structure.polities) out.push({ ...polity, scopeId });
  }
  return out;
}

function structureOf(ctx: CapabilityContext, id: string): SystemStructure | undefined {
  return modelOf(ctx)?.structures.find(structure => structure.id === id);
}

function updateStructure(ctx: CapabilityContext, id: string, patch: Partial<SystemStructure>): void {
  const system = hostOf(ctx)?.system;
  if (!system?.updateStructure) throw new Error("System structure editing is not attached");
  system.updateStructure(id, patch);
}

function systemQuery<T>(
  id: string,
  description: string,
  entityKind: QueryDef["entityKind"],
  list: (ctx: CapabilityContext) => readonly T[]
): QueryDef<T> {
  return {
    id,
    scopes: SYSTEM_SCOPES,
    entityKind,
    description,
    list,
    readField: (item, segments) => readPath(item, segments)
  };
}

export function registerSystemCapabilities(registry: CapabilityRegistry): void {
  registry.registerQuery(systemQuery("bodies", "Planets and moons", "body", ctx => bodiesOf(ctx)));
  registry.registerQuery(
    systemQuery("planets", "Planets", "planet", ctx => bodiesOf(ctx).filter(body => body.kind === "planet"))
  );
  registry.registerQuery(
    systemQuery("moons", "Moons", "moon", ctx => bodiesOf(ctx).filter(body => body.kind === "moon"))
  );
  registry.registerQuery(systemQuery("belts", "Asteroid belts", "belt", ctx => beltsOf(ctx)));
  registry.registerQuery(
    systemQuery("structures", "System structures", "structure", ctx => modelOf(ctx)?.structures ?? [])
  );
  registry.registerQuery(
    systemQuery<ScopedPolity>("systemPolities", "System polities", "systemPolity", ctx => politiesOf(modelOf(ctx)))
  );
  registry.registerQuery(
    systemQuery<SystemCultureRecord>(
      "systemCultures",
      "System cultures",
      "systemCulture",
      ctx => modelOf(ctx)?.society?.cultures ?? []
    )
  );
  registry.registerQuery(
    systemQuery("systemRoutes", "System routes", "systemRoute", ctx => modelOf(ctx)?.routes ?? [])
  );
  registry.registerQuery(systemQuery("portals", "System portals", "portal", ctx => modelOf(ctx)?.portals ?? []));

  registry.registerVerb<{ structure: string; name: string }>({
    id: "system.structure.rename",
    scopes: SYSTEM_SCOPES,
    description: "Rename a system structure",
    mutates: true,
    argsSchema: z.object({ structure: z.string().min(1), name: z.string().min(1) }),
    validate: (args, ctx) =>
      structureOf(ctx, args.structure) ? { ok: true } : { ok: false, reason: `Unknown structure '${args.structure}'` },
    apply(args: { structure: string; name: string }, ctx: CapabilityContext) {
      updateStructure(ctx, args.structure, { name: args.name });
    }
  });

  registry.registerVerb<{ structure: string; status: (typeof STRUCTURE_STATUSES)[number] }>({
    id: "system.structure.setStatus",
    scopes: SYSTEM_SCOPES,
    description: "Set a system structure's status",
    mutates: true,
    argsSchema: z.object({ structure: z.string().min(1), status: z.enum(STRUCTURE_STATUSES) }),
    validate: (args, ctx) =>
      structureOf(ctx, args.structure) ? { ok: true } : { ok: false, reason: `Unknown structure '${args.structure}'` },
    apply(args: { structure: string; status: (typeof STRUCTURE_STATUSES)[number] }, ctx: CapabilityContext) {
      updateStructure(ctx, args.structure, { status: args.status });
    }
  });

  registry.registerVerb<{ structure: string; notes: string }>({
    id: "system.structure.setNotes",
    scopes: SYSTEM_SCOPES,
    description: "Write a system structure's note",
    mutates: true,
    argsSchema: z.object({ structure: z.string().min(1), notes: z.string() }),
    validate: (args, ctx) =>
      structureOf(ctx, args.structure) ? { ok: true } : { ok: false, reason: `Unknown structure '${args.structure}'` },
    apply(args: { structure: string; notes: string }, ctx: CapabilityContext) {
      updateStructure(ctx, args.structure, { notes: args.notes });
    }
  });

  registry.registerVerb<{ structure: string }>({
    id: "system.structure.remove",
    scopes: SYSTEM_SCOPES,
    description: "Remove a system structure",
    mutates: true,
    argsSchema: z.object({ structure: z.string().min(1) }),
    validate: (args, ctx) =>
      structureOf(ctx, args.structure) ? { ok: true } : { ok: false, reason: `Unknown structure '${args.structure}'` },
    apply(args: { structure: string }, ctx: CapabilityContext) {
      const system = hostOf(ctx)?.system;
      if (!system?.removeStructure) throw new Error("System structure editing is not attached");
      system.removeStructure(args.structure);
    }
  });

  registry.registerVerb<Record<string, never>>({
    id: "system.structure.activateAll",
    scopes: SYSTEM_SCOPES,
    description: "Commission every structure under construction",
    mutates: true,
    argsSchema: z.object({}),
    validate: (_args, ctx) =>
      hostOf(ctx)?.system?.updateStructure
        ? { ok: true }
        : { ok: false, reason: "System structure editing is not attached" },
    apply(_args, ctx: CapabilityContext) {
      const system = hostOf(ctx)?.system;
      if (!system?.updateStructure) throw new Error("System structure editing is not attached");
      for (const structure of modelOf(ctx)?.structures ?? []) {
        if (structure.status === "construction") system.updateStructure(structure.id, { status: "active" });
      }
    }
  });
}
