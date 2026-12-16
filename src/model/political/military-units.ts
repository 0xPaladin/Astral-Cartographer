import { ASTRAL_GOODS_DATA } from "@/data/astral-goods";
import { GOODS_DATA } from "@/data/goods";
import type { SpaceClass } from "@/data/roster-content";
import { Icons } from "@/model/icons";
import type { MilitaryUnit } from "@/types/military";

type MilitaryUnitDefinition = Omit<MilitaryUnit, "goods"> & { goods?: string[] };

export const ASTRAL_FLEET_UNIT_NAMES = new Set([
  "strike_wings",
  "corvette_squadrons",
  "frigate_squadrons",
  "destroyer_squadrons",
  "cruiser_squadrons",
  "carrier_groups",
  "capital_ships",
  "void_fleets",
  "survey"
]);

export const FOOT_SPEED = 4.3; // km/h of troops on foot: 1.2 m/s
const RANGE_POWER = 680; // metres of range that double the power

export interface UnitTraits {
  attack: number;
  defense: number;
  speed: number;
  range: number;
  morale: number;
}

/** Military power of a unit: its upkeep and its weight in a state's forces */
export function getUnitPower(unit: UnitTraits): number {
  const strength = (unit.attack + unit.defense) / 2;
  const speed = Math.sqrt((unit.speed + FOOT_SPEED) / (FOOT_SPEED * 2));
  const range = 1 + Math.max(unit.range, 0) / RANGE_POWER;
  const morale = Math.max(unit.morale, 0);
  return strength * speed * range * morale || 0;
}

export function getDefaultMilitaryUnits(): MilitaryUnit[] {
  const units: MilitaryUnitDefinition[] = [
    {
      icon: "🪓",
      name: "levies",
      rural: 0,
      urban: 0,
      crew: 1,
      power: 0.5,
      type: "levies",
      separate: 0,
      groundClass: "levy"
    },
    {
      icon: "⚔️",
      name: "infantry",
      rural: 0.25,
      urban: 0.2,
      crew: 1,
      power: 1,
      type: "melee",
      separate: 0,
      groundClass: "lineInfantry",
      goods: ["Arms"]
    },
    {
      icon: "🏹",
      name: "archers",
      rural: 0.12,
      urban: 0.2,
      crew: 1,
      power: 1,
      type: "ranged",
      separate: 0,
      groundClass: "archer",
      goods: ["Arms"]
    },
    {
      icon: "🐴",
      name: "cavalry",
      rural: 0.12,
      urban: 0.03,
      crew: 1,
      power: 2,
      type: "mounted",
      separate: 0,
      groundClass: "cavalry",
      goods: ["Horses", "Camels", "Tack"]
    },
    {
      icon: "💣",
      name: "artillery",
      rural: 0,
      urban: 0.03,
      crew: 8,
      power: 12,
      type: "machinery",
      separate: 0,
      groundClass: "fieldGun",
      goods: ["Artillery", "Gunpowder"]
    },
    {
      icon: "🌊",
      name: "fleet",
      rural: 0,
      urban: 0.015,
      crew: 100,
      power: 50,
      type: "naval",
      separate: 1,
      goods: ["Boats"]
    }
  ];
  const goodId = (name: string) => GOODS_DATA.findIndex(good => good.name === name) + 1; // default goods' ids
  return units.map(
    ({ goods, ...unit }): MilitaryUnit => ({
      ...unit,
      icon: Icons.glyph(unit.icon),
      ...(goods && { goods: goods.map(goodId) })
    })
  );
}

