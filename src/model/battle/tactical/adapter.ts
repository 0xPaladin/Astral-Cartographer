import { type BattleSettings, DEFAULT_BATTLE_SETTINGS } from "@/data/battle-options";
import {
  aggregateSideMagic,
  type BattleResultOverride,
  type BattleSession,
  type BattleSide
} from "@/model/battle/battle";
import {
  type Battle,
  type BattleMagic,
  type BattleRegiment,
  type BattleSetup,
  Battles,
  ROUND_TICKS
} from "@/model/political/battle/battle";
import type { BattleType } from "@/model/political/battle/battle-rules";
import type { Battlefield } from "@/model/political/battle/battlefield";
import type { ArmyUnit } from "@/types/battle";
import { toBattleUnits } from "./mapping";
import { createField, defineBattleType } from "./type";

export interface TacticalOptions {
  seed?: number;
  x?: number;
  y?: number;
  axis?: number;
  type?: BattleType;
  field?: Battlefield;
  settings?: Partial<BattleSettings>;
  populationScale?: number;
  upkeep?: number;
  stability?: number;
  name?: string;
  place?: string | null;
  /** Use an abstract field: the sector chart is not a metre-scale battlefield. */
  astral?: boolean;
  /** Override the magic aggregated from the session's rosters. */
  magic?: BattleMagic;
}

const troopsOf = (units: ArmyUnit[]): Record<string, number> => {
  const troops: Record<string, number> = {};
  for (const unit of units) {
    if (unit.count > 0) troops[unit.type] = (troops[unit.type] ?? 0) + unit.count;
  }
  return troops;
};

const toBattleRegiment = (side: BattleSide, units: ArmyUnit[], options: TacticalOptions): BattleRegiment => ({
  state: side.factionId,
  i: 0,
  name: side.armyId ?? `Regiment ${side.factionId}`,
  icon: "",
  troops: troopsOf(units),
  upkeep: options.upkeep ?? 1,
  stability: options.stability ?? 0.5,
  distance: 0
});

/** The fork's battle session as the tactical engine's setup; it does not mutate either side. */
export function toTacticalSetup(session: BattleSession, options: TacticalOptions = {}): BattleSetup {
  const type = options.type ?? defineBattleType(session, { astral: options.astral });
  const x = options.x ?? 0;
  const y = options.y ?? 0;
  const units = toBattleUnits(session.unitTypes, [
    ...session.attackerUnits.map(unit => unit.type),
    ...session.defenderUnits.map(unit => unit.type)
  ]);
  const magic =
    options.magic ??
    ({
      attackers: aggregateSideMagic(session.attackerUnits, session.unitTypes, session.config.battle.magic),
      defenders: aggregateSideMagic(session.defenderUnits, session.unitTypes, session.config.battle.magic)
    } satisfies BattleMagic);

  return {
    type,
    name: options.name ?? `Battle at cell ${session.cell}`,
    place: options.place ?? null,
    x,
    y,
    cell: session.cell,
    axis: options.axis ?? 0,
    field: options.field ?? createField(type, x, y, { astral: options.astral }),
    units,
    magic,
    populationScale: options.populationScale ?? 1000,
    settings: { ...DEFAULT_BATTLE_SETTINGS, ...options.settings },
    seed: options.seed ?? 0,
    attackers: [toBattleRegiment(session.attacker, session.attackerUnits, options)],
    defenders: [toBattleRegiment(session.defender, session.defenderUnits, options)]
  };
}

/** Run a battle with no screen: the generals plan, the ticks resolve, the losses settle. */
export function runTacticalHeadless(setup: BattleSetup, maxTicks?: number): Battle {
  const battle = Battles.create(setup);
  Battles.plan(battle);
  const limit = maxTicks ?? battle.settings.maxRounds * ROUND_TICKS + ROUND_TICKS;
  while (!battle.result && battle.tick < limit) Battles.tick(battle);
  if (!battle.result) Battles.settleLosses(battle);
  return battle;
}

export function tacticalResult(battle: Battle): BattleResultOverride {
  const winner = Battles.getResult(battle).winner;
  const left = (side: "attackers" | "defenders"): number => Battles.getTroops(battle, side).left;
  const resolved =
    winner === "attackers"
      ? "attacker"
      : winner === "defenders"
        ? "defender"
        : left("attackers") >= left("defenders")
          ? "attacker"
          : "defender";
  return { winner: resolved, rounds: battle.round, resolved: true };
}

const sideLosses = (
  battle: Battle,
  side: "attackers" | "defenders"
): { losses: Record<string, number>; captured: Record<string, number> } => {
  const losses: Record<string, number> = {};
  const captured: Record<string, number> = {};
  for (const regiment of battle[side].regiments) {
    for (const [unit, count] of Object.entries(Battles.getLosses(battle, regiment)))
      losses[unit] = (losses[unit] ?? 0) + count;
    for (const [unit, count] of Object.entries(Battles.getCaptured(battle, regiment)))
      captured[unit] = (captured[unit] ?? 0) + count;
  }
  return { losses, captured };
};

/** Spread a type's surviving men across the blocks that carried it, preserving their shares. */
const setRemaining = (units: ArmyUnit[], losses: Record<string, number>, captured: Record<string, number>): void => {
  const byType = new Map<string, ArmyUnit[]>();
  for (const unit of units) {
    if (!byType.has(unit.type)) byType.set(unit.type, []);
    byType.get(unit.type)!.push(unit);
  }

  for (const [type, list] of byType) {
    const initials = list.map(unit => unit.count);
    const initial = initials.reduce((sum, count) => sum + count, 0);
    if (initial <= 0) continue;
    const remaining = Math.max(0, Math.min(initial, initial - (losses[type] ?? 0) - (captured[type] ?? 0)));
    let allocated = 0;
    list.forEach((unit, index) => {
      if (index === list.length - 1) {
        unit.count = Math.max(0, remaining - allocated);
        return;
      }
      const share = Math.round((initials[index]! / initial) * remaining);
      unit.count = Math.min(share, Math.max(0, remaining - allocated));
      allocated += unit.count;
    });
  }
};

/** Write the tactical engine's losses back into the session and mark its winner. */
export function applyTacticalResult(battle: Battle, session: BattleSession): BattleSession {
  const attackers = sideLosses(battle, "attackers");
  const defenders = sideLosses(battle, "defenders");
  setRemaining(session.attackerUnits, attackers.losses, attackers.captured);
  setRemaining(session.defenderUnits, defenders.losses, defenders.captured);

  const result = tacticalResult(battle);
  session.status = result.winner === "attacker" ? "attacker_won" : "defender_won";
  if (result.rounds !== undefined) session.round = result.rounds;
  return session;
}
