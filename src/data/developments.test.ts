import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { STRUCTURES, STRUCTURES_BY_ID } from "@/data/kingmaker-structures";
import { developmentEffectProfile } from "./development-effect-profiles";
import { DEVELOPMENT_EXCLUDED_STRUCTURES, DEVELOPMENTS, DEVELOPMENTS_BY_ID } from "./developments";

const iconCss = readFileSync(resolve(process.cwd(), "src/assets/icons.css"), "utf8");
const availableIcons = new Set([...iconCss.matchAll(/\.(icon-[a-z0-9-]+):before/g)].map(match => match[1]));

describe("development catalog", () => {
  it("keeps template ids unique", () => {
    expect(new Set(DEVELOPMENTS.map(development => development.id)).size).toBe(DEVELOPMENTS.length);
    expect(Object.keys(DEVELOPMENTS_BY_ID)).toHaveLength(DEVELOPMENTS.length);
  });

  it("covers every PF2e settlement structure except the explicit exclusions", () => {
    const mapped = new Set(
      DEVELOPMENTS.map(development => development.kingdomStructureId).filter((id): id is string => Boolean(id))
    );
    const excluded = new Set<string>(DEVELOPMENT_EXCLUDED_STRUCTURES);
    const missing = STRUCTURES.map(structure => structure.id).filter(id => !mapped.has(id) && !excluded.has(id));
    expect(missing).toEqual([]);
    expect([...mapped].sort()).toEqual(
      STRUCTURES.map(structure => structure.id)
        .filter(id => !excluded.has(id))
        .sort()
    );
    expect(DEVELOPMENTS).toHaveLength(79);
  });

  it("points every kingdom link at a real PF2e structure", () => {
    for (const development of DEVELOPMENTS) {
      if (development.kingdomStructureId) expect(STRUCTURES_BY_ID[development.kingdomStructureId]).toBeDefined();
    }
  });

  it("resolves every effect profile and icon", () => {
    for (const development of DEVELOPMENTS) {
      expect(development.effectProfile).toBeTruthy();
      expect(developmentEffectProfile(development.effectProfile!)).toBeDefined();
      expect(availableIcons.has(development.icon), `${development.id} icon ${development.icon}`).toBe(true);
    }
  });

  it("marks the companion templates and the capital-only palace", () => {
    expect(DEVELOPMENTS_BY_ID.gladiatorialArena?.source).toBe("companion");
    expect(DEVELOPMENTS_BY_ID.printingHouse?.source).toBe("companion");
    expect(DEVELOPMENTS_BY_ID.palace?.requiresCapital).toBe(true);
    expect(DEVELOPMENTS_BY_ID.smithy?.kingdomStructureId).toBe("smithy");
    expect(DEVELOPMENTS_BY_ID.tannery?.kingdomStructureId).toBe("tannery");
  });
});
