import { z } from "zod";
import { NEUTRAL_ZONE_TYPE } from "@/data/premises";
import { Burgs } from "@/model/political/burgs-generator";
import { Military, type Regiment } from "@/model/political/military-generator";
import { Premises } from "@/model/political/premises";
import { States } from "@/model/political/states-generator";
import { Zones } from "@/model/political/zones-generator";
import type { CapabilityRegistry } from "@/model/scripting/registry";
import { type EntityInput, EntityInputSchema, entityId, toEntityRef } from "@/model/scripting/registry";
import { Characters } from "@/model/society/characters";
import { Journeys } from "@/model/story/journeys/journeys-generator";
import { Markers } from "@/model/story/markers-generator";
import type { Character } from "@/types/history";
import type { QueryDef, ScriptEntityKind, ScriptScale } from "@/types/scripting";
import { type IndexedRecord, live, readPath } from "./records";

const PACK_SCOPES: readonly ScriptScale[] = ["sector", "world2d", "globe3d"];

function stateDiplomacy(item: unknown, target: string): unknown {
  const otherId = Number(target.slice(target.indexOf(":") + 1));
  const diplomacy = (item as { diplomacy?: string[] }).diplomacy;
  return diplomacy?.[otherId];
}

function readEntityField(kind: ScriptEntityKind, item: unknown, segments: readonly string[]): unknown {
  const [first, second] = segments;
  if (!first) return item;
  if (kind === "state" && first === "diplomacy" && second) return stateDiplomacy(item, second);
  if (kind === "burg" && first === "pop") return (item as { population?: number }).population;
  if (kind === "marker" && first === "revealed") return !(item as { hidden?: boolean }).hidden;
  return readPath(item, segments);
}

function packQuery<T extends IndexedRecord>(
  id: string,
  kind: ScriptEntityKind,
  description: string,
  list: () => readonly (T | undefined)[]
): QueryDef<T> {
  return {
    id,
    scopes: PACK_SCOPES,
    entityKind: kind,
    description,
    list: () => live(list()),
    readField: (item, segments) => readEntityField(kind, item, segments)
  };
}

function allRegiments(): Regiment[] {
  const out: Regiment[] = [];
  for (const state of live(pack.states)) {
    for (const regiment of state.military ?? []) {
      if (!regiment) continue;
      out.push({ ...regiment, state: state.i });
    }
  }
  return out;
}

