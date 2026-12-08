import { describe, expect, it } from "vitest";
import { english } from "@/data/name-bases/english";
import { ruthenian } from "@/data/name-bases/ruthenian";
import type { NameBase } from "@/types/names";
import { NAME_BASE_SCHEMA } from "./name-base-schema";
import { NameNotation } from "./notation";

const minimal: NameBase = {
  id: "test-base",
  name: "Test Base",
  length: [5, 9],
  places: { names: ["Aften", "Burg"] },
  groups: { polities: ["The Core"], provinces: ["Sector"] }
};

describe("NAME_BASE_SCHEMA", () => {
  it("parses a minimal base and keeps the fork groups", () => {
    expect(NAME_BASE_SCHEMA.parse(minimal)).toMatchObject(minimal);
  });

  it("parses normalized upstream bases", () => {
    const written = [
      ["english", "English", english],
      ["ruthenian", "Ruthenian", ruthenian]
    ] as const;

    for (const [id, name, source] of written) {
      const base = NameNotation.read({ ...source, id, name });
      const parsed = NAME_BASE_SCHEMA.parse(JSON.parse(JSON.stringify(base)));
      expect(parsed.id).toBe(id);
      expect(parsed.name).toBe(name);
      expect(parsed.places.names.length).toBe(base.places.names.length);
      expect(Object.keys(parsed.lexicon ?? {}).length).toBe(Object.keys(base.lexicon ?? {}).length);
    }
  });

  it("rejects an id that is not a slug and a base with no places", () => {
    expect(NAME_BASE_SCHEMA.safeParse({ ...minimal, id: "Test Base" }).success).toBe(false);
    expect(NAME_BASE_SCHEMA.safeParse({ ...minimal, places: undefined }).success).toBe(false);
  });
});
