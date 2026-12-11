import { z } from "zod";
import type { CapabilityRegistry } from "@/model/scripting/registry";
import { Pointmaps } from "@/model/story/pointmap";
import type { CapabilityContext, QueryDef, ScriptEntityRef, ScriptScale } from "@/types/scripting";
import { readPath } from "./records";

const SITE_SCOPES: readonly ScriptScale[] = ["pointmap"];

function markerIdOf(ctx: CapabilityContext, ref?: ScriptEntityRef): number | undefined {
  if (ref) {
    if (ref.kind !== "marker") throw new Error(`Expected marker, got ${ref.kind}`);
    return Number(ref.id);
  }
  return ctx.scope.markerId;
}

function pointmapOf(ctx: CapabilityContext, marker?: number) {
  const markerId = marker ?? markerIdOf(ctx);
  return markerId === undefined ? undefined : Pointmaps.get(markerId);
}

function nodeExists(ctx: CapabilityContext, marker: number | undefined, nodeId: number): boolean {
  return Boolean(pointmapOf(ctx, marker)?.nodes.some(node => node.i === nodeId));
}

function routeExists(ctx: CapabilityContext, marker: number | undefined, routeId: number): boolean {
  return Boolean(pointmapOf(ctx, marker)?.routes.some(route => route.i === routeId));
}

function siteQuery<T>(
  id: string,
  description: string,
  entityKind: QueryDef["entityKind"],
  list: (ctx: CapabilityContext, scopeRef?: ScriptEntityRef) => readonly T[]
): QueryDef<T> {
  return {
    id,
    scopes: SITE_SCOPES,
    entityKind,
    description,
    list,
    readField: (item, segments) => readPath(item, segments)
  };
}

export function registerSiteCapabilities(registry: CapabilityRegistry): void {
  registry.registerQuery(
    siteQuery("pointmapNodes", "Site nodes", "node", (ctx, ref) => {
      const markerId = markerIdOf(ctx, ref);
      return markerId === undefined ? [] : (Pointmaps.get(markerId)?.nodes ?? []);
    })
  );
  registry.registerQuery(
    siteQuery("pointmapRoutes", "Site routes", "route", (ctx, ref) => {
      const markerId = markerIdOf(ctx, ref);
      return markerId === undefined ? [] : (Pointmaps.get(markerId)?.routes ?? []);
    })
  );

  registry.registerVerb<{ marker?: number; node: number }>({
    id: "site.node.reveal",
    scopes: SITE_SCOPES,
    description: "Reveal a site node",
    mutates: true,
    argsSchema: z.object({ marker: z.number().int().positive().optional(), node: z.number().int().positive() }),
    validate: (args, ctx) =>
      nodeExists(ctx, args.marker, args.node)
        ? { ok: true }
        : { ok: false, reason: `Unknown site node '${args.node}'` },
    apply(args: { marker?: number; node: number }, ctx: CapabilityContext) {
      const markerId = args.marker ?? markerIdOf(ctx);
      if (markerId === undefined) return;
      Pointmaps.updateNode(markerId, args.node, { hidden: false });
    }
  });

  registry.registerVerb<{ marker?: number; node: number }>({
    id: "site.node.hide",
    scopes: SITE_SCOPES,
    description: "Hide a site node",
    mutates: true,
    argsSchema: z.object({ marker: z.number().int().positive().optional(), node: z.number().int().positive() }),
    validate: (args, ctx) =>
      nodeExists(ctx, args.marker, args.node)
        ? { ok: true }
        : { ok: false, reason: `Unknown site node '${args.node}'` },
    apply(args: { marker?: number; node: number }, ctx: CapabilityContext) {
      const markerId = args.marker ?? markerIdOf(ctx);
      if (markerId === undefined) return;
      Pointmaps.updateNode(markerId, args.node, { hidden: true });
    }
  });

  registry.registerVerb<{ marker?: number; node: number }>({
    id: "site.node.visit",
    scopes: SITE_SCOPES,
    description: "Mark a site node visited",
    mutates: true,
    argsSchema: z.object({ marker: z.number().int().positive().optional(), node: z.number().int().positive() }),
    validate: (args, ctx) =>
      nodeExists(ctx, args.marker, args.node)
        ? { ok: true }
        : { ok: false, reason: `Unknown site node '${args.node}'` },
    apply(args: { marker?: number; node: number }, ctx: CapabilityContext) {
      const markerId = args.marker ?? markerIdOf(ctx);
      if (markerId === undefined) return;
      Pointmaps.updateNode(markerId, args.node, { visited: true });
    }
  });

  registry.registerVerb<{ marker?: number; route: number; status: "open" | "hidden" | "locked" }>({
    id: "site.route.setStatus",
    scopes: SITE_SCOPES,
    description: "Set a site route's status",
    mutates: true,
    argsSchema: z.object({
      marker: z.number().int().positive().optional(),
      route: z.number().int().positive(),
      status: z.enum(["open", "hidden", "locked"])
    }),
    validate: (args, ctx) =>
      routeExists(ctx, args.marker, args.route)
        ? { ok: true }
        : { ok: false, reason: `Unknown site route '${args.route}'` },
    apply(args: { marker?: number; route: number; status: "open" | "hidden" | "locked" }, ctx: CapabilityContext) {
      const markerId = args.marker ?? markerIdOf(ctx);
      if (markerId === undefined) return;
      Pointmaps.updateRoute(markerId, args.route, { status: args.status });
    }
  });
}
