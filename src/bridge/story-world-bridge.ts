import { Characters } from "@/model/society/characters";
import type { StoryRuntime, StoryRuntimeHost } from "@/model/story/if-runtime";
import type { StoryWorldLookup } from "@/model/story/if-validator";
import { type LayerId, Layers } from "@/renderers/layers";
import type { CharacterRelations, HeroSheet } from "@/types/character";
import type { CapabilityContext, ScriptScope } from "@/types/scripting";
import type { LocationRef, StoryEntityRef, WorldDeltaOp } from "@/types/story";
import { editJournal } from "./edit-journal";
import { createScriptingRegistry } from "./scripting";
import { EDIT_JOURNAL_MODELS, type EditJournalEntry, type JournalModel } from "./system/edit-journal-schema";

const JOURNAL_MODEL_SET = new Set<string>(EDIT_JOURNAL_MODELS);
const scripting = createScriptingRegistry();

interface MappedOp {
  verb: string;
  args: Record<string, unknown>;
  scope: ScriptScope;
}

function commit(verb: string, args: Record<string, unknown>, scope: ScriptScope): void {
  const ctx: CapabilityContext = { mode: "commit", scope };
  scripting.run(verb, args, ctx);
}

function mapJournalEntry(entry: {
  model: string;
  method: string;
  args: (string | number | boolean | null)[];
}): MappedOp | null {
  const scope: ScriptScope = { scale: "world2d" };
  const [a, b, c] = entry.args;
  switch (`${entry.model}.${entry.method}`) {
    case "Burgs.rename":
      return { verb: "world.burg.rename", args: { burg: Number(a), name: String(b) }, scope };
    case "Burgs.setPopulation":
      return { verb: "world.burg.setPopulation", args: { burg: Number(a), people: Number(b) }, scope };
    case "Burgs.setBuilding":
      return {
        verb: "world.burg.setBuilding",
        args: { burg: Number(a), building: String(b), present: Boolean(c) },
        scope
      };
    case "Burgs.setOwner":
      return { verb: "world.burg.setOwner", args: { burg: Number(a), state: Number(b) }, scope };
    case "States.setRelation":
      return {
        verb: "world.state.setRelation",
        args: { state: Number(a), other: Number(b), relation: String(c) },
        scope
      };
    case "Markers.setHidden":
      return { verb: "world.marker.setHidden", args: { marker: Number(a), hidden: Boolean(b) }, scope };
    default:
      return null;
  }
}

function mapStoryOp(op: Extract<WorldDeltaOp, { kind: "storyOp" }>): MappedOp | null {
  const { domain, method, args } = op;
  if (domain === "Pointmap") {
    const markerId = Number(args[0]);
    const scope: ScriptScope = { scale: "pointmap", markerId };
    if (method === "revealNode")
      return { verb: "site.node.reveal", args: { marker: markerId, node: Number(args[1]) }, scope };
    if (method === "visitNode")
      return { verb: "site.node.visit", args: { marker: markerId, node: Number(args[1]) }, scope };
    if (method === "setRouteStatus") {
      return {
        verb: "site.route.setStatus",
        args: { marker: markerId, route: Number(args[1]), status: String(args[2]) },
        scope
      };
    }
  }
  if (domain === "Journeys" && method === "reveal") {
    return {
      verb: "world.journey.setHidden",
      args: { journey: Number(args[0]), hidden: false },
      scope: { scale: "world2d" }
    };
  }
  if (domain === "Factions" && method === "setInfluence") {
    return {
      verb: "world.faction.setInfluence",
      args: { faction: Number(args[0]), influence: Number(args[1]) },
      scope: { scale: "world2d" }
    };
  }
  if (domain === "Military" && method === "moveRegiment") {
    const target = Number(args[1]);
    const burg = pack?.burgs?.[target];
    return {
      verb: "world.regiment.move",
      args: burg ? { regiment: String(args[0]), burg: target } : { regiment: String(args[0]), cell: target },
      scope: { scale: "world2d" }
    };
  }
  if (domain === "Characters" && method === "update") {
    const patch = typeof args[1] === "string" ? (JSON.parse(args[1]) as Record<string, unknown>) : {};
    return {
      verb: "world.character.update",
      args: { character: Number(args[0]), patch },
      scope: { scale: "world2d" }
    };
  }
  return null;
}

