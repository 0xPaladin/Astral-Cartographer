import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_DEVELOPMENT_EFFECTS, resolveDevelopmentEffects } from "@/model/system/development-effects";
import { DevelopmentEffects } from "./development-effects";

const spaceport = resolveDevelopmentEffects([
  {
    id: "port",
    defId: "spaceport",
    anchor: { type: "body", bodyId: "p", zone: "high" },
    status: "active",
    tier: "major"
  }
]);

describe("DevelopmentEffects registry", () => {
  beforeEach(() => DevelopmentEffects.clear());

  it("stores a summary per burg and returns zero effects for unknown burgs", () => {
    expect(DevelopmentEffects.forBurg(1)).toBe(EMPTY_DEVELOPMENT_EFFECTS);
    DevelopmentEffects.set(1, spaceport);
    expect(DevelopmentEffects.forBurg(1)).toBe(spaceport);
    expect(DevelopmentEffects.forBurg(1).lines).toHaveLength(1);
    expect(DevelopmentEffects.forBurg(2)).toBe(EMPTY_DEVELOPMENT_EFFECTS);
    expect(DevelopmentEffects.entries().map(([burgId]) => burgId)).toEqual([1]);
  });

  it("bumps the revision on set and clear", () => {
    const start = DevelopmentEffects.revision;
    DevelopmentEffects.set(1, spaceport);
    expect(DevelopmentEffects.revision).toBe(start + 1);
    DevelopmentEffects.clear();
    expect(DevelopmentEffects.revision).toBe(start + 2);
    expect(DevelopmentEffects.forBurg(1)).toBe(EMPTY_DEVELOPMENT_EFFECTS);
  });
});
