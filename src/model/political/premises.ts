import type { PremiseRules } from "@/data/premises";
import { log } from "@/utils/logger";
import { type Burg, isSurfaceBurg } from "./burgs-generator";
import type { State } from "./states-generator";

/** The active premise rules, or none; see docs/plans/sector-premises.md */
function activeRules(): PremiseRules {
  return typeof options === "undefined" ? {} : (options.generation?.premise ?? {});
}

class PremisesModule {
  /** Whether an empire's land holds one culture only */
  oneCulturePerEmpire(): boolean {
    return activeRules().oneCulturePerEmpire === true;
  }

  /**
   * One surface empire for every living culture: the most populous capital of each is kept, the rest are demoted,
   * and a culture without a capital promotes its most populous burg. Runs before the states are created.
   */
  seatEmpires(): void {
    if (!activeRules().oneEmpirePerCulture) return;

    const cultures = (pack.cultures ?? []).filter(
      culture => culture?.i && !culture.removed && culture.center !== undefined
    );
    const capitalsByCulture = new Map<number, Burg[]>();
    for (const burg of pack.burgs ?? []) {
      if (!burg?.i || burg.removed || !burg.capital || !isSurfaceBurg(burg)) continue;
      const cultureId = burg.culture ?? 0;
      const list = capitalsByCulture.get(cultureId);
      if (list) list.push(burg);
      else capitalsByCulture.set(cultureId, [burg]);
    }

    for (const culture of cultures) {
      const capitals = capitalsByCulture.get(culture.i) ?? [];
      const keep = this.rank(capitals)[0];
      for (const burg of capitals) if (burg !== keep) burg.capital = 0;
      if (keep) continue;

      const promoted = this.rank(
        (pack.burgs ?? []).filter(
          burg => burg?.i && !burg.removed && !burg.capital && isSurfaceBurg(burg) && burg.culture === culture.i
        )
      )[0];
      if (!promoted) {
        log.warn(`Premise: ${culture.name} has no burg to seat an empire`);
        continue;
      }
      promoted.capital = 1;
    }
  }

  /** The share of empires the at-war rule asks for, or undefined when the rule is off */
  atWarShare(): number | undefined {
    const share = activeRules().atWar?.share;
    return share === undefined ? undefined : Math.min(1, Math.max(0, share));
  }

  /** The dominant empire and the land cells it may claim; undefined when the rule is off */
  dominantQuota(states: readonly State[], landCells: number): { state: number; cells: number } | undefined {
    const share = activeRules().dominantPower?.share;
    if (share === undefined || landCells <= 0) return undefined;

    const capitals = states.filter(state => {
      const capital = state?.i && !state.removed ? pack.burgs[state.capital] : undefined;
      return Boolean(capital && isSurfaceBurg(capital));
    });
    // the largest land first, so the seat can grow; then the most people
    const landOf = (state: State): number => {
      const capital = pack.burgs[state.capital];
      if (!capital) return 0;
      const feature = pack.features?.[pack.cells.f[capital.cell]];
      return feature?.land ? feature.area : 0;
    };
    const dominant = [...capitals]
      .sort(
        (a, b) =>
          landOf(b) - landOf(a) || this.people(pack.burgs[b.capital]) - this.people(pack.burgs[a.capital]) || a.i - b.i
      )
      .at(0);
    if (!dominant) return undefined;

    const cells = Math.round(Math.min(1, Math.max(0, share)) * landCells);
    return { state: dominant.i, cells: Math.max(1, Math.min(landCells, cells)) };
  }

  /**
   * Declare premise wars until the asked share of living empires is at war: the two largest first, then the largest
   * unengaged empire against its largest free neighbour. When one more belligerent is needed to reach an odd target,
   * that empire joins the largest belligerent instead. No-op when the at-war rule is off.
   */
  declareWars(declareWar: (attacker: number, defender: number) => void): void {
    const share = this.atWarShare();
    if (share === undefined) return;
    const states = (pack.states ?? []).filter(state => state?.i && !state.removed);
    if (states.length < 2) return;
    const target = Math.min(states.length, Math.max(share > 0 ? 2 : 0, Math.round(share * states.length)));
    if (!target) return;

    const areas = this.areas();
    const byArea = (a: State, b: State) => areas[b.i] - areas[a.i] || a.i - b.i;
    const sorted = [...states].sort(byArea);
    const participants = new Set<number>();

    while (participants.size < target) {
      const attacker = sorted.find(state => !participants.has(state.i));
      if (!attacker) break;
      const belligerent = sorted.find(state => participants.has(state.i));
      const neighbour = (attacker.neighbors ?? [])
        .map(id => pack.states[id])
        .filter((state): state is State => Boolean(state?.i && !state.removed && !participants.has(state.i)))
        .sort(byArea)
        .at(0);
      const defender =
        participants.size === 0
          ? sorted.find(state => state.i !== attacker.i)
          : target - participants.size === 1
            ? belligerent
            : (neighbour ?? sorted.find(state => !participants.has(state.i) && state.i !== attacker.i) ?? belligerent);
      if (!defender || defender.i === attacker.i) break;
      declareWar(attacker.i, defender.i);
      participants.add(attacker.i).add(defender.i);
    }
  }

  /** Claimed land cells per state, to rank the largest empires */
  private areas(): Uint32Array {
    const areas = new Uint32Array(pack.states.length);
    for (const cell of pack.cells.i) {
      if (pack.cells.h[cell] < 20) continue;
      const state = pack.cells.state[cell];
      if (state) areas[state] += 1;
    }
    return areas;
  }

  /** Burgs ranked by their people, then by id: one order whatever the ambient stream */
  private rank(burgs: readonly Burg[]): Burg[] {
    return [...burgs].sort((a, b) => this.people(b) - this.people(a) || a.i - b.i);
  }

  /** A burg's population once it exists, else the settlement score it is placed on */
  private people(burg: Burg): number {
    if (typeof burg.population === "number" && burg.population > 0) return burg.population;
    return pack.cells?.s?.[burg.cell] ?? 0;
  }
}

export const Premises = new PremisesModule();
