// Ground classes: the modern/future equivalent of land unit types. Role stays the tactical
// counter; class supplies the stats, range, armour and support identity.

import { minmax } from "@/utils/number-utils";
import type { GroundClass, GroundRole, UnitCategory, UnitType } from "./roster-content";
import { rangeOf } from "./space-classes";

export type GroundKind = "melee" | "ranged" | "mounted" | "machinery";

export interface GroundClassStats {
  label: string;
  role: GroundRole;
  category: UnitCategory;
  kind: GroundKind;
  quantity: number;
  attack: number;
  defense: number;
  charge: number;
  missile: number;
  range: number;
  indirectRange: number;
  rateOfFire: number;
  penetration: number;
  armor: number;
  suppression: number;
  mobility: number;
  recon: number;
  stealth: number;
  ew: number;
  antiAir: number;
  logistics: number;
  ammo: number;
}

const stats = (
  value: Partial<GroundClassStats> & Pick<GroundClassStats, "label" | "role" | "category">
): GroundClassStats => ({
  kind: "melee",
  quantity: 100,
  attack: 6,
  defense: 6,
  charge: 1,
  missile: 0,
  range: 0,
  indirectRange: 0,
  rateOfFire: 1,
  penetration: 4,
  armor: 0,
  suppression: 0.1,
  mobility: 4,
  recon: 0,
  stealth: 0,
  ew: 0,
  antiAir: 0,
  logistics: 0,
  ammo: 60,
  ...value
});

