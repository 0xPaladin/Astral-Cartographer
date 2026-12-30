import { describe, expect, it } from "vitest";
import { fnv1aHex } from "@/bridge/hash";
import { Options } from "@/model/options/options-model";
import { generateMap, living } from "./real-map.testing";

const hashValues = (values: ArrayLike<number>) => fnv1aHex(Array.from(values).join(","));
const hashRecords = (records: string[]) => fnv1aHex(records.join("|"));

// Captured on dev-001 before the sector generation path: base FMG output must stay byte-identical.
describe("standard generation baseline", () => {
  it("keeps the fixed-seed culture and state map unchanged", { timeout: 120_000 }, async () => {
    globalThis.options = Options.getDefaultOptions();
    await generateMap({ seed: "sector-path-baseline", template: "continents", points: 1000 });

    const fingerprint = {
      counts: {
        cultures: living(pack.cultures).length,
        states: living(pack.states).length,
        burgs: living(pack.burgs).length
      },
      cultureCells: hashValues(pack.cells.culture),
      stateCells: hashValues(pack.cells.state),
      cultureCenters: hashRecords(
        living(pack.cultures).map(culture => `${culture.i}:${culture.center}:${culture.name}:${culture.type}`)
      ),
      stateCapitals: hashRecords(
        living(pack.states).map(state => `${state.i}:${state.capital}:${state.culture}:${state.center}`)
      )
    };

    expect(fingerprint).toEqual({
      counts: { cultures: 12, states: 21, burgs: 442 },
      cultureCells: "928cba2d351f54ec",
      stateCells: "ed0bd20ab80f6ca3",
      cultureCenters: "5b7ba5b6b3c63177",
      stateCapitals: "bc4951857ccf571c"
    });
  });
});
