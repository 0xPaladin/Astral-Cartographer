import { EXPENSES, type Expense } from "@/data/expenses";
import { Accounts } from "@/model/economy/accounts";
import { commandLedgerOf } from "@/model/economy/command-ledger";
import { DEAL_KINDS } from "@/model/economy/deals";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { Markets } from "@/model/economy/markets-generator";
import { EXPENSE_NEEDS } from "@/model/economy/state-orders";
import { Trade } from "@/model/economy/trade";
import { Pack } from "@/model/graph/pack-generator";
import type { Burg } from "@/model/political/burgs-generator";
import type { State } from "@/model/political/states-generator";
import type { DemandCategory } from "@/types/economy";
import { rn } from "@/utils/number-utils";

/** Allocate a command polity's extraction from its own production and imports, as kept deals. */
class CommandOrdersModule {
  allocate(): void {
    for (const state of pack.states ?? []) {
      if (!state?.i || state.removed || effectiveEconomyMode(state) === "market") continue;
      this.allocateState(state);
    }
  }

  private allocateState(state: State): void {
    const burgs = (pack.burgs ?? []).filter(burg => burg?.i && !burg.removed && burg.state === state.i);
    if (!burgs.length) return;

    const ledger = commandLedgerOf(state);
    const supply = this.supplyOf(state, burgs);
    const consumed = Object.fromEntries(EXPENSES.map(expense => [expense, {}])) as Record<
      Expense,
      Record<number, number>
    >;
    let wrote = false;

    for (const expense of EXPENSES) {
      const capacity = ledger.effective[expense];
      if (!(capacity > 0)) continue;
      for (const [need, part] of EXPENSE_NEEDS[expense]) {
        if (this.allocateNeed(burgs, need, capacity * part, supply, consumed[expense])) wrote = true;
      }
    }

    ledger.consumed = consumed;
    if (wrote) Pack.markChanged(); // the kept deals are new consumption: sums and prosperity read again
  }

  /** Units of each good the polity can draw on: its own output plus what it imported. */
  private supplyOf(state: State, burgs: Burg[]): number[] {
    const supply: number[] = [];
    for (const burg of burgs) {
      for (const [goodId, units] of burg.production ?? []) supply[goodId] = (supply[goodId] ?? 0) + units;
    }
    try {
      const imported = Accounts.getTrade(state.i).importedUnits;
      for (let goodId = 0; goodId < imported.length; goodId++) {
        supply[goodId] = (supply[goodId] ?? 0) + (imported[goodId] ?? 0);
      }
    } catch {
      // a stripped map has no trade to import from
    }
    return supply;
  }

  private allocateNeed(
    burgs: Burg[],
    need: DemandCategory,
    capacity: number,
    supply: number[],
    consumed: Record<number, number>
  ): boolean {
    const goods = (options.map?.goods ?? [])
      .filter(good => (good.demandCoverage?.[need] ?? 0) > 0 && (supply[good.i] ?? 0) > 0.001)
      .sort(
        (a, b) => (a.value || 1) / (a.demandCoverage?.[need] || 1) - (b.value || 1) / (b.demandCoverage?.[need] || 1)
      );
    let budget = capacity;
    let wrote = false;

    for (const good of goods) {
      if (budget <= 0.001) break;
      const cost = good.value || 1;
      const units = Math.min(supply[good.i] ?? 0, budget / cost);
      if (units <= 0.001) continue;

      supply[good.i] -= units;
      budget -= units * cost;
      this.distribute(burgs, units, (burg, share) => {
        Trade.recordDeal(burg.i, Markets.ofBurg(burg)?.i ?? 0, good.i, DEAL_KINDS.kept, {
          units: share,
          price: 0,
          tax: 0
        });
        consumed[good.i] = (consumed[good.i] ?? 0) + share;
        wrote = true;
      });
    }
    return wrote;
  }

  private distribute(burgs: Burg[], units: number, add: (burg: Burg, share: number) => void): void {
    const total = burgs.reduce((sum, burg) => sum + (burg.population || 0), 0);
    for (const burg of burgs) {
      const share = total > 0 ? (units * (burg.population || 0)) / total : units / burgs.length;
      const rounded = rn(share, 4);
      if (rounded > 0.0001) add(burg, rounded);
    }
  }
}

export const CommandOrders = new CommandOrdersModule();
