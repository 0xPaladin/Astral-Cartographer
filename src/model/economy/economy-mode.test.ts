import { afterEach, describe, expect, it, vi } from "vitest";
import { noFinance, type State } from "@/model/political/states-generator";
import { effectiveEconomyMode, FRONTIER_SETTLEMENTS, isEconomyMode, isFrontierPolity } from "./economy-mode";

const culture = (overrides: Record<string, unknown> = {}) => ({
  i: 1,
  name: "Terran",
  base: "TRKCO",
  development: 60,
  ...overrides
});

const state = (overrides: Partial<State> = {}) =>
  ({
    i: 1,
    name: "Test",
    capital: 1,
    burgs: 5,
    culture: 1,
    form: "Monarchy",
    economy: noFinance(),
    ...overrides
  }) as State;

const setup = (setting: string, cultures: unknown[] = [{ i: 0 }, culture()]) => {
  vi.stubGlobal("options", { generation: { setting } });
  vi.stubGlobal("pack", { cultures });
};

afterEach(() => vi.unstubAllGlobals());

describe("economy modes", () => {
  it("keeps fantasy and Sword & Planet on the market ledger", () => {
    setup("fantasy");
    expect(effectiveEconomyMode(state())).toBe("market");
    setup("swordAndPlanet");
    expect(effectiveEconomyMode(state())).toBe("market");
    setup("nearFuture");
    expect(effectiveEconomyMode(state())).toBe("market");
  });

  it("runs a command setting as command, but leaves frontier worlds on the market ledger", () => {
    setup("astralImperium");
    expect(effectiveEconomyMode(state())).toBe("command");
    expect(effectiveEconomyMode(state({ burgs: FRONTIER_SETTLEMENTS }))).toBe("market");
    expect(effectiveEconomyMode(state({ capital: 0 }))).toBe("market");

    setup("grimdark");
    expect(effectiveEconomyMode(state())).toBe("command");
  });

  it("derives a mixed setting from the culture regime", () => {
    setup("astralTrek", [{ i: 0 }, culture()]);
    expect(effectiveEconomyMode(state())).toBe("command");

    setup("astralTrek", [{ i: 0 }, culture({ base: "TRKSY" })]);
    expect(effectiveEconomyMode(state())).toBe("post-scarcity");

    setup("astralTrek", [{ i: 0 }, culture({ base: "VRHEG" })]);
    expect(effectiveEconomyMode(state())).toBe("command");

    setup("astralRelay");
    expect(effectiveEconomyMode(state())).toBe("command");
  });

  it("lets a polity override the setting default, even on a frontier", () => {
    setup("astralImperium");
    const overridden = state({ burgs: 1, economy: { ...noFinance(), mode: "post-scarcity" } });
    expect(effectiveEconomyMode(overridden)).toBe("post-scarcity");
  });

  it("keeps the neutral lands and anarchies on the market ledger", () => {
    setup("astralImperium");
    expect(effectiveEconomyMode(state({ i: 0 }))).toBe("market");
    expect(effectiveEconomyMode(state({ form: "Anarchy" }))).toBe("market");
  });

  it("treats small, capital-less and removed polities as frontier", () => {
    expect(isFrontierPolity({ i: 1, capital: 1, burgs: FRONTIER_SETTLEMENTS })).toBe(true);
    expect(isFrontierPolity({ i: 1, capital: 1, burgs: FRONTIER_SETTLEMENTS + 1 })).toBe(false);
    expect(isFrontierPolity({ i: 1, capital: 0, burgs: 10 })).toBe(true);
    expect(isFrontierPolity({ i: 1, removed: true, capital: 1, burgs: 10 })).toBe(true);
  });

  it("guards the mode values", () => {
    expect(isEconomyMode("market")).toBe(true);
    expect(isEconomyMode("command")).toBe(true);
    expect(isEconomyMode("post-scarcity")).toBe(true);
    expect(isEconomyMode("mixed")).toBe(false);
    expect(isEconomyMode(undefined)).toBe(false);
  });
});
