// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  ASTRAL_VERSION,
  ASTRAL_VERSION_KEY,
  compareVersions,
  isValidVersion,
  MAP_VERSION,
  parseMapVersion
} from "./versioning";

describe("Astral versioning", () => {
  it("keeps the product and map-format versions separate and valid", () => {
    expect(ASTRAL_VERSION).toBe("0.1.0");
    expect(MAP_VERSION).toBe("2.0.0");
    expect(parseMapVersion(ASTRAL_VERSION)).toBe(ASTRAL_VERSION);
    expect(parseMapVersion(MAP_VERSION)).toBe(MAP_VERSION);
    expect(isValidVersion(MAP_VERSION)).toBe(true);
  });

  it("uses its own stored-version key so upstream users see the launch update", () => {
    expect(ASTRAL_VERSION_KEY).toBe("astral-cartographer-version");
  });

  it("compares Astral product versions normally", () => {
    expect(compareVersions("0.1.0", "0.2.0").isOlder).toBe(true);
    expect(compareVersions("0.2.0", "0.1.0").isNewer).toBe(true);
    expect(compareVersions("0.1.0", "0.1.0").isEqual).toBe(true);
  });

  it("titles the document as Astral Cartographer", () => {
    expect(document.title).toBe(`Astral Cartographer v${ASTRAL_VERSION}`);
  });
});
