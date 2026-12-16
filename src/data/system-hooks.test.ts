import { describe, expect, it } from "vitest";
import { Icons } from "@/model/icons";
import { ANOMALY_FAMILIES } from "./astral-markers";
import {
  SYSTEM_HOOK_CAP_SCOPES,
  SYSTEM_HOOK_GROUPS,
  SYSTEM_HOOK_IDS,
  SYSTEM_HOOK_REQUIREMENTS,
  SYSTEM_HOOKS,
  systemHook
} from "./system-hooks";

const REQUIRED_IDS = [
  "forge-world",
  "agriworld",
  "major-exporter",
  "mining-concern",
  "fuel-skimming",
  "refinery-world",
  "shipbreakers",
  "deep-vein",
  "vintner-world",
  "trade-junction",
  "way-station",
  "free-port",
  "shadow-port",
  "toll-gate",
  "exchange-house",
  "bonded-depot",
  "beast-market",
  "fleet-anchorage",
  "shipyard-world",
  "fortress-world",
  "listening-post",
  "penal-legion",
  "munitions-depot",
  "proving-grounds",
  "blockade-point",
  "picket-station",
  "bureau-world",
  "treaty-port",
  "neutral-ground",
  "exiles-seat",
  "prison-world",
  "quarantine-station",
  "vassal-court",
  "holy-world",
  "pilgrim-destination",
  "monastery-retreat",
  "schism-site",
  "tomb-world",
  "oracles-seat",
  "mission-frontier",
  "university-world",
  "research-station",
  "data-archive",
  "deep-sky-observatory",
  "plague-college",
  "conservatory",
  "navigators-guild",
  "precursor-ruins",
  "first-contact-site",
  "fallen-capital",
  "memorial-field",
  "museum-world",
  "birthplace-of-a-hero",
  "cradle-of-the-folk",
  "working-dig",
  "variant-heartland",
  "refuge-world",
  "utopian-commune",
  "nomad-rendezvous",
  "diaspora-hub",
  "festival-world",
  "fashion-capital",
  "sporting-circuit",
  "broadcast-hub",
  "company-town",
  "garden-world",
  "resort-world",
  "wild-frontier",
  "phenomenon-tourism",
  "terraforming-project",
  "doomed-world",
  "dark-reserve",
  "pirate-port",
  "black-bazaar",
  "cult-stronghold",
  "secret-prison",
  "forbidden-lab",
  "mercenary-hall",
  "salvage-claim"
];

// Source setting flavor that must not survive the generic pass.
const FLAVOR =
  /pre-?tech|post-?tech|mal-?tech|psi-?tech|xeno-?tech|psionic|\bmandate\b|\bterran\b|spike drive|jump drive|jump gate|unbraked|perimeter|preceptor|exchange of light|area 51|\btl\s?\d|soviet|stalin|gulag|dear leader|the scream|imperium|adeptus|mechanicus|astropath|\bsolomani\b|\bvilani\b|\bzhodani\b|\baslan\b/i;

const PROPER_NOUN_FLAVOR = /\bThe Silence\b/;

const KNOWN_BOOST_FAMILIES = new Set([...Object.values(ANOMALY_FAMILIES), "any"]);

describe("system hooks catalog", () => {
  it("holds every planned hook", () => {
    for (const id of REQUIRED_IDS) expect(SYSTEM_HOOKS[id], id).toBeDefined();
    expect(SYSTEM_HOOK_IDS).toHaveLength(REQUIRED_IDS.length);
  });

  it("uses stable kebab-case ids and unique names", () => {
    const names = new Set<string>();
    for (const id of SYSTEM_HOOK_IDS) {
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      const name = SYSTEM_HOOKS[id]!.name;
      expect(name.trim(), id).toBeTruthy();
      expect(names.has(name), `${id} repeats the name ${name}`).toBe(false);
      names.add(name);
    }
  });

  it("gives every hook a non-empty reading, valid group and glyph icon", () => {
    for (const [id, hook] of Object.entries(SYSTEM_HOOKS)) {
      expect(hook.reading.trim(), id).toBeTruthy();
      for (const token of hook.reading.match(/\{[^}]+\}/g) ?? []) expect(token, id).toBe("{good}");
      expect(SYSTEM_HOOK_GROUPS.includes(hook.group), `${id} has unknown group ${hook.group}`).toBe(true);
      expect(hook.icon.trim(), id).toBeTruthy();
      expect(Icons.reference(hook.icon), id).toMatch(/^glyph-/);
    }
  });

  it("requires only chart facts the model computes", () => {
    for (const [id, hook] of Object.entries(SYSTEM_HOOKS)) {
      if (!hook.requires) continue;
      expect(hook.requires.length, id).toBeGreaterThan(0);
      for (const key of hook.requires)
        expect(SYSTEM_HOOK_REQUIREMENTS.includes(key), `${id} requires unknown fact ${key}`).toBe(true);
    }
  });

  it("uses valid caps and known anomaly boost families", () => {
    for (const [id, hook] of Object.entries(SYSTEM_HOOKS)) {
      if (hook.cap) {
        expect(SYSTEM_HOOK_CAP_SCOPES.includes(hook.cap.scope), `${id} has unknown cap scope ${hook.cap.scope}`).toBe(
          true
        );
        expect(Number.isInteger(hook.cap.count) && hook.cap.count >= 1, `${id} cap count`).toBe(true);
      }
      if (hook.boost) {
        expect(hook.boost.length, id).toBeGreaterThan(0);
        for (const family of hook.boost)
          expect(KNOWN_BOOST_FAMILIES.has(family), `${id} boosts unknown family ${family}`).toBe(true);
      }
    }
  });

  it("keeps at least ten uncapped fallback hooks without requirements", () => {
    const fallbacks = SYSTEM_HOOK_IDS.filter(id => {
      const hook = SYSTEM_HOOKS[id]!;
      return !hook.requires?.length && !hook.cap;
    });
    expect(fallbacks.length).toBeGreaterThanOrEqual(10);
  });

  it("carries no source setting flavor", () => {
    for (const [id, hook] of Object.entries(SYSTEM_HOOKS)) {
      const text = `${hook.name}\n${hook.reading}`;
      expect(FLAVOR.test(text), `${id} keeps the flavor word: ${FLAVOR.exec(text)?.[0] ?? ""}`).toBe(false);
      expect(PROPER_NOUN_FLAVOR.test(text), `${id} keeps proper-noun flavor`).toBe(false);
    }
  });

  it("resolves lookups", () => {
    expect(systemHook("fleet-anchorage")?.name).toBe("Fleet Anchorage");
    expect(systemHook("shipbreakers")?.boost).toEqual(["wrecks", "derelicts"]);
    expect(systemHook("no-such-hook")).toBeUndefined();
  });
});
