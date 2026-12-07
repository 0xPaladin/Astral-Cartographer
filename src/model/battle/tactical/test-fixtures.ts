import type { CampaignConfig } from "@/data/battle-config";
import type { UnitCategory, UnitType } from "@/data/roster-content";
import { type BattleModifiers, type BattleSession, type BattleSide, initBattleSession } from "@/model/battle/battle";
import type { ArmyUnit } from "@/types/battle";

export const unitType = (id: string, category: UnitCategory, overrides: Partial<UnitType> = {}): UnitType =>
  ({
    id,
    name: id,
    category,
    quantity: 1000,
    men: 1000,
    blocks: 1,
    attack: 1,
    defense: 1,
    charge: 0,
    missile: 0,
    cost: 1,
    upkeep: 1,
    ...overrides
  }) as UnitType;

export const UNIT_TYPES: Record<string, UnitType> = {
  infantry: unitType("infantry", "melee"),
  archers: unitType("archers", "ranged", { missile: 2, attack: 1.1, defense: 0.6 }),
  cavalry: unitType("cavalry", "cavalry", { attack: 1.5, defense: 1.2 })
};

export const CONFIG = {
  battle: {
    maxRounds: 40,
    routThreshold: 0.25,
    attritionScale: 1,
    wallBonusPerTier: 0.3,
    encampBonus: 0.1,
    ambushBonus: 0.3,
    riverDefenderBonus: 0.15,
    terrainDefenseBonus: 0.25,
    magic: { wardCap: 0.5, hexCap: 0.5, healCap: 100, terrorCap: 0.5, arcaneSiegeCap: 3, resistCap: 0.8 }
  }
} as CampaignConfig;

export const modifiers = (overrides: Partial<BattleModifiers> = {}): BattleModifiers => ({
  walls: 0,
  defenderEncamped: false,
  defenderAmbushed: false,
  attackerCrossedRiver: false,
  labels: [],
  ...overrides
});

export function makeSession(
  attackerUnits: ArmyUnit[],
  defenderUnits: ArmyUnit[],
  options: {
    unitTypes?: Record<string, UnitType>;
    assault?: boolean;
    walls?: number;
    cell?: number;
    factionA?: number;
    factionB?: number;
  } = {}
): BattleSession {
  const attacker: BattleSide = { factionId: options.factionA ?? 1, armyId: "a", units: attackerUnits };
  const defender: BattleSide = { factionId: options.factionB ?? 2, armyId: "b", units: defenderUnits };
  return initBattleSession({
    config: CONFIG,
    unitTypes: options.unitTypes ?? UNIT_TYPES,
    attacker,
    defender,
    cell: options.cell ?? 0,
    regionId: options.cell ?? 0,
    assault: options.assault ?? false,
    modifiers: modifiers({ walls: options.walls ?? 0 })
  });
}

export const men = (units: ArmyUnit[]): number => units.reduce((sum, unit) => sum + unit.count, 0);
