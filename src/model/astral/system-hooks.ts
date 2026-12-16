// The system's hook: one catalog id explaining why the system is on the chart.
// Systems without a stored id roll in a single deterministic pass (population desc, id asc),
// honoring chart facts, scoped quotas, and anomaly family boosts. See docs/plans/system-hooks.md.

import {
  SYSTEM_HOOK_IDS,
  SYSTEM_HOOKS,
  type SystemHook,
  type SystemHookCapScope,
  systemHook
} from "@/data/system-hooks";
import { type ChartFactBurg, type ChartFactPack, chartFacts, nearbyAnomalyFamilies } from "@/model/astral/chart-facts";
import { pickWeighted } from "@/model/physical/astral-system/util";
import { createRng } from "@/utils/rng";
import { escapeHtml } from "@/utils/string-utils";

export interface SystemHookRead {
  burgId: number;
  /** the id as stored or rolled; what a save carries */
  id: string;
  /** the resolved catalog entry */
  hook: SystemHook;
}

interface HookedBurg extends ChartFactBurg {
  systemHook?: string;
  production?: Array<[goodId: number, units: number]>;
}

interface PassResult {
  assigned: Map<number, string>;
  eligibleAtTarget?: string[];
  targetBurg?: HookedBurg;
}

/** how many salts a roll may pass over before settling for the first alternative */
const ROLL_SALTS = 50;

/** weight multiplier when an anomaly of a matching family sits within reach */
const BOOST_WEIGHT = 4;

function defaultGraph(): ChartFactPack | undefined {
  return typeof pack === "undefined" ? undefined : pack;
}

/** Resolve every living system's hook in one deterministic pass. */
export function systemHooksMap(graph: ChartFactPack | undefined = defaultGraph()): Map<number, SystemHookRead> {
  const out = new Map<number, SystemHookRead>();
  for (const [burgId, id] of runHookPass(graph).assigned) {
    const burg = livingBurg(burgId, graph);
    const hook = burg ? resolveHook(id, burg, graph) : undefined;
    if (hook) out.set(burgId, { burgId, id, hook });
  }
  return out;
}

/** The system's hook: its stored id when valid, else the chart's deterministic roll pass. */
export function systemHookFor(
  burgId: number,
  graph: ChartFactPack | undefined = defaultGraph()
): SystemHookRead | null {
  const burg = livingBurg(burgId, graph);
  if (!burg) return null;
  const id = runHookPass(graph).assigned.get(burgId);
  const hook = id ? resolveHook(id, burg, graph) : undefined;
  return id && hook ? { burgId, id, hook } : null;
}

/** A fresh seeded hook id that differs from the system's current one, for the Roll button. */
export function nextHook(burgId: number, graph: ChartFactPack | undefined = defaultGraph()): string | null {
  const current = systemHookFor(burgId, graph);
  if (!current) return null;
  const { eligibleAtTarget, targetBurg } = runHookPass(graph, burgId);
  if (!eligibleAtTarget?.length || !targetBurg) return null;

  const nearby = nearbyAnomalyFamilies(targetBurg.cell, targetBurg.x, targetBurg.y, graph);
  for (let salt = 1; salt <= ROLL_SALTS; salt++) {
    const candidate = pickHook(targetBurg, eligibleAtTarget, nearby, salt);
    if (candidate !== current.id) return candidate;
  }
  return eligibleAtTarget.find(id => id !== current.id) ?? eligibleAtTarget[0];
}

/** The pool a roll draws from for this system: facts satisfied and quotas not exhausted. */
export function eligibleHooks(burgId: number, graph: ChartFactPack | undefined = defaultGraph()): string[] {
  if (!livingBurg(burgId, graph)) return [];
  return runHookPass(graph, burgId).eligibleAtTarget ?? [];
}

