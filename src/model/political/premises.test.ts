import { afterEach, describe, expect, it, vi } from "vitest";
import { log } from "@/utils/logger";
import { Premises } from "./premises";

const entry = (overrides: Record<string, unknown>) => ({ removed: false, ...overrides }) as any;

function stubMap(premise: Record<string, unknown>): void {
  vi.stubGlobal("options", { generation: { premise }, map: { seed: "premise" } });
  vi.stubGlobal("pack", {
    cultures: [
      entry({ i: 0, name: "Wildlands", center: 0 }),
      entry({ i: 1, name: "Alpha", center: 1 }),
      entry({ i: 2, name: "Beta", center: 2 }),
      entry({ i: 3, name: "Gamma", center: 3 })
    ],
    cells: { s: [0, 10, 30, 5, 20, 6] },
    burgs: [
      0,
      entry({ i: 1, cell: 1, culture: 1, capital: 1 }),
      entry({ i: 2, cell: 2, culture: 1, capital: 1 }),
      entry({ i: 3, cell: 3, culture: 2, capital: 0 }),
      entry({ i: 4, cell: 4, culture: 2, capital: 0 }),
      entry({ i: 5, cell: 5, culture: 1, capital: 0 })
    ]
  });
}

describe("premise empires", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps one capital per culture and promotes a burg when a culture has none", () => {
    const warn = vi.spyOn(log, "warn").mockImplementation(() => {});
    stubMap({ oneEmpirePerCulture: true });

    Premises.seatEmpires();

    expect(pack.burgs[1].capital).toBe(0); // the smaller of Alpha's two capitals
    expect(pack.burgs[2].capital).toBe(1); // Alpha's largest
    expect(pack.burgs[4].capital).toBe(1); // Beta had no capital; its largest burg takes the seat
    expect(pack.burgs[5].capital).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain("Gamma"); // no burg to seat
  });

  it("stays out of the way without the rule", () => {
    stubMap({});

    Premises.seatEmpires();

    expect(pack.burgs[1].capital).toBe(1);
    expect(pack.burgs[4].capital).toBe(0);
  });
});
