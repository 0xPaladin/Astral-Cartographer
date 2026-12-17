import { least, quadtree, sum } from "d3";
import { SPACE_POPULATION_SCALE } from "@/data/battle-options";
import { championUnitTypeId, championUnitTypes, effectivePowerTier, powerTierMax } from "@/data/character-powers";
import { POST_SCARCITY_DEVELOPMENT } from "@/data/development";
import { genericUnitTypes } from "@/data/generic-units";
import type { ResolvedRoster, UnitType } from "@/data/roster-content";
import { currentContent } from "@/data/roster-store";
import { Accounts } from "@/model/economy/accounts";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { Goods } from "@/model/economy/goods-generator";
import { PolityEconomy } from "@/model/economy/polity-economy";
import { Pack } from "@/model/graph/pack-generator";
import { Icons } from "@/model/icons";
import { peopleOf } from "@/model/physical/astral-naming";
import { stateEconomyModifiers } from "@/model/physical/living-rulers";
import { Characters } from "@/model/society/characters";
import { classifyAstralRegime } from "@/model/society/development-generator";
import type { ArmyBlock } from "@/types/battle";
import type { HistoricalFigure } from "@/types/history";
import type { MilitaryUnit } from "@/types/military";
import { nth } from "@/utils/language-utils";
import { minmax, rn, si } from "@/utils/number-utils";
import { gauss, ra, rand } from "@/utils/probability-utils";
import { findFirstInQuadtree } from "@/utils/quadtree";
import { requireName } from "@/utils/validation-utils";
import {
  type Formation,
  formationComponentIds,
  isFormationGroup,
  isHeroTeam,
  planStateTheaters,
  type SurveyedSystem,
  surveyState,
  type Theater
} from "./astral-forces";
import { establishmentOf, fleetHulls, fleetUpkeep, footingOf, hullsOfClass, rootBillions } from "./fleet-support";
import {
  ASTRAL_FLEET_UNIT_NAMES,
  astralDoctrineModifier,
  isAstralMilitaryUnits,
  isFleetBranch,
  upgradeAstralUnits
} from "./military-units";
import { levies, type State } from "./states-generator";

export const UPKEEP_COST = 20; // military spending a day that keeps troops of power 1, a population point's worth
const MIN_UPKEEP = 0.05; // unpaid troops still fight, if barely
const EQUIPMENT = 0.365; // population points of troops equipped by a unit a day a state consumes of their goods
const REACH = 150; // how far a platoon joins a regiment of another landmass, map units
const REGIMENT_SIZE = 3; // regiment box height at the default style, map units; layout ignores the style
export const HERO_TEAM_MIN = 3; // members in a hero strike team
export const HERO_TEAM_MAX = 7;
// what the unit's forces are raised by: a change of any calls for raising them anew
const RAISING = ["rural", "urban", "type", "separate", "biomes", "states", "cultures", "religions", "goods"] as const;

export interface Regiment {
  i: number;
  t?: number; // legacy total troops
  name: string;
  a: number; // total troops
  s?: number; // separate flag (for fleets)
  cell: number;
  x: number;
  y: number;
  bx: number; // base x (for movement)
  by: number; // base y (for movement)
  province?: number; // province id of birth
  u: Record<string, number>; // units composition (unitId -> count)
  unitOrigins?: Record<string, string>; // roster unit id -> the config unit that raised it
  composition?: Record<string, Record<string, number>>; // config unit -> roster unit id -> troops
  units?: ArmyBlock[]; // concrete roster unit blocks { type, hp, exp }
  rosterId?: string; // state's assigned roster identifier
  formationId?: number; // the formation whose token shows this regiment
  formationReadiness?: number; // Living World readiness multiplier for battle power
  crew?: number[]; // attached figure ids (pack.history.figures): commanders of specialist units (unified-figures)
  n: number; // 0 = land regiment, 1 = naval fleet
  type?: string; // unit type
  icon: string;
  children?: Regiment[]; // merged regiments
  state: number;
  angle?: number;
  casualties?: Record<string, number>; // battle-screen: per-unit casualties while a battle is in progress
  survivors?: Record<string, number>; // battle-screen: per-unit survivors while a battle is in progress
  px?: number; // battle-screen: position before being moved into a battle, restored afterward
  py?: number;
  note?: string;
  hidden?: boolean;
  tags?: string[];
}

export type MilitaryCategory = "melee" | "ranged" | "cavalry" | "artillery" | "monster" | "spellcaster" | "naval";

export function getCategoryForUnit(unitId: string, unitTypes?: Record<string, UnitType>): MilitaryCategory {
  if (unitId === "fleet" || unitId === "naval") return "naval";
  if (unitTypes?.[unitId]) {
    const cat = unitTypes[unitId].category;
    if (cat === "cavalry") return "cavalry";
    if (cat === "artillery") return "artillery";
    if (cat === "ranged") return "ranged";
    if (cat === "monster") return "monster";
    if (cat === "spellcaster") return "spellcaster";
    return "melee";
  }
  if (/(mage|wizard|sorcerer|shaman|necromancer|priest|damsel|seer|caster|warlock|runesmith)/i.test(unitId))
    return "spellcaster";
  if (
    /(dragon|giant|troll|ogre|hydra|griffon|gryphon|hippogryph|pegasus|sphinx|mammoth|demon|daemon|abomination|treeman|varghulf|terrorgheist|monster|behemoth|stegadon|carnosaur)/i.test(
      unitId
    )
  )
    return "monster";
  if (/(horse|cavalry|rider|warg)/i.test(unitId)) return "cavalry";
  if (/(bow|archer|crossbow|missile|sling|dart)/i.test(unitId)) return "ranged";
  if (/(bombard|artillery|siege|catapult|trebuchet|ballista|bolt)/i.test(unitId)) return "artillery";
  if (/(ship|fleet|boat|vessel|galley|navy)/i.test(unitId)) return "naval";
  return "melee";
}

/**
 * Mirror the block composition into `reg.u` / `reg.a`. Both stay **headcount**
 * mirrors (`╬ú round(hp ├ù quantity)`), because the map badge, saves and the
 * editor all display men (living-openciv-armies.md ┬º5.4). Strength itself
 * lives on `ArmyBlock.hp`. The `fleet` pseudo-slot is skipped ΓÇö its ship count
 * survives in `reg.u` and is re-attached below.
 */
export function syncRegimentTotals(regiment: Regiment, unitTypes?: Record<string, UnitType>): void {
  if (regiment.units) {
    const fleetShips = regiment.n ? regiment.u?.fleet : undefined;
    const u: Record<string, number> = {};
    let total = 0;
    for (const slot of regiment.units) {
      if (slot.type === "fleet") continue;
      // Legacy saves carry count-based blocks; convert once, in place (┬º13.1).
      if (!Number.isFinite(slot.hp) || slot.hp <= 0) {
        const legacy = (slot as unknown as { count?: number }).count;
        slot.hp =
          legacy !== undefined && Number.isFinite(legacy)
            ? Math.min(1, legacy / (unitTypes?.[slot.type]?.quantity ?? 100))
            : slot.hp === 0
              ? 0
              : 1;
      }
      if (slot.hp <= 0) continue;
      const men = Math.round(slot.hp * (unitTypes?.[slot.type]?.quantity ?? 100));
      u[slot.type] = (u[slot.type] || 0) + men;
      total += men;
    }
    if (fleetShips) {
      u.fleet = fleetShips;
      total += fleetShips;
    }
    regiment.u = u;
    regiment.a = total;
  } else if (regiment.u) {
    regiment.a = sum(Object.values(regiment.u));
  }
}

/**
 * Rebuild `reg.units` from the `reg.u` men mirror ΓÇö the legacy-save path and
 * the editor's troop editor (living-openciv-armies.md ┬º13.1). New blocks are
 * whole (`hp = count / quantity`); the `"fleet"` pseudo-type is kept out of the
 * combat blocks and re-appended as the naval marker.
 */
export function reconcileRegimentBlocks(regiment: Regiment, unitTypes: Record<string, UnitType>, maxUnits = 20): void {
  const existingSlots = regiment.units ?? [];
  const expByType = new Map<string, number[]>();
  for (const s of existingSlots) {
    const list = expByType.get(s.type) ?? [];
    list.push(s.exp ?? 0);
    expByType.set(s.type, list);
  }

  const slots: ArmyBlock[] = [];
  for (const [typeId, totalMen] of Object.entries(regiment.u)) {
    if (typeId === "fleet" || totalMen <= 0) continue;
    const ut = unitTypes[typeId];
    const blockSize = ut && ut.quantity > 0 ? ut.quantity : 100;
    let remaining = totalMen;
    const expList = expByType.get(typeId) ?? [];
    let expIdx = 0;
    while (remaining > 0 && slots.length < maxUnits) {
      const count = Math.min(blockSize, remaining);
      const exp = expList[expIdx++] ?? 0;
      slots.push({ type: typeId, hp: count / blockSize, exp });
      remaining -= count;
    }
  }

  if (regiment.n && regiment.u.fleet) {
    slots.push({ type: "fleet", hp: 1, exp: 0 });
  }

  regiment.units = slots;
  syncRegimentTotals(regiment, unitTypes);
}

function astralTechPowerMultiplier(dev: number): number {
  if (dev >= POST_SCARCITY_DEVELOPMENT) return 2.0;
  if (dev >= 78) return 1.5;
  if (dev >= 54) return 1.25;
  if (dev >= 34) return 1.0;
  if (dev >= 24) return 0.85;
  return 0.6;
}

function isAstralUnitAllowed(unit: MilitaryUnit, dev: number, isBurg: boolean, isCapitalOrPort: boolean): boolean {
  if (ASTRAL_FLEET_UNIT_NAMES.has(unit.name) || unit.type === "naval") {
    if (dev < 34) return false;
    if (unit.name === "strike_wings" || unit.name === "corvette_squadrons") return true;
    if (dev < 54) return false;
    if (unit.name === "capital_ships" || unit.name === "void_fleets") return dev >= 78 || (isBurg && isCapitalOrPort);
    return true;
  }
  if (unit.name === "armor" || unit.name === "artillery") return dev >= 34;
  if (unit.name === "aviation" || unit.name === "special_operations") return dev >= 54;
  return true;
}

interface Platoon {
  cell: number;
  a: number; // platoon army
  t: number; // total troops in platoon
  x: number;
  y: number;
  u: string; // unit type
  n: number; // naval unit flag
  s: number; // separate flag (for fleets)
  type: string; // unit type
  unitName: string; // the config unit's name, which its goods and equipment share are keyed by
  children?: Platoon[]; // merged platoons
}

class MilitaryModule {
  private developmentSample = { cells: null as Uint8Array | null, value: 100, calls: 0 };
  /** Raise every state's forces for a new map: the alerts follow the political situation */
  generate(): void {
    const states = this.livingStates();
    this.defineAlerts(states);
    this.raise(states);
  }

  /** Raise forces anew at the alerts set: of the states named, or of every state */
  regenerate(stateIds?: number[]): void {
    const states = this.livingStates(stateIds);
    if (states.some(state => state.alert === undefined)) this.defineAlerts(states, true);
    this.raise(states);
  }

  /** Raise the named units anew, and the levies their equipment leaves, in the states named or in all. Regiments keep all else: a platoon joins the nearest regiment of its province and landmass, those with none form new ones */
  raiseUnits(names: string[], stateIds?: number[]): void {
    const { cells } = pack;
    const roster = options.map.military.units;
    const raised = new Set(names);
    const levy = roster.find(unit => unit.type === "levies");
    if (levy && pack.deals?.length) raised.add(levy.name);
    const separate = new Set(roster.filter(unit => unit.separate).map(unit => unit.name));
    const featureOf = (cell: number, naval: number) => cells.f[naval && cells.h[cell] >= 20 ? cells.haven[cell] : cell];

    const states = this.livingStates(stateIds);
    const drafts = this.draft(states);
    const raisedKeys = new Set<string>();
    const keyOrigins = new Map<string, Set<string>>();
    for (const platoon of [...drafts.values()].flat()) {
      const origins = keyOrigins.get(platoon.u) ?? new Set<string>();
      origins.add(platoon.unitName);
      keyOrigins.set(platoon.u, origins);
    }
    for (const [key, origins] of keyOrigins) if ([...origins].every(origin => raised.has(origin))) raisedKeys.add(key);

    for (const state of states) {
      this.recompose(state, military => {
        const held = new Map(
          military.map(regiment => [
            regiment,
            new Set(
              regiment.composition
                ? Object.keys(regiment.composition)
                : Object.keys(regiment.u).map(key => regiment.unitOrigins?.[key] ?? key)
            )
          ])
        );
        for (const regiment of military) {
          if (regiment.composition) {
            for (const name of raised) {
              const group = regiment.composition[name];
              if (!group) continue;
              for (const [key, count] of Object.entries(group)) {
                const remaining = (regiment.u[key] ?? 0) - count;
                if (remaining > 0) regiment.u[key] = remaining;
                else delete regiment.u[key];
              }
              delete regiment.composition[name];
            }
            if (!Object.keys(regiment.composition).length) delete regiment.composition;
          } else
            for (const key of Object.keys(regiment.u)) {
              const origin = regiment.unitOrigins?.[key] ?? key;
              if (raised.has(origin) || raisedKeys.has(key)) delete regiment.u[key];
            }
        }
        const troops = (regiment: Regiment) => sum(Object.values(regiment.u));
        const platoons = drafts.get(state.i)!.filter(platoon => raised.has(platoon.unitName));
        const stray: Platoon[] = [];
        // separate units first, to their own regiments
        for (const platoon of platoons.sort((a, b) => b.s - a.s)) {
          const feature = featureOf(platoon.cell, platoon.n);
          const distance = (regiment: Regiment) => (regiment.bx - platoon.x) ** 2 + (regiment.by - platoon.y) ** 2;
          const province = this.provinceOf(state, platoon.cell);
          // in its province, on its landmass, or across the water as near as platoons merge
          const fits = (regiment: Regiment) =>
            regiment.n === platoon.n &&
            ((regiment.province ?? 0) === province ||
              featureOf(regiment.cell, regiment.n) === feature ||
              distance(regiment) < REACH ** 2) &&
            (regiment.composition
              ? Object.keys(regiment.composition)
              : Object.keys(regiment.u).map(key => regiment.unitOrigins?.[key] ?? key)
            ).every(origin => origin === platoon.unitName || (!platoon.s && !separate.has(origin)));
          const fitting = military.filter(fits);
          const local = fitting.filter(regiment => (regiment.province ?? 0) === province);
          const veterans = fitting.filter(regiment => held.get(regiment)!.has(platoon.unitName)); // had the unit before
          const localVeterans = veterans.filter(regiment => (regiment.province ?? 0) === province);
          const pool = localVeterans.length
            ? localVeterans
            : veterans.length
              ? veterans
              : local.length
                ? local
                : fitting;
          // regiments based at one point share its platoons
          const home = least(pool, (a, b) => troops(a) - troops(b) || distance(a) - distance(b));
          if (home) {
            home.u[platoon.u] = rn((home.u[platoon.u] || 0) + platoon.a, 3);
            if (home.composition) {
              home.composition[platoon.unitName] ??= {};
              const group = home.composition[platoon.unitName];
              group[platoon.u] = (group[platoon.u] ?? 0) + platoon.a;
            } else if (platoon.u !== platoon.unitName) {
              home.unitOrigins ??= {};
              home.unitOrigins[platoon.u] = platoon.unitName;
            }
          } else stray.push(platoon);
        }
        military.push(...this.form(stray, state, military));
      });
    }
    this.refreshAstralFormations(states);
  }

