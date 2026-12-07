import { beforeAll, describe, expect, it } from "vitest";
import { NameBases } from "./name-bases";
import { Names } from "./names-generator";

beforeAll(async () => {
  await NameBases.loadAll();
});

describe("the Names facade shims", () => {
  it("exposes the catalogue under the old names", () => {
    expect(Names.nameBases).toHaveLength(125);
    expect(Names.getNameBase("english")?.id).toBe("english");
  });

  it("keeps the old no-op maintenance calls working", () => {
    expect(() => {
      Names.reindex();
      Names.clearChains();
      Names.updateChain("english");
    }).not.toThrow();
  });

  it("generates through the new engine", () => {
    expect(Names.getBase("english", 5, 8)).toMatch(/^\p{Lu}/u);
    expect(Names.getBaseShort("ruthenian").length).toBeGreaterThan(1);
  });
});
