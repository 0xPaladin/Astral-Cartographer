// Off-map combined-arms support: artillery, air, recon and electronic warfare. See docs/domain/battles.md.

import {
  type BattleEra,
  type BattleSupport,
  createSupport,
  SUPPORT_MISSION_DELAY,
  type SupportMissionKind
} from "@/data/battle-options";
import { groundStatsOf } from "@/data/ground-classes";
import type { UnitType } from "@/data/roster-content";
import type { ArmyUnit } from "@/types/battle";
import type { Battalion, Battle } from "./battle";
import type { Side } from "./battle-rules";
import { SKIES } from "./weather";

export interface SupportMission {
  id: number;
  side: Side;
  kind: SupportMissionKind;
  target: number | null;
  due: number;
}

export interface SupportEffects {
  attack: number;
  defense: number;
  labels: string[];
}

const MAX_POOL = 6;
const ENEMY: Record<Side, Side> = { attackers: "defenders", defenders: "attackers" };

const blocks = (unit: ArmyUnit, type: UnitType): number => unit.count / Math.max(type.men, 1);

/** Raise the support pools from the roles a side actually fields. */
export function supportFromUnits(
  units: ArmyUnit[],
  types: Record<string, UnitType>,
  era: BattleEra = "modern"
): BattleSupport {
  if (era === "medieval") return createSupport({ supply: 1 });
  let artillery = 0;
  let air = 0;
  let recon = 0;
  let ew = 0;
  let antiAir = 0;
  let logistics = 0;
  for (const unit of units) {
    const type = types[unit.type];
    if (!type) continue;
    const stats = groundStatsOf(type);
    const count = blocks(unit, type);
    if (stats.role === "artillery") artillery += count;
    else if (stats.role === "aviation") air += count;
    else if (stats.role === "recon") recon += count;
    else if (stats.role === "signals") ew += count;
    else if (stats.role === "logistics") logistics += count;
    if (stats.antiAir > 0) antiAir += count * stats.antiAir;
  }
  const pool = (count: number): number => Math.min(MAX_POOL, Math.ceil(count / 2));
  return createSupport({
    artillery: pool(artillery),
    air: pool(air),
    recon: pool(recon),
    ew: pool(ew),
    antiAir: Math.min(MAX_POOL, antiAir),
    supply: Math.min(1, 0.7 + logistics * 0.15)
  });
}

/** How support changes raw power: artillery and air attack, recon and EW help both sides. */
export function supportEffects(own: BattleSupport, enemy: BattleSupport, era: BattleEra): SupportEffects {
  if (era === "medieval") return { attack: 1, defense: 1, labels: [] };
  const labels: string[] = [];
  let attack = 0.8 + own.supply * 0.2;
  let defense = 0.9 + own.supply * 0.1;

  if (own.artillery > 0) {
    const observed = own.recon > 0 ? 1.15 : 1;
    attack += Math.min(own.artillery, 4) * 0.04 * observed;
    labels.push("artillery");
  }
  if (own.air > 0) {
    const sead = own.ew > 0 ? 1 : 1 / (1 + enemy.antiAir * 0.4); // SEAD opens the air-defence envelope
    const superiority = own.air > enemy.air * 1.2 ? 1.25 : 1;
    const effect = Math.min(own.air, 4) * 0.05 * sead * superiority;
    attack += effect;
    labels.push(superiority > 1 ? "air superiority" : "air support");
  }
  if (own.recon > 0) {
    attack += Math.min(own.recon, 3) * 0.02;
    defense += Math.min(own.recon, 3) * 0.02;
    labels.push("recon");
  }
  if (own.ew > 0) {
    defense += Math.min(own.ew, 3) * 0.02;
    labels.push("EW");
  }
  if (enemy.ew > 0) {
    attack *= 1 - Math.min(enemy.ew, 3) * 0.04;
    defense *= 1 - Math.min(enemy.ew, 3) * 0.02;
    labels.push("jammed");
  }
  return { attack, defense, labels };
}

const strongest = (battalions: Battalion[]): Battalion | null =>
  battalions.reduce<Battalion | null>(
    (best, battalion) =>
      !best || battalion.troops * battalion.stats.power > best.troops * best.stats.power ? battalion : best,
    null
  );

/** Whom a mission goes for: artillery hunts hostile batteries first, air hunts the strongest cluster. */
function pickTarget(battle: Battle, side: Side, kind: SupportMissionKind): Battalion | null {
  const foes = battle.battalions.filter(battalion => battalion.side === ENEMY[side] && battalion.status === "ready");
  if (!foes.length) return null;
  if (kind === "artillery") return foes.find(battalion => battalion.groundRole === "artillery") ?? strongest(foes);
  if (kind === "air") return strongest(foes.filter(battalion => battalion.armor > 0)) ?? strongest(foes);
  return strongest(foes);
}

const pending = (battle: Battle, side: Side): boolean => battle.supportMissions.some(mission => mission.side === side);