  /** Replace the roster; `origins` names the unit each new one was, null for an added one. Regiments follow the renames and lose the removed units' troops. Returns the units whose forces are raised differently now */
  setRoster(units: MilitaryUnit[], origins: (string | null)[]): string[] {
    const previous = options.map.military.units;
    const renamed = new Map<string, string>(); // by the old name
    const stale: string[] = [];
    units.forEach((unit, index) => {
      const old = previous.find(({ name }) => name === origins[index]);
      if (old) renamed.set(old.name, unit.name);
      const changed = old
        ? RAISING.some(key => JSON.stringify(old[key]) !== JSON.stringify(unit[key]))
        : +unit.rural > 0 || +unit.urban > 0;
      if (changed) stale.push(unit.name);
    });
    const removed = new Set(previous.map(({ name }) => name).filter(name => !renamed.has(name)));

    options.map.military.units = units;
    for (const state of pack.states ?? []) {
      if (!state.military?.length) continue;
      const military = state.military;
      const emblemed = military.filter(regiment => regiment.icon === this.getEmblem(regiment, previous));
      const manned = military.filter(regiment => regiment.a);
      for (const regiment of military) {
        if (regiment.composition) {
          const nextComposition: Record<string, Record<string, number>> = {};
          let dropped = false;
          for (const [origin, group] of Object.entries(regiment.composition)) {
            if (removed.has(origin)) {
              dropped = true;
              continue;
            }
            const newOrigin = renamed.get(origin) ?? origin;
            nextComposition[newOrigin] ??= {};
            const nextGroup = nextComposition[newOrigin];
            for (const [key, points] of Object.entries(group)) nextGroup[key] = (nextGroup[key] ?? 0) + points;
          }
          const next: Record<string, number> = {};
          for (const group of Object.values(nextComposition))
            for (const [key, points] of Object.entries(group)) next[key] = (next[key] ?? 0) + points;
          const nextOrigins: Record<string, string> = {};
          for (const [origin, group] of Object.entries(nextComposition)) {
            const keys = Object.keys(group);
            if (keys.length === 1) nextOrigins[keys[0]] = origin;
          }
          regiment.composition = Object.keys(nextComposition).length ? nextComposition : undefined;
          regiment.u = next;
          if (Object.keys(nextOrigins).length) regiment.unitOrigins = nextOrigins;
          else delete regiment.unitOrigins;
          if (dropped) {
            const exactU = { ...regiment.u };
            const exactA = sum(Object.values(exactU));
            reconcileRegimentBlocks(regiment, this.getUnitTypes());
            regiment.u = exactU;
            regiment.a = exactA;
          }
        } else {
          const next: Record<string, number> = {};
          const nextOrigins: Record<string, string> = {};
          let dropped = false;
          for (const [key, points] of Object.entries(regiment.u)) {
            const origin = regiment.unitOrigins?.[key] ?? key;
            if (removed.has(origin)) {
              dropped = true;
              continue;
            }
            const newOrigin = renamed.get(origin) ?? origin;
            const newKey = origin === key ? newOrigin : key;
            next[newKey] = (next[newKey] || 0) + points;
            if (origin !== key) nextOrigins[newKey] = newOrigin;
          }
          regiment.u = next;
          if (Object.keys(nextOrigins).length) regiment.unitOrigins = nextOrigins;
          else delete regiment.unitOrigins;
          if (dropped) reconcileRegimentBlocks(regiment, this.getUnitTypes());
          else if (regiment.units)
            for (const block of regiment.units) block.type = renamed.get(block.type) ?? block.type;
        }
      }
      state.military = military.filter(regiment => regiment.a || !manned.includes(regiment));
      for (const regiment of emblemed) if (state.military.includes(regiment)) regiment.icon = this.getEmblem(regiment);
    }
    this.refreshAstralFormations(pack.states ?? []);
    return stale;
  }

  /** Define the war alerts of the states, from the fork's political formula */
  private defineAlerts(states: State[], onlyMissing = false): void {
    const valid = pack.states.filter(s => s.i && !s.removed);
    const expn = sum(valid.map(s => s.expansionism)); // total expansion
    const area = sum(valid.map(s => s.area)); // total area
    const rate = {
      Ally: -0.2,
      Friendly: -0.1,
      Neutral: 0,
      Suspicion: 0.1,
      Enemy: 1,
      Unknown: 0,
      Rival: 0.5,
      Vassal: 0.5,
      Suzerain: -0.5
    };

    for (const s of states) {
      if (onlyMissing && s.alert !== undefined) continue;
      const d = s.diplomacy!;
      const expansionRate = minmax(s.expansionism / expn / (s.area! / area), 0.25, 4); // how much state expansionism is realized
      const diplomacyRate = d.some(d => d === "Enemy")
        ? 3
        : d.some(d => d === "Rival")
          ? 2
          : d.some(d => d === "Suspicion")
            ? 1.5
            : 1; // peacefulness
      const neighborsRateRaw = s
        .neighbors!.map(n => (n ? pack.states[n].diplomacy![s.i] : "Suspicion"))
        .reduce((s, r) => s + rate[r as keyof typeof rate], 0.5);
      const neighborsRate = minmax(neighborsRateRaw, 0.5, 3); // neighbors rate
      s.alert = minmax(rn(expansionRate * diplomacyRate * neighborsRate, 2), 1, 20); // alert rate (area modifier)
    }
  }

  private raise(states: State[]): void {
    const drafts = this.draft(states);
    const astral = isAstralMilitaryUnits(options.map.military?.units);
    const portByProvince = new Map<number, number>();
    if (pack.burgs && pack.cells.province && pack.cells.haven) {
      for (const b of pack.burgs) {
        if (!b?.i || b.removed || !b.port) continue;
        const provId = pack.cells.province[b.cell];
        const haven = pack.cells.haven[b.cell];
        if (provId && haven && !portByProvince.has(provId)) portByProvince.set(provId, haven);
      }
    }
    for (const state of states) {
      const platoons = drafts.get(state.i)!;
      if (astral) {
        const { theaters, formations, regiments } = this.formAstral(platoons, state);
        state.theaters = theaters;
        state.formations = formations;
        state.military = regiments;
      } else {
        state.military = this.form(platoons, state, [], portByProvince);
        delete state.theaters;
        delete state.formations;
      }
    }
  }

  /**
   * Astral order of battle: theaters with one numbered fleet and one army per command, plus a
   * capital reserve. Each top-level formation holds its forces by type directly as one base
   * component; no generated task forces, divisions, garrisons or squadrons.
   */
  private formAstral(
    platoons: Platoon[],
    state: State
  ): { theaters: Theater[]; formations: Formation[]; regiments: Regiment[] } {
    const survey = surveyState(state.i);
    const systems = survey?.systems ?? [];
    const theaters = planStateTheaters(state.i, survey);
    if (!systems.length || !theaters.length) {
      return { theaters: [], formations: [], regiments: this.form(platoons, state) };
    }

    const systemById = new Map(systems.map(system => [system.id, system]));
    const theaterBySystem = new Map<number, number>();
    for (const theater of theaters) for (const id of theater.systemIds) theaterBySystem.set(id, theater.i);
    const capital = systemById.get(state.capital) ?? systemById.get(theaters[0].hqSystem) ?? systems[0];

    const formations: Formation[] = [];
    const regiments: Regiment[] = [];
    let regimentId = 0;

    const systemName = (id: number) => pack.burgs?.[id]?.name ?? `system ${id}`;
    const createFormation = (fields: {
      theater: number;
      echelon: Formation["echelon"];
      role: Formation["role"];
      name: string;
      icon: string;
      homeSystem: number;
      stationSystem: number;
    }): Formation => {
      const formation: Formation = {
        i: formations.length,
        state: state.i,
        theater: fields.theater,
        echelon: fields.echelon,
        role: fields.role,
        name: fields.name,
        icon: fields.icon,
        homeSystem: fields.homeSystem,
        stationSystem: fields.stationSystem,
        regimentIds: [],
        childIds: [],
        readiness: 1,
        posture:
          fields.role === "reserve"
            ? "reserve"
            : fields.stationSystem === fields.homeSystem
              ? "home"
              : fields.role === "picket" || fields.role === "patrol"
                ? "patrol"
                : "deployed",
        since: 0,
        supply: 1,
        deploySystem: fields.stationSystem !== fields.homeSystem ? fields.stationSystem : undefined
      };
      formations.push(formation);
      formation.note = `${formation.name} is based at ${systemName(formation.homeSystem)} and stationed at ${systemName(formation.stationSystem)}.`;
      return formation;
    };

    /** One base component per top-level formation, carrying its totals by type. */
    const buildBaseRegiment = (formation: Formation, group: Platoon[], fleet: boolean): void => {
      if (!group.length) return;
      const station = systemById.get(formation.stationSystem) ?? this.nearestSystem(group[0], systems);
      const main = group.reduce(
        (best, platoon) => (platoon.a > best.a || (platoon.a === best.a && platoon.cell < best.cell) ? platoon : best),
        group[0]
      );
      const u: Record<string, number> = {};
      for (const platoon of group) u[platoon.u] = (u[platoon.u] ?? 0) + platoon.a;
      const regiment: Regiment = {
        i: regimentId++,
        a: sum(Object.values(u)),
        cell: station.cell,
        x: station.x,
        y: station.y,
        bx: station.x,
        by: station.y,
        province: pack.cells.province?.[main.cell] || undefined,
        u: {},
        rosterId: state.rosterId,
        n: fleet ? 1 : 0,
        name: formation.name,
        icon: "",
        state: state.i,
        formationId: formation.i,
        formationReadiness: formation.readiness,
        tags: []
      };
      this.applyFormationComposition(regiment, u);
      regiment.icon = this.getEmblem(regiment, options.map.military.units);
      this.generateNote(regiment, state);
      formation.regimentIds.push(regiment.i);
      regiments.push(regiment);
    };

    const fleets = platoons.filter(platoon => platoon.n);
    const ground = platoons.filter(platoon => !platoon.n);
    const share = this.reserveShare(state.alert);
    const reserveFleets = this.takeReserve(fleets, sum(fleets, platoon => platoon.a) * share, capital);
    const reserveGround = this.takeReserve(ground, sum(ground, platoon => platoon.a) * share, capital);

    let fleetIndex = 0;
    let armyIndex = 0;
    for (const theater of theaters) {
      const theaterSystems = theater.systemIds
        .map(id => systemById.get(id))
        .filter((system): system is SurveyedSystem => Boolean(system));
      if (!theaterSystems.length) continue;
      const hq = systemById.get(theater.hqSystem) ?? theaterSystems[0];
      const frontier = theaterSystems
        .filter(system => system.border)
        .sort((a, b) => b.threat - a.threat || b.value - a.value || a.id - b.id)[0];
      const shipyard = theaterSystems.filter(system => system.port).sort((a, b) => b.value - a.value || a.id - b.id)[0];
      const home = shipyard ?? hq;
      const station = frontier ?? hq;
      const role: Formation["role"] = frontier
        ? "frontier"
        : theater.systemIds.includes(capital.id)
          ? "command"
          : "patrol";

      const fleetPlatoons = reserveFleets.rest.filter(
        platoon => this.theaterForPlatoon(platoon, systems, theaterBySystem) === theater.i
      );
      if (fleetPlatoons.length) {
        const fleet = createFormation({
          theater: theater.i,
          echelon: "fleet",
          role,
          name: `${nth(fleetIndex + 1)} ${state.name} Fleet`,
          icon: Icons.glyph("??"),
          homeSystem: home.id,
          stationSystem: station.id
        });
        theater.fleetIds.push(fleet.i);
        fleetIndex++;
        buildBaseRegiment(fleet, fleetPlatoons, true);
      }

      const groundPlatoons = reserveGround.rest.filter(
        platoon => this.theaterForPlatoon(platoon, systems, theaterBySystem) === theater.i
      );
      if (groundPlatoons.length) {
        const army = createFormation({
          theater: theater.i,
          echelon: "army",
          role,
          name: `${nth(armyIndex + 1)} ${state.name} Army`,
          icon: Icons.glyph("???"),
          homeSystem: hq.id,
          stationSystem: station.id
        });
        theater.armyIds.push(army.i);
        armyIndex++;
        buildBaseRegiment(army, groundPlatoons, false);
      }
    }

    const capitalTheater = theaterBySystem.get(capital.id) ?? 0;
    if (reserveFleets.reserve.length) {
      const fleet = createFormation({
        theater: capitalTheater,
        echelon: "fleet",
        role: "reserve",
        name: `${state.name} Reserve Fleet`,
        icon: Icons.glyph("??"),
        homeSystem: capital.id,
        stationSystem: capital.id
      });
      buildBaseRegiment(fleet, reserveFleets.reserve, true);
    }
    if (reserveGround.reserve.length) {
      const army = createFormation({
        theater: capitalTheater,
        echelon: "army",
        role: "reserve",
        name: `${state.name} Reserve Army`,
        icon: Icons.glyph("???"),
        homeSystem: capital.id,
        stationSystem: capital.id
      });
      buildBaseRegiment(army, reserveGround.reserve, false);
    }

    return { theaters, formations, regiments };
  }

