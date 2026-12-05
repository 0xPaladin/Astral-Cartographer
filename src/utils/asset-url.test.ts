import { describe, expect, it } from "vitest";
import { assetUrl } from "./asset-url";

describe("assetUrl", () => {
  it("resolves app assets against the app base", () => {
    expect(assetUrl("./images/star.png", "/Fantasy-Map-Generator/")).toBe("/Fantasy-Map-Generator/images/star.png");
    expect(assetUrl("./images/star.png", "/")).toBe("/images/star.png");
    expect(assetUrl("./images/star.png", "./")).toBe("./images/star.png");
  });

  it("leaves other references alone", () => {
    expect(assetUrl("")).toBe("");
    expect(assetUrl("#pattern")).toBe("#pattern");
    expect(assetUrl("/images/star.png")).toBe("/images/star.png");
    expect(assetUrl("https://example.com/star.png")).toBe("https://example.com/star.png");
    expect(assetUrl("data:image/png;base64,AA")).toBe("data:image/png;base64,AA");
  });
});