export const GROUND_CLASSES: Record<GroundClass, GroundClassStats> = {
  levy: stats({
    label: "Levy",
    role: "infantry",
    category: "melee",
    quantity: 100,
    attack: 3,
    defense: 3,
    charge: 0,
    suppression: 0.04,
    ammo: 20
  }),
  lineInfantry: stats({
    label: "Line Infantry",
    role: "infantry",
    category: "melee",
    kind: "ranged",
    quantity: 120,
    attack: 7,
    defense: 6,
    charge: 1,
    missile: 8,
    range: 220,
    penetration: 6,
    suppression: 0.12
  }),
  archer: stats({
    label: "Archers",
    role: "infantry",
    category: "ranged",
    kind: "ranged",
    quantity: 100,
    attack: 4,
    defense: 4,
    charge: 0,
    missile: 8,
    range: 160,
    penetration: 3,
    suppression: 0.06,
    ammo: 30
  }),
  cavalry: stats({
    label: "Cavalry",
    role: "mechanized",
    category: "cavalry",
    kind: "mounted",
    quantity: 80,
    attack: 9,
    defense: 7,
    charge: 8,
    mobility: 9,
    suppression: 0.08,
    ammo: 30
  }),
  fieldGun: stats({
    label: "Field Gun",
    role: "artillery",
    category: "artillery",
    kind: "machinery",
    quantity: 30,
    attack: 12,
    defense: 4,
    charge: 0,
    missile: 14,
    range: 300,
    penetration: 12,
    suppression: 0.3,
    mobility: 2.5
  }),
  rifleInfantry: stats({
    label: "Rifle Infantry",
    role: "infantry",
    category: "ranged",
    kind: "ranged",
    quantity: 100,
    attack: 9,
    defense: 7,
    charge: 1,
    missile: 12,
    range: 500,
    rateOfFire: 3,
    penetration: 8,
    suppression: 0.22,
    mobility: 4
  }),
  assaultInfantry: stats({
    label: "Assault Infantry",
    role: "assault",
    category: "melee",
    kind: "melee",
    quantity: 100,
    attack: 11,
    defense: 10,
    charge: 3,
    missile: 4,
    range: 100,
    penetration: 7,
    suppression: 0.18,
    mobility: 4
  }),
  machineGun: stats({
    label: "Machine Gun",
    role: "infantry",
    category: "ranged",
    kind: "ranged",
    quantity: 60,
    attack: 7,
    defense: 7,
    charge: 0,
    missile: 14,
    range: 800,
    rateOfFire: 5,
    penetration: 7,
    suppression: 0.5,
    mobility: 3
  }),
  antiTank: stats({
    label: "Anti-Tank",
    role: "infantry",
    category: "ranged",
    kind: "ranged",
    quantity: 40,
    attack: 8,
    defense: 6,
    charge: 0,
    missile: 12,
    range: 1200,
    rateOfFire: 1,
    penetration: 24,
    suppression: 0.12,
    mobility: 3.5
  }),
  mainBattleTank: stats({
    label: "Main Battle Tank",
    role: "armor",
    category: "artillery",
    kind: "machinery",
    quantity: 20,
    attack: 22,
    defense: 18,
    charge: 4,
    missile: 16,
    range: 2500,
    rateOfFire: 1.2,
    penetration: 26,
    armor: 22,
    suppression: 0.3,
    mobility: 7
  }),
  infantryFightingVehicle: stats({
    label: "Infantry Fighting Vehicle",
    role: "mechanized",
    category: "artillery",
    kind: "machinery",
    quantity: 30,
    attack: 14,
    defense: 13,
    charge: 2,
    missile: 12,
    range: 1800,
    rateOfFire: 2,
    penetration: 14,
    armor: 12,
    suppression: 0.25,
    mobility: 7
  }),
  selfPropelledGun: stats({
    label: "Self-Propelled Gun",
    role: "artillery",
    category: "artillery",
    kind: "machinery",
    quantity: 16,
    attack: 18,
    defense: 8,
    charge: 0,
    missile: 18,
    range: 2000,
    indirectRange: 20000,
    rateOfFire: 0.5,
    penetration: 20,
    armor: 5,
    suppression: 0.55,
    mobility: 5
  }),
  rocketArtillery: stats({
    label: "Rocket Artillery",
    role: "artillery",
    category: "artillery",
    kind: "machinery",
    quantity: 12,
    attack: 20,
    defense: 6,
    charge: 0,
    missile: 20,
    range: 2500,
    indirectRange: 30000,
    rateOfFire: 0.35,
    penetration: 18,
    armor: 3,
    suppression: 0.7,
    mobility: 5
  }),
  samBattery: stats({
    label: "SAM Battery",
    role: "airDefence",
    category: "artillery",
    kind: "machinery",
    quantity: 12,
    attack: 14,
    defense: 10,
    charge: 0,
    missile: 18,
    range: 15000,
    rateOfFire: 0.5,
    penetration: 14,
    armor: 4,
    antiAir: 0.8,
    mobility: 4
  }),
  fighterBomber: stats({
    label: "Fighter-Bomber",
    role: "aviation",
    category: "cavalry",
    kind: "mounted",
    quantity: 12,
    attack: 20,
    defense: 10,
    charge: 2,
    missile: 18,
    range: 3000,
    rateOfFire: 1,
    penetration: 20,
    suppression: 0.35,
    mobility: 12,
    antiAir: 0.4
  }),
  drone: stats({
    label: "Drone",
    role: "recon",
    category: "ranged",
    kind: "ranged",
    quantity: 24,
    attack: 8,
    defense: 4,
    charge: 0,
    missile: 10,
    range: 2500,
    rateOfFire: 1,
    penetration: 6,
    suppression: 0.2,
    recon: 0.8,
    mobility: 10
  }),
  reconTeam: stats({
    label: "Recon Team",
    role: "recon",
    category: "ranged",
    kind: "ranged",
    quantity: 40,
    attack: 5,
    defense: 5,
    charge: 0,
    missile: 6,
    range: 800,
    penetration: 4,
    suppression: 0.05,
    recon: 0.9,
    stealth: 0.7,
    mobility: 5
  }),
  engineerTeam: stats({
    label: "Engineer Team",
    role: "engineer",
    category: "melee",
    kind: "melee",
    quantity: 60,
    attack: 6,
    defense: 9,
    charge: 0,
    penetration: 8,
    suppression: 0.1,
    mobility: 3.5
  }),
  ewTeam: stats({
    label: "EW Team",
    role: "signals",
    category: "ranged",
    kind: "ranged",
    quantity: 40,
    attack: 3,
    defense: 5,
    charge: 0,
    missile: 2,
    range: 500,
    penetration: 2,
    suppression: 0.05,
    ew: 0.9,
    mobility: 4
  }),
  supplyColumn: stats({
    label: "Supply Column",
    role: "logistics",
    category: "melee",
    quantity: 80,
    attack: 2,
    defense: 4,
    charge: 0,
    penetration: 1,
    suppression: 0.02,
    logistics: 0.9,
    mobility: 4
  }),
  sofTeam: stats({
    label: "Special Operations",
    role: "specialOperations",
    category: "melee",
    kind: "melee",
    quantity: 50,
    attack: 15,
    defense: 11,
    charge: 4,
    missile: 8,
    range: 300,
    penetration: 14,
    suppression: 0.2,
    stealth: 0.8,
    mobility: 5
  })
};