  /** A reserve slice of the nearest platoons, 15–30% by alert. */
  private takeReserve(
    platoons: Platoon[],
    target: number,
    capital: SurveyedSystem
  ): { reserve: Platoon[]; rest: Platoon[] } {
    if (!platoons.length || target <= 0) return { reserve: [], rest: platoons };
    const distance = (platoon: Platoon) => (platoon.x - capital.x) ** 2 + (platoon.y - capital.y) ** 2;
    const ordered = [...platoons].sort((a, b) => distance(a) - distance(b) || b.a - a.a || a.cell - b.cell);
    const reserve: Platoon[] = [];
    let taken = 0;
    for (const platoon of ordered) {
      if (taken >= target) break;
      reserve.push(platoon);
      taken += platoon.a;
    }
    if (reserve.length === platoons.length && platoons.length > 1) {
      const kept = reserve.pop()!;
      return { reserve, rest: [kept] };
    }
    const reserved = new Set(reserve);
    return { reserve, rest: platoons.filter(platoon => !reserved.has(platoon)) };
  }

  private reserveShare(alert?: number): number {
    const value = Math.min(20, Math.max(1, alert ?? 1));
    return 0.15 + ((value - 1) / 19) * 0.15;
  }

  private theaterForPlatoon(platoon: Platoon, systems: SurveyedSystem[], theaterBySystem: Map<number, number>): number {
    return theaterBySystem.get(this.nearestSystem(platoon, systems).id) ?? 0;
  }

  private nearestSystem(point: { x: number; y: number }, systems: SurveyedSystem[]): SurveyedSystem {
    let nearest = systems[0];
    let distance = Number.POSITIVE_INFINITY;
    for (const system of systems) {
      const candidate = (system.x - point.x) ** 2 + (system.y - point.y) ** 2;
      if (candidate < distance || (candidate === distance && system.id < nearest.id)) {
        nearest = system;
        distance = candidate;
      }
    }
    return nearest;
  }

  /** Keep formations valid after a partial re-raise or roster edit: prune stale ids, adopt new regiments. */
  private refreshAstralFormations(states: State[]): void {
    const astral = isAstralMilitaryUnits(options.map.military?.units);
    for (const state of states) {
      if (!astral) {
        delete state.theaters;
        delete state.formations;
        continue;
      }
      const formations = state.formations;
      if (!formations?.length) continue;

      const military = state.military ?? [];
      const byId = new Map(military.map(regiment => [regiment.i, regiment]));
      const formationIds = new Set(formations.map(formation => formation.i));
      for (const formation of formations) {
        formation.regimentIds = formation.regimentIds.filter(id => byId.has(id));
        formation.childIds = formation.childIds.filter(id => formationIds.has(id));
      }

      const removed = new Set<number>();
      for (const formation of formations) {
        if (formation.regimentIds.length || formation.childIds.length) continue;
        if (formation.echelon === "fleet" || formation.echelon === "army" || formation.echelon === "garrison") continue;
        removed.add(formation.i);
      }
      if (removed.size) {
        state.formations = formations.filter(formation => !removed.has(formation.i));
        for (const formation of state.formations)
          formation.childIds = formation.childIds.filter(id => !removed.has(id));
      }

      const current = state.formations ?? formations;
      const assigned = new Set(current.flatMap(formation => formation.regimentIds));
      const topLevel = current.filter(formation => formation.parent === undefined);
      for (const regiment of military) {
        if (assigned.has(regiment.i)) continue;
        const domain = regiment.n ? "fleet" : "army";
        const target = topLevel.find(formation => formation.echelon === domain);
        if (!target) continue;
        regiment.formationId = target.i;
        regiment.formationReadiness = target.readiness;
        target.regimentIds.push(regiment.i);
        assigned.add(regiment.i);
      }
    }
  }

  /** Runs a change of a state's regiments' troops: those on their default emblem follow it, those it empties are disbanded */
  private recompose(state: State, change: (military: Regiment[]) => void): void {
    state.military ??= [];
    const military = state.military;
    const before = new Map(military.map(regiment => [regiment, JSON.stringify(regiment.u)]));
    const emblemed = military.filter(regiment => regiment.icon === this.getEmblem(regiment));
    const manned = military.filter(regiment => regiment.a);
    change(military);
    const unitTypes = this.getUnitTypes();
    for (const regiment of military) {
      if (before.get(regiment) === JSON.stringify(regiment.u) || !before.has(regiment)) continue;
      const exactU = { ...regiment.u };
      const exactA = sum(Object.values(exactU));
      reconcileRegimentBlocks(regiment, unitTypes);
      regiment.u = exactU; // partial updates keep the headcount; blocks are capped for battle
      regiment.a = exactA;
    }
    state.military = military.filter(regiment => regiment.a || !manned.includes(regiment));
    for (const regiment of emblemed) if (state.military.includes(regiment)) regiment.icon = this.getEmblem(regiment);
  }

  /** The platoons each state's cells and burgs raise, by state: those it cannot equip turned to levies */
  private draft(valid: State[]): Map<number, Platoon[]> {
    const { cells, states } = pack;
    const { p } = cells;
    const stateModifier = {
      melee: {
        Nomadic: 0.5,
        Highland: 1.2,
        Lake: 1,
        Naval: 0.7,
        Hunting: 1.2,
        River: 1.1
      },
      ranged: {
        Nomadic: 0.9,
        Highland: 1.3,
        Lake: 1,
        Naval: 0.8,
        Hunting: 2,
        River: 0.8
      },
      mounted: {
        Nomadic: 2.3,
        Highland: 0.6,
        Lake: 0.7,
        Naval: 0.3,
        Hunting: 0.7,
        River: 0.8
      },
      machinery: {
        Nomadic: 0.8,
        Highland: 1.4,
        Lake: 1.1,
        Naval: 1.4,
        Hunting: 0.4,
        River: 1.1
      },
      naval: {
        Nomadic: 0.5,
        Highland: 0.5,
        Lake: 1.2,
        Naval: 1.8,
        Hunting: 0.7,
        River: 1.2
      },
      armored: {
        Nomadic: 1,
        Highland: 0.5,
        Lake: 1,
        Naval: 1,
        Hunting: 0.7,
        River: 1.1
      },
      aviation: {
        Nomadic: 0.5,
        Highland: 0.5,
        Lake: 1.2,
        Naval: 1.2,
        Hunting: 0.6,
        River: 1.2
      },
      magical: {
        Nomadic: 1,
        Highland: 2,
        Lake: 1,
        Naval: 1,
        Hunting: 1,
        River: 1
      }
    };

    const cellTypeModifier = {
      nomadic: {
        melee: 0.2,
        ranged: 0.5,
        mounted: 3,
        machinery: 0.4,
        naval: 0.3,
        armored: 1.6,
        aviation: 1,
        magical: 0.5
      },
      wetland: {
        melee: 0.8,
        ranged: 2,
        mounted: 0.3,
        machinery: 1.2,
        naval: 1.0,
        armored: 0.2,
        aviation: 0.5,
        magical: 0.5
      },
      highland: {
        melee: 1.2,
        ranged: 1.6,
        mounted: 0.3,
        machinery: 3,
        naval: 1.0,
        armored: 0.8,
        aviation: 0.3,
        magical: 2
      }
    };

    const burgTypeModifier = {
      nomadic: {
        melee: 0.3,
        ranged: 0.8,
        mounted: 3,
        machinery: 0.4,
        naval: 1.0,
        armored: 1.6,
        aviation: 1,
        magical: 0.5
      },
      wetland: {
        melee: 1,
        ranged: 1.6,
        mounted: 0.2,
        machinery: 1.2,
        naval: 1.0,
        armored: 0.2,
        aviation: 0.5,
        magical: 0.5
      },
      highland: {
        melee: 1.2,
        ranged: 2,
        mounted: 0.3,
        machinery: 3,
        naval: 1.0,
        armored: 0.8,
        aviation: 0.3,
        magical: 2
      }
    };

    const astralMode = isAstralMilitaryUnits(options.map.military?.units);
    // per state: the unit modifiers and the platoons that merge into its regiments
    const drafts = new Map<
      number,
      {
        modifiers: Record<string, number>;
        fleetModifiers: Record<string, number>;
        platoons: Platoon[];
        regime: string | null;
      }
    >();
    valid.forEach(s => {
      const draft = {
        modifiers: {} as Record<string, number>,
        fleetModifiers: {} as Record<string, number>,
        platoons: [] as Platoon[],
        regime: astralMode ? classifyAstralRegime(pack.cultures?.[s.culture ?? 0]) : null
      };
      drafts.set(s.i, draft);
      // apply overall state modifiers for unit types based on state features
      for (const unit of options.map.military.units) {
        if (!stateModifier[unit.type as keyof typeof stateModifier]) continue;

        let modifier =
          stateModifier[unit.type as keyof typeof stateModifier][
            s.type as keyof (typeof stateModifier)[keyof typeof stateModifier]
          ] || 1;
        if (unit.type === "mounted" && s.formName?.includes("Horde")) modifier *= 2;
        else if (unit.type === "naval" && s.form === "Republic") modifier *= 1.2;
        draft.modifiers[unit.name] = modifier * (s.alert ?? 1) * astralDoctrineModifier(draft.regime, unit.name);
      }
      if (astralMode) {
        // the fleet's shares carry no alert: the footing is applied when the standard hulls are set
        for (const unit of options.map.military.units) {
          if (unit.type !== "naval" && !ASTRAL_FLEET_UNIT_NAMES.has(unit.name)) continue;
          const table = stateModifier[unit.type as keyof typeof stateModifier] as Record<string, number> | undefined;
          let modifier = table?.[s.type ?? ""] ?? 1;
          if (unit.type === "naval" && s.form === "Republic") modifier *= 1.2;
          draft.fleetModifiers[unit.name] = modifier * astralDoctrineModifier(draft.regime, unit.name);
        }
      }
    });

    const getType = (cell: number) => {
      const b = cells.biome[cell];
      if (b >= 1 && b <= 4) return "nomadic";
      if (b === 7 || b === 8 || b === 9 || b === 12) return "wetland";
      if (cells.h[cell] >= 70) return "highland";
      return "generic";
    };

    function passUnitLimits(unit: MilitaryUnit, biome: number, state: number, culture: number, religion: number) {
      if (unit.biomes && !unit.biomes.includes(biome)) return false;
      if (unit.states && !unit.states.includes(state)) return false;
      if (unit.cultures && !unit.cultures.includes(culture)) return false;
      if (unit.religions && !unit.religions.includes(religion)) return false;
      return true;
    }

    // rural cells
    for (const i of cells.i) {
      if (!cells.pop[i]) continue;

      const biome = cells.biome[i];
      const state = cells.state[i];
      const culture = cells.culture[i];
      const religion = cells.religion[i];

      const stateObj = states[state];
      const draft = drafts.get(state);
      if (!state || stateObj.removed || !draft) continue;

      let modifier = cells.pop[i] / 100; // basic rural army in percentages
      if (culture !== stateObj.culture) modifier = stateObj.form === "Union" ? modifier / 1.2 : modifier / 2; // non-dominant culture
      if (religion !== cells.religion[stateObj.center])
        modifier = stateObj.form === "Theocracy" ? modifier / 2.2 : modifier / 1.4; // non-dominant religion
      if (cells.f[i] !== cells.f[stateObj.center])
        modifier = stateObj.type === "Naval" ? modifier / 1.2 : modifier / 1.8; // different landmass
      const type = getType(i);
      const cellDev = cells.development?.[i] ?? 0;
      const isSubjectCell =
        astralMode && (draft.regime === "stratified" || draft.regime === "alienDespotism") && cellDev <= 32;
      if (astralMode) {
        if (isSubjectCell) modifier *= 1.3;
        else if (draft.regime === "postScarcity" || cellDev >= POST_SCARCITY_DEVELOPMENT) modifier *= 0.65;
      }

      for (const unit of options.map.military.units) {
        const perc = +unit.rural;
        if (Number.isNaN(perc) || perc <= 0 || !draft.modifiers[unit.name]) continue;
        if (!passUnitLimits(unit, biome, state, culture, religion)) continue;
        const isFleet = unit.type === "naval" || (astralMode && ASTRAL_FLEET_UNIT_NAMES.has(unit.name));
        if (astralMode) {
          if (!isAstralUnitAllowed(unit, cellDev, false, false)) continue;
          if (isFleet) continue; // Astral fleets form at capitals and ports, not in rural space
        } else if (unit.type === "naval" && !cells.haven[i]) {
          continue; // only near-ocean cells create naval units in standard mode
        }

        const cellTypeMod =
          type === "generic"
            ? 1
            : cellTypeModifier[type as keyof typeof cellTypeModifier][
                unit.type as keyof (typeof cellTypeModifier)[keyof typeof cellTypeModifier]
              ]; // cell specific modifier
        const army = modifier * perc * cellTypeMod; // rural cell army
        const total = rn(army * draft.modifiers[unit.name] * options.map.units.population.scale); // total troops
        if (!total) continue;

        let [x, y] = p[i];
        let n = 0;

        // place naval/fleet units to sea or orbital anchorage
        if (isFleet) {
          const haven = cells.haven[i];
          if (unit.type === "naval" && haven) [x, y] = p[haven];
          n = 1;
        }

        draft.platoons.push({
          cell: i,
          a: total,
          t: total,
          x,
          y,
          u: unit.name,
          n,
          s: unit.separate,
          type: unit.type,
          unitName: unit.name
        });
      }
    }

    // burgs
    for (const b of pack.burgs) {
      if (!b.i || b.removed || !b.state || !b.population) continue;

      const biome = cells.biome[b.cell];
      const state = b.state;
      const culture = b.culture;
      const religion = cells.religion[b.cell];

      const stateObj = states[state];
      const draft = drafts.get(state);
      if (!draft) continue;
      let m = (b.population * options.map.units.population.urbanization.rate) / 100; // basic urban army in percentages
      if (b.capital) m *= 1.2; // capital has household troops
      if (culture !== stateObj.culture) m = stateObj.form === "Union" ? m / 1.2 : m / 2; // non-dominant culture
      if (religion !== cells.religion[stateObj.center]) m = stateObj.form === "Theocracy" ? m / 2.2 : m / 1.4; // non-dominant religion
      if (cells.f[b.cell] !== cells.f[stateObj.center]) m = stateObj.type === "Naval" ? m / 1.2 : m / 1.8; // different landmass
      const type = getType(b.cell);
      const cellDev = cells.development?.[b.cell] ?? 0;
      if (astralMode && (draft.regime === "postScarcity" || cellDev >= POST_SCARCITY_DEVELOPMENT)) {
        m *= 0.65;
      }

      for (const unit of options.map.military.units) {
        const perc = +unit.urban;
        if (Number.isNaN(perc) || perc <= 0 || !draft.modifiers[unit.name]) continue;
        if (!passUnitLimits(unit, biome, state, culture!, religion)) continue;
        const isFleet = unit.type === "naval" || (astralMode && ASTRAL_FLEET_UNIT_NAMES.has(unit.name));
        if (astralMode) {
          if (isFleet) continue; // Astral fleets are drafted per state from the polity's standard hulls
        } else if (unit.type === "naval" && (!b.port || !cells.haven[b.cell])) {
          continue; // only ports create naval units in standard mode
        }

        const mod =
          type === "generic"
            ? 1
            : burgTypeModifier[type as keyof typeof burgTypeModifier][
                unit.type as keyof (typeof burgTypeModifier)[keyof typeof burgTypeModifier]
              ]; // cell specific modifier
        const army = m * perc * mod; // urban cell army
        const total = rn(army * draft.modifiers[unit.name] * options.map.units.population.scale); // total troops
        if (!total) continue;

        let [x, y] = p[b.cell];
        let n = 0;

        // place naval/fleet units to sea or orbital anchorage
        if (isFleet) {
          const haven = cells.haven[b.cell];
          if (unit.type === "naval" && haven) [x, y] = p[haven];
          n = 1;
        }

        draft.platoons.push({
          cell: b.cell,
          a: total,
          t: total,
          x,
          y,
          u: unit.name,
          n,
          s: unit.separate,
          type: unit.type,
          unitName: unit.name
        });
      }
    }

    // Astral fleets: the polity's standard hulls, spent at its capital and shipyards (fleet-support plan §4.6)
    if (astralMode) {
      const populationScale = options.map.units.population.scale || 1;
      for (const s of valid) {
        const draft = drafts.get(s.i);
        if (!draft) continue;
        const fleetUnits = options.map.military.units.filter(
          unit => (unit.type === "naval" || ASTRAL_FLEET_UNIT_NAMES.has(unit.name)) && +unit.urban > 0
        );
        const homeports = (pack.burgs ?? []).filter(
          b =>
            b?.i && !b.removed && b.state === s.i && (b.capital || b.port) && (cells.development?.[b.cell] ?? 0) >= 34
        );
        if (!fleetUnits.length || !homeports.length) continue;

        const armyPower = sum(
          draft.platoons,
          platoon =>
            (platoon.a / populationScale) *
            this.branchPower(platoon.unitName) *
            astralTechPowerMultiplier(cells.development?.[platoon.cell] ?? 54)
        );
        const ledger = PolityEconomy.ofState(s, { armyNeed: armyPower * UPKEEP_COST });
        const fielded = ledger
          ? ledger.forces.fielded
          : establishmentOf(this.rootBillionsOfState(s.i)) * footingOf(s.alert);
        if (!(fielded > 0)) continue;

        const weights = homeports.map(b => Math.max(1, b.population ?? 0) * (b.capital ? 1.5 : 1));
        const weight = sum(weights);
        for (let index = 0; index < homeports.length; index++) {
          const b = homeports[index]!;
          const eligible = fleetUnits.filter(unit =>
            isAstralUnitAllowed(unit, cells.development?.[b.cell] ?? 0, true, true)
          );
          const shares = eligible.map(unit => (draft.fleetModifiers[unit.name] ?? 1) * (+unit.urban || 0));
          const share = sum(shares);
          if (!eligible.length || !(share > 0)) continue;
          const hulls = (fielded * weights[index]!) / weight;
          for (let j = 0; j < eligible.length; j++) {
            const unit = eligible[j]!;
            const ships = (hulls * shares[j]!) / share / hullsOfClass(unit.spaceClass!);
            if (ships < 0.005) continue;
            const haven = cells.haven[b.cell];
            const [x, y] = unit.type === "naval" && haven ? p[haven] : p[b.cell];
            const troops = rn(ships * SPACE_POPULATION_SCALE, 3);
            draft.platoons.push({
              cell: b.cell,
              a: troops,
              t: troops,
              x,
              y,
              u: unit.name,
              n: 1,
              s: unit.separate,
              type: unit.type,
              unitName: unit.name
            });
          }
        }
      }
    }

    Pack.markChanged(); // burgs may have changed hands since the run
    // conscripts the state cannot equip with their unit's goods serve as levies where they were raised
    const levyUnit = options.map.military.units.find(unit => unit.type === "levies");
    for (const [stateId, draft] of drafts) {
      const levyName = levyUnit?.name;
      const demand: Record<string, number> = {};
      for (const platoon of draft.platoons)
        demand[platoon.unitName] = (demand[platoon.unitName] || 0) + platoon.a / options.map.units.population.scale;
      const equipped = this.getEquipped(stateId, demand);
      const raised = new Map<number, Platoon>(); // levies by cell
      for (const platoon of draft.platoons) {
        const share = equipped[platoon.unitName] ?? 1;
        if (share >= 1) continue;
        const unequipped = rn(platoon.a - platoon.a * share, 3);
        platoon.a = platoon.t = rn(platoon.a - unequipped, 3);
        if (!levyName || !unequipped || !levyUnit) continue;
        const levy = raised.get(platoon.cell);
        if (levy) levy.a = levy.t = rn(levy.a + unequipped, 3);
        else {
          const [x, y] = p[platoon.cell];
          raised.set(platoon.cell, {
            cell: platoon.cell,
            a: unequipped,
            t: unequipped,
            x,
            y,
            u: levyName,
            n: 0,
            s: levyUnit.separate,
            type: levyUnit.type,
            unitName: levyUnit.name
          });
        }
      }
      draft.platoons = draft.platoons.filter(platoon => platoon.a).concat([...raised.values()]);
    }

    return new Map([...drafts].map(([stateId, draft]) => [stateId, draft.platoons]));
  }