export function worldScopeKey(systemKey?: string, bodyId?: string): string {
  return systemKey ? `${systemKey}|${bodyId ?? "default"}` : "sector";
}

function findEntityRecord(ref: StoryEntityRef): Record<string, unknown> | undefined {
  if (typeof pack === "undefined" || !pack) return undefined;
  const numId = Number(ref.id);
  switch (ref.kind) {
    case "state":
      return pack.states?.[numId] as unknown as Record<string, unknown> | undefined;
    case "province":
      return pack.provinces?.[numId] as unknown as Record<string, unknown> | undefined;
    case "burg":
    case "system":
      return pack.burgs?.[numId] as unknown as Record<string, unknown> | undefined;
    case "culture":
      return pack.cultures?.[numId] as unknown as Record<string, unknown> | undefined;
    case "religion":
      return pack.religions?.[numId] as unknown as Record<string, unknown> | undefined;
    case "biome":
      return pack.biomes?.[numId] as unknown as Record<string, unknown> | undefined;
    case "faction":
      return pack.factions?.[numId] as unknown as Record<string, unknown> | undefined;
    case "feature":
      return pack.features?.[numId] as unknown as Record<string, unknown> | undefined;
    case "marker":
      return pack.markers?.find(m => m.i === numId) as unknown as Record<string, unknown> | undefined;
    case "river":
      return pack.rivers?.find(r => r.i === numId) as unknown as Record<string, unknown> | undefined;
    case "route":
      return pack.routes?.find(r => r.i === numId) as unknown as Record<string, unknown> | undefined;
    case "zone":
      return pack.zones?.find(z => z.i === numId) as unknown as Record<string, unknown> | undefined;
    case "journey":
      return pack.journeys?.find(j => j.i === numId) as unknown as Record<string, unknown> | undefined;
    case "market":
      return pack.markets?.find(m => m.i === numId) as unknown as Record<string, unknown> | undefined;
    case "addedLabel":
      return pack.addedLabels?.find(l => l.i === numId) as unknown as Record<string, unknown> | undefined;
    case "character":
      return Characters.get(numId) as unknown as Record<string, unknown> | undefined;
    case "good":
      return options?.map?.goods?.find(g => g.i === numId) as unknown as Record<string, unknown> | undefined;
    case "regiment": {
      const [sStr, rStr] = String(ref.id).split("-");
      const state = pack.states?.[Number(sStr)];
      return state?.military?.find(r => r.i === Number(rStr)) as unknown as Record<string, unknown> | undefined;
    }
    default:
      return undefined;
  }
}

export interface SystemLookupHooks {
  hasSystemBody?: (systemBurgId: number, bodyId?: string) => boolean;
  isWorldStable?: (systemBurgId: number, bodyId?: string) => boolean;
}

export function createPackWorldLookup(hooks?: SystemLookupHooks): StoryWorldLookup {
  return {
    hasEntity(ref, ctx) {
      if (ref.kind === "planet") {
        if (ctx?.systemBurgId && hooks?.hasSystemBody) return hooks.hasSystemBody(ctx.systemBurgId, String(ref.id));
        return true;
      }
      if (ref.kind === "node") return true;
      const rec = findEntityRecord(ref);
      return Boolean(rec && !rec.removed);
    },
    hasLayer(layerId) {
      return typeof Layers !== "undefined" ? Layers.has(layerId) : true;
    },
    hasCapability: verb => scripting.verb(verb) !== undefined,
    isWorldStable: hooks?.isWorldStable
  };
}