/** Volleys a class carries; the default is 60, support classes carry less and automatic weapons more. */
const AMMO: Partial<Record<GroundClass, number>> = {
  lineInfantry: 50,
  fieldGun: 40,
  rifleInfantry: 80,
  assaultInfantry: 60,
  machineGun: 140,
  antiTank: 20,
  mainBattleTank: 50,
  infantryFightingVehicle: 70,
  selfPropelledGun: 40,
  rocketArtillery: 24,
  samBattery: 16,
  fighterBomber: 24,
  drone: 30,
  reconTeam: 20,
  engineerTeam: 10,
  ewTeam: 20,
  supplyColumn: 10,
  sofTeam: 40
};
for (const [id, ammo] of Object.entries(AMMO)) GROUND_CLASSES[id as GroundClass].ammo = ammo;

const ROLE_BY_CATEGORY: Record<UnitCategory, GroundRole> = {
  melee: "infantry",
  ranged: "infantry",
  cavalry: "mechanized",
  artillery: "artillery",
  monster: "armor",
  spellcaster: "signals"
};

export type GroundStats = {
  class?: GroundClass;
  role: GroundRole;
  category: UnitCategory;
  kind: GroundKind;
  attack: number;
  defense: number;
  charge: number;
  missile: number;
  range: number;
  indirectRange: number;
  rateOfFire: number;
  penetration: number;
  armor: number;
  suppression: number;
  mobility: number;
  recon: number;
  stealth: number;
  ew: number;
  antiAir: number;
  logistics: number;
  ammo: number;
};

const groundStatsCache = new WeakMap<UnitType, GroundStats>();

/** Ground stats from the class, then the unit's overrides, then the land stats. */
export function groundStatsOf(unit: UnitType): GroundStats {
  const cached = groundStatsCache.get(unit);
  if (cached) return cached;
  const cls = unit.ground?.class;
  const base = cls ? GROUND_CLASSES[cls] : undefined;
  const role = unit.ground?.role ?? base?.role ?? ROLE_BY_CATEGORY[unit.category] ?? "infantry";
  const stats: GroundStats = {
    ...(cls ? { class: cls } : {}),
    role,
    category: base?.category ?? unit.category,
    kind:
      base?.kind ??
      (unit.category === "cavalry"
        ? "mounted"
        : unit.category === "artillery"
          ? "machinery"
          : unit.category === "ranged" || unit.category === "spellcaster"
            ? "ranged"
            : "melee"),
    attack: unit.ground?.attack ?? base?.attack ?? unit.attack,
    defense: unit.ground?.defense ?? base?.defense ?? unit.defense,
    charge: unit.ground?.class ? (base?.charge ?? 0) : unit.charge,
    missile: base?.missile ?? unit.missile,
    range: unit.ground?.range ?? base?.range ?? rangeOf(unit),
    indirectRange: unit.ground?.indirectRange ?? base?.indirectRange ?? 0,
    rateOfFire: unit.ground?.rateOfFire ?? base?.rateOfFire ?? 1,
    penetration: unit.ground?.penetration ?? base?.penetration ?? Math.max(1, unit.missile),
    armor: unit.ground?.armor ?? base?.armor ?? 0,
    suppression: unit.ground?.suppression ?? base?.suppression ?? 0.1,
    mobility: unit.ground?.mobility ?? base?.mobility ?? 4,
    recon: unit.ground?.recon ?? base?.recon ?? 0,
    stealth: unit.ground?.stealth ?? base?.stealth ?? 0,
    ew: unit.ground?.electronicWarfare ?? base?.ew ?? 0,
    antiAir: unit.ground?.antiAir ?? base?.antiAir ?? 0,
    logistics: unit.ground?.class ? (base?.logistics ?? 0) : 0,
    ammo: unit.ground?.ammo ?? base?.ammo ?? 0
  };
  groundStatsCache.set(unit, stats);
  return stats;
}

