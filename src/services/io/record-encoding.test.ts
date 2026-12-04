import { describe, expect, it } from "vitest";
import { decodeCells, encodeCells, type NumericArray, type NumericKind } from "./record-encoding";

const decodeAny = decodeCells as (text: string, kind: NumericKind) => NumericArray;

describe("cell record encoding", () => {
  it.each([
    ["u8", [0, 1, 200, 255]],
    ["u16", [0, 1, 65535, 12345]],
    ["i8", [-128, -1, 0, 127]],
    ["i16", [-32768, -1, 0, 32767]],
    ["f32", [0, -1.5, 3.25, 123.5]]
  ] as const)("round-trips %s cells", (kind, values) => {
    const encoded = encodeCells(values, kind);
    expect(encoded.startsWith(`b64:${kind}:`)).toBe(true);
    expect([...decodeAny(encoded, kind)]).toEqual([...values]);
  });

  it("keeps reading the legacy comma form", () => {
    expect([...decodeCells("0,1,200,255", "u8")]).toEqual([0, 1, 200, 255]);
    expect([...decodeCells("-128,-1,0,127", "i8")]).toEqual([-128, -1, 0, 127]);
    expect([...decodeCells("", "u16")]).toEqual([]);
  });

  it("rejects a mismatched kind", () => {
    const encoded = encodeCells([1, 2, 3], "u16");
    expect(() => decodeCells(encoded, "u8")).toThrow("u16");
  });

  it("is smaller than the comma form on a real cell count", () => {
    const cells = Array.from({ length: 10_000 }, (_, i) => i % 250);
    for (const kind of ["u8", "u16"] as const) {
      expect(encodeCells(cells, kind).length).toBeLessThan(cells.join(",").length);
    }
    const populations = cells.map(value => value + 0.1234);
    expect(encodeCells(populations, "f32").length).toBeLessThan(populations.join(",").length);
  });
});
