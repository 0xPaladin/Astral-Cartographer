import { Pack } from "@/model/graph/pack-generator";
import type { Burg } from "@/model/political/burgs-generator";
import { DEAL_KINDS } from "./deals";
import { DEMAND_PRIORITY, DEMAND_TARGET_FACTORS } from "./demand";
import { Markets } from "./markets-generator";
import { SystemEconomy, type SystemEconomyLedger } from "./system-economy";
import { Trade } from "./trade";

const NEED_TOTAL = DEMAND_PRIORITY.reduce((sum, category) => sum + DEMAND_TARGET_FACTORS[category], 0);

/** Spend each non-market system's local budget on its own needs before net goes to the polity. */
class SystemUpkeepModule {
  allocateAll(): void {
    let wrote = false;
    let ran = false;
    for (const ledger of SystemEconomy.all()) {
      const burg = pack.burgs?.[ledger.burgId];
      if (!burg?.i || burg.removed) continue;
      ran = true;
      wrote ||= this.allocateLocal(ledger, burg);
    }
    if (ran) SystemEconomy.touch();
    if (wrote) Pack.markChanged();
  }

  private allocateLocal(ledger: SystemEconomyLedger, burg: Burg): boolean {
    const goodsBudget = Math.min(ledger.upkeepPaid, ledger.upkeep.population);
    const infrastructurePaid = Math.min(ledger.upkeep.infrastructure, Math.max(0, ledger.upkeepPaid - goodsBudget));
    const otherUpkeep = Math.max(0, ledger.upkeep.total - ledger.upkeep.population - ledger.upkeep.infrastructure);
    let spent = 0;
    let uncovered = 0;
    let wrote = false;
    const consumption: Record<number, number> = {};

    for (const category of DEMAND_PRIORITY) {
      const share = DEMAND_TARGET_FACTORS[category] / NEED_TOTAL;
      const categoryBudget = goodsBudget * share;
      const target = ledger.peopleMillions * DEMAND_TARGET_FACTORS[category];
      if (target <= 0.0001 || categoryBudget <= 0.0001) continue;

      let remainingBudget = categoryBudget;
      let remaining = target;
      const candidates = (options.map?.goods ?? [])
        .filter(good => (good.demandCoverage?.[category] ?? 0) > 0)
        .sort(
          (a, b) =>
            (a.value || 1) / (a.demandCoverage?.[category] || 1) - (b.value || 1) / (b.demandCoverage?.[category] || 1)
        );

      for (const good of candidates) {
        if (remaining <= 0.0001 || remainingBudget <= 0.0001) break;
        const coverage = good.demandCoverage?.[category] || 0;
        const value = good.value || 1;
        const units = Math.min(remaining / coverage, remainingBudget / value);
        if (units <= 0.0001) continue;

        const cost = units * value;
        Trade.recordDeal(burg.i!, marketIdFor(burg), good.i, DEAL_KINDS.kept, {
          units,
          price: 0,
          tax: 0
        });
        consumption[good.i] = (consumption[good.i] ?? 0) + units;
        spent += cost;
        remainingBudget -= cost;
        remaining -= units * coverage;
        wrote = true;
      }

      if (remaining > 0.0001) {
        const cheapest = candidates[0];
        uncovered += remaining * ((cheapest?.value || 1) / (cheapest?.demandCoverage?.[category] || 1));
      }
    }

    const remainingBudget = Math.max(0, ledger.upkeepPaid - spent - infrastructurePaid);
    const otherPaid = Math.min(otherUpkeep, remainingBudget);
    ledger.consumption = consumption;
    ledger.upkeepPaid = spent + infrastructurePaid + otherPaid;
    ledger.net = Math.max(0, ledger.distributable - ledger.upkeepPaid);
    ledger.shortage = Math.max(ledger.shortage, uncovered);
    return wrote;
  }
}

function marketIdFor(burg: Burg): number {
  try {
    return Markets.ofBurg(burg)?.i ?? 0;
  } catch {
    return 0;
  }
}

export const SystemUpkeep = new SystemUpkeepModule();
