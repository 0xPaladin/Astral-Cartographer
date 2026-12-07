import { beforeAll, describe, expect, it } from "vitest";
import type { Meaning } from "@/types/names";
import { Meanings } from "./meanings";
import { NameBases } from "./name-bases";

/** The two bases Phase 0 loads; Phase 2 grows the catalogue */
beforeAll(async () => {
  await NameBases.loadAll();
});

const newTown = (origin: string): Meaning => ({
  pattern: "modifier-generic",
  tokens: ["new", "town"],
  origin
});

describe("semantic names spike", () => {
  it("loads the English and Ruthenian modules", () => {
    expect(NameBases.find("english")?.places.names.length).toBeGreaterThan(100);
    expect(NameBases.find("ruthenian")?.places.names.length).toBeGreaterThan(100);
  });

  it("renders new + town in English and Ruthenian", () => {
    expect(Meanings.render(newTown("english"), "english")).toBe("Newley");
    expect(Meanings.render(newTown("ruthenian"), "ruthenian")).toBe("Novograd");
  });

  it("re-rolls the same meaning with a salt", () => {
    expect(Meanings.render({ ...newTown("english"), salt: 1 }, "english")).toBe("Newton");
    expect(Meanings.render({ ...newTown("ruthenian"), salt: 3 }, "ruthenian")).toBe("Novogorod");
  });

  it("is deterministic", () => {
    const first = Meanings.render(newTown("english"), "english");
    expect(Meanings.render(newTown("english"), "english")).toBe(first);
  });
});