  /** Merges a state's platoons into regiments, numbered and named after the `existing` ones */
  private form(
    platoons: Platoon[],
    s: State,
    existing: Regiment[] = [],
    portByProvince?: Map<number, number>
  ): Regiment[] {
    if (!platoons.length) return [];
    const expected = 6 * options.map.units.population.scale; // expected regiment size
    const first = Math.max(-1, ...existing.map(({ i }) => i)) + 1;
    const { cells } = pack;
    const stateProvIds = (s.provinces ?? []).filter(
      provId => provId && pack.provinces?.[provId] && !pack.provinces[provId].removed
    );
    const capitalProvId =
      cells.province?.[s.center] && stateProvIds.includes(cells.province[s.center])
        ? cells.province[s.center]
        : stateProvIds[0] || 0;

    const byProvince = new Map<number, Platoon[]>();
    for (const platoon of platoons) {
      let provId = cells.province?.[platoon.cell] || 0;
      if ((!provId || !stateProvIds.includes(provId)) && capitalProvId) provId = capitalProvId;
      if (!byProvince.has(provId)) byProvince.set(provId, []);
      byProvince.get(provId)!.push(platoon);
    }

    const sortedProvIds = Array.from(byProvince.keys()).sort((a, b) => {
      if (a === capitalProvId) return -1;
      if (b === capitalProvId) return 1;
      return a - b;
    });

    const regiments: Regiment[] = [];
    for (const provId of sortedProvIds) {
      const provPlatoons = byProvince.get(provId) ?? [];
      regiments.push(
        ...this.createRegimentsForProvince(provPlatoons, s, provId, first + regiments.length, expected, portByProvince)
      );
    }

    const roster = options.map.military.units;
    const allRegiments = existing.length ? [...existing, ...regiments] : regiments;
    const countByGroup = new Map<string, number>();
    for (const reg of existing) {
      const pId = reg.province ?? cells.province?.[reg.cell] ?? 0;
      const key = `${reg.n}|${pId}`;
      countByGroup.set(key, (countByGroup.get(key) ?? 0) + 1);
    }
    for (const regiment of regiments) {
      const pId = regiment.province ?? cells.province?.[regiment.cell] ?? 0;
      const key = `${regiment.n}|${pId}`;
      const existingBefore = existing.length
        ? allRegiments.filter(
            reg =>
              reg.n === regiment.n && (reg.province ?? cells.province?.[reg.cell] ?? 0) === pId && reg.i < regiment.i
          ).length
        : (countByGroup.get(key) ?? 0);
      if (!existing.length) countByGroup.set(key, existingBefore + 1);
      regiment.name = this.formatName(regiment, pId, existingBefore + 1);
      regiment.icon = this.getEmblem(regiment, roster);
      this.generateNote(regiment, s);
    }
    return regiments;
  }

  private createRegimentsForProvince(
    nodes: Platoon[],
    s: State,
    provId: number,
    first: number,
    expected: number,
    portByProvince?: Map<number, number>
  ): Regiment[] {
    const { cells } = pack;
    const { p } = cells;
    const mergeable = (n0: { n: number; s: number; u: string }, n1: { n: number; s: number; u: string }) =>
      n0.n === n1.n && ((!n0.s && !n1.s) || n0.u === n1.u); // merge only within the same domain: land with land, fleets with fleets
    if (!nodes.length) return [];
    nodes.sort((a, b) => a.a - b.a); // form regiments starting from cells with fewest troops
    const tree = quadtree(
      nodes,
      d => d.x,
      d => d.y
    );

    // add n0 to n1's ultimate parent
    const merge = (n0: Platoon, n1: Platoon) => {
      if (!n1.children) n1.children = [n0];
      else n1.children.push(n0);
      if (n0.children) {
        for (const n of n0.children) n1.children.push(n);
        n0.children = undefined;
      }
      n1.t += n0.t;
      n0.t = 0;
    };

    nodes.forEach(node => {
      tree.remove(node);
      const overlap = tree.find(node.x, node.y, 20);
      if (overlap?.t && mergeable(node, overlap)) {
        merge(node, overlap);
        return;
      }
      if (node.t > expected) return;
      const r = (expected - node.t) / (node.s ? 40 : 20); // search radius
      const match = findFirstInQuadtree(node.x, node.y, r, tree, c => c.t < expected && mergeable(node, c));
      if (match) merge(node, match);
    });

    // Astral fleets are one stack per province: separate fleet units would otherwise form one stack each
    if (isAstralMilitaryUnits(options.map.military.units)) {
      const fleet = nodes.find(node => node.n && node.t);
      if (fleet) {
        for (const node of nodes) {
          if (node === fleet || !node.n || !node.t) continue;
          merge(node, fleet);
        }
      }
    }

    // parse regiments data
    const unitTypes = this.getUnitTypes();
    const prov = provId && pack.provinces ? pack.provinces[provId] : undefined;
    const capitalCell = prov ? prov.center : s.center;
    const [capX, capY] = p[capitalCell];
    const provBurg =
      prov?.burg && pack.burgs
        ? pack.burgs[prov.burg]
        : cells.burg?.[capitalCell] && pack.burgs
          ? pack.burgs[cells.burg[capitalCell]]
          : undefined;

    const surviving = nodes.filter(n => n.t).sort((a, b) => b.t - a.t);
    const landCount = surviving.filter(n => !n.n).length;
    const fleetCount = surviving.filter(n => n.n).length;
    let landIdx = 0;
    let fleetIdx = 0;

    const regiments: Regiment[] = surviving.map((r, i) => {
      const u: Record<string, number> = {};
      u[r.u] = r.a;
      const unitOrigins: Record<string, string> = {};
      const composition: Record<string, Record<string, number>> = {};
      const addComposition = (platoon: Platoon) => {
        if (platoon.u !== platoon.unitName) unitOrigins[platoon.u] = platoon.unitName;
        composition[platoon.unitName] ??= {};
        const group = composition[platoon.unitName];
        group[platoon.u] = (group[platoon.u] ?? 0) + platoon.a;
      };
      addComposition(r);
      for (const n of r.children ?? []) {
        addComposition(n);
        u[n.u] = (u[n.u] ?? 0) + n.a;
      }

      let regCell = capitalCell;
      let regBx = capX;
      let regBy = capY;
      let regX = capX;
      let regY = capY;

      if (!r.n) {
        if (landIdx > 0) {
          const angle = ((landIdx - 1) * (2 * Math.PI)) / Math.max(landCount - 1, 1);
          regX = rn(capX + Math.cos(angle) * 10, 2);
          regY = rn(capY + Math.sin(angle) * 10, 2);
        }
        landIdx++;
      } else {
        let havenCell = provBurg?.port && cells.haven?.[provBurg.cell] ? cells.haven[provBurg.cell] : 0;
        if (!havenCell && provId && pack.burgs) {
          if (portByProvince) {
            havenCell = portByProvince.get(provId) ?? 0;
          } else {
            const portBurg = pack.burgs.find(
              b => b?.i && !b.removed && cells.province?.[b.cell] === provId && b.port && cells.haven?.[b.cell]
            );
            if (portBurg) havenCell = cells.haven[portBurg.cell];
          }
        }
        if (havenCell && u.fleet) {
          regCell = havenCell;
          regBx = p[havenCell][0];
          regBy = p[havenCell][1];
          regX = rn(regBx + fleetIdx * 6, 2);
          regY = rn(regBy + fleetIdx * 6, 2);
        } else {
          regCell = r.cell;
          regBx = r.x;
          regBy = r.y;
          const angle = (fleetIdx * (2 * Math.PI)) / Math.max(fleetCount, 1);
          regX = rn(regBx + Math.cos(angle) * 10, 2);
          regY = rn(regBy + Math.sin(angle) * 10, 2);
        }
        fleetIdx++;
      }

      const reg: Regiment = {
        i: first + i,
        a: r.t,
        cell: regCell,
        x: regX,
        y: regY,
        bx: regBx,
        by: regBy,
        u,
        unitOrigins: Object.keys(unitOrigins).length ? unitOrigins : undefined,
        composition: Object.keys(composition).length ? composition : undefined,
        rosterId: s.rosterId,
        n: r.n,
        name: "",
        icon: "",
        state: s.i,
        province: provId || undefined,
        tags: []
      };
      const exactU = { ...reg.u };
      const exactA = sum(Object.values(exactU));
      reconcileRegimentBlocks(reg, unitTypes);
      reg.u = exactU;
      reg.a = exactA;
      return reg;
    });

    return regiments;
  }

