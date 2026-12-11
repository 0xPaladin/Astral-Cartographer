export interface IndexedRecord {
  i?: number;
  removed?: boolean;
}

/** Live records: drops the index-0 placeholder and soft-deleted entries. */
export function live<T extends IndexedRecord>(items: readonly (T | undefined)[] | undefined): T[] {
  return (items ?? []).filter((item): item is T => Boolean(item && item.i !== 0 && !item.removed));
}

export function readPath(value: unknown, segments: readonly string[]): unknown {
  let current = value;
  for (const segment of segments) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}
