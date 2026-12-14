import { minmax } from "@/utils/number-utils";
import type { Battalion, Battle } from "./battle";

// Tuned against the six Astral rosters: capital shields 0.4-0.58, escorts 0.1-0.3,
// point defence 0.2-0.42, salvoes 3/5/8-9 and heat 0.06-0.2. A capital overheats after about
// six salvoes; a 0.4 shield lasts about eight hits, a full 1.0 shield about twenty.
const SHIELD_SHARE = 0.65; // share of a blow a full-strength shield (1.0) stops
const SHIELD_DRAIN = 0.05; // shield lost per hit
const SHIELD_DELAY = 20; // ticks after the last hit before shields regenerate
const PD_SHARE = 0.5; // share of a missile blow point defence may cut
const COOL_RATE = 0.02; // heat shed per tick once a salvo ship is reloaded
const MAX_CLOSING = 8; // field units/tick that give the full closing bonus
const CLOSING_EDGE = 0.25; // damage swing of a full closing or opening vector
const SHIELD_SHAKE = 0.15; // morale lost to a hit a shield takes whole
const SCREEN_RANGE = 40; // field units: a carrier or support ship screens friends this near
const SCREEN_PER_SHIP = 0.08; // point defence each screen adds to a friend under fire
const STRIKE_RANGE = 40; // field units: a carrier feeds strike craft this near
const STRIKE_BONUS = 1.15; // damage a screened fighter or corvette adds
const REPAIR_RANGE = 30; // field units: a support ship tends friends this near
const REPAIR_RATE = 0.008; // shield restored per tick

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

  /** Point defence lent by nearby carriers and support ships. */
  private screen(battle: Battle, target: Battalion): number {
    let screen = 0;
    for (const friend of battle.battalions) {
      if (friend.side !== target.side || friend.id === target.id || friend.status !== "ready" || !friend.space)
        continue;
      if (friend.spaceRole !== "carrier" && friend.spaceRole !== "support") continue;
      if (Math.hypot(friend.x - target.x, friend.y - target.y) > SCREEN_RANGE) continue;
      screen += SCREEN_PER_SHIP;
    }
    return Math.min(screen, 0.3);
  }

  /** Hull damage left after point defence and shields. */
  soak(battle: Battle, battalion: Battalion, blows: number, options: FireOptions): number {
    if (!battalion.space || blows <= 0) return blows;
    let damage = blows;
    if (battle.type === "missile" && options.shot) {
      const pointDefence = minmax(battalion.pointDefence + this.screen(battle, battalion), 0, 0.8);
      damage *= 1 - pointDefence * PD_SHARE;
    }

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

  /** A carrier near a fighter or corvette feeds its strike craft. */
  getStrikeBonus(battle: Battle, striker: Battalion): number {
    if (!striker.space || (striker.spaceRole !== "fighter" && striker.spaceRole !== "corvette")) return 1;
    const supported = battle.battalions.some(
      friend =>
        friend.side === striker.side &&
        friend.status === "ready" &&
        friend.spaceRole === "carrier" &&
        Math.hypot(friend.x - striker.x, friend.y - striker.y) <= STRIKE_RANGE
    );
    return supported ? STRIKE_BONUS : 1;
  }

  /** One tick of shield regeneration, cooling, reloading and support repair. */
  tick(battle: Battle): void {
    if (battle.theatre !== "space") return;
    for (const battalion of battle.battalions) {
      if (!battalion.space) continue;
      if (battalion.reload > 0) battalion.reload -= 1;
      if (battalion.reload <= 0 && battalion.heat > 0) battalion.heat = Math.max(0, battalion.heat - COOL_RATE);
      if (battalion.shields < battalion.shieldMax && battle.tick - battalion.shieldHit >= SHIELD_DELAY)
        battalion.shields = Math.min(battalion.shieldMax, battalion.shields + battalion.shieldRegen);
    }
    for (const tender of battle.battalions) {
      if (!tender.space || tender.status !== "ready") continue;
      if (tender.spaceRole !== "carrier" && tender.spaceRole !== "support") continue;
      for (const friend of battle.battalions) {
        if (
          friend.side !== tender.side ||
          friend.status !== "ready" ||
          friend.shields >= friend.shieldMax ||
          Math.hypot(friend.x - tender.x, friend.y - tender.y) > REPAIR_RANGE
        )
          continue;
        friend.shields = Math.min(friend.shieldMax, friend.shields + REPAIR_RATE);
      }
    }
  }
}

export const SpaceCombat = new SpaceCombatModule();
