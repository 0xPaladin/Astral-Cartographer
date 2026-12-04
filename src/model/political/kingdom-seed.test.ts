import { describe, expect, it } from "vitest";
import { commodityForGood } from "./kingdom-seed";

describe("commodityForGood", () => {
  it("resolves astral goods by their tags", () => {
    expect(commodityForGood("Grain, Engineered", ["astral", "agricultural", "bulky", "tl0"])).toBe("food");
    expect(commodityForGood("Livestock, Common", ["astral", "livestock", "tl0"])).toBe("food");
    expect(commodityForGood("Metal Ingots, Common", ["astral", "mineral", "bulky", "tl1"])).toBe("ore");
    expect(
      commodityForGood("Composite Building Material", ["astral", "tool", "advanced", "bulky", "structural", "tl2"])
    ).toBe("stone");
    expect(
      commodityForGood("Parts, Starship Maintenance", ["astral", "advanced", "astronautic", "component", "rare", "tl4"])
    ).toBe("lumber");
    expect(commodityForGood("Exotic Jewels", ["astral", "rare", "mineral", "luxury", "compact", "tl0"])).toBe(
      "luxuries"
    );
  });

  it("resolves fantasy goods by the name table before the tags", () => {
    expect(commodityForGood("Iron", ["resource", "mineral"])).toBe("ore");
    expect(commodityForGood("Wood", ["construction", "fuel"])).toBe("lumber");
    expect(commodityForGood("Marble", ["resource", "structural"])).toBe("stone");
  });

  it("returns null for goods that feed no Work Site", () => {
    expect(commodityForGood("Small Arms, Advanced", ["astral", "military", "advanced", "tl4"])).toBeNull();
    expect(commodityForGood("Housewares, Basic", ["astral", "low-tech", "consumer", "tl1"])).toBeNull();
  });
});
