/** gzip a text as a Blob; plain bytes where the platform has no CompressionStream. */
export async function gzipText(text: string): Promise<Blob> {
  if (typeof CompressionStream === "undefined") return new Blob([text], { type: "application/gzip" });
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}
