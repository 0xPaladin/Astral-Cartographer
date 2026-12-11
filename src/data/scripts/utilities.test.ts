import { describe, expect, it } from "vitest";
import { BUILTIN_SCRIPTS } from "@/data/scripts/builtin-scripts";
import { LIVING_CLASSIC_PACKAGE } from "@/data/scripts/living/classic";
import { SECTOR_LIVING_PACKAGES } from "@/data/scripts/living/sector";
import { SYSTEM_LIVING_PACKAGES } from "@/data/scripts/living/system";
import { UTILITY_SCRIPTS } from "@/data/scripts/utilities";
import { ScriptPackageSchema } from "@/model/scripting/script-schema";

describe("built-in script catalog", () => {
  it("validates every built-in package", () => {
    for (const pkg of BUILTIN_SCRIPTS) expect(() => ScriptPackageSchema.parse(pkg)).not.toThrow();
    expect(BUILTIN_SCRIPTS).toContain(LIVING_CLASSIC_PACKAGE);
  });

  it("covers every scale with starter utilities", () => {
    const scales = new Set(UTILITY_SCRIPTS.flatMap(pkg => pkg.meta.scopes));
    expect(scales.has("sector")).toBe(true);
    expect(scales.has("system")).toBe(true);
    expect(scales.has("pointmap")).toBe(true);
    expect(scales.has("world2d")).toBe(true);
    const ids = UTILITY_SCRIPTS.map(pkg => pkg.meta.id);
    expect(ids).toContain("builtin/plot-course");
    expect(ids).toContain("builtin/activate-structure");
    expect(ids).toContain("builtin/visit-site-node");
  });

  it("publishes starter Living Sector and Living System chains", () => {
    expect(SECTOR_LIVING_PACKAGES.find(pkg => pkg.meta.id === "living/sector-classic")?.pipeline?.steps).toHaveLength(
      2
    );
    expect(SYSTEM_LIVING_PACKAGES.find(pkg => pkg.meta.id === "living/system-classic")?.pipeline?.steps).toHaveLength(
      1
    );
  });
});
