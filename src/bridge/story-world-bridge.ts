import { Burgs } from "@/model/political/burgs-generator";
import { Military } from "@/model/political/military-generator";
import { States } from "@/model/political/states-generator";
import { Characters } from "@/model/society/characters";
import type { StoryRuntime, StoryRuntimeHost } from "@/model/story/if-runtime";
import type { StoryWorldLookup } from "@/model/story/if-validator";
import { Journeys } from "@/model/story/journeys/journeys-generator";
import { Pointmaps } from "@/model/story/pointmap";
import { type LayerId, Layers } from "@/renderers/layers";
import type { CharacterRelations, HeroSheet } from "@/types/character";
import type { LocationRef, StoryEntityRef, WorldDeltaOp } from "@/types/story";
import { editJournal } from "./edit-journal";
import { EDIT_JOURNAL_MODELS, type EditJournalEntry, type JournalModel } from "./system/edit-journal-schema";

const JOURNAL_MODEL_SET = new Set<string>(EDIT_JOURNAL_MODELS);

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
    if (op.kind === "journal") {
      const { model, method, args } = op.entry;
      if (model === "Burgs" && method === "setOwner") {
        const [burgId, stateId] = args as [number, number];
        const burg = pack?.burgs?.[burgId];
        if (!burg || burg.removed) return;
        const cell = burg.cell;
        const stateCenter = burg.state !== undefined ? pack?.states?.[burg.state]?.center : undefined;
        if (typeof cell === "number" && cell !== stateCenter && (pack?.cells?.h?.[cell] ?? 0) >= 20) {
          States.setCells(stateId, [cell]);
        } else {
          burg.state = stateId;
        }
        return;
      }
      if (model === "Burgs" && method === "setPopulation") {
        const [burgId, value] = args as [number, number];
        Burgs.setPopulation(burgId, value);
        return;
      }
      if (JOURNAL_MODEL_SET.has(model)) {
        const entry: EditJournalEntry = { model: model as JournalModel, method, args };
        editJournal.replay([entry]);
      }
      return;
    }

    const { domain, method, args } = op;
    if (domain === "Pointmap") {
      const markerId = Number(args[0]);
      if (method === "revealNode") Pointmaps.updateNode(markerId, Number(args[1]), { hidden: false });
      else if (method === "visitNode") Pointmaps.updateNode(markerId, Number(args[1]), { visited: true });
      else if (method === "setRouteStatus") {
        Pointmaps.updateRoute(markerId, Number(args[1]), { status: String(args[2]) as "open" | "hidden" | "locked" });
      }
    } else if (domain === "Journeys") {
      if (method === "reveal") Journeys.setHidden(Number(args[0]), false);
    } else if (domain === "Factions") {
      if (method === "setInfluence") {
        const faction = pack?.factions?.[Number(args[0])];
        if (faction && !faction.removed) {
          faction.influence = Math.max(0, Math.min(100, Number(args[1])));
        }
      }
    } else if (domain === "Military") {
      if (method === "moveRegiment") {
        const [regStr, targetArg] = args as [string, number | string];
        const [stateId, regId] = String(regStr).split("-").map(Number);
        if (!Number.isFinite(stateId) || !Number.isFinite(regId)) return;
        const targetId = Number(targetArg);
        const burg = pack?.burgs?.[targetId];
        if (burg && !burg.removed) {
          Military.move(stateId!, regId!, burg.x, burg.y);
        } else if (pack?.cells?.p?.[targetId]) {
          const [x, y] = pack.cells.p[targetId]!;
          Military.move(stateId!, regId!, x, y);
        }
      }
    } else if (domain === "Characters") {
      if (method === "update" && typeof args[0] === "number" && typeof args[1] === "string") {
        Characters.update(args[0], JSON.parse(args[1]));
      }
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
    onToast: opts.onToast
  };
}

/** Replay saved story deltas once when entering/reopening a world scope during Play Mode. */
export function syncStoryWorldDeltas(runtime: StoryRuntime, scopeKey: string, appliedScopes: Set<string>): void {
  if (appliedScopes.has(scopeKey)) return;
  const ops = runtime.getWorldDeltas(scopeKey);
  if (ops.length) replayStoryWorldDeltas(ops);
  appliedScopes.add(scopeKey);
}
