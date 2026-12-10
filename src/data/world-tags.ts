// The world-tag catalog: two tags set a star system apart, and a save stores only their ids. The
// tables are rewritten from the SWN world-tag chapters in generic wording; the keys here are the
// stable pointers. See docs/plans/world-tags.md.
import tags from "./world-tags.json" with { type: "json" };

export type WorldTagGroup = "danger" | "economy" | "environment" | "mystery" | "politics" | "society";

/** The chart facts a tag's requirements can read, all derived from the system's burg */
export const WORLD_TAG_REQUIREMENTS = [
  "anomaly",
  "border",
  "capital",
  "highTech",
  "junction",
  "lowTech",
  "outpost",
  "shipyard",
  "unstable"
] as const;

export type WorldTagRequirement = (typeof WORLD_TAG_REQUIREMENTS)[number];

export interface WorldTag {
  /** the display name; freely editable, unlike the id */
  name: string;
  group: WorldTagGroup;
  /** chart facts that must hold before the tag rolls for a system; a GM pick is never gated */
  requires?: WorldTagRequirement[];
  description: string;
  enemies: string[];
  friends: string[];
  complications: string[];
  things: string[];
  places: string[];
  /** ids this tag never shares a system with; stored on both sides of a pair */
  conflicts?: string[];
}

/** id → tag; the keys are the only thing a save carries */
export const WORLD_TAGS = tags as unknown as Record<string, WorldTag>;

export const WORLD_TAG_IDS = Object.keys(WORLD_TAGS);

export function worldTag(id: string): WorldTag | undefined {
  return WORLD_TAGS[id];
}

/** Every id a tag conflicts with, in both directions of a pair. */
export function conflictsOf(id: string): Set<string> {
  const out = new Set<string>(WORLD_TAGS[id]?.conflicts ?? []);
  for (const other of WORLD_TAG_IDS) if (WORLD_TAGS[other]!.conflicts?.includes(id)) out.add(other);
  return out;
}
