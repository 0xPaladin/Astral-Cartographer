import type { PremiseRules } from "@/data/premises";
import { log } from "@/utils/logger";
import { type Burg, isSurfaceBurg } from "./burgs-generator";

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