/** The body of a system's hook (its reading without the name). */
export function hookBodyHtml(
  hook: SystemHook,
  burgId?: number,
  graph: ChartFactPack | undefined = defaultGraph()
): string {
  const reading = hook.reading.includes("{good}")
    ? interpolateReading(hook.reading, burgId !== undefined ? livingBurg(burgId, graph) : null, graph)
    : hook.reading;
  return `<p class="astral-hook__reading">${escapeHtml(reading)}</p>`;
}

/** The formatted readout for a system's hook: icon, name and one-line reading. */
export function hookReadingHtml(
  hook: SystemHook,
  burgId?: number,
  graph: ChartFactPack | undefined = defaultGraph()
): string {
  return (
    `<div class="astral-hook">` +
    `<div class="astral-hook__name"><span class="astral-hook__icon">${escapeHtml(hook.icon)}</span> ${escapeHtml(hook.name)}</div>` +
    hookBodyHtml(hook, burgId, graph) +
    `</div>`
  );
}

function livingBurg(burgId: number, graph: ChartFactPack | undefined): HookedBurg | null {
  if (!graph?.burgs?.[burgId]) return null;
  const burg = graph.burgs[burgId] as HookedBurg | undefined;
  return burg && typeof burg === "object" && burg.i && !burg.removed ? burg : null;
}

function orderedLivingBurgs(graph: ChartFactPack | undefined): HookedBurg[] {
  if (!graph?.burgs) return [];
  const out: HookedBurg[] = [];
  for (const entry of graph.burgs) {
    if (entry && typeof entry === "object" && entry.i && !entry.removed) out.push(entry as HookedBurg);
  }
  return out.sort((a, b) => (b.population ?? 0) - (a.population ?? 0) || a.i - b.i);
}

function runHookPass(graph: ChartFactPack | undefined, excludeStoredForId?: number): PassResult {
  const burgs = orderedLivingBurgs(graph);
  const claims = new Map<string, number>();
  const stored = new Map<number, string>();

  // Pre-claim valid stored hooks so derived rolls never exceed GM picks.
  for (const burg of burgs) {
    if (burg.i === excludeStoredForId) continue;
    const id = storedHookId(burg);
    if (!id) continue;
    stored.set(burg.i, id);
    claim(claims, id, burg, graph);
  }

  const assigned = new Map<number, string>(stored);
  for (const burg of burgs) {
    if (stored.has(burg.i)) continue;
    const pool = eligibleForBurg(burg, claims, graph);
    if (burg.i === excludeStoredForId) return { assigned, eligibleAtTarget: pool, targetBurg: burg };
    const id = pickHook(burg, pool, nearbyAnomalyFamilies(burg.cell, burg.x, burg.y, graph), 0);
    assigned.set(burg.i, id);
    claim(claims, id, burg, graph);
  }
  return { assigned };
}

function storedHookId(burg: HookedBurg): string | null {
  const id = burg.systemHook;
  return typeof id === "string" && systemHook(id) ? id : null;
}

function eligibleForBurg(burg: HookedBurg, claims: Map<string, number>, graph: ChartFactPack | undefined): string[] {
  const facts = chartFacts(burg, graph);
  const eligible = SYSTEM_HOOK_IDS.filter(id => {
    const hook = SYSTEM_HOOKS[id]!;
    if (hook.requires && !hook.requires.every(key => facts[key])) return false;
    return isWithinCap(claims, id, burg, graph);
  });
  if (eligible.length > 0) return eligible;
  const fallback = SYSTEM_HOOK_IDS.filter(id => !SYSTEM_HOOKS[id]!.requires?.length && !SYSTEM_HOOKS[id]!.cap);
  return fallback.length > 0 ? fallback : SYSTEM_HOOK_IDS;
}

