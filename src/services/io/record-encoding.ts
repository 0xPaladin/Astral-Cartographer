// Compact per-cell records: base64 of a typed array, with the legacy comma form still readable.

export type NumericKind = "u8" | "u16" | "i8" | "i16" | "f32";

const PREFIX = "b64:";
const BYTES: Record<NumericKind, number> = { u8: 1, u16: 2, i8: 1, i16: 2, f32: 4 };
const CHUNK = 0x8000;

export type NumericArray = Uint8Array | Uint16Array | Int8Array | Int16Array | Float32Array;

function create(kind: NumericKind, length: number): NumericArray {
  switch (kind) {
    case "u8":
      return new Uint8Array(length);
    case "u16":
      return new Uint16Array(length);
    case "i8":
      return new Int8Array(length);
    case "i16":
      return new Int16Array(length);
    case "f32":
      return new Float32Array(length);
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Encode a cell array as `b64:<kind>:<base64>`; no separators, no CRLF. */
export function encodeCells(values: ArrayLike<number>, kind: NumericKind): string {
  const array = create(kind, values.length);
  for (let i = 0; i < values.length; i++) array[i] = values[i]!;
  const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  return `${PREFIX}${kind}:${toBase64(bytes)}`;
}

export function decodeCells(text: string, kind: "u8"): Uint8Array;
export function decodeCells(text: string, kind: "u16"): Uint16Array;
export function decodeCells(text: string, kind: "i8"): Int8Array;
export function decodeCells(text: string, kind: "i16"): Int16Array;
export function decodeCells(text: string, kind: "f32"): Float32Array;
export function decodeCells(text: string, kind: NumericKind): NumericArray {
  if (!text.startsWith(PREFIX)) {
    // pre-binary saves: a comma-separated list, the same as the old loader read
    const values = text ? text.split(",").map(Number) : [];
    const legacy = create(kind, values.length);
    for (let i = 0; i < values.length; i++) legacy[i] = values[i]!;
    return legacy;
  }

  const [tag, payload] = text.slice(PREFIX.length).split(":", 2);
  if (tag !== kind) throw new Error(`Saved ${tag} cells where ${kind} was expected`);
  const bytes = fromBase64(payload ?? "");
  if (bytes.length % BYTES[kind] !== 0) throw new Error(`A ${kind} cell record has a partial value`);
  const array = create(kind, bytes.length / BYTES[kind]);
  new Uint8Array(array.buffer).set(bytes);
  return array;
}
