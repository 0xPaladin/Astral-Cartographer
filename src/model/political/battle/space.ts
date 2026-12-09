import { minmax } from "@/utils/number-utils";
import type { Battalion, Battle } from "./battle";

// Tuned against the six Astral rosters (2026-12-09): capitals shield 0.4-0.58, escorts 0.1-0.3,
// point defence 0.2-0.42, salvoes 3/5/8-9 and heat 0.06-0.2. A capital overheats after about five
// salvoes; a full shield lasts about twenty hits.
const SHIELD_SHARE = 0.65; // share of a blow a full shield stops
const SHIELD_DRAIN = 0.05; // shield lost per hit
const SHIELD_DELAY = 20; // ticks after the last hit before shields regenerate
const PD_SHARE = 0.5; // share of a missile blow point defence may cut
const COOL_RATE = 0.02; // heat shed per tick
const MAX_CLOSING = 8; // field units/tick that give the full closing bonus
const CLOSING_EDGE = 0.25; // damage swing of a full closing or opening vector
const SHIELD_SHAKE = 0.4; // morale lost to a hit a shield takes whole

export interface FireOptions {
  shot: boolean; // a missile or a broadside, not a boarding action
  boarding: boolean; // troops at grips: shields do not stop them
}

class SpaceCombatModule {
  /** A missile ship fires only when its salvo is loaded and it has not overheated. */
  canFire(battle: Battle, battalion: Battalion): boolean {
    if (!battalion.space || battle.type !== "missile") return true;
    return battalion.reload <= 0 && battalion.heat < 1;
  }

  /** Start a salvo and add its heat; line battles fire continuously. */
  didFire(battle: Battle, battalion: Battalion): void {
    if (!battalion.space || battle.type !== "missile") return;
    if (battalion.salvo > 0) battalion.reload = battalion.salvo;
    if (battalion.heatRate <= 0) return;
    battalion.heat = minmax(battalion.heat + battalion.heatRate, 0, 1);
    if (battalion.heat >= 1) {
      battle.log.push({
        tick: battle.tick,
        event: "overheat",
        side: battalion.side,
        params: { battalion: battalion.unit }
      });
    }
    if (battalion.salvo > 0) {
      battle.log.push({
        tick: battle.tick,
        event: "salvo",
        side: battalion.side,
        params: { battalion: battalion.unit }
      });
    }
  }

  /** A head-on pass hits harder than a stern chase. */
  getFireControl(battle: Battle, striker: Battalion, target: Battalion): number {
    if (battle.type !== "missile") return 1;
    const dx = target.x - striker.x;
    const dy = target.y - striker.y;
    const distance = Math.hypot(dx, dy) || 1;
    const closing = ((striker.vx - target.vx) * dx + (striker.vy - target.vy) * dy) / distance;
    return 1 + CLOSING_EDGE * minmax(closing / MAX_CLOSING, -1, 1);
  }

  /** Hull damage left after point defence and shields. */
  soak(battle: Battle, battalion: Battalion, blows: number, options: FireOptions): number {
    if (!battalion.space || blows <= 0) return blows;
    let damage = blows;
    if (battle.type === "missile" && options.shot) damage *= 1 - minmax(battalion.pointDefence, 0, 0.8) * PD_SHARE;

    if (!options.boarding && battalion.shields > 0) {
      const absorbed = damage * SHIELD_SHARE * battalion.shields;
      damage -= absorbed;
      battalion.shields = Math.max(0, battalion.shields - SHIELD_DRAIN);
      battalion.shieldHit = battle.tick;
      battle.lastLoss = battle.tick;
      if (absorbed > 0) {
        battle.log.push({
          tick: battle.tick,
          event: "shield",
          side: battalion.side,
          params: { battalion: battalion.unit }
        });
      }
      if (damage <= 0) battalion.morale = Math.max(0, battalion.morale - SHIELD_SHAKE);
    }
    return damage;
  }

  /** One tick of shield regeneration, cooling and reloading. */
  tick(battle: Battle): void {
    if (battle.theatre !== "space") return;
    for (const battalion of battle.battalions) {
      if (!battalion.space) continue;
      if (battalion.reload > 0) battalion.reload -= 1;
      if (battalion.heat > 0) battalion.heat = Math.max(0, battalion.heat - COOL_RATE);
      if (battalion.shields < battalion.shieldMax && battle.tick - battalion.shieldHit >= SHIELD_DELAY)
        battalion.shields = Math.min(battalion.shieldMax, battalion.shields + battalion.shieldRegen);
    }
  }
}

export const SpaceCombat = new SpaceCombatModule();
