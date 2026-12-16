// Ship classes: the space equivalent of land unit types. The role stays the tactical
// counter; the class supplies the stats, speed, range and cost identity.

import { minmax } from "@/utils/number-utils";
import type { SpaceClass, SpaceRole, UnitCategory, UnitDomain, UnitType } from "./roster-content";

export type Theatre = "ground" | "space";

/** Explicit domain, else a ship class means space, else the legacy dual fallback. */
export const unitDomain = (unit: UnitType): UnitDomain => unit.domain ?? (unit.space?.class ? "space" : "dual");

/** Can this unit take part in the theatre? Dual units can fight in both. */
export const supportsTheatre = (unit: UnitType | undefined, theatre: Theatre): boolean => {
  if (!unit) return true;
  const domain = unitDomain(unit);
  return domain === "dual" || domain === theatre;
};

/** A fleet on either side makes it a space battle; two armies fight on the ground. */
export const theatreForForces = (forces: { n?: number }[]): Theatre =>
  forces.some(force => force.n === 1) ? "space" : "ground";

/** A regiment joins only a matching theatre and needs at least one compatible block. */
export const regimentFitsTheatre = (
  regiment: { n?: number; units?: { type: string; hp?: number }[] },
  types: Record<string, UnitType>,
  theatre: Theatre
): boolean => {
  if ((regiment.n ?? 0) !== (theatre === "space" ? 1 : 0)) return false;
  return (regiment.units ?? []).some(unit => (unit.hp ?? 1) > 0 && supportsTheatre(types[unit.type], theatre));
};

export interface SpaceClassStats {
  label: string;
  role: SpaceRole;
  /** the class's force in standard hulls (42 power each): what fleet support counts */
  hulls: number;
  attack: number;
  defense: number;
  speed: number; // field units per tick
  range: number; // field units
  shield: number;
  shieldRegen: number;
  pointDefence: number;
  salvo: number;
  heat: number;
}

export const SPACE_CLASSES: Record<SpaceClass, SpaceClassStats> = {
  fighter: {
    label: "Fighter",
    role: "fighter",
    hulls: 0.24,
    attack: 8,
    defense: 4,
    speed: 8,
    range: 40,
    shield: 0.08,
    shieldRegen: 0.04,
    pointDefence: 0.2,
    salvo: 0,
    heat: 0.06
  },
  corvette: {
    label: "Corvette",
    role: "corvette",
    hulls: 0.38,
    attack: 10,
    defense: 8,
    speed: 5,
    range: 120,
    shield: 0.15,
    shieldRegen: 0.04,
    pointDefence: 0.3,
    salvo: 3,
    heat: 0.08
  },
  frigate: {
    label: "Frigate",
    role: "corvette",
    hulls: 0.62,
    attack: 11,
    defense: 12,
    speed: 4.5,
    range: 160,
    shield: 0.2,
    shieldRegen: 0.04,
    pointDefence: 0.38,
    salvo: 3,
    heat: 0.08
  },
  destroyer: {
    label: "Destroyer",
    role: "capital",
    hulls: 0.86,
    attack: 14,
    defense: 14,
    speed: 4,
    range: 220,
    shield: 0.25,
    shieldRegen: 0.03,
    pointDefence: 0.3,
    salvo: 5,
    heat: 0.1
  },
  cruiser: {
    label: "Cruiser",
    role: "capital",
    hulls: 1.14,
    attack: 16,
    defense: 18,
    speed: 2.5,
    range: 300,
    shield: 0.4,
    shieldRegen: 0.02,
    pointDefence: 0.2,
    salvo: 8,
    heat: 0.18
  },
  carrier: {
    label: "Carrier",
    role: "carrier",
    hulls: 1.67,
    attack: 12,
    defense: 20,
    speed: 2,
    range: 300,
    shield: 0.38,
    shieldRegen: 0.02,
    pointDefence: 0.38,
    salvo: 5,
    heat: 0.12
  },
  battleship: {
    label: "Battleship",
    role: "capital",
    hulls: 2.26,
    attack: 22,
    defense: 26,
    speed: 2,
    range: 320,
    shield: 0.5,
    shieldRegen: 0.02,
    pointDefence: 0.25,
    salvo: 9,
    heat: 0.2
  },
  dreadnought: {
    label: "Dreadnought",
    role: "capital",
    hulls: 2.86,
    attack: 28,
    defense: 34,
    speed: 1.5,
    range: 340,
    shield: 0.58,
    shieldRegen: 0.02,
    pointDefence: 0.24,
    salvo: 10,
    heat: 0.22
  },
  support: {
    label: "Support",
    role: "support",
    hulls: 0.24,
    attack: 4,
    defense: 10,
    speed: 3.5,
    range: 200,
    shield: 0.3,
    shieldRegen: 0.04,
    pointDefence: 0.4,
    salvo: 0,
    heat: 0.06
  }
};