  /** The province a platoon belongs to, with the state's capital province as the fallback */
  private provinceOf(state: State, cell: number): number {
    const stateProvIds = (state.provinces ?? []).filter(
      provId => provId && pack.provinces?.[provId] && !pack.provinces[provId].removed
    );
    const capitalProvId =
      pack.cells.province?.[state.center] && stateProvIds.includes(pack.cells.province[state.center])
        ? pack.cells.province[state.center]
        : stateProvIds[0] || 0;
    const provId = pack.cells.province?.[cell] || 0;
    return !provId || !stateProvIds.includes(provId) ? capitalProvId : provId;
  }

  getDefaultOptions() {
    const units = [
      {
        icon: "ΓÜö∩╕Å",
        name: "infantry",
        rural: 0.25,
        urban: 0.2,
        crew: 1,
        power: 1,
        type: "melee",
        separate: 0
      },
      {
        icon: "≡ƒÅ╣",
        name: "archers",
        rural: 0.12,
        urban: 0.2,
        crew: 1,
        power: 1,
        type: "ranged",
        separate: 0
      },
      {
        icon: "≡ƒÉ┤",
        name: "cavalry",
        rural: 0.12,
        urban: 0.03,
        crew: 2,
        power: 2,
        type: "mounted",
        separate: 0
      },
      {
        icon: "≡ƒÆú",
        name: "artillery",
        rural: 0,
        urban: 0.03,
        crew: 8,
        power: 12,
        type: "machinery",
        separate: 0
      },
      {
        icon: "≡ƒîè",
        name: "fleet",
        rural: 0,
        urban: 0.015,
        crew: 100,
        power: 50,
        type: "naval",
        separate: 1
      }
    ];
    return units.map(unit => ({ ...unit, icon: Icons.glyph(unit.icon) }));
  }

  getRoster(polity: { rosterId?: string; stateRosterId?: string }): ResolvedRoster | undefined {
    try {
      const content = currentContent()?.content;
      if (!content) return undefined;
      const rosterId = polity.rosterId || polity.stateRosterId || content.defaultRoster || "commonBase";
      return content.rosters[rosterId] || content.rosters[content.defaultRoster] || Object.values(content.rosters)[0];
    } catch {
      return undefined;
    }
  }

  /** Mean development of the map's settled cells, sampled to stay cheap; branches use it for class variants. */
  private getMapDevelopment(): number {
    try {
      const values = pack.cells?.development;
      if (!values?.length) return 100;
      const sample = this.developmentSample;
      if (sample.cells === values && sample.calls++ % 50 !== 0) return sample.value;
      let total = 0;
      let count = 0;
      for (let i = 0; i < values.length; i += 32) {
        const value = values[i] ?? 0;
        if (value <= 0) continue;
        total += value;
        count++;
      }
      sample.cells = values;
      sample.value = count ? total / count : 100;
      return sample.value;
    } catch {
      return 100;
    }
  }

  getUnitTypes(): Record<string, UnitType> {
    const units = options.map.military?.units ?? [];
    if (isAstralMilitaryUnits(units)) upgradeAstralUnits(units);
    const generic = genericUnitTypes(units, this.getMapDevelopment());
    let types: Record<string, UnitType>;
    try {
      const content = currentContent()?.content;
      // roster content wins where the id exists, so old maps keep their stats; generic branches fill the rest
      types = { ...generic, ...(content?.unitTypes ?? {}) };
    } catch {
      types = generic;
    }
    return powerTierMax() > 0 ? { ...types, ...championUnitTypes() } : types;
  }

  getCategory(unitId: string): MilitaryCategory {
    return getCategoryForUnit(unitId, this.getUnitTypes());
  }

  getCategoryCount(reg: Regiment, cat: MilitaryCategory): number {
    let count = 0;
    const unitTypes = this.getUnitTypes();
    for (const [unitId, men] of Object.entries(reg.u ?? {})) {
      if (getCategoryForUnit(unitId, unitTypes) === cat) {
        count += men;
      }
    }
    return count;
  }

  getName(r: Regiment, regiments: Regiment[]) {
    const provId = r.province ?? pack.cells.province?.[r.cell] ?? 0;
    const rank =
      regiments.filter(
        reg => reg.n === r.n && (reg.province ?? pack.cells.province?.[reg.cell] ?? 0) === provId && reg.i < r.i
      ).length + 1;
    return this.formatName(r, provId, rank);
  }

  private formatName(r: Regiment, provId: number, rank: number): string {
    const cells = pack.cells;
    const prov = provId && pack.provinces ? pack.provinces[provId] : undefined;
    const proper = prov
      ? prov.name
      : pack.states?.[r.state]?.name || (cells.burg?.[r.cell] && pack.burgs?.[cells.burg[r.cell]]?.name) || null;
    const number = nth(rank);
    let form = r.n ? "Fleet" : "Regiment";
    if (isAstralMilitaryUnits(options.map.military?.units)) {
      if (r.n) {
        const sorted = Object.entries(r.u ?? {}).sort((a, b) => b[1] - a[1]);
        const mainCat = sorted.length ? this.getCategory(sorted[0][0]) : "naval";
        if (mainCat === "monster") form = "Capital Armada";
        else if (mainCat === "artillery") form = "Cruiser Squadron";
        else if (mainCat === "cavalry") form = "Strike Flotilla";
        else form = "Void Fleet";
      } else {
        const state = pack.states?.[r.state];
        const regime = state ? classifyAstralRegime(pack.cultures?.[state.culture ?? 0]) : "standardSciFi";
        if (regime === "postScarcity") form = "Sentinel Cohort";
        else if (regime === "stratified") form = "Subject Legion";
        else if (regime === "alienDespotism") form = "Swarm Host";
        else form = "Defense Garrison";
      }
    }
    return `${number}${proper ? ` (${proper}) ` : ` `}${form}`;
  }

  /** Troops a headcount stands for; the fork stores troops, not population points */
  getTroops(troops = 0): number {
    return Math.ceil(rn(troops, 3));
  }

  /**
   * Share of each unit's conscripts what the state consumes of its goods equips; 1 with no goods or
   * before the run. A non-market polity always equips in full: its systems buy only the cheapest
   * good per need, so consumption says nothing about readiness.
   */
  getEquipped(stateId: number, demand: Record<string, number>): Record<string, number> {
    const units = options.map.military.units;
    if (effectiveEconomyMode(pack.states[stateId]) !== "market")
      return Object.fromEntries(units.map(unit => [unit.name, 1]));
    const consumed = Accounts.getConsumption(stateId);
    const goodsOf = (unit: MilitaryUnit) => (unit.goods ?? []).flatMap(goodId => Goods.get(goodId) ?? []);
    const needing = (goodId: number) => sum(units, unit => (unit.goods?.includes(goodId) ? demand[unit.name] || 0 : 0));

    const equipped: Record<string, number> = {};
    for (const unit of units) {
      const troops = demand[unit.name] || 0;
      const goods = goodsOf(unit);
      if (!troops || !goods.length || !pack.deals?.length) {
        equipped[unit.name] = 1;
        continue;
      }
      const kits = sum(goods, good => {
        const stock = (consumed[good.i] || 0) * EQUIPMENT * (good.demandCoverage?.military || 1);
        return (stock * troops) / needing(good.i);
      });
      equipped[unit.name] = Math.min(1, kits / troops);
    }
    return equipped;
  }

  /** A state's upkeep, 0 (powerless) to 1 (fully kept); 1 before the run or levying nothing */
  getUpkeep(stateId: number): number {
    const state = pack.states[stateId];
    if (!state) return 1;
    if (effectiveEconomyMode(state) !== "market") {
      const military = PolityEconomy.ofState(state)?.effective.military ?? state.economy.command?.effective?.military;
      return military !== undefined ? Math.min(1, military / this.getUpkeepNeed(stateId)) : 1;
    }
    if (!levies(state) || !pack.deals?.length) return 1;
    if (!options.map.units?.population || !options.map.military?.units) return 1; // a stripped table cannot measure upkeep
    const need = this.getUpkeepNeed(stateId);
    return need ? Math.min(1, state.economy.spent.military / need) : 1;
  }

  /**
   * The military spending a day that keeps a state's forces in full: the army by its power, an
   * Astral fleet by the standard hulls its worlds base and its priority pays for.
   */
  getUpkeepNeed(stateId: number): number {
    const state = pack.states?.[stateId];
    const fleet = fleetHulls(state?.military ?? [], this.getUnitTypes());
    const base = (fleet.hulls > 0 ? this.getArmyPower(stateId) : this.getNominalPower(stateId)) * UPKEEP_COST;
    if (!state || fleet.hulls === 0) return base;
    const ledger = PolityEconomy.ofState(state, { armyNeed: base });
    if (!ledger) {
      // market-mode Astral fleets: no priority to pay them, so the worlds alone bound them
      const establishment = establishmentOf(this.rootBillionsOfState(stateId));
      return base + fleetUpkeep(establishment * footingOf(state.alert), establishment);
    }
    return base + fleetUpkeep(ledger.forces.fielded, ledger.forces.establishment);
  }

  /** The army's battle power: troops × unit power over the whole of its land forces */
  private getArmyPower(stateId: number): number {
    return sum(pack.states[stateId]?.military ?? [], regiment => (regiment.n ? 0 : this.getTroopsPower(regiment)));
  }

  /** The battle power one population point of a branch stands for */
  private branchPower(name: string): number {
    return +(options.map.military.units.find(unit => unit.name === name)?.power ?? 1) || 0;
  }

  /** Σ √(system people ÷ 1 billion) over a state's systems, for fleets a ledger does not cover */
  private rootBillionsOfState(stateId: number): number {
    const burgs = (pack.burgs ?? []).filter(burg => burg?.i && !burg.removed && burg.state === stateId);
    return rootBillions(burgs.map(burg => peopleOf(burg)));
  }

  /** How strongly a state's forces fight for their upkeep: it multiplies their power in battle */
  getBattleUpkeep(stateId: number): number {
    return Math.max(MIN_UPKEEP, this.getUpkeep(stateId));
  }

  /** Formation readiness × battle upkeep: the multiplier a regiment takes into a fight. */
  getBattleMultiplier(regiment: Regiment): number {
    const formations = pack.states?.[regiment.state]?.formations ?? [];
    let readiness = regiment.formationReadiness;
    if (readiness === undefined && regiment.formationId !== undefined) {
      let formation = formations.find(candidate => candidate.i === regiment.formationId);
      for (let guard = 0; formation?.parent !== undefined && guard < 16; guard++) {
        const parent = formation.parent;
        formation = formations.find(candidate => candidate.i === parent);
      }
      readiness = formation?.readiness;
    }
    return (readiness ?? 1) * this.getBattleUpkeep(regiment.state);
  }

  /** Reconcile Astral formation containers after casualties or manual edits. */
  refreshFormations(stateIds?: number[]): void {
    const states = stateIds
      ? stateIds.map(id => pack.states?.[id]).filter((state): state is State => Boolean(state?.i && !state.removed))
      : pack.states.filter(state => Boolean(state?.i && !state.removed));
    this.refreshAstralFormations(states);
  }

  /**
   * Battle upkeep through Living World seasons: a funded treasury holds the
   * line (0.5 at worst), but a bankrupt state's underfunded forces melt toward
   * `MIN_UPKEEP`.
   */
  getLivingBattleUpkeep(stateId: number): number {
    const upkeep = this.getUpkeep(stateId) * stateEconomyModifiers(stateId).upkeep; // ┬º5.2: a martial ruler keeps troops keen
    const funded = Number(pack.states[stateId]?.economy?.treasury ?? 0) > 0;
    return funded ? minmax(upkeep, 0.5, 1.15) : Math.max(MIN_UPKEEP, upkeep);
  }

  /**
   * Spare equipment kits of a trade good (┬º4.3): a day's consumption scaled by
   * `EQUIPMENT` and military coverage, minus every fielded block whose type
   * needs the good. `Infinity` before the run or where the good is not traded.
   */
  getEquipmentSpare(stateId: number, goodName: string, requires: (typeId: string) => boolean): number {
    if (!pack.deals?.length) return Infinity;
    const good = options.map.goods?.find(entry => entry.name === goodName);
    if (!good) return Infinity; // the good is not traded on this map: no gate
    const consumed = Accounts.getConsumption(stateId)[good.i] || 0;
    const kits = consumed * EQUIPMENT * (good.demandCoverage?.military || 1);
    const fielded = sum(pack.states[stateId]?.military ?? [], regiment =>
      sum(regiment.units ?? [], block => (block.hp > 0 && requires(block.type) ? 1 : 0))
    );
    return kits - fielded;
  }

  /** The state's forces' battle power: troops ├ù unit power ├ù battle upkeep */
  getPower(stateId: number): number {
    return this.getNominalPower(stateId) * this.getBattleUpkeep(stateId);
  }

