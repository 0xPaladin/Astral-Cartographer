import { Accounts } from "@/model/economy/accounts";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import type { State } from "@/model/political/states-generator";
import { rn } from "@/utils/number-utils";

export interface CrossModeTradeFlow {
  exports: number;
  imports: number;
  tariff: number;
  net: number;
  partners: number;
}

const NONE: CrossModeTradeFlow = { exports: 0, imports: 0, tariff: 0, net: 0, partners: 0 };

/** Hard-currency trade between command polities and market polities at the frontier. */
class CrossModeTradeModule {
  /** Compute each non-market polity's daily external trade flow from the last run. */
  settleAll(): void {
    for (const state of pack.states ?? []) {
      if (!state?.i || state.removed || effectiveEconomyMode(state) === "market") continue;
      this.settle(state);
    }
  }

  /** Exports earn hard currency; imports and the partner's tariffs spend it. */
  settle(state: State): CrossModeTradeFlow {
    const ledger = state.economy.command;
    if (!ledger) return NONE;

    const trade = Accounts.getTrade(state.i);
    let exports = 0;
    let imports = 0;
    let tariff = 0;
    let partners = 0;
    let embargoes = 0;

    for (const [partnerId, row] of trade.partners) {
      const partner = pack.states?.[partnerId];
      if (!partner || partner.removed || effectiveEconomyMode(partner) !== "market") continue;

      const terms = this.tariffOf(partner, state.i);
      partners++;
      exports += row.exports;
      imports += row.imports * (1 + terms.rate);
      tariff += row.imports * terms.rate;
      if (terms.embargo) embargoes++;
    }

    const net = rn(exports - imports, 2);
    ledger.hardCurrencyFlow = net;
    ledger.hardCurrencyTariff = rn(tariff, 2);
    const friction = Math.min(0.25, embargoes * 0.05) + (imports > 0 ? Math.min(0.15, (tariff / imports) * 0.5) : 0);
    const previousFriction = ledger.tradeFriction ?? 0;
    ledger.tradeFriction = friction;
    ledger.supplySecurity = Math.max(0, Math.min(1, (ledger.supplySecurity ?? 1) + previousFriction - friction));

    return { exports: rn(exports, 2), imports: rn(imports, 2), tariff: rn(tariff, 2), net, partners };
  }

  /** Bank a season of external trade onto the hard-currency reserve. */
  bank(state: State, days: number): void {
    const command = state.economy.command;
    if (!command) return;
    const next = (state.economy.hardCurrency ?? 0) + (command.hardCurrencyFlow ?? 0) * days;
    state.economy.hardCurrency = rn(Math.max(0, next), 2);
    command.hardCurrencyShortfall = rn(Math.max(0, -next), 2);
  }

  private tariffOf(partner: State, importerId: number): { rate: number; embargo: boolean } {
    let rate = 0;
    let embargo = false;
    for (const rule of partner.economy?.tariffs ?? []) {
      if (rule.states !== "all" && !rule.states.includes(importerId)) continue;
      if (rule.rate === "embargo") embargo = true;
      else rate = Math.max(rate, rule.rate);
    }
    return { rate, embargo };
  }
}

export const CrossModeTrade = new CrossModeTradeModule();