export const SPACE_ROLE_BY_CATEGORY: Record<UnitCategory, SpaceRole> = {
  melee: "assault",
  ranged: "support",
  cavalry: "corvette",
  artillery: "capital",
  monster: "carrier",
  spellcaster: "support"
};

export const SPACE_SPEEDS: Record<SpaceRole, number> = {
  fighter: 8,
  corvette: 5,
  capital: 2.5,
  carrier: 2,
  support: 3.5,
  assault: 4
};

const SPACE_FALLBACK: Record<
  SpaceRole,
  Pick<SpaceClassStats, "shield" | "shieldRegen" | "pointDefence" | "salvo" | "heat">
> = {
  fighter: { shield: 0.08, shieldRegen: 0.04, pointDefence: 0.2, salvo: 0, heat: 0.06 },
  corvette: { shield: 0.15, shieldRegen: 0.04, pointDefence: 0.3, salvo: 3, heat: 0.08 },
  capital: { shield: 0.4, shieldRegen: 0.02, pointDefence: 0.15, salvo: 8, heat: 0.18 },
  carrier: { shield: 0.3, shieldRegen: 0.02, pointDefence: 0.25, salvo: 5, heat: 0.12 },
  support: { shield: 0.18, shieldRegen: 0.04, pointDefence: 0.25, salvo: 0, heat: 0.08 },
  assault: { shield: 0.12, shieldRegen: 0.03, pointDefence: 0.1, salvo: 0, heat: 0.08 }
};

export type SpaceStats = {
  class?: SpaceClass;
  role: SpaceRole;
  attack: number;
  defense: number;
  speed: number;
  range: number;
  shield: number;
  shieldRegen: number;
  pointDefence: number;
  salvo: number;
  heat: number;
};

/** Missile strength as metres of range: archers start at 100 m, heavy artillery reach the 300 m cap. */
export const rangeOf = (unit: UnitType): number =>
  unit.missile > 0 ? Math.min(300, Math.max(60, 60 + unit.missile * 40)) : 0;

/** Space stats from the class, then the roster's overrides, then the role fallback. */
export function spaceStatsOf(unit: UnitType): SpaceStats {
  const cls = unit.space?.class;
  const base = cls ? SPACE_CLASSES[cls] : undefined;
  const role = unit.space?.role ?? base?.role ?? SPACE_ROLE_BY_CATEGORY[unit.category] ?? "assault";
  const fallback = SPACE_FALLBACK[role];
  return {
    ...(cls ? { class: cls } : {}),
    role,
    attack: unit.space?.attack ?? base?.attack ?? unit.attack,
    defense: unit.space?.defense ?? base?.defense ?? unit.defense,
    speed: unit.space?.speed ?? base?.speed ?? SPACE_SPEEDS[role],
    range: unit.space?.range ?? base?.range ?? rangeOf(unit),
    shield: unit.space?.shield ?? base?.shield ?? minmax((unit.powers?.ward ?? 0) * 2.5 + unit.defense / 500, 0, 0.6),
    shieldRegen: unit.space?.shieldRegen ?? base?.shieldRegen ?? fallback.shieldRegen,
    pointDefence: unit.space?.pointDefence ?? base?.pointDefence ?? minmax(unit.missile / 60, 0, 0.6),
    salvo: unit.space?.salvo ?? base?.salvo ?? fallback.salvo,
    heat: unit.space?.heat ?? base?.heat ?? fallback.heat
  };
}
