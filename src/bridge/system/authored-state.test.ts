import { describe, expect, it } from "vitest";
import { applyAuthored, authoredKey, captureAuthored } from "./authored-state";

const packWithSheets = () => ({
  states: [
    { i: 0 },
    {
      i: 1,
      name: "Aeloria",
      kingdom: { name: "Aeloria", turn: 3 },
      fateKingdom: { name: "Aeloria" },
      note: "old realm"
    },
    { i: 2, name: "Gone", removed: true, kingdom: { name: "Gone" } }
  ],
  burgs: [
    { i: 0 },
    {
      i: 1,
      name: "Haven",
      downtime: { organizations: [] },
      fate: { organizations: [] },
      kingdom: { type: "city" },
      note: "port"
    },
    { i: 2, name: "Plain" }
  ],
  provinces: [{ i: 0 }, { i: 1, note: "a province" }],
  cultures: [{ i: 0 }, { i: 1, note: "" }],
  religions: [{ i: 0 }],
  markers: [{ i: 1, note: "a wreck" }],
  features: [{ i: 1, note: "a lake" }],
  rivers: [{ i: 1, note: "a river" }],
  routes: [{ i: 1, note: "a road" }],
  zones: [{ i: 1, note: "a zone" }],
  addedLabels: [{ i: 1, note: "a label" }]
});

describe("authored state", () => {
  it("captures sheets and every note kind, skipping the neutral slot, removed entities and empty notes", () => {
    const authored = captureAuthored(packWithSheets());

    expect(authored?.states).toEqual([
      { id: 1, kingdom: { name: "Aeloria", turn: 3 }, fateKingdom: { name: "Aeloria" }, note: "old realm" }
    ]);
    expect(authored?.burgs).toEqual([
      {
        id: 1,
        downtime: { organizations: [] },
        fate: { organizations: [] },
        kingdom: { type: "city" },
        note: "port"
      }
    ]);
    expect(authored?.notes).toEqual([
      { kind: "province", id: 1, note: "a province" },
      { kind: "marker", id: 1, note: "a wreck" },
      { kind: "feature", id: 1, note: "a lake" },
      { kind: "river", id: 1, note: "a river" },
      { kind: "route", id: 1, note: "a road" },
      { kind: "zone", id: 1, note: "a zone" },
      { kind: "label", id: 1, note: "a label" }
    ]);
  });

  it("returns undefined for a pack with nothing authored", () => {
    expect(captureAuthored({ states: [{ i: 1 }], burgs: [{ i: 1 }], provinces: [{ i: 1 }] })).toBeUndefined();
  });

  it("puts the sheets and notes back on a freshly built pack", () => {
    const authored = captureAuthored(packWithSheets());
    const rebuilt = {
      states: [{ i: 0 }, { i: 1, name: "Aeloria" }],
      burgs: [{ i: 0 }, { i: 1, name: "Haven" }],
      provinces: [{ i: 0 }, { i: 1 }],
      markers: [{ i: 1 }],
      features: [{ i: 1 }],
      rivers: [{ i: 1 }],
      routes: [{ i: 1 }],
      zones: [{ i: 1 }],
      addedLabels: [{ i: 1 }]
    };

    applyAuthored(rebuilt, authored);

    expect(rebuilt.states[1]).toMatchObject({ kingdom: { name: "Aeloria", turn: 3 }, note: "old realm" });
    expect(rebuilt.burgs[1]).toMatchObject({ downtime: { organizations: [] }, note: "port" });
    expect(rebuilt.provinces[1]).toEqual({ i: 1, note: "a province" });
    expect(rebuilt.markers[0]).toEqual({ i: 1, note: "a wreck" });
  });

  it("keeps the key stable and distinct", () => {
    const authored = captureAuthored(packWithSheets());
    expect(authoredKey(authored)).toBe(authoredKey(captureAuthored(packWithSheets())));
    expect(authoredKey(authored)).not.toBe(authoredKey(undefined));
  });
});