export function getAstralMilitaryUnits(): MilitaryUnit[] {
  const units: MilitaryUnitDefinition[] = [
    {
      icon: "🛡️",
      name: "militia",
      rural: 0,
      urban: 0,
      crew: 1,
      power: 0.5,
      type: "levies",
      separate: 0,
      groundClass: "levy",
      groundVariants: [{ development: 0, class: "levy" }]
    },
    {
      icon: "⚡",
      name: "marines",
      rural: 0.08,
      urban: 0.1,
      crew: 1,
      power: 1.5,
      type: "melee",
      separate: 0,
      groundClass: "assaultInfantry",
      groundVariants: [
        { development: 0, class: "rifleInfantry" },
        { development: 34, class: "assaultInfantry" }
      ],
      goods: ["Conventional Munitions", "Small Arms, Energy", "Small Arms, Advanced"]
    },
    {
      icon: "🔫",
      name: "garrison",
      rural: 0.08,
      urban: 0.12,
      crew: 1,
      power: 1.5,
      type: "ranged",
      separate: 0,
      groundClass: "rifleInfantry",
      groundVariants: [
        { development: 0, class: "lineInfantry" },
        { development: 34, class: "rifleInfantry" }
      ],
      goods: ["Conventional Munitions", "Small Arms, Energy", "Small Arms, Advanced"]
    },
    {
      icon: "🛸",
      name: "strike_wings",
      rural: 0,
      urban: 0.08,
      crew: 6,
      power: 10,
      type: "mounted",
      separate: 1,
      goods: ["Parts, Starship Maintenance", "Small Arms, Energy"],
      spaceClass: "fighter"
    },
    {
      icon: "🚀",
      name: "corvette_squadrons",
      rural: 0,
      urban: 0.06,
      crew: 10,
      power: 16,
      type: "mounted",
      separate: 1,
      goods: ["Parts, Starship Maintenance", "Conventional Munitions"],
      spaceClass: "corvette"
    },
    {
      icon: "🛰️",
      name: "frigate_squadrons",
      rural: 0,
      urban: 0.05,
      crew: 20,
      power: 26,
      type: "machinery",
      separate: 1,
      goods: ["Parts, Starship Maintenance", "Semiconductors & Avionics"],
      spaceClass: "frigate"
    },
    {
      icon: "🛳️",
      name: "destroyer_squadrons",
      rural: 0,
      urban: 0.04,
      crew: 30,
      power: 36,
      type: "machinery",
      separate: 1,
      goods: ["Parts, Starship Maintenance", "Conventional Munitions", "Exotic Circuitry & AI Cores"],
      spaceClass: "destroyer"
    },
    {
      icon: "🌠",
      name: "cruiser_squadrons",
      rural: 0,
      urban: 0.035,
      crew: 45,
      power: 48,
      type: "machinery",
      separate: 1,
      goods: ["Parts, Starship Maintenance", "Small Arms, Advanced", "Exotic Circuitry & AI Cores"],
      spaceClass: "cruiser"
    },
    {
      icon: "🛸",
      name: "carrier_groups",
      rural: 0,
      urban: 0.02,
      crew: 80,
      power: 70,
      type: "armored",
      separate: 1,
      goods: ["Parts, Starship Maintenance", "Exotic Circuitry & AI Cores", "Fusion Plants"],
      spaceClass: "carrier"
    },
    {
      icon: "🪐",
      name: "capital_ships",
      rural: 0,
      urban: 0.015,
      crew: 120,
      power: 95,
      type: "armored",
      separate: 1,
      goods: ["Parts, Starship Maintenance", "Exotic Circuitry & AI Cores", "Matter Compiler Matrix"],
      spaceClass: "battleship"
    },
    {
      icon: "🌌",
      name: "void_fleets",
      rural: 0,
      urban: 0.01,
      crew: 160,
      power: 120,
      type: "naval",
      separate: 1,
      goods: ["Parts, Starship Maintenance", "Exotic Circuitry & AI Cores", "Fusion Plants"],
      spaceClass: "dreadnought"
    },
    {
      icon: "🚙",
      name: "armor",
      rural: 0.04,
      urban: 0.045,
      crew: 8,
      power: 18,
      type: "armor",
      separate: 0,
      groundClass: "mainBattleTank",
      groundVariants: [
        { development: 0, class: "infantryFightingVehicle" },
        { development: 54, class: "mainBattleTank" }
      ],
      goods: ["Composite Building Material", "Conventional Munitions", "Parts, Starship Maintenance"]
    },
    {
      icon: "💥",
      name: "artillery",
      rural: 0.015,
      urban: 0.03,
      crew: 12,
      power: 22,
      type: "artillery",
      separate: 0,
      groundClass: "selfPropelledGun",
      groundVariants: [
        { development: 0, class: "fieldGun" },
        { development: 34, class: "selfPropelledGun" }
      ],
      goods: ["Conventional Munitions", "Semiconductors & Avionics", "Common Metals & Feedstock"]
    },
    {
      icon: "✈️",
      name: "aviation",
      rural: 0.01,
      urban: 0.025,
      crew: 4,
      power: 12,
      type: "aviation",
      separate: 0,
      groundClass: "fighterBomber",
      groundVariants: [
        { development: 0, class: "drone" },
        { development: 54, class: "fighterBomber" }
      ],
      goods: ["Parts, Starship Maintenance", "Semiconductors & Avionics", "Fusion Plants"]
    },
    {
      icon: "📦",
      name: "logistics",
      rural: 0.015,
      urban: 0.015,
      crew: 1,
      power: 2,
      type: "logistics",
      separate: 0,
      groundClass: "supplyColumn",
      groundVariants: [{ development: 0, class: "supplyColumn" }],
      goods: ["Basic Rations & Organics", "Tools, Industrial", "Parts, Starship Maintenance"]
    },
    {
      icon: "🎯",
      name: "special_operations",
      rural: 0.005,
      urban: 0.008,
      crew: 2,
      power: 6,
      type: "specialOperations",
      separate: 0,
      groundClass: "sofTeam",
      groundVariants: [{ development: 0, class: "sofTeam" }],
      goods: ["Small Arms, Advanced", "Exotic Circuitry & AI Cores", "Medical Supplies, Advanced"]
    },
    {
      icon: "🔭",
      name: "survey",
      rural: 0,
      urban: 0.01,
      crew: 20,
      power: 10,
      type: "survey",
      separate: 1,
      goods: ["Tools, Astronautic", "Semiconductors & Avionics", "Parts, Starship Maintenance"],
      spaceClass: "support"
    }
  ];
  const goodId = (name: string) => ASTRAL_GOODS_DATA.findIndex(good => good.name === name) + 1;
  return units.map(
    ({ goods, ...unit }): MilitaryUnit => ({
      ...unit,
      icon: Icons.glyph(unit.icon),
      ...(goods && { goods: goods.map(goodId).filter(id => id > 0) })
    })
  );
}