  /** A regiment's battle power: troops ├ù unit power ├ù its state's battle upkeep */
  getRegimentPower(regiment: Regiment): number {
    return this.getTroopsPower(regiment) * this.getBattleUpkeep(regiment.state);
  }

  private getNominalPower(stateId: number): number {
    return sum(pack.states[stateId]?.military ?? [], regiment => this.getTroopsPower(regiment));
  }

  /** Unit power over the regiment's headcount, read as population points the way the budget counts */
  private getTroopsPower(regiment: Regiment): number {
    const scale = options.map.units.population.scale || 1;
    const units = options.map.military.units;
    const astralMode = isAstralMilitaryUnits(units);
    const techMult = astralMode ? astralTechPowerMultiplier(pack.cells?.development?.[regiment.cell] ?? 54) : 1;

    const powerOf = (origin: string | undefined, unitKey: string, count: number): number => {
      if (!count) return 0;
      let matched = origin ? units.find(u => u.name === origin) : undefined;
      if (!matched) matched = units.find(u => u.name === unitKey);
      if (!matched) {
        const cat = this.getCategory(unitKey);
        matched = units.find(u => {
          if (cat === "spellcaster")
            return u.type === "magical" || u.name === "spellcasters" || u.type === "ranged" || u.name === "archers";
          if (cat === "monster")
            return u.type === "armored" || u.name === "monsters" || u.type === "melee" || u.name === "infantry";
          if (cat === "melee") return u.type === "melee" || u.name === "infantry";
          if (cat === "ranged") return u.type === "ranged" || u.name === "archers";
          if (cat === "cavalry") return u.type === "mounted" || u.name === "cavalry";
          if (cat === "artillery") return u.type === "machinery" || u.name === "artillery";
          if (cat === "naval") return u.type === "naval" || u.name === "fleet";
          return false;
        });
      }
      return (count / scale) * (+(matched?.power ?? 1) || 0);
    };

    const composition = regiment.composition;
    const total = composition
      ? sum(Object.entries(composition), ([origin, group]) =>
          sum(Object.entries(group), ([unitKey, count]) => powerOf(origin, unitKey, count))
        )
      : sum(Object.entries(regiment.u ?? {}), ([unitKey, count]) =>
          powerOf(regiment.unitOrigins?.[unitKey], unitKey, count)
        );

    return total * techMult * (regiment.formationReadiness ?? 1);
  }

  /** Ships across the named regiments of a state, or across all its fleets when none are named */
  getFleetShips(stateId: number, regimentIds?: readonly number[]): number {
    const military = pack.states?.[stateId]?.military ?? [];
    const regiments = regimentIds ? military.filter(regiment => regimentIds.includes(regiment.i)) : military;
    return fleetHulls(regiments, this.getUnitTypes()).ships;
  }

  // utilize si function to make regiment total text fit regiment box
  getTotal(reg: { a: number; n?: number }) {
    // an Astral fleet counts ships, ten troop points to a ship
    const fleet = reg.n && isAstralMilitaryUnits(options.map.military?.units);
    const count = fleet ? Math.round(reg.a / SPACE_POPULATION_SCALE) : this.getTroops(reg.a); // whole men or ships
    return count > (reg.n ? 999 : 99999) ? si(count) : count;
  }

  generateNote(r: Regiment, s: State) {
    const cells = pack.cells;
    const provId = r.province ?? cells.province?.[r.cell] ?? 0;
    const prov = provId && pack.provinces ? pack.provinces[provId] : undefined;
    const base =
      cells.burg?.[r.cell] && pack.burgs?.[cells.burg[r.cell]]
        ? pack.burgs[cells.burg[r.cell]].name
        : prov?.burg && pack.burgs?.[prov.burg]
          ? pack.burgs[prov.burg].name
          : prov
            ? prov.fullName
            : null;
    const isAstral = isAstralMilitaryUnits(options.map.military?.units);
    const station = base ? `${r.name} is ${r.n ? (isAstral ? "docked at" : "based") : "stationed"} in ${base}. ` : "";

    const composition = r.a
      ? Object.keys(r.u)
          .map(t => `ΓÇö ${t}: ${r.u[t as keyof typeof r.u]}`)
          .join("\r\n")
      : null;
    const cal = options.map.lore?.calendar ?? { year: 1000, era: "AE", eraShort: "AE" };
    const label = isAstral && r.n ? "Fleet" : "Regiment";
    const troops = composition ? `\r\n\r\n${label} composition in ${cal.year} ${cal.eraShort}:\r\n${composition}.` : "";

    const campaign = s.campaigns ? ra(s.campaigns) : null;
    const year = campaign
      ? rand(campaign.start, campaign.end || cal.year)
      : gauss(cal.year - 100, 150, 1, cal.year - 6);
    const conflict = campaign ? ` during the ${campaign.name}` : "";
    r.note = `${label} was ${isAstral && r.n ? "commissioned" : "formed"} in ${year} ${cal.era}${conflict}. ${station}${troops}`;
  }

  /** Rename a regiment, addressed by its state and its own id */
  rename(stateId: number, regimentId: number, name: string): void {
    this.living(stateId, regimentId).name = requireName(name);
  }

  /** Disband a regiment, addressed by its state and its own id */
  remove(stateId: number, regimentId: number): void {
    const regiment = this.living(stateId, regimentId);
    const military = pack.states[stateId].military!;
    military.splice(military.indexOf(regiment), 1);
  }

  /** Raise an empty regiment of a state at a map point, a fleet on water; returns its id */
  add(stateId: number, x: number, y: number): number {
    const state = pack.states[stateId];
    if (!stateId || !state || state.removed) throw new Error(`State ${stateId} does not exist`);
    const cell = Pack.requireCell(x, y);
    const [cx, cy] = pack.cells.p[cell];
    state.military ??= [];
    const military = state.military;
    const i = military.length ? Math.max(...military.map(regiment => regiment.i)) + 1 : 0;
    const provId = pack.cells.province?.[cell] || undefined;
    const regiment: Regiment = {
      a: 0,
      cell,
      province: provId,
      i,
      n: +(pack.cells.h[cell] < 20),
      u: {},
      x: cx,
      y: cy,
      bx: cx,
      by: cy,
      state: stateId,
      icon: Icons.glyph("≡ƒ¢í∩╕Å"),
      name: "",
      t: 0,
      s: 0,
      type: "",
      tags: []
    };
    regiment.name = this.getName(regiment, military);
    military.push(regiment);
    this.generateNote(regiment, state);
    return i;
  }

  /** Set a regiment's troops by unit name, such as { spear: 800, archers: 200 }; the total and blocks follow */
  setUnits(stateId: number, regimentId: number, units: Record<string, number>): void {
    const regiment = this.living(stateId, regimentId);
    if (typeof units !== "object" || units === null || Array.isArray(units))
      throw new Error("Units are an object of unit names and troop numbers");
    for (const [name, count] of Object.entries(units)) {
      if (typeof count !== "number" || !Number.isFinite(count) || count < 0)
        throw new Error(`The number of ${name} must be a non-negative number`);
    }
    regiment.u = { ...units };
    delete regiment.unitOrigins;
    delete regiment.composition;
    const exactU = { ...regiment.u };
    const exactA = sum(Object.values(exactU));
    reconcileRegimentBlocks(regiment, this.getUnitTypes());
    regiment.u = exactU;
    regiment.a = exactA;
  }

  /** Whether a formation belongs to the fleet (ships) or the army (ground troops). */
  private formationFleet(state: State, formation: Formation): boolean {
    if (formation.echelon === "fleet" || formation.echelon === "strikeGroup") return true;
    if (formation.echelon === "army" || formation.echelon === "combinedArmsGroup" || formation.echelon === "garrison")
      return false;
    const formations = state.formations ?? [];
    let top = formation;
    for (let guard = 0; top.parent !== undefined && guard < 16; guard++) {
      const parent = formations.find(candidate => candidate.i === top.parent);
      if (!parent) break;
      top = parent;
    }
    return top.echelon === "fleet" || top.echelon === "strikeGroup";
  }

  /** Set a formation component's exact composition and rebuild its unlimited battle blocks. */
  private applyFormationComposition(regiment: Regiment, units: Record<string, number>): void {
    const next: Record<string, number> = {};
    for (const [unit, count] of Object.entries(units)) {
      const value = rn(count, 3);
      if (value > 0) next[unit] = value;
    }
    regiment.u = next;
    delete regiment.unitOrigins;
    delete regiment.composition;
    const exactU = { ...regiment.u };
    const exactA = sum(Object.values(exactU));
    reconcileRegimentBlocks(regiment, this.getUnitTypes(), Number.MAX_SAFE_INTEGER);
    regiment.u = exactU;
    regiment.a = exactA;
  }

  private formationRawForces(regiments: readonly Regiment[]): Record<string, number> {
    const totals: Record<string, number> = {};
    for (const regiment of regiments) {
      for (const [unit, count] of Object.entries(regiment.u ?? {})) {
        if (count > 0) totals[unit] = (totals[unit] ?? 0) + count;
      }
    }
    return totals;
  }

  /** Validate and convert display counts (ships for fleets, men for ground) to component points. */
  private convertDisplayForces(forces: Record<string, number>, fleet: boolean): Record<string, number> {
    const branches = new Map((options.map.military?.units ?? []).map(unit => [unit.name, unit]));
    const converted: Record<string, number> = {};
    for (const [unitName, count] of Object.entries(forces)) {
      if (typeof count !== "number" || !Number.isFinite(count) || count < 0)
        throw new Error(`The number of ${unitName} must be a non-negative number`);
      if (!(count > 0)) continue;
      const unit = branches.get(unitName);
      if (!unit) throw new Error(`Unit ${unitName} does not exist`);
      if (isFleetBranch(unit) !== fleet) throw new Error(`${unitName} is not a ${fleet ? "fleet" : "ground"} branch`);
      converted[unitName] = rn(fleet ? count * SPACE_POPULATION_SCALE : count, 3);
    }
    return converted;
  }

  /** The first direct component of a formation, created or consolidated when missing. */
  private ensureFormationBase(state: State, formation: Formation, fleet: boolean, name?: string): Regiment {
    formation.regimentIds ??= [];
    state.military ??= [];
    const military = state.military;
    const direct: Regiment[] = [];
    for (const id of formation.regimentIds) {
      const regiment = military.find(candidate => candidate.i === id);
      if (regiment) direct.push(regiment);
    }
    if (direct.length) {
      const [base, ...rest] = direct;
      if (rest.length) {
        const merged = { ...base.u };
        for (const other of rest) {
          for (const [unit, count] of Object.entries(other.u ?? {})) {
            if (count > 0) merged[unit] = (merged[unit] ?? 0) + count;
          }
        }
        this.applyFormationComposition(base, merged);
        const removed = new Set(rest.map(regiment => regiment.i));
        state.military = military.filter(regiment => !removed.has(regiment.i));
        formation.regimentIds = formation.regimentIds.filter(id => !removed.has(id));
      }
      return base;
    }
    const system = pack.burgs?.[formation.stationSystem] ?? pack.burgs?.[formation.homeSystem];
    if (!system?.i || system.removed) throw new Error(`System ${formation.stationSystem} does not exist`);
    const i = military.length ? Math.max(...military.map(regiment => regiment.i)) + 1 : 0;
    const regiment: Regiment = {
      i,
      a: 0,
      cell: system.cell,
      x: system.x,
      y: system.y,
      bx: system.x,
      by: system.y,
      province: pack.cells?.province?.[system.cell] || undefined,
      u: {},
      rosterId: state.rosterId,
      n: fleet ? 1 : 0,
      name: name ?? formation.name,
      icon: formation.icon,
      state: state.i,
      formationId: formation.i,
      formationReadiness: formation.readiness ?? 1,
      tags: []
    };
    this.applyFormationComposition(regiment, {});
    military.push(regiment);
    formation.regimentIds.push(i);
    return regiment;
  }

  /** A formation's totals by type, in ships for fleets and men for ground forces. */
  getFormationForces(stateId: number, formationId: number): Record<string, number> {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    const formations = state.formations ?? [];
    const military = state.military ?? [];
    const components = formationComponentIds(formation, formations)
      .map(id => military.find(regiment => regiment.i === id))
      .filter((regiment): regiment is Regiment => Boolean(regiment));
    const raw = this.formationRawForces(components);
    const types = new Map((options.map.military?.units ?? []).map(unit => [unit.name, unit]));
    const fleetFallback = this.formationFleet(state, formation);
    const result: Record<string, number> = {};
    for (const [unitName, count] of Object.entries(raw)) {
      const unit = types.get(unitName);
      const fleet = unit ? isFleetBranch(unit) : fleetFallback;
      result[unitName] = fleet ? rn(count / SPACE_POPULATION_SCALE, 4) : rn(count, 4);
    }
    return result;
  }

  /** Set a top-level formation's totals by type (ships for fleets, men for ground); group shares stay. */
  setFormationForces(stateId: number, formationId: number, forces: Record<string, number>): void {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    if (formation.parent !== undefined) throw new Error("Edit totals on the top-level formation");
    const fleet = this.formationFleet(state, formation);
    const target = this.convertDisplayForces(forces, fleet);
    const formations = state.formations ?? [];
    const military = state.military ?? [];
    const all = formationComponentIds(formation, formations)
      .map(id => military.find(regiment => regiment.i === id))
      .filter((regiment): regiment is Regiment => Boolean(regiment));
    const totalRaw = this.formationRawForces(all);
    const direct = (formation.regimentIds ?? [])
      .map(id => military.find(regiment => regiment.i === id))
      .filter((regiment): regiment is Regiment => Boolean(regiment));
    const directRaw = this.formationRawForces(direct);
    const allocated: Record<string, number> = {};
    for (const [unit, count] of Object.entries(totalRaw)) {
      const remainder = count - (directRaw[unit] ?? 0);
      if (remainder > 1e-6) allocated[unit] = remainder;
    }
    const baseRaw: Record<string, number> = {};
    for (const unit of new Set([...Object.keys(target), ...Object.keys(allocated)])) {
      const value = (target[unit] ?? 0) - (allocated[unit] ?? 0);
      if (value < -1e-6) throw new Error(`The ${unit} in groups exceed the formation total`);
      if (value > 0) baseRaw[unit] = value;
    }
    const base = this.ensureFormationBase(state, formation, fleet, formation.name);
    this.applyFormationComposition(base, baseRaw);
  }

