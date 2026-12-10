import { describe, expect, it } from "vitest";
import type { Battalion } from "@/model/political/battle/battle";
import { Battlefields } from "@/model/political/battle/battlefield";
import { BattleSpaceView } from "./draw-battle-space";

const battalion = { width: 40, depth: 20 } as Battalion;

describe("space battle renderer", () => {
  it("draws the same stars for the same seed", () => {
    const field = Battlefields.createSpace(3);
    expect(BattleSpaceView.getBackdropMarkup(field)).toBe(BattleSpaceView.getBackdropMarkup(field));
    expect(BattleSpaceView.getBackdropMarkup(field)).toContain("battleStars");
  });

  it("draws other stars for another seed", () => {
    expect(BattleSpaceView.getBackdropMarkup(Battlefields.createSpace(3))).not.toBe(
      BattleSpaceView.getBackdropMarkup(Battlefields.createSpace(4))
    );
  });

  it("draws a dart hull, a bow mark, a shield bubble and a heat bar", () => {
    expect(BattleSpaceView.getHullMarkup(battalion, "#abc", "#123")).toContain("battleHull");
    expect(BattleSpaceView.getBowMarkup(battalion, "#123")).toContain("battleBow");
    expect(BattleSpaceView.getShieldMarkup(battalion, "#abc")).toContain("battleShield");
    expect(BattleSpaceView.getHeatMarkup(battalion)).toContain("battleHeatFill");
  });
});
