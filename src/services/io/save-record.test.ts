// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/fonts", () => ({ getUsedFonts: () => [] }));
vi.mock("@/services", () => ({ Services: { Cloud: { save: vi.fn() } } }));
vi.mock("@/model/story/notes", () => ({ Notes: { list: () => [] } }));

import { Names } from "@/model/society/names-generator";
import { decodeCells, type NumericArray, type NumericKind } from "./record-encoding";
import { Save } from "./save";

const decodeAny = decodeCells as (text: string, kind: NumericKind) => NumericArray;

beforeEach(() => {
  Names.nameBases = [];
  globalThis.options = {
    map: { seed: "Record-Test", graph: { width: 100, height: 100 } }
  } as never;
  globalThis.styles = {} as never;
  globalThis.grid = {
    spacing: 4,
    cellsX: 10,
    cellsY: 10,
    boundary: [],
    points: [],
    features: [],
    cells: {
      h: new Uint8Array([1, 2, 3]),
      prec: new Uint8Array([4, 5, 6]),
      f: new Uint16Array([7, 8, 9]),
      t: new Int8Array([-1, 0, 1]),
      temp: new Int8Array([-20, 0, 20])
    }
  } as never;
  globalThis.pack = {
    cells: {
      i: new Uint32Array([0, 1, 2]),
      pop: new Float32Array([0, 1.5, 123.5]),
      biome: new Uint8Array([1, 2, 3]),
      burg: new Uint16Array([0, 1, 0]),
      conf: new Uint16Array([0, 1, 1]),
      culture: new Uint16Array([0, 1, 1]),
      fl: new Uint16Array([0, 5, 6]),
      r: new Uint16Array([1, 2, 3]),
      s: new Int16Array([-1, 0, 1]),
      state: new Uint16Array([0, 1, 1]),
      religion: new Uint16Array([0, 1, 1]),
      province: new Uint16Array([0, 1, 1]),
      good: new Uint16Array([0, 2, 2]),
      market: new Uint16Array([0, 1, 1]),
      prosperity: new Uint8Array([0, 5, 5]),
      development: new Uint8Array([0, 6, 6]),
      routes: {}
    },
    features: [],
    biomes: [],
    cultures: [],
    states: [],
    burgs: [],
    religions: [],
    provinces: [],
    rivers: [],
    relief: [],
    markers: [],
    routes: [],
    zones: [],
    ice: [],
    markets: [],
    deals: [],
    addedLabels: [],
    measurers: [],
    journeys: [],
    legends: [],
    factions: [],
    cellsRoutes: {}
  } as never;
});

describe("saved records", () => {
  it("writes cell arrays as self-describing base64 and leaves the SVG slot empty", () => {
    const data = Save.prepareMapData().split("\r\n");

    expect(data[5]).toBe("");
    expect(data[7]).toMatch(/^b64:u8:/);
    expect(data[9]).toMatch(/^b64:u16:/);
    expect(data[10]).toMatch(/^b64:i8:/);
    expect(data[21]).toMatch(/^b64:f32:/);
    expect(data[24]).toMatch(/^b64:i16:/);
    expect(data[54]).toMatch(/^b64:u8:/);
    expect(data[7]).not.toContain(",");
    expect([...decodeCells(data[21]!, "f32")]).toEqual([0, 1.5, 123.5]);
    expect([...decodeCells(data[7]!, "u8")]).toEqual([1, 2, 3]);

    // every slot the loader decodes, with the kind it asks for
    const slots: Record<number, NumericKind> = {
      7: "u8",
      8: "u8",
      9: "u16",
      10: "i8",
      11: "i8",
      16: "u8",
      17: "u16",
      18: "u16",
      19: "u16",
      20: "u16",
      21: "f32",
      22: "u16",
      24: "i16",
      25: "u16",
      26: "u16",
      27: "u16",
      40: "u16",
      44: "u16",
      54: "u8",
      55: "u8"
    };
    for (const [slot, kind] of Object.entries(slots)) {
      expect(data[Number(slot)]).toMatch(new RegExp(`^b64:${kind}:`));
      expect(() => decodeAny(data[Number(slot)]!, kind)).not.toThrow();
    }
  });
});
