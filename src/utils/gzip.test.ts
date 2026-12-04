import { describe, expect, it } from "vitest";
import { gzipText } from "./gzip";

describe("gzipText", () => {
  it("compresses a sector and round-trips it", async () => {
    const text = JSON.stringify({ worlds: Array.from({ length: 500 }, (_, i) => ({ i, name: `World ${i}` })) });
    const blob = await gzipText(text);
    expect(blob.size).toBeGreaterThan(0);
    expect(blob.size).toBeLessThan(text.length);

    const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
    expect(await new Response(stream).text()).toBe(text);
  });
});