function scopeKey(scope: SystemHookCapScope, burg: HookedBurg, graph: ChartFactPack | undefined): string | null {
  if (scope === "sector") return "sector";
  if (scope === "state") {
    const stateId = burg.state ?? 0;
    return stateId > 0 && !graph?.states?.[stateId]?.removed ? `state:${stateId}` : null;
  }
  if (scope === "culture") {
    const cultureId = burg.culture ?? 0;
    return cultureId > 0 && !graph?.cultures?.[cultureId]?.removed ? `culture:${cultureId}` : null;
  }
  const religionId = burg.cell !== undefined ? (graph?.cells?.religion?.[burg.cell] ?? 0) : 0;
  return religionId > 0 && !graph?.religions?.[religionId]?.removed ? `religion:${religionId}` : null;
}

function isWithinCap(
  claims: Map<string, number>,
  hookId: string,
  burg: HookedBurg,
  graph: ChartFactPack | undefined
): boolean {
  const cap = systemHook(hookId)?.cap;
  if (!cap) return true;
  const key = scopeKey(cap.scope, burg, graph);
  if (!key) return false;
  return (claims.get(`${hookId}:${key}`) ?? 0) < cap.count;
}

function claim(claims: Map<string, number>, hookId: string, burg: HookedBurg, graph: ChartFactPack | undefined): void {
  const cap = systemHook(hookId)?.cap;
  if (!cap) return;
  const key = scopeKey(cap.scope, burg, graph);
  if (!key) return;
  const claimKey = `${hookId}:${key}`;
  claims.set(claimKey, (claims.get(claimKey) ?? 0) + 1);
}

function pickHook(burg: HookedBurg, pool: readonly string[], nearbyFamilies: Set<string>, salt: number): string {
  const seed =
    salt === 0 ? `${mapSeed()}/astral/systemhooks/${burg.i}` : `${mapSeed()}/astral/systemhooks/${burg.i}/${salt}`;
  const weights = pool.map(id => {
    const boost = systemHook(id)?.boost;
    if (!boost?.length) return 1;
    const matched = boost.some(family => (family === "any" ? nearbyFamilies.size > 0 : nearbyFamilies.has(family)));
    return matched ? BOOST_WEIGHT : 1;
  });
  return pickWeighted(createRng(seed), pool, weights);
}

function mapSeed(): string {
  return typeof options === "undefined" ? "" : (options?.map?.seed ?? "");
}

function resolveHook(id: string, burg: HookedBurg, graph: ChartFactPack | undefined): SystemHook | undefined {
  const raw = systemHook(id);
  if (!raw) return undefined;
  if (!raw.reading.includes("{good}")) return raw;
  return { ...raw, reading: interpolateReading(raw.reading, burg, graph) };
}

function interpolateReading(reading: string, burg: HookedBurg | null, graph: ChartFactPack | undefined): string {
  return reading.replaceAll("{good}", leadingGoodName(burg, graph) ?? "one export");
}

function leadingGoodName(burg: HookedBurg | null, graph: ChartFactPack | undefined): string | undefined {
  if (!burg || typeof options === "undefined") return undefined;
  const goods = options?.map?.goods;
  if (!Array.isArray(goods) || !goods.length) return undefined;
  const byId = new Map(goods.filter(Boolean).map(good => [good.i, good]));

  let bestName: string | undefined;
  let bestScore = -1;
  let bestUnits = -1;
  let bestId = Number.MAX_SAFE_INTEGER;
  for (const [goodId, units] of burg.production ?? []) {
    if (!(units > 0)) continue;
    const good = byId.get(goodId);
    if (!good?.name) continue;
    const score = units * (good.value || 1);
    if (score > bestScore || (score === bestScore && (units > bestUnits || (units === bestUnits && goodId < bestId)))) {
      bestScore = score;
      bestUnits = units;
      bestId = goodId;
      bestName = good.name.toLowerCase();
    }
  }
  if (bestName) return bestName;

  if (graph && burg.cell !== undefined) {
    const depositId = graph.cells?.good?.[burg.cell] ?? 0;
    const deposit = depositId ? byId.get(depositId) : undefined;
    if (deposit?.name) return deposit.name.toLowerCase();
  }
  return undefined;
}