export function registerWorldCapabilities(registry: CapabilityRegistry): void {
  registry.registerQuery(packQuery("states", "state", "Live states and empires", () => pack.states));
  registry.registerQuery(
    packQuery("provinces", "province", "Live provinces and galactic sectors", () => pack.provinces)
  );
  registry.registerQuery(packQuery("burgs", "burg", "Live burgs and star systems", () => pack.burgs));
  registry.registerQuery(packQuery("cultures", "culture", "Live cultures", () => pack.cultures));
  registry.registerQuery(packQuery("religions", "religion", "Live religions", () => pack.religions));
  registry.registerQuery(packQuery("factions", "faction", "Live factions", () => pack.factions));
  registry.registerQuery(packQuery("markers", "marker", "Live map markers", () => pack.markers));
  registry.registerQuery(packQuery("routes", "route", "Live routes and hyperlanes", () => pack.routes));
  registry.registerQuery(packQuery("zones", "zone", "Live zones", () => pack.zones));
  registry.registerQuery(packQuery("journeys", "journey", "Live journeys", () => pack.journeys));
  registry.registerQuery(packQuery("markets", "market", "Live markets", () => pack.markets));
  registry.registerQuery(packQuery("regiments", "regiment", "Live army regiments", allRegiments));
  registry.registerQuery(packQuery("characters", "character", "Living characters", () => Characters.active()));
  registry.registerQuery(packQuery("goods", "good", "Live goods", () => options?.map?.goods ?? []));

  registry.registerVerb<{ burg: EntityInput; name: string }>({
    id: "world.burg.rename",
    scopes: PACK_SCOPES,
    description: "Rename a burg or star system",
    mutates: true,
    argsSchema: z.object({ burg: EntityInputSchema, name: z.string().min(1) }),
    apply(args: { burg: z.infer<typeof EntityInputSchema>; name: string }) {
      const id = entityId(toEntityRef(args.burg, "burg"));
      if (!pack.burgs?.[id] || pack.burgs[id].removed) return;
      Burgs.rename(id, args.name);
    }
  });

  registry.registerVerb<{ burg: EntityInput; people: number }>({
    id: "world.burg.setPopulation",
    scopes: PACK_SCOPES,
    description: "Set a burg's population",
    mutates: true,
    argsSchema: z.object({ burg: EntityInputSchema, people: z.number().nonnegative() }),
    apply(args: { burg: z.infer<typeof EntityInputSchema>; people: number }) {
      const id = entityId(toEntityRef(args.burg, "burg"));
      if (!pack.burgs?.[id] || pack.burgs[id].removed) return;
      Burgs.setPopulation(id, args.people);
    }
  });

  registry.registerVerb<{ burg: EntityInput; building: string; present: boolean }>({
    id: "world.burg.setBuilding",
    scopes: PACK_SCOPES,
    description: "Toggle a burg building",
    mutates: true,
    argsSchema: z.object({ burg: EntityInputSchema, building: z.string().min(1), present: z.boolean() }),
    apply(args: { burg: z.infer<typeof EntityInputSchema>; building: string; present: boolean }) {
      const id = entityId(toEntityRef(args.burg, "burg"));
      if (!pack.burgs?.[id] || pack.burgs[id].removed) return;
      Burgs.setBuilding(id, args.building, args.present);
    }
  });

  registry.registerVerb<{ burg: EntityInput; state: EntityInput }>({
    id: "world.burg.setOwner",
    scopes: PACK_SCOPES,
    description: "Transfer a burg to another state",
    mutates: true,
    argsSchema: z.object({ burg: EntityInputSchema, state: EntityInputSchema }),
    apply(args: { burg: z.infer<typeof EntityInputSchema>; state: z.infer<typeof EntityInputSchema> }) {
      const burgId = entityId(toEntityRef(args.burg, "burg"));
      const stateId = entityId(toEntityRef(args.state, "state"));
      const burg = pack.burgs?.[burgId];
      if (!burg || burg.removed) return;
      const cell = burg.cell;
      const center = burg.state !== undefined ? pack.states?.[burg.state]?.center : undefined;
      if (typeof cell === "number" && cell !== center && (pack.cells.h?.[cell] ?? 0) >= 20)
        States.setCells(stateId, [cell]);
      else burg.state = stateId;
    }
  });

  registry.registerVerb<{ state: EntityInput; name: string }>({
    id: "world.state.rename",
    scopes: PACK_SCOPES,
    description: "Rename a state",
    mutates: true,
    argsSchema: z.object({ state: EntityInputSchema, name: z.string().min(1) }),
    apply(args: { state: z.infer<typeof EntityInputSchema>; name: string }) {
      const id = entityId(toEntityRef(args.state, "state"));
      if (!pack.states?.[id] || pack.states[id].removed) return;
      States.rename(id, args.name);
    }
  });

  registry.registerVerb<{ state: EntityInput; other: EntityInput; relation: string }>({
    id: "world.state.setRelation",
    scopes: PACK_SCOPES,
    description: "Set diplomacy between two states",
    mutates: true,
    argsSchema: z.object({ state: EntityInputSchema, other: EntityInputSchema, relation: z.string().min(1) }),
    apply(args: {
      state: z.infer<typeof EntityInputSchema>;
      other: z.infer<typeof EntityInputSchema>;
      relation: string;
    }) {
      const id = entityId(toEntityRef(args.state, "state"));
      const otherId = entityId(toEntityRef(args.other, "state"));
      if (!pack.states?.[id] || pack.states[id].removed || !pack.states?.[otherId] || pack.states[otherId].removed)
        return;
      States.setRelation(id, otherId, args.relation);
    }
  });

  registry.registerVerb<{ state: EntityInput; form: string; government?: string }>({
    id: "world.state.setForm",
    scopes: PACK_SCOPES,
    description: "Set a state's form and government",
    mutates: true,
    argsSchema: z.object({
      state: EntityInputSchema,
      form: z.string(),
      government: z.string().min(1).optional()
    }),
    apply(args: { state: z.infer<typeof EntityInputSchema>; form: string; government?: string }) {
      const id = entityId(toEntityRef(args.state, "state"));
      if (!pack.states?.[id] || pack.states[id].removed) return;
      States.setForm(id, args.form, args.government);
    }
  });

  registry.registerVerb<{ state: EntityInput; other: EntityInput; name?: string }>({
    id: "world.state.declareWar",
    scopes: PACK_SCOPES,
    description: "Declare war between two states",
    mutates: true,
    argsSchema: z.object({
      state: EntityInputSchema,
      other: EntityInputSchema,
      name: z.string().min(1).optional()
    }),
    validate: (args, _ctx) => {
      const a = entityId(toEntityRef(args.state, "state"));
      const b = entityId(toEntityRef(args.other, "state"));
      if (!pack.states?.[a] || pack.states[a].removed) return { ok: false, reason: `Unknown state '${a}'` };
      if (!pack.states?.[b] || pack.states[b].removed) return { ok: false, reason: `Unknown state '${b}'` };
      if (a === b) return { ok: false, reason: "A state cannot go to war with itself" };
      return { ok: true };
    },
    apply(args: { state: z.infer<typeof EntityInputSchema>; other: z.infer<typeof EntityInputSchema>; name?: string }) {
      const a = entityId(toEntityRef(args.state, "state"));
      const b = entityId(toEntityRef(args.other, "state"));
      if (!pack.states?.[a] || pack.states[a].removed || !pack.states?.[b] || pack.states[b].removed) return;
      States.declareWar(a, b, args.name);
    }
  });

  registry.registerVerb<{ state: EntityInput; other: EntityInput; width: number; name?: string }>({
    id: "world.state.carveZone",
    scopes: PACK_SCOPES,
    description: "Carve an unclaimed neutral band between two states",
    mutates: true,
    argsSchema: z.object({
      state: EntityInputSchema,
      other: EntityInputSchema,
      width: z.number().int().min(1).max(5),
      name: z.string().min(1).optional()
    }),
    validate: (args, _ctx) => {
      const a = entityId(toEntityRef(args.state, "state"));
      const b = entityId(toEntityRef(args.other, "state"));
      if (!pack.states?.[a] || pack.states[a].removed) return { ok: false, reason: `Unknown state '${a}'` };
      if (!pack.states?.[b] || pack.states[b].removed) return { ok: false, reason: `Unknown state '${b}'` };
      if (a === b) return { ok: false, reason: "A state cannot carve a band against itself" };
      return { ok: true };
    },
    apply(args: {
      state: z.infer<typeof EntityInputSchema>;
      other: z.infer<typeof EntityInputSchema>;
      width: number;
      name?: string;
    }) {
      const a = entityId(toEntityRef(args.state, "state"));
      const b = entityId(toEntityRef(args.other, "state"));
      if (!pack.states?.[a] || pack.states[a].removed || !pack.states?.[b] || pack.states[b].removed) return;
      const band = Premises.cutZoneBetween(a, b, args.width);
      if (!band.length) throw new Error(`States '${a}' and '${b}' do not share a border`);
      if (!pack.zones) pack.zones = [];
      return Zones.add(args.name ?? NEUTRAL_ZONE_TYPE, NEUTRAL_ZONE_TYPE, band);
    }
  });

  registry.registerVerb<{ faction: EntityInput; influence: number }>({
    id: "world.faction.setInfluence",
    scopes: PACK_SCOPES,
    description: "Set a faction's influence",
    mutates: true,
    argsSchema: z.object({ faction: EntityInputSchema, influence: z.number().min(0).max(100) }),
    apply(args: { faction: z.infer<typeof EntityInputSchema>; influence: number }) {
      const id = entityId(toEntityRef(args.faction, "faction"));
      const faction = pack.factions?.[id];
      if (!faction || faction.removed) return;
      faction.influence = Math.max(0, Math.min(100, args.influence));
    }
  });

  registry.registerVerb<{ marker: EntityInput; hidden: boolean }>({
    id: "world.marker.setHidden",
    scopes: PACK_SCOPES,
    description: "Reveal or hide a marker",
    mutates: true,
    argsSchema: z.object({ marker: EntityInputSchema, hidden: z.boolean() }),
    apply(args: { marker: z.infer<typeof EntityInputSchema>; hidden: boolean }) {
      const id = entityId(toEntityRef(args.marker, "marker"));
      if (!pack.markers?.some(marker => marker.i === id)) return;
      Markers.setHidden(id, args.hidden);
    }
  });

  registry.registerVerb<{ journey: EntityInput; hidden: boolean }>({
    id: "world.journey.setHidden",
    scopes: PACK_SCOPES,
    description: "Reveal or hide a journey",
    mutates: true,
    argsSchema: z.object({ journey: EntityInputSchema, hidden: z.boolean() }),
    apply(args: { journey: z.infer<typeof EntityInputSchema>; hidden: boolean }) {
      const id = entityId(toEntityRef(args.journey, "journey"));
      if (!pack.journeys?.some(journey => journey.i === id)) return;
      Journeys.setHidden(id, args.hidden);
    }
  });

  registry.registerVerb<{ regiment: EntityInput; burg?: number; cell?: number }>({
    id: "world.regiment.move",
    scopes: PACK_SCOPES,
    description: "Move a regiment to a burg or cell",
    mutates: true,
    argsSchema: z
      .object({
        regiment: EntityInputSchema,
        burg: z.number().int().positive().optional(),
        cell: z.number().int().nonnegative().optional()
      })
      .refine(args => (args.burg === undefined) !== (args.cell === undefined), "Pass exactly one of burg or cell"),
    apply(args: { regiment: z.infer<typeof EntityInputSchema>; burg?: number; cell?: number }) {
      const ref = toEntityRef(args.regiment, "regiment");
      const [stateId, regimentId] = String(ref.id).split("-").map(Number);
      if (!Number.isFinite(stateId) || !Number.isFinite(regimentId)) throw new Error(`Invalid regiment '${ref.id}'`);
      if (args.burg !== undefined) {
        const burg = pack.burgs?.[args.burg];
        if (!burg || burg.removed) return;
        Military.move(stateId!, regimentId!, burg.x, burg.y);
        return;
      }
      const point = pack.cells.p?.[args.cell!];
      if (!point) return;
      Military.move(stateId!, regimentId!, point[0]!, point[1]!);
    }
  });

  registry.registerVerb<{ character: EntityInput; patch: Record<string, unknown> }>({
    id: "world.character.update",
    scopes: PACK_SCOPES,
    description: "Update a character record",
    mutates: true,
    argsSchema: z.object({ character: EntityInputSchema, patch: z.record(z.string(), z.unknown()) }),
    apply(args: { character: z.infer<typeof EntityInputSchema>; patch: Record<string, unknown> }) {
      const id = entityId(toEntityRef(args.character, "character"));
      Characters.update(id, args.patch as Partial<Character>);
    }
  });
}