/** Queue one mission. The pool is spent when it is requested, not when it lands. */
export function requestMission(
  battle: Battle,
  side: Side,
  kind: SupportMissionKind,
  targetId?: number | null
): SupportMission | null {
  if (battle.era === "medieval" || battle.theatre === "space") return null;
  if (battle.support[side][kind] <= 0) return null;
  const target =
    targetId === undefined || targetId === null
      ? pickTarget(battle, side, kind)
      : (battle.battalions.find(battalion => battalion.id === targetId) ?? pickTarget(battle, side, kind));
  if (!target) return null;
  battle.support[side][kind] -= 1;
  const jam = Math.max(0, (battle.supportJam[side] ?? 0) - battle.tick);
  const mission: SupportMission = {
    id: battle.supportMissions.length + 1,
    side,
    kind,
    target: target.id,
    due: battle.tick + SUPPORT_MISSION_DELAY[kind] + jam
  };
  battle.supportMissions.push(mission);
  battle.log.push({
    tick: battle.tick,
    event: "support",
    side,
    params: { mission: kind, target: target.unit }
  });
  return mission;
}

/** The AI asks for one mission when nothing is in flight, preferring recon and EW before fires. */
export function autoRequest(battle: Battle, side: Side): SupportMission | null {
  if (pending(battle, side)) return null;
  const own = battle.support[side];
  const enemy = battle.support[ENEMY[side]];
  if (own.recon > 0 && (own.artillery > 0 || own.air > 0) && (enemy.artillery > 0 || enemy.air > 0))
    return requestMission(battle, side, "recon");
  if (own.ew > 0 && (enemy.artillery > 0 || enemy.air > 0 || enemy.ew > 0)) return requestMission(battle, side, "ew");
  if (own.air > 0 && enemy.antiAir > 0 && own.ew > 0) return requestMission(battle, side, "air");
  if (own.artillery > 0) return requestMission(battle, side, "artillery");
  if (own.air > 0) return requestMission(battle, side, "air");
  return null;
}

/** Start-of-round logistics: a supplied side replaces part of its ammunition. */
export function startRound(battle: Battle): void {
  if (battle.era === "medieval" || battle.theatre === "space") return;
  for (const side of ["attackers", "defenders"] as const) {
    const support = battle.support[side];
    for (const battalion of battle.battalions) {
      if (battalion.side !== side || battalion.ammoMax <= 0) continue;
      if (battalion.status !== "ready" && battalion.status !== "routed") continue;
      const refill = Math.ceil(battalion.ammoMax * 0.04 * support.supply);
      battalion.ammo = Math.min(battalion.ammoMax, battalion.ammo + refill);
    }
    if (battle.round > 0 && battle.round % 2 === 1) autoRequest(battle, side);
  }
}

function hurt(battalion: Battalion, share: number, suppression: number, morale: number): void {
  const lost = Math.max(1, Math.round(battalion.troops * share));
  battalion.troops = Math.max(1, battalion.troops - lost);
  battalion.suppression = Math.min(1, battalion.suppression + suppression);
  battalion.morale = Math.max(0, battalion.morale - morale);
  battalion.hit = true;
}

function land(battle: Battle, mission: SupportMission): void {
  const target = battle.battalions.find(battalion => battalion.id === mission.target && battalion.status === "ready");
  if (!target) return;
  const own = battle.support[mission.side];
  const enemy = battle.support[ENEMY[mission.side]];
  const observed =
    battle.supportRecon[mission.side] === target.id && (battle.supportReconUntil[mission.side] ?? 0) >= battle.tick;
  if (mission.kind === "recon") {
    battle.supportRecon[mission.side] = target.id;
    battle.supportReconUntil[mission.side] = battle.tick + 16;
    if (battle.type === "ambush" && mission.side === "attackers" && battle.engaged === null)
      battle.engaged = battle.tick; // the ambush is spotted before it springs
    return;
  }
  if (mission.kind === "ew") {
    for (const other of battle.supportMissions) if (other.side === ENEMY[mission.side]) other.due += 8;
    battle.supportJam[ENEMY[mission.side]] = Math.max(battle.supportJam[ENEMY[mission.side]] ?? 0, battle.tick + 8);
    return;
  }
  if (mission.kind === "air") {
    const weather = SKIES[battle.weather].shot;
    const sead = own.ew > 0 ? 1 : 1 / (1 + enemy.antiAir * 0.5);
    const superiority = own.air > enemy.air * 1.2 ? 1.25 : 1;
    const scale = weather * sead * superiority * (observed ? 1.2 : 1);
    hurt(target, 0.04 * scale, 0.3 * scale, 6 * scale);
    return;
  }
  // artillery, with a counter-battery bonus against hostile batteries
  const counter = target.groundRole === "artillery";
  const scale = (observed ? 1.5 : 1) * (counter ? 1.25 : 1);
  hurt(target, 0.035 * scale, 0.35 * scale, 7 * scale);
  if (counter) enemy.artillery = Math.max(0, enemy.artillery - 1); // counter-battery takes a hostile mission with it
}

/** Resolve landed missions and return the ones still in flight. */
export function tick(battle: Battle): void {
  if (battle.era === "medieval" || battle.theatre === "space") return;
  const due = battle.supportMissions.filter(mission => mission.due <= battle.tick);
  if (!due.length) return;
  for (const mission of due) land(battle, mission);
  battle.supportMissions = battle.supportMissions.filter(mission => mission.due > battle.tick);
}

export const Support = { supportFromUnits, supportEffects, requestMission, autoRequest, startRound, tick, pickTarget };
