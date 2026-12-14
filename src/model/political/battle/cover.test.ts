import { describe, expect, it } from "vitest";
import { COVER } from "@/model/political/battle/battle-balance";
import { groundCover, MODERN_COVER } from "@/model/political/battle/cover";

const open = { wood: false, burg: false };
const wood = { wood: true, burg: false };
const urban = { wood: false, burg: true };

describe("ground cover", () => {
  it("keeps the medieval woods and burg cover", () => {
    expect(groundCover(open, 0, "medieval", true)).toBe(1);
    expect(groundCover(wood, 0, "medieval", true)).toBe(COVER);
    expect(groundCover(urban, 0, "medieval", true)).toBe(COVER);
    expect(groundCover(wood, 0, "medieval", false)).toBe(1);
  });

  it("adds modern entrenchment to the terrain layer", () => {
    const exposed = groundCover(open, 0, "modern", true);
    const dugIn = groundCover(open, 1, "modern", true);
    expect(dugIn).toBeLessThan(exposed);
    expect(dugIn).toBe(MODERN_COVER.entrenchment);
    expect(groundCover(wood, 1, "modern", true)).toBeLessThan(groundCover(wood, 0, "modern", true));
  });

  it("does not stack cover below the floor", () => {
    const covered = groundCover(urban, 1, "modern", true);
    expect(covered).toBeGreaterThanOrEqual(MODERN_COVER.floor);
  });
});
