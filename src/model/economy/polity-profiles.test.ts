import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_POLITY_ECONOMY_PROFILES } from "@/data/astral-economy-profiles";
import { noFinance, type State } from "@/model/political/states-generator";
import {
  getPolityEconomyProfile,
  listPolityEconomyProfiles,
  polityProfileIdForState,
  resetPolityEconomyProfiles,
  setPolityEconomyProfile
} from "./polity-profiles";

function state(overrides: Partial<State> = {}): State {
  return {
    i: 1,
    name: "Test",
    form: "Monarchy",
    formName: "Kingdom",
    culture: 1,
    economy: { ...noFinance(), mode: "command" },
    ...overrides
  } as State;
}

beforeEach(() => {
  globalThis.options = {
    generation: { setting: "astralTrek" },
    map: { astralEconomy: { profiles: {} } }
  } as unknown as typeof options;
  globalThis.pack = {
    cultures: [null as never, { i: 1, name: "Terran", base: "TRKCORE" }]
  } as unknown as typeof pack;
});

describe("polity economy profiles", () => {
  it("lists every default profile and merges map overrides", () => {
    expect(listPolityEconomyProfiles()).toHaveLength(6);
    expect(getPolityEconomyProfile("imperium").adminFriction).toBe(
      DEFAULT_POLITY_ECONOMY_PROFILES.imperium.adminFriction
    );

    setPolityEconomyProfile("imperium", { adminFriction: 0.2, accessFloor: 3 });
    const edited = getPolityEconomyProfile("imperium");
    expect(edited.adminFriction).toBe(0.2);
    expect(edited.accessFloor).toBe(1); // clamped
    expect(edited.name).toBe("Imperium");
  });

  it("clamps values and resets to defaults", () => {
    setPolityEconomyProfile("federation", { adminFriction: -1, needsFloor: 2 });
    const edited = getPolityEconomyProfile("federation");
    expect(edited.adminFriction).toBe(0);
    expect(edited.needsFloor).toBe(1);

    resetPolityEconomyProfiles();
    expect(getPolityEconomyProfile("federation")).toEqual(DEFAULT_POLITY_ECONOMY_PROFILES.federation);
  });

  it("maps governments and settings to profiles", () => {
    expect(polityProfileIdForState(state())).toBe("imperium");
    expect(polityProfileIdForState(state({ form: "Union", formName: "Union" }))).toBe("union");
    expect(polityProfileIdForState(state({ form: "Republic", formName: "Trade Company" }))).toBe("corporate");
    expect(polityProfileIdForState(state({ form: "Republic", formName: "Republic" }))).toBe("federation");

    pack.cultures[1].base = "VRHUI";
    expect(polityProfileIdForState(state())).toBe("hive");
    options.generation.setting = "grimdark";
    expect(polityProfileIdForState(state())).toBe("grimdark");
  });
});
