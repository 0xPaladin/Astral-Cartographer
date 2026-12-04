/** gzip a text as a Blob; plain bytes where the platform has no CompressionStream. */
export async function gzipText(text: string): Promise<Blob> {
  if (typeof CompressionStream === "undefined") return new Blob([text], { type: "application/gzip" });
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

/** Read a gzipped text, falling back to plain text when the blob is not gzip. */
export async function gunzipText(blob: Blob): Promise<string> {
  const magic = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (magic[0] !== 0x1f || magic[1] !== 0x8b) return blob.text();
  if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot decompress gzip files");
  const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}
