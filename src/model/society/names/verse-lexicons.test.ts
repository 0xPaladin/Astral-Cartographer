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
  "verse-frontier",
  "verse-archilect",
  "verse-archon",
  "verse-elysian",
  "verse-solari",
  "verse-hegemony",
  "verse-syndicate",
  "verse-echani",
  "verse-crysik",
  "verse-mi-go",
  "verse-huijhoh",
  "verse-the-one",
  "tiamat",
  "gruumsh",
  "apocrys",
  "maglubiyet",
  "orcus",
  "dagon",
  "wendigo",
  "nurgle",
  "trek-core",
  "trek-terran",
  "trek-continental",
  "trek-synthetic",
  "trek-logician",
  "trek-starkin",
  "trek-honor",
  "trek-directorate",
  "trek-mercantile",
  "trek-dominion",
  "trek-collective",
  "grimdark-core",
  "grimdark-gothic",
  "grimdark-iron",
  "grimdark-machine",
  "grimdark-voidelf",
  "grimdark-corsair",
  "grimdark-greenskin",
  "grimdark-swarm",
  "grimdark-ruin",
  "grimdark-caste",
  "imperium-core",
  "imperium-marches",
  "imperium-noble",
  "cosmic-core",
  "cosmic-terran",
  "cosmic-concord",
  "cosmic-dominion",
  "cosmic-skysong",
  "cosmic-ravager",
  "cosmic-prime",
  "cosmic-morphic",
  "cosmic-gifted",
  "cosmic-mystic",
  "cosmic-synthetic",
  "fey",
  "grave",
  "merfolk",
  "beastfolk",
  "elemental",
  "eldritch",
  "tribal"
] as const;

const ROOTS = [
  "verse-accord",
  "verse-ancient",
  "verse-xothian",
  "verse-thrall",
  "verse-frontier",
  "trek-core",
  "grimdark-core",
  "imperium-core",
  "cosmic-core",
  "fey",
  "grave",
  "merfolk",
  "beastfolk",
  "elemental",
  "eldritch",
  "tribal"
] as const;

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
  const CHILDREN: Record<string, string> = {
    "verse-archilect": "verse-accord",
    "verse-archon": "verse-accord",
    "verse-elysian": "verse-accord",
    "verse-solari": "verse-accord",
    "verse-hegemony": "verse-ancient",
    "verse-syndicate": "verse-ancient",
    "verse-echani": "verse-ancient",
    "verse-crysik": "verse-ancient",
    "verse-mi-go": "verse-ancient",
    "verse-huijhoh": "verse-ancient",
    "verse-the-one": "verse-ancient",
    tiamat: "verse-xothian",
    gruumsh: "verse-xothian",
    apocrys: "verse-xothian",
    maglubiyet: "verse-xothian",
    orcus: "verse-xothian",
    dagon: "verse-xothian",
    wendigo: "verse-xothian",
    nurgle: "verse-xothian",
    "trek-terran": "trek-core",
    "trek-continental": "trek-core",
    "trek-synthetic": "trek-core",
    "trek-logician": "trek-core",
    "trek-starkin": "trek-core",
    "trek-honor": "trek-core",
    "trek-directorate": "trek-core",
    "trek-mercantile": "trek-core",
    "trek-dominion": "trek-core",
    "trek-collective": "trek-core",
    "grimdark-gothic": "grimdark-core",
    "grimdark-iron": "grimdark-core",
    "grimdark-machine": "grimdark-core",
    "grimdark-voidelf": "grimdark-core",
    "grimdark-corsair": "grimdark-core",
    "grimdark-greenskin": "grimdark-core",
    "grimdark-swarm": "grimdark-core",
    "grimdark-ruin": "grimdark-core",
    "grimdark-caste": "grimdark-core",
    "imperium-marches": "imperium-core",
    "imperium-noble": "imperium-core",
    "cosmic-terran": "cosmic-core",
    "cosmic-concord": "cosmic-core",
    "cosmic-dominion": "cosmic-core",
    "cosmic-skysong": "cosmic-core",
    "cosmic-ravager": "cosmic-core",
    "cosmic-prime": "cosmic-core",
    "cosmic-morphic": "cosmic-core",
    "cosmic-gifted": "cosmic-core",
    "cosmic-mystic": "cosmic-core",
    "cosmic-synthetic": "cosmic-core"
  };

  it("resolves every child to its root", () => {
    for (const [child, parent] of Object.entries(CHILDREN)) {
      expect(NameBases.find(child)?.extends, child).toBe(parent);
      expect(NameBases.find(parent), parent).toBeDefined();
    }
  });

  it("keeps the standalone roots standalone", () => {
    for (const id of [
      "verse-thrall",
      "verse-frontier",
      "fey",
      "grave",
      "merfolk",
      "beastfolk",
      "elemental",
      "eldritch",
      "tribal"
    ]) {
      expect(NameBases.find(id)?.extends, id).toBeUndefined();
    }
  });

  it("inherits an Accord word the Archilect does not write", () => {
    const base = NameBases.find("verse-archilect")!;
    expect(Lexicon.formsOf(base, "haven").length).toBeGreaterThan(0);
  });
});