  /** Create a combined arms or strike group under a top-level formation, taking its forces from the unassigned pool. */
  addFormationGroup(
    stateId: number,
    formationId: number,
    kind: "combinedArmsGroup" | "strikeGroup",
    name: string,
    forces: Record<string, number>
  ): number {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    if (formation.parent !== undefined) throw new Error("Create groups on the top-level formation");
    const fleet = kind === "strikeGroup";
    const raw = this.convertDisplayForces(forces, fleet);
    if (!Object.keys(raw).length) throw new Error("A group needs at least one unit");
    state.formations ??= [];
    const formations = state.formations;
    const groups = formations.filter(candidate => candidate.parent === formationId && isFormationGroup(candidate));
    const label = requireName(
      name?.trim() || `${nth(groups.length + 1)} ${fleet ? "Strike Group" : "Combined Arms Group"}`
    );
    const base = this.ensureFormationBase(state, formation, this.formationFleet(state, formation), formation.name);
    const baseRaw = { ...base.u };
    for (const [unit, count] of Object.entries(raw)) {
      const available = baseRaw[unit] ?? 0;
      if (available + 1e-6 < count) {
        const labelUnit = options.map.military?.units.find(candidate => candidate.name === unit)?.name ?? unit;
        throw new Error(`Not enough unassigned ${labelUnit} in ${formation.name}`);
      }
      const left = available - count;
      if (left > 1e-6) baseRaw[unit] = left;
      else delete baseRaw[unit];
    }
    this.applyFormationComposition(base, baseRaw);
    const system = pack.burgs?.[formation.stationSystem] ?? pack.burgs?.[formation.homeSystem];
    if (!system?.i || system.removed) throw new Error(`System ${formation.stationSystem} does not exist`);
    const groupFormationId = formations.length ? Math.max(...formations.map(candidate => candidate.i)) + 1 : 0;
    state.military ??= [];
    const military = state.military;
    const regimentId = military.length ? Math.max(...military.map(regiment => regiment.i)) + 1 : 0;
    const regiment: Regiment = {
      i: regimentId,
      a: 0,
      cell: system.cell,
      x: system.x,
      y: system.y,
      bx: system.x,
      by: system.y,
      province: pack.cells?.province?.[system.cell] || undefined,
      u: {},
      rosterId: state.rosterId,
      n: fleet ? 1 : 0,
      name: label,
      icon: "",
      state: state.i,
      formationId: groupFormationId,
      formationReadiness: formation.readiness ?? 1,
      tags: []
    };
    this.applyFormationComposition(regiment, raw);
    regiment.icon = this.getEmblem(regiment, options.map.military.units);
    const group: Formation = {
      i: groupFormationId,
      state: state.i,
      theater: formation.theater,
      parent: formation.i,
      echelon: kind,
      role: fleet ? "strike" : "frontier",
      name: label,
      icon: fleet ? Icons.glyph("??") : Icons.glyph("???"),
      homeSystem: formation.homeSystem,
      stationSystem: formation.stationSystem,
      regimentIds: [regimentId],
      childIds: [],
      readiness: formation.readiness ?? 1,
      ...(formation.posture !== undefined ? { posture: formation.posture } : {}),
      ...(formation.since !== undefined ? { since: formation.since } : {}),
      ...(formation.supply !== undefined ? { supply: formation.supply } : {}),
      ...(formation.deploySystem !== undefined ? { deploySystem: formation.deploySystem } : {})
    };
    military.push(regiment);
    formations.push(group);
    formation.childIds ??= [];
    formation.childIds.push(groupFormationId);
    return groupFormationId;
  }

  /** Edit a group's name and counts; the difference moves between it and the formation's unassigned pool. */
  setFormationGroup(
    stateId: number,
    formationId: number,
    groupId: number,
    forces: Record<string, number>,
    name?: string
  ): void {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    const formations = state.formations ?? [];
    const group = formations.find(
      candidate => candidate.i === groupId && candidate.parent === formationId && isFormationGroup(candidate)
    );
    if (!group) throw new Error(`Group ${groupId} is not in formation ${formationId}`);
    const fleet = group.echelon === "strikeGroup";
    const target = this.convertDisplayForces(forces, fleet);
    if (!Object.keys(target).length) throw new Error("A group needs at least one unit");
    const military = state.military ?? [];
    const oldComponents = (group.regimentIds ?? [])
      .map(id => military.find(regiment => regiment.i === id))
      .filter((regiment): regiment is Regiment => Boolean(regiment));
    const oldRaw = this.formationRawForces(oldComponents);
    const base = this.ensureFormationBase(state, formation, this.formationFleet(state, formation), formation.name);
    const baseRaw = { ...base.u };
    for (const unit of new Set([...Object.keys(target), ...Object.keys(oldRaw)])) {
      const delta = (target[unit] ?? 0) - (oldRaw[unit] ?? 0);
      const value = (baseRaw[unit] ?? 0) - delta;
      if (value < -1e-6) {
        const labelUnit = options.map.military?.units.find(candidate => candidate.name === unit)?.name ?? unit;
        throw new Error(`Not enough unassigned ${labelUnit} in ${formation.name}`);
      }
      if (value > 1e-6) baseRaw[unit] = value;
      else delete baseRaw[unit];
    }
    this.applyFormationComposition(base, baseRaw);
    const component = this.ensureFormationBase(state, group, fleet, group.name);
    this.applyFormationComposition(component, target);
    if (name?.trim()) {
      const label = requireName(name);
      group.name = label;
      component.name = label;
    }
  }

  /** Remove a group, returning its forces to the formation's unassigned pool. */
  removeFormationGroup(stateId: number, formationId: number, groupId: number): void {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    const formations = state.formations ?? [];
    const group = formations.find(
      candidate => candidate.i === groupId && candidate.parent === formationId && isFormationGroup(candidate)
    );
    if (!group) throw new Error(`Group ${groupId} is not in formation ${formationId}`);
    const military = state.military ?? [];
    const components = (group.regimentIds ?? [])
      .map(id => military.find(regiment => regiment.i === id))
      .filter((regiment): regiment is Regiment => Boolean(regiment));
    const raw = this.formationRawForces(components);
    const base = this.ensureFormationBase(state, formation, this.formationFleet(state, formation), formation.name);
    const baseRaw = { ...base.u };
    for (const [unit, count] of Object.entries(raw)) baseRaw[unit] = (baseRaw[unit] ?? 0) + count;
    this.applyFormationComposition(base, baseRaw);
    const removedRegiments = new Set(components.map(regiment => regiment.i));
    state.military = military.filter(regiment => !removedRegiments.has(regiment.i));
    state.formations = formations.filter(candidate => candidate.i !== groupId);
    formation.childIds = (formation.childIds ?? []).filter(id => id !== groupId);
  }

  /** Create a hero team (3–7 living figures fielded as champion blocks) under a top-level formation. */
  addFormationTeam(stateId: number, formationId: number, name: string, memberIds: number[]): number {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    if (formation.parent !== undefined) throw new Error("Create teams on the top-level formation");
    if (!this.getUnitTypes()[championUnitTypeId(0)]) throw new Error("Hero teams require a setting with powers");
    state.formations ??= [];
    const formations = state.formations;
    const teams = formations.filter(candidate => candidate.parent === formationId && isHeroTeam(candidate));
    const members = this.teamMembers(state, undefined, memberIds);
    const label = requireName(name?.trim() || `${nth(teams.length + 1)} Hero Team`);
    const system = pack.burgs?.[formation.stationSystem] ?? pack.burgs?.[formation.homeSystem];
    if (!system?.i || system.removed) throw new Error(`System ${formation.stationSystem} does not exist`);

    const teamFormationId = formations.length ? Math.max(...formations.map(candidate => candidate.i)) + 1 : 0;
    state.military ??= [];
    const military = state.military;
    const regimentId = military.length ? Math.max(...military.map(regiment => regiment.i)) + 1 : 0;
    const icon = Icons.glyph("\u2605");
    const regiment: Regiment = {
      i: regimentId,
      a: 0,
      cell: system.cell,
      x: system.x,
      y: system.y,
      bx: system.x,
      by: system.y,
      province: pack.cells?.province?.[system.cell] || undefined,
      u: {},
      rosterId: state.rosterId,
      n: 0,
      name: label,
      icon,
      state: state.i,
      formationId: teamFormationId,
      formationReadiness: formation.readiness ?? 1,
      crew: members.map(member => member.i),
      tags: ["hero_team"]
    };
    this.setTeamBlocks(regiment, members);
    const team: Formation = {
      i: teamFormationId,
      state: state.i,
      theater: formation.theater,
      parent: formation.i,
      echelon: "heroTeam",
      role: "strike",
      name: label,
      icon,
      homeSystem: formation.homeSystem,
      stationSystem: formation.stationSystem,
      regimentIds: [regimentId],
      childIds: [],
      characterIds: members.map(member => member.i),
      readiness: formation.readiness ?? 1,
      ...(formation.posture !== undefined ? { posture: formation.posture } : {}),
      ...(formation.since !== undefined ? { since: formation.since } : {}),
      ...(formation.supply !== undefined ? { supply: formation.supply } : {}),
      ...(formation.deploySystem !== undefined ? { deploySystem: formation.deploySystem } : {})
    };
    military.push(regiment);
    formations.push(team);
    formation.childIds ??= [];
    formation.childIds.push(teamFormationId);
    return teamFormationId;
  }

  /** Edit a hero team's members and name; the champion blocks are rebuilt from the new roster. */
  setFormationTeam(stateId: number, formationId: number, teamId: number, memberIds: number[], name?: string): void {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    const team = (state.formations ?? []).find(
      candidate => candidate.i === teamId && candidate.parent === formationId && isHeroTeam(candidate)
    );
    if (!team) throw new Error(`Team ${teamId} is not in formation ${formationId}`);
    if (!this.getUnitTypes()[championUnitTypeId(0)]) throw new Error("Hero teams require a setting with powers");
    const members = this.teamMembers(state, teamId, memberIds);
    const military = state.military ?? [];
    const component = (team.regimentIds ?? [])
      .map(id => military.find(regiment => regiment.i === id))
      .find((regiment): regiment is Regiment => Boolean(regiment));
    if (!component) throw new Error(`Hero team ${team.name} has no fielded company`);
    if (name?.trim()) {
      const label = requireName(name);
      team.name = label;
      component.name = label;
    }
    team.characterIds = members.map(member => member.i);
    component.crew = members.map(member => member.i);
    this.setTeamBlocks(component, members);
  }

  /** Disband a hero team; its members are unharmed. */
  removeFormationTeam(stateId: number, formationId: number, teamId: number): void {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    const formations = state.formations ?? [];
    const team = formations.find(
      candidate => candidate.i === teamId && candidate.parent === formationId && isHeroTeam(candidate)
    );
    if (!team) throw new Error(`Team ${teamId} is not in formation ${formationId}`);
    const removedRegiments = new Set(team.regimentIds ?? []);
    state.military = (state.military ?? []).filter(regiment => !removedRegiments.has(regiment.i));
    state.formations = formations.filter(candidate => candidate.i !== teamId);
    formation.childIds = (formation.childIds ?? []).filter(id => id !== teamId);
  }

  /** Re-read a hero team's living members and their tiers, rewriting its champion blocks. */
  syncHeroTeamBlocks(stateId: number, teamId: number): void {
    const state = pack.states[stateId];
    const team = state?.formations?.find(candidate => candidate.i === teamId && isHeroTeam(candidate));
    if (!stateId || !state || state.removed || !team) throw new Error(`Hero team ${stateId}-${teamId} does not exist`);
    const military = state.military ?? [];
    const component = (team.regimentIds ?? [])
      .map(id => military.find(regiment => regiment.i === id))
      .find((regiment): regiment is Regiment => Boolean(regiment));
    if (!component) return;
    const members: HistoricalFigure[] = [];
    for (const id of team.characterIds ?? []) {
      const figure = Characters.get(id);
      if (figure && !figure.removed && figure.death === undefined) members.push(figure);
    }
    team.characterIds = members.map(member => member.i);
    component.crew = members.map(member => member.i);
    this.setTeamBlocks(component, members);
  }

  /** Validate team membership: 3–7 living figures, each serving in one team of the state. */
  private teamMembers(state: State, editingTeamId: number | undefined, memberIds: number[]): HistoricalFigure[] {
    const ids = [...new Set((memberIds ?? []).map(Number).filter(Number.isFinite))];
    if (ids.length < HERO_TEAM_MIN || ids.length > HERO_TEAM_MAX)
      throw new Error(`A hero team needs ${HERO_TEAM_MIN} to ${HERO_TEAM_MAX} members`);
    const teams = (state.formations ?? []).filter(candidate => isHeroTeam(candidate) && candidate.i !== editingTeamId);
    const members: HistoricalFigure[] = [];
    for (const id of ids) {
      const figure = Characters.get(id);
      if (!figure || figure.removed || figure.death !== undefined) throw new Error(`Character ${id} is not available`);
      if (teams.some(team => team.characterIds?.includes(id)))
        throw new Error(`${figure.name} already serves in another hero team`);
      members.push(figure);
    }
    return members;
  }

  /** One champion block per member (typed by current effective tier), carrying per-type health and experience forward. */
  private setTeamBlocks(component: Regiment, members: readonly HistoricalFigure[]): void {
    const types = this.getUnitTypes();
    const relics = pack.history?.relics ?? [];
    const pools = new Map<string, ArmyBlock[]>();
    for (const block of component.units ?? []) {
      if (block.hp <= 0) continue;
      const list = pools.get(block.type) ?? [];
      list.push(block);
      pools.set(block.type, list);
    }
    const blocks: ArmyBlock[] = [];
    for (const member of members) {
      const type = championUnitTypeId(effectivePowerTier(member, relics));
      const carried = pools.get(type)?.shift();
      blocks.push({ type, hp: carried?.hp ?? 1, exp: carried?.exp ?? 0 });
    }
    component.units = blocks;
    delete component.unitOrigins;
    delete component.composition;
    component.u = {};
    syncRegimentTotals(component, types);
  }

