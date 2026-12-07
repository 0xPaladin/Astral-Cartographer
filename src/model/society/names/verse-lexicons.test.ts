import { beforeAll, describe, expect, it } from "vitest";
import { conceptsOf, isConcept } from "@/data/name-concepts";
import { PATTERNS } from "@/data/name-patterns";
import type { Pattern } from "@/types/names";
import { Lexicon } from "./lexicon";
import { Meanings } from "./meanings";
import { NameBases } from "./name-bases";
import { Toponyms } from "./toponyms-generator";

const PILOT = [
  "verse-accord",
  "verse-ancient",
  "verse-xothian",
  "verse-thrall",
  "verse-archilect",
  "verse-hegemony"
] as const;

const ROOTS = ["verse-accord", "verse-ancient", "verse-xothian", "verse-thrall"] as const;

beforeAll(async () => {
  await NameBases.loadAll();
});

describe.each(PILOT)("%s", id => {
  it("writes only concepts the vocabulary knows", () => {
    const base = NameBases.find(id)!;
    for (const concept of Object.keys(base.lexicon ?? {})) expect(isConcept(concept), concept).toBe(true);
  });

  it("renders every pattern without a leaked mark", () => {
    const base = NameBases.find(id)!;
    for (const pattern of Object.keys(PATTERNS) as Pattern[]) {
      const { name, meaning } = Toponyms.sample(base, { pattern });
      expect(name, `${id} ${pattern}`).toMatch(/^\p{Lu}/u);
      expect(name, `${id} ${pattern}`).not.toMatch(/[{}]|\+|ERROR|undefined/u);
      expect(Meanings.render(meaning, id)).toBe(name);
    }
  });
});

describe.each(ROOTS)("%s root", id => {
  it("writes enough places to be fluent", () => {
    const base = NameBases.find(id)!;
    const written = Lexicon.writtenConcepts(base);
    const places = conceptsOf("generic").filter(concept => written.has(concept));
    expect(places.length).toBeGreaterThanOrEqual(74);
  });
});

describe("verse lineage", () => {
  it("puts the pilot children under their roots", () => {
    expect(NameBases.find("verse-archilect")?.extends).toBe("verse-accord");
    expect(NameBases.find("verse-hegemony")?.extends).toBe("verse-ancient");
    expect(NameBases.find("verse-thrall")?.extends).toBeUndefined();
  });

  it("inherits an Accord word the Archilect does not write", () => {
    const base = NameBases.find("verse-archilect")!;
    expect(Lexicon.formsOf(base, "haven").length).toBeGreaterThan(0);
  });
});