export const groundRoleOf = (unit: UnitType): GroundRole => groundStatsOf(unit).role;

export const groundArmourFactor = (attacker: GroundStats, target: GroundStats): number => {
  if (target.armor <= 0) return 1;
  return minmax(attacker.penetration / (attacker.penetration + target.armor), 0.1, 1);
};

/** Ground matchup by role: infantry holds ground, armour breaks it, aviation and artillery punish the rear. */
const GROUND_MATCHUP: Record<GroundRole, Partial<Record<GroundRole, number>>> = {
  infantry: { infantry: 1, mechanized: 0.9, armor: 0.55, artillery: 0.8, airDefence: 1.1, aviation: 1.15, recon: 1.1 },
  mechanized: { infantry: 1.3, mechanized: 1, armor: 0.7, artillery: 1.2, airDefence: 1, aviation: 0.9, recon: 1.3 },
  armor: { infantry: 1.35, mechanized: 1.15, armor: 1, artillery: 1.3, airDefence: 0.75, aviation: 0.7, recon: 1.25 },
  artillery: { infantry: 1.25, mechanized: 1.1, armor: 0.8, artillery: 1, airDefence: 0.7, aviation: 0.75, recon: 1.1 },
  airDefence: { infantry: 0.8, mechanized: 0.8, armor: 0.6, artillery: 0.9, airDefence: 1, aviation: 1.7, recon: 0.9 },
  aviation: { infantry: 1.2, mechanized: 1.2, armor: 1.3, artillery: 1.35, airDefence: 0.55, aviation: 1, recon: 1.1 },
  recon: { infantry: 0.7, mechanized: 0.7, armor: 0.5, artillery: 1.15, airDefence: 0.7, aviation: 0.8, recon: 1 },
  engineer: { infantry: 0.9, mechanized: 0.8, armor: 0.6, artillery: 0.9, airDefence: 0.8, aviation: 0.8, recon: 0.9 },
  signals: { infantry: 0.6, mechanized: 0.6, armor: 0.5, artillery: 0.7, airDefence: 0.7, aviation: 0.7, recon: 0.8 },
  logistics: { infantry: 0.4, mechanized: 0.4, armor: 0.3, artillery: 0.4, airDefence: 0.4, aviation: 0.4, recon: 0.5 },
  specialOperations: {
    infantry: 1.15,
    mechanized: 0.9,
    armor: 0.7,
    artillery: 1.4,
    airDefence: 1.1,
    aviation: 0.9,
    recon: 1.2
  },
  assault: { infantry: 1.25, mechanized: 1.1, armor: 0.8, artillery: 1.3, airDefence: 1, aviation: 1, recon: 1.2 }
};

export const groundMatchup = (attacker: GroundRole, defender: GroundRole): number =>
  GROUND_MATCHUP[attacker]?.[defender] ?? 1;

/** Tactical order bonuses by role; the old category orders still apply when no role is known. */
export const GROUND_ORDER_BONUS: Record<string, Partial<Record<GroundRole, number>>> = {
  skirmish: { artillery: 1.2, recon: 1.3, aviation: 1.1, signals: 1.15, infantry: 1.05 },
  press: { infantry: 1.15, assault: 1.25, armor: 1.15, mechanized: 1.2 },
  charge: { armor: 1.3, mechanized: 1.25, aviation: 1.2, specialOperations: 1.2 },
  brace: { airDefence: 1.3, infantry: 1.1, engineer: 1.2 }
};