  /** Add a squadron (ships) or regiment (troops) of one branch to a formation; returns its id */
  addFormationRegiment(stateId: number, formationId: number, unitName: string, count: number, name?: string): number {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    const unit = (options.map.military?.units ?? []).find(candidate => candidate.name === unitName);
    if (!unit) throw new Error(`Unit ${unitName} does not exist`);
    if (typeof count !== "number" || !Number.isFinite(count) || count <= 0)
      throw new Error("The count must be a positive number");
    const system = pack.burgs?.[formation.stationSystem];
    if (!system?.i || system.removed) throw new Error(`System ${formation.stationSystem} does not exist`);

    const fleet = isFleetBranch(unit);
    state.military ??= [];
    const military = state.military;
    const i = military.length ? Math.max(...military.map(regiment => regiment.i)) + 1 : 0;
    const a = rn(fleet ? count * SPACE_POPULATION_SCALE : count, 3);
    const offset = formation.regimentIds.length * 4;
    const regiment: Regiment = {
      i,
      a,
      cell: system.cell,
      x: rn(system.x + offset, 2),
      y: rn(system.y + offset, 2),
      bx: system.x,
      by: system.y,
      province: pack.cells?.province?.[system.cell] || undefined,
      u: { [unitName]: a },
      rosterId: state.rosterId,
      n: fleet ? 1 : 0,
      name: "",
      icon: "",
      state: state.i,
      formationId: formation.i,
      formationReadiness: formation.readiness ?? 1,
      tags: []
    };
    const exactU = { ...regiment.u };
    const exactA = sum(Object.values(exactU));
    reconcileRegimentBlocks(regiment, this.getUnitTypes());
    regiment.u = exactU;
    regiment.a = exactA;
    regiment.name = requireName(
      name?.trim() || `${formation.name} ${nth(formation.regimentIds.length + 1)} ${fleet ? "Squadron" : "Regiment"}`
    );
    regiment.icon = this.getEmblem(regiment, options.map.military.units);
    this.generateNote(regiment, state);
    military.push(regiment);
    formation.regimentIds.push(i);
    return i;
  }

  /** Replace a formation component's counts (ships for fleets, men for ground) and optionally its name */
  setFormationRegiment(
    stateId: number,
    formationId: number,
    regimentId: number,
    units: Record<string, number>,
    name?: string
  ): void {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    const regiment = this.living(stateId, regimentId);
    if (!formation.regimentIds.includes(regimentId))
      throw new Error(`Regiment ${stateId}-${regimentId} is not in formation ${formationId}`);
    const fleet = regiment.n === 1;
    const branches = new Map((options.map.military?.units ?? []).map(unit => [unit.name, unit]));
    const next: Record<string, number> = {};
    for (const [unitName, count] of Object.entries(units)) {
      if (!(count > 0)) continue;
      if (!Number.isFinite(count)) throw new Error(`The number of ${unitName} must be finite`);
      const unit = branches.get(unitName);
      if (!unit) throw new Error(`Unit ${unitName} does not exist`);
      if (isFleetBranch(unit) !== fleet) throw new Error(`${unitName} is not a ${fleet ? "fleet" : "ground"} branch`);
      next[unitName] = rn(fleet ? count * SPACE_POPULATION_SCALE : count, 3);
    }
    if (!Object.keys(next).length) throw new Error("A regiment needs at least one unit");
    this.setUnits(stateId, regimentId, next);
    if (name?.trim()) regiment.name = requireName(name);
  }

  /** Remove a component from its formation and disband it */
  removeFormationRegiment(stateId: number, formationId: number, regimentId: number): void {
    const state = pack.states[stateId];
    const formation = state?.formations?.find(candidate => candidate.i === formationId);
    if (!stateId || !state || state.removed || !formation)
      throw new Error(`Formation ${stateId}-${formationId} does not exist`);
    const military = state.military ?? [];
    const index = military.findIndex(regiment => regiment.i === regimentId);
    if (index < 0 || !formation.regimentIds.includes(regimentId))
      throw new Error(`Regiment ${stateId}-${regimentId} is not in formation ${formationId}`);
    formation.regimentIds = formation.regimentIds.filter(id => id !== regimentId);
    military.splice(index, 1);
    this.refreshAstralFormations([state]);
  }

  /** Set a regiment's explicit unit slots directly */
  setUnitSlots(stateId: number, regimentId: number, slots: ArmyBlock[]): void {
    const regiment = this.living(stateId, regimentId);
    regiment.units = slots.map(s => ({ ...s }));
    delete regiment.unitOrigins;
    delete regiment.composition;
    syncRegimentTotals(regiment, this.getUnitTypes());
  }

  /** Set a state's war alert, the modifier of its forces (generated from 1 to 20): every regiment's troops scale with it */
  setAlert(stateId: number, alert: number): void {
    const state = pack.states[stateId];
    if (!stateId || !state || state.removed) throw new Error(`State ${stateId} does not exist`);
    if (typeof alert !== "number" || !(alert >= 0 && Number.isFinite(alert)))
      throw new Error("The alert must be a non-negative number");
    const previous = state.alert ?? 1;
    state.alert = rn(alert, 2);
    const change = previous ? state.alert / previous : 0; // the stored value, so the next change divides by it
    const footingChange = footingOf(previous) ? footingOf(state.alert) / footingOf(previous) : 1;
    const astral = isAstralMilitaryUnits(options.map.military?.units);
    for (const regiment of state.military ?? []) {
      const ratio = regiment.n ? footingChange : change; // fleets follow the footing, armies the alert
      const cap = Math.max(20, Math.ceil((regiment.units?.length ?? 0) * Math.max(1, ratio)) + 1);
      const digits = astral && regiment.formationId !== undefined ? 3 : 0;
      for (const unit of Object.keys(regiment.u)) regiment.u[unit] = rn(regiment.u[unit] * ratio, digits);
      for (const group of Object.values(regiment.composition ?? {}))
        for (const unit of Object.keys(group)) group[unit] = rn(group[unit] * ratio, digits);
      const exactU = { ...regiment.u };
      const exactA = sum(Object.values(exactU));
      reconcileRegimentBlocks(regiment, this.getUnitTypes(), cap);
      regiment.u = exactU;
      regiment.a = exactA;
    }
  }

  /** Make a regiment a fleet or a land regiment */
  setNaval(stateId: number, regimentId: number, naval: boolean): void {
    this.living(stateId, regimentId).n = naval ? 1 : 0;
  }

  /** Set a regiment's icon: an emoji or an icon id */
  setIcon(stateId: number, regimentId: number, icon: string): void {
    this.living(stateId, regimentId).icon = Icons.reference(icon);
  }

  /** Move a regiment to a map point; its base stays */
  move(stateId: number, regimentId: number, x: number, y: number): void {
    const regiment = this.living(stateId, regimentId);
    Pack.requireCell(x, y);
    regiment.x = rn(x, 2);
    regiment.y = rn(y, 2);
  }

  /** Turn a regiment to an angle in degrees, from -180 to 180 */
  rotate(stateId: number, regimentId: number, angle: number): void {
    const regiment = this.living(stateId, regimentId);
    if (typeof angle !== "number" || !(angle >= -180 && angle <= 180))
      throw new Error("The angle must be a number from -180 to 180");
    regiment.angle = rn(angle, 2);
  }

  /** Move a regiment's base, where it is stationed, to a map point */
  setBase(stateId: number, regimentId: number, x: number, y: number): void {
    const regiment = this.living(stateId, regimentId);
    Pack.requireCell(x, y);
    regiment.bx = rn(x, 2);
    regiment.by = rn(y, 2);
  }

  /** Split a regiment in two halves; the new one stands just below. Returns its id */
  split(stateId: number, regimentId: number): number {
    const regiment = this.living(stateId, regimentId);
    const state = pack.states[stateId];
    const military = state.military!;
    const half = Object.fromEntries(Object.entries(regiment.u).map(([unit, count]) => [unit, Math.floor(count / 2)]));
    const a = sum(Object.values(half));
    if (!a) throw new Error(`Regiment ${stateId}-${regimentId} has too few troops to split`);
    regiment.u = Object.fromEntries(
      Object.entries(regiment.u).map(([unit, count]) => [unit, count - Math.floor(count / 2)])
    );
    const origins = regiment.unitOrigins ? { ...regiment.unitOrigins } : undefined;
    delete regiment.composition;
    const remainingU = { ...regiment.u };
    const remainingA = sum(Object.values(remainingU));
    reconcileRegimentBlocks(regiment, this.getUnitTypes());
    regiment.u = remainingU;
    regiment.a = remainingA;

    const shift = REGIMENT_SIZE * 2;
    let y = regiment.y + shift;
    while (military.some(other => other.x === regiment.x && other.y === y)) y += shift;
    const i = Math.max(...military.map(other => other.i)) + 1;
    const added: Regiment = {
      a,
      cell: regiment.cell,
      province: regiment.province,
      i,
      n: regiment.n,
      u: half,
      unitOrigins: origins,
      rosterId: regiment.rosterId,
      x: regiment.x,
      y,
      bx: regiment.bx,
      by: regiment.by,
      state: stateId,
      icon: regiment.icon,
      name: "",
      t: 0,
      s: 0,
      type: regiment.type,
      tags: [...(regiment.tags ?? [])]
    };
    const addedU = { ...added.u };
    const addedA = sum(Object.values(addedU));
    reconcileRegimentBlocks(added, this.getUnitTypes());
    added.u = addedU;
    added.a = addedA;
    added.name = this.getName(added, military);
    military.push(added);
    this.generateNote(added, state);
    return i;
  }

  /** Attach a regiment to another, of any state: its troops and note join the target and it is disbanded */
  attach(stateId: number, regimentId: number, targetStateId: number, targetId: number): void {
    const regiment = this.living(stateId, regimentId);
    const target = this.living(targetStateId, targetId);
    if (regiment === target) throw new Error("A regiment cannot attach to itself");
    for (const [unit, count] of Object.entries(regiment.u)) if (count) target.u[unit] = (target.u[unit] || 0) + count;
    if (regiment.composition && target.composition) {
      for (const [origin, group] of Object.entries(regiment.composition)) {
        target.composition[origin] ??= {};
        const targetGroup = target.composition[origin];
        for (const [unit, count] of Object.entries(group)) targetGroup[unit] = (targetGroup[unit] ?? 0) + count;
      }
    } else if (regiment.composition || target.composition) delete target.composition;
    if (regiment.unitOrigins) {
      target.unitOrigins ??= {};
      for (const unit of Object.keys(regiment.u)) target.unitOrigins[unit] = regiment.unitOrigins[unit] ?? unit;
    }
    reconcileRegimentBlocks(target, this.getUnitTypes());

    const { year, eraShort } = options.map.lore.calendar;
    const record = regiment.note ? ` Its record: ${regiment.note}` : "";
    const merger = `${regiment.name} merged into the regiment (${year} ${eraShort}).${record}`;
    target.note = target.note ? `${target.note}<br><br>${merger}` : merger;
    this.remove(stateId, regimentId);
  }

  private livingStates(only?: number[]): State[] {
    return pack.states.filter(state => state.i && !state.removed && (!only || only.includes(state.i)));
  }

  private living(stateId: number, regimentId: number): Regiment {
    const state = pack.states[stateId];
    const regiment = state && !state.removed ? state.military?.find(({ i }) => i === regimentId) : undefined;
    if (!regiment) throw new Error(`Regiment ${stateId}-${regimentId} does not exist`);
    return regiment;
  }

  // get default regiment emblem
  getEmblem(r: Regiment, roster = options.map.military.units) {
    if (!r.n && !Object.values(r.u).length) return Icons.glyph("≡ƒö░"); // "Newbie" regiment without troops
    const astralMode = isAstralMilitaryUnits(roster);
    if (
      !r.n &&
      pack.states[r.state]?.form === "Monarchy" &&
      pack.cells.burg[r.cell] &&
      pack.burgs[pack.cells.burg[r.cell]]?.capital
    )
      return Icons.glyph("≡ƒææ"); // "Royal" regiment based in capital
    const totals = new Map<string, number>();
    if (r.composition) {
      for (const [origin, group] of Object.entries(r.composition))
        totals.set(origin, (totals.get(origin) ?? 0) + sum(Object.values(group)));
    } else {
      for (const [key, count] of Object.entries(r.u)) {
        const origin = r.unitOrigins?.[key] ?? key;
        totals.set(origin, (totals.get(origin) ?? 0) + count);
      }
    }
    const sorted = [...totals].sort((a, b) => b[1] - a[1]);
    const mainUnit = sorted.length > 0 ? sorted[0][0] : undefined;
    if (!mainUnit) return Icons.glyph(r.n ? (astralMode ? "≡ƒÜÇ" : "≡ƒîè") : "ΓÜö∩╕Å");
    const unit = roster.find((u: { name: string; icon: string }) => u.name === mainUnit);
    if (unit) return unit.icon;
    const cat = this.getCategory(mainUnit);
    if (astralMode && r.n) {
      if (cat === "monster") return Icons.glyph("≡ƒ¬É");
      if (cat === "artillery") return Icons.glyph("≡ƒ¢░∩╕Å");
      if (cat === "cavalry") return Icons.glyph("≡ƒ¢╕");
      return Icons.glyph("≡ƒÜÇ");
    }
    if (cat === "spellcaster") return Icons.glyph("≡ƒö«");
    if (cat === "monster") return Icons.glyph("≡ƒÉë");
    if (cat === "cavalry") return Icons.glyph("≡ƒÉ┤");
    if (cat === "ranged") return Icons.glyph("≡ƒÅ╣");
    if (cat === "artillery") return Icons.glyph("≡ƒÆú");
    if (cat === "naval") return Icons.glyph("≡ƒîè");
    return Icons.glyph("ΓÜö∩╕Å");
  }
}

export const Military = new MilitaryModule();
