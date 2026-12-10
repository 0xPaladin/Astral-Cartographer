import { describe, expect, it } from "vitest";
import { conflictsOf, WORLD_TAG_IDS, WORLD_TAG_REQUIREMENTS, WORLD_TAGS, worldTag } from "./world-tags";

// The Revised d100 table plus the Observatory's fourteen additions, under their generic ids.
const REQUIRED_IDS = [
  "abandoned-colony",
  "alien-ruins",
  "altered-humanity",
  "anarchists",
  "anthropomorphs",
  "hidden-contact",
  "badlands-world",
  "battleground",
  "beastmasters",
  "bubble-cities",
  "cheap-life",
  "civil-war",
  "cold-war",
  "colonized-population",
  "cultural-power",
  "cybercommunists",
  "cyborgs",
  "cyclical-doom",
  "desert-world",
  "doomed-world",
  "dying-race",
  "eugenic-cult",
  "banking-house",
  "fallen-hegemon",
  "feral-world",
  "flying-cities",
  "forbidden-tech",
  "former-warriors",
  "freak-geology",
  "freak-weather",
  "friendly-foe",
  "gold-rush",
  "great-work",
  "hatred",
  "heavy-industry",
  "heavy-mining",
  "hivemind",
  "hostile-biosphere",
  "holy-war",
  "hostile-space",
  "immortals",
  "local-specialty",
  "local-tech",
  "major-spaceyard",
  "mandarinate",
  "imperial-remnant",
  "man-eaters",
  "megacorps",
  "mercenaries",
  "minimal-contact",
  "gender-hierarchy",
  "night-world",
  "nomads",
  "oceanic-world",
  "out-of-contact",
  "tech-wardens",
  "outpost-world",
  "pilgrimage-site",
  "pleasure-world",
  "police-state",
  "post-scarcity",
  "knowledge-archive",
  "relic-cultists",
  "prison-planet",
  "primitive-aliens",
  "psychic-academy",
  "psychic-fear",
  "psychic-worship",
  "quarantined-world",
  "radioactive-world",
  "refugees",
  "regional-hegemon",
  "restrictive-laws",
  "revanchists",
  "revolutionaries",
  "rigid-culture",
  "rising-hegemon",
  "ritual-combat",
  "robots",
  "seagoing-cities",
  "sealed-menace",
  "secret-masters",
  "sectarians",
  "seismic-instability",
  "shackled-world",
  "societal-despair",
  "sole-supplier",
  "taboo-treasure",
  "terraform-failure",
  "theocracy",
  "tomb-world",
  "trade-hub",
  "tyranny",
  "urbanized-surface",
  "unbound-ai",
  "utopia",
  "warlords",
  "xenophiles",
  "xenophobes",
  "zombies",
  "artistic",
  "deceptive",
  "fashion",
  "fusion",
  "honorable",
  "liberal",
  "obsessed",
  "peaceful",
  "progressive",
  "recovering",
  "taboo",
  "tourist-attraction",
  "unusual-custom",
  "violent"
];

// Source setting flavor that must not survive the generic pass.
const FLAVOR =
  /pre-?tech|post-?tech|mal-?tech|psi-?tech|xeno-?tech|psionic|\bmandate\b|\bterran\b|spike drive|jump gate|unbraked|perimeter|preceptor|exchange of light|area 51|\btl\s?\d|soviet|stalin|gulag|dear leader|code duella|empty quarter|brain-gelding|\bthe silence\b|the scream/i;

const LISTS = ["enemies", "friends", "complications", "things", "places"] as const;

describe("world tags catalog", () => {
  it("holds every tag of the two source tables", () => {
    for (const id of REQUIRED_IDS) expect(WORLD_TAGS[id], id).toBeDefined();
    expect(WORLD_TAG_IDS.length).toBeGreaterThanOrEqual(REQUIRED_IDS.length);
  });

  it("uses stable kebab-case ids and unique names", () => {
    const names = new Set<string>();
    for (const id of WORLD_TAG_IDS) {
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      const name = WORLD_TAGS[id]!.name;
      expect(name.trim()).toBeTruthy();
      expect(names.has(name), `${id} repeats the name ${name}`).toBe(false);
      names.add(name);
    }
  });

  it("gives every tag a description, five populated lists and a known group", () => {
    for (const [id, tag] of Object.entries(WORLD_TAGS)) {
      expect(tag.description.trim(), id).toBeTruthy();
      for (const list of LISTS) {
        expect(tag[list].length, `${id}.${list}`).toBeGreaterThanOrEqual(2);
        for (const entry of tag[list]) expect(entry.trim(), `${id}.${list}`).toBeTruthy();
      }
    }
  });

  it("keeps conflicts symmetric and resolvable in both directions", () => {
    for (const id of WORLD_TAG_IDS) {
      for (const other of WORLD_TAGS[id]!.conflicts ?? []) {
        expect(WORLD_TAGS[other], `${id} -> ${other}`).toBeDefined();
        expect(WORLD_TAGS[other]!.conflicts, `${id} -> ${other}`).toContain(id);
      }
      for (const other of conflictsOf(id)) expect(conflictsOf(other).has(id), `${id} <-> ${other}`).toBe(true);
    }
  });

  it("carries no source setting flavor", () => {
    for (const [id, tag] of Object.entries(WORLD_TAGS)) {
      const text = [tag.name, tag.description, ...LISTS.flatMap(list => tag[list])].join("\n");
      expect(FLAVOR.test(text), `${id} keeps the flavor word: ${FLAVOR.exec(text)?.[0] ?? ""}`).toBe(false);
    }
  });

  it("requires only chart facts the model computes", () => {
    for (const [id, tag] of Object.entries(WORLD_TAGS))
      for (const key of tag.requires ?? [])
        expect(WORLD_TAG_REQUIREMENTS.includes(key), `${id} requires unknown fact ${key}`).toBe(true);
  });

  it("resolves lookups and conflicts", () => {
    expect(worldTag("trade-hub")?.name).toBe("Trade Hub");
    expect(worldTag("no-such-tag")).toBeUndefined();
    expect(conflictsOf("peaceful")).toContain("violent");
    expect(conflictsOf("violent")).toContain("peaceful");
    expect(conflictsOf("anarchists")).toEqual(new Set(["tyranny", "police-state", "restrictive-laws"]));
    expect(conflictsOf("zombies").size).toBe(0);
  });
});
