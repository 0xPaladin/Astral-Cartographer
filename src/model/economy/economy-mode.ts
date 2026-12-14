import { getSettingEconomy } from "@/data/settings";
import type { State } from "@/model/political/states-generator";
import { classifyAstralRegime } from "@/model/society/development-generator";
import type { EconomyMode } from "@/types/economy";

export const ECONOMY_MODES: readonly EconomyMode[] = ["market", "command", "post-scarcity"];

/** Settlements at or below this count are frontier worlds that stay on the market ledger. */
export const FRONTIER_SETTLEMENTS = 2;

export function isEconomyMode(value: unknown): value is EconomyMode {
  return typeof value === "string" && (ECONOMY_MODES as readonly string[]).includes(value);
}

/** A small or capital-less polity, or the neutral lands, is a frontier market rather than a command core. */
export function isFrontierPolity(state: Pick<State, "i" | "removed" | "capital" | "burgs">): boolean {
  if (!state.i || state.removed) return true;
  if (!state.capital) return true;
  return (state.burgs ?? 0) <= FRONTIER_SETTLEMENTS;
}

/**
 * The mode a state runs in: its explicit override, else its setting, its culture regime and whether it is frontier.
 * Market is the no-op mode, so fantasy and Sword & Planet keep the FMG economy untouched.
 */
export function effectiveEconomyMode(state: State): EconomyMode {
  if (!state?.i || state.removed || state.form === "Anarchy") return "market";
  if (state.economy?.mode) return state.economy.mode;

  const settingId = typeof options === "undefined" ? undefined : options.generation?.setting;
  const setting = getSettingEconomy(settingId);
  if (setting === "market") return "market";
  if (isFrontierPolity(state)) return "market";
  if (setting === "command" || setting === "post-scarcity") return setting;

  const culture = typeof pack === "undefined" ? undefined : pack.cultures?.[state.culture ?? 0];
  return classifyAstralRegime(culture) === "postScarcity" ? "post-scarcity" : "command";
}