/** Regime doctrine: who fields more of what under the same chart. */
export function astralDoctrineModifier(regime: string | null | undefined, unitName: string): number {
  if (regime === "postScarcity") {
    // few, heavy, automated hulls
    if (unitName === "capital_ships") return 4;
    if (unitName === "void_fleets") return 3;
    if (unitName === "carrier_groups") return 2.5;
    if (unitName === "cruiser_squadrons") return 1.3;
    if (unitName === "strike_wings" || unitName === "corvette_squadrons") return 0.5;
    if (unitName === "frigate_squadrons" || unitName === "destroyer_squadrons") return 0.5;
    if (unitName === "survey") return 0.7;
    if (unitName === "militia" || unitName === "marines" || unitName === "garrison") return 0.75;
    if (unitName === "armor" || unitName === "artillery") return 0.8;
    if (unitName === "logistics") return 0.9;
    return 1;
  }
  if (regime === "stratified") {
    // legacy capitals over a mass of subject legions
    if (unitName === "capital_ships") return 2;
    if (unitName === "militia") return 1.4;
    if (unitName === "garrison") return 1.2;
    if (unitName === "armor") return 1.2;
    if (unitName === "artillery") return 1.1;
    if (unitName === "special_operations") return 0.5;
    if (unitName === "aviation") return 0.6;
    if (unitName === "survey") return 0.8;
    return 1;
  }
  if (regime === "alienDespotism") {
    // swarm escorts and boarding wings, few hulls of the line
    if (unitName === "strike_wings") return 1.5;
    if (unitName === "corvette_squadrons") return 1.6;
    if (unitName === "frigate_squadrons") return 1.3;
    if (unitName === "destroyer_squadrons") return 1.1;
    if (unitName === "cruiser_squadrons") return 0.7;
    if (unitName === "carrier_groups") return 0.4;
    if (unitName === "capital_ships") return 0.3;
    if (unitName === "void_fleets") return 0.25;
    if (unitName === "survey") return 0.25;
    if (unitName === "marines") return 1.3;
    if (unitName === "aviation") return 1.3;
    if (unitName === "armor") return 1.1;
    if (unitName === "logistics") return 0.3;
    return 1;
  }
  return 1;
}

export function isAstralMilitaryUnits(units?: readonly MilitaryUnit[]): boolean {
  if (!units?.length) return false;
  return units.some(u => u.name === "void_fleets" || u.name === "cruiser_squadrons" || u.name === "capital_ships");
}

/** Whether a branch in an Astral unit table raises ships rather than ground troops. */
export function isFleetBranch(unit: { name: string; spaceClass?: string; type?: string }): boolean {
  return Boolean(unit.spaceClass) || ASTRAL_FLEET_UNIT_NAMES.has(unit.name) || unit.type === "naval";
}

let astralClasses: Map<string, SpaceClass> | null = null;

/** Space class for an Astral fleet branch name, for older unit tables without class metadata. */
export function astralFleetClass(name: string): SpaceClass | undefined {
  if (!astralClasses) {
    astralClasses = new Map(
      getAstralMilitaryUnits().flatMap(unit => (unit.spaceClass ? [[unit.name, unit.spaceClass] as const] : []))
    );
  }
  return astralClasses.get(name);
}

/** Fill missing class metadata on an older Astral unit table from the shipped branches, keeping custom stats. */
export function upgradeAstralUnits(
  units: MilitaryUnit[],
  defaults: readonly MilitaryUnit[] = getAstralMilitaryUnits()
): boolean {
  let changed = false;
  const byName = new Map(defaults.map(unit => [unit.name, unit]));
  for (const unit of units) {
    const fallback = byName.get(unit.name);
    if (!fallback) continue;
    if (!unit.spaceClass && fallback.spaceClass) {
      unit.spaceClass = fallback.spaceClass;
      changed = true;
    }
    if (!unit.groundClass && fallback.groundClass) {
      unit.groundClass = fallback.groundClass;
      changed = true;
    }
    if (!unit.groundRole && fallback.groundRole) {
      unit.groundRole = fallback.groundRole;
      changed = true;
    }
    if (!unit.groundVariants && fallback.groundVariants) {
      unit.groundVariants = structuredClone(fallback.groundVariants);
      changed = true;
    }
  }
  return changed;
}