function readEntityFieldFromPack(ref: StoryEntityRef, segments: readonly string[]): unknown {
  const rec = findEntityRecord(ref);
  if (!rec) return undefined;
  const [first, second, ...rest] = segments;
  if (!first) return undefined;

  if (ref.kind === "state" && first === "diplomacy" && second) {
    const colon = second.indexOf(":");
    const otherId = Number(colon > 0 ? second.slice(colon + 1) : second);
    const diplomacy = rec.diplomacy as string[] | undefined;
    return diplomacy?.[otherId];
  }

  if (ref.kind === "burg" && first === "pop") return rec.population;
  if (ref.kind === "marker" && first === "revealed") return !rec.hidden;

  let cur: unknown = rec[first];
  for (const key of [second, ...rest].filter((s): s is string => Boolean(s))) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

function readPointmapFromPack(markerRef: StoryEntityRef, targetRef: StoryEntityRef, prop: string): unknown {
  const marker = pack?.markers?.find(m => m.i === Number(markerRef.id));
  const pm = marker?.pointmap;
  if (!pm) return undefined;
  const targetId = Number(targetRef.id);
  if (targetRef.kind === "node") {
    const node = pm.nodes.find(n => n.i === targetId);
    return node ? (node as unknown as Record<string, unknown>)[prop] : undefined;
  }
  if (targetRef.kind === "route") {
    const route = pm.routes.find(r => r.i === targetId);
    return route ? (route as unknown as Record<string, unknown>)[prop] : undefined;
  }
  return undefined;
}

export function applyStoryWorldDeltaOp(op: WorldDeltaOp): void {
  editJournal.suspend(() => {
    const mapped = op.kind === "journal" ? mapJournalEntry(op.entry) : mapStoryOp(op);
    if (mapped) {
      try {
        commit(mapped.verb, mapped.args, mapped.scope);
      } catch {
        // The world moved on: a deleted entity or a stale target is skipped
      }
      return;
    }
    if (op.kind === "journal" && JOURNAL_MODEL_SET.has(op.entry.model)) {
      const entry: EditJournalEntry = {
        model: op.entry.model as JournalModel,
        method: op.entry.method,
        args: op.entry.args
      };
      editJournal.replay([entry]);
    }
  });
}

export function replayStoryWorldDeltas(ops: readonly WorldDeltaOp[]): void {
  for (const op of ops) {
    try {
      applyStoryWorldDeltaOp(op);
    } catch {
      // Skip deltas targeting entities absent in a modified world
    }
  }
}

export interface StoryWorldHostOptions {
  mapId: string;
  getScopeKey: () => string;
  onStageChange?: (stage: LocationRef) => void;
  onToast?: (message: string) => void;
  query?: StoryRuntimeHost["query"];
  runCapability?: StoryRuntimeHost["runCapability"];
  runScript?: StoryRuntimeHost["runScript"];
  emit?: StoryRuntimeHost["emit"];
  onPropose?: StoryRuntimeHost["onPropose"];
}

export function createStoryWorldHost(opts: StoryWorldHostOptions): StoryRuntimeHost {
  return {
    mapId: opts.mapId,
    worldScopeKey: opts.getScopeKey,
    readEntityField: readEntityFieldFromPack,
    readEntityName: ref => {
      const rec = findEntityRecord(ref);
      return typeof rec?.name === "string" ? rec.name : undefined;
    },
    readPointmap: readPointmapFromPack,
    readCharacterHero: charId => Characters.get(charId)?.hero as HeroSheet | undefined,
    readCharacterRelations: charId => Characters.get(charId)?.relations as CharacterRelations | undefined,
    applyWorldMutation: applyStoryWorldDeltaOp,
    onStageChange: opts.onStageChange,
    onLayersChange: (action, layerIds) => {
      const valid = layerIds.filter(id => Layers.has(id)) as LayerId[];
      if (!valid.length) return;
      if (action === "show") Layers.show(...valid);
      else Layers.hide(...valid);
      Layers.draw(...valid);
    },
    onToast: opts.onToast,
    query: opts.query,
    runCapability: opts.runCapability,
    runScript: opts.runScript,
    emit: opts.emit,
    onPropose: opts.onPropose
  };
}

/** Replay saved story deltas once when entering/reopening a world scope during Play Mode. */
export function syncStoryWorldDeltas(runtime: StoryRuntime, scopeKey: string, appliedScopes: Set<string>): void {
  if (appliedScopes.has(scopeKey)) return;
  const ops = runtime.getWorldDeltas(scopeKey);
  if (ops.length) replayStoryWorldDeltas(ops);
  appliedScopes.add(scopeKey);
}
