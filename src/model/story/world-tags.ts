// The system's world tags: two catalog ids, shown as formatted readouts in the editor and the
// inspector. A system without a stored pair reads a seeded roll — the seed is the storage — and
// rolling or picking writes the ids onto the burg. See docs/plans/world-tags.md.

import { readingOf } from "@/data/astral-markers";
import { conflictsOf, WORLD_TAG_IDS, type WorldTag, worldTag } from "@/data/world-tags";
import { capitalize, escapeHtml } from "@/utils/string-utils";

export interface SystemWorldTags {
  burgId: number;
  /** the pair as stored or rolled; what a save carries */
  ids: [string, string];
  /** the same pair resolved from the catalog */
  tags: [WorldTag, WorldTag];
}

/** how many salts a roll may pass over before it settles for the first alternative */
const ROLL_SALTS = 50;

/** The system's two tags: its stored pair when valid, else the chart's seeded roll. */
export function worldTagsFor(burgId: number): SystemWorldTags | null {
  const ids = currentIds(burgId);
  if (!ids) return null;
  return { burgId, ids, tags: [worldTag(ids[0])!, worldTag(ids[1])!] };
}

/** A fresh seeded pair that differs from the system's current one, for the Roll button. */
export function nextWorldTags(burgId: number): [string, string] | null {
  const current = currentIds(burgId);
  if (!current) return null;
  for (let salt = 1; salt <= ROLL_SALTS; salt++) {
    const pair = rollTags(burgId, salt);
    if (pair[0] !== current[0] || pair[1] !== current[1]) return pair;
  }
  return rollTags(burgId, 1);
}

const TAG_LISTS = [
  ["enemies", "Enemies"],
  ["friends", "Friends"],
  ["complications", "Complications"],
  ["things", "Things"],
  ["places", "Places"]
] as const;

/** The formatted readout for a system's two tags; the one HTML both surfaces render. */
export function worldTagsHtml(tags: readonly [WorldTag, WorldTag]): string {
  return tags
    .map(
      tag =>
        `<div class="astral-tag"><div class="astral-tag__name">${escapeHtml(tag.name)}</div>` +
        `<p class="astral-tag__description">${escapeHtml(tag.description)}</p>` +
        TAG_LISTS.map(
          ([list, label]) =>
            `<div class="astral-tag__list"><strong>${label}:</strong> ${tag[list].map(escapeHtml).join(", ")}</div>`
        ).join("") +
        `</div>`
    )
    .join("");
}

/** The ids a system reads now: stored when valid, else the seeded pair. */
function currentIds(burgId: number): [string, string] | null {
  if (typeof pack === "undefined" || !pack?.burgs?.[burgId]) return null;
  const burg = pack.burgs[burgId]!;
  if (burg.removed) return null;
  return storedIds(burg) ?? rollTags(burgId, 0);
}

/** The burg's stored pair, as long as both ids resolve and differ; junk never throws. */
function storedIds(burg: { worldTags?: string[] }): [string, string] | null {
  const ids = burg.worldTags;
  if (!Array.isArray(ids) || ids.length !== 2) return null;
  const [first, second] = ids;
  if (first === second || !worldTag(first) || !worldTag(second)) return null;
  return [first, second];
}

/** The chart's roll for a system: two distinct tags, the second outside the first's conflicts. */
function rollTags(burgId: number, salt: number): [string, string] {
  const seed = `${mapSeed()}/astral/worldtags/${burgId}/${salt}`;
  const first = pick(WORLD_TAG_IDS, `${seed}/0`);
  const excluded = conflictsOf(first);
  excluded.add(first);
  const rest = WORLD_TAG_IDS.filter(id => !excluded.has(id));
  return [first, pick(rest, `${seed}/1`)];
}

function mapSeed(): string {
  return typeof options === "undefined" ? "" : (options?.map?.seed ?? "");
}

/** A stable pick from a list, seeded by a string (the same hash as the anomaly legends). */
function pick(words: string[], seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return words[hash % words.length];
}

// Chart facts, moved here from the dossier; the tag eligibility of a later phase reads them.

export interface WorldTypeFacts {
  population: number;
  capital: boolean;
  development: number;
  port: boolean;
  tags: string[];
  alignment?: string;
}

export function worldTypeFor(facts: WorldTypeFacts): string {
  if (!facts.population) return "wilderness";
  if (facts.capital) return "capital";
  if (facts.alignment === "evil") return "subject";
  if (facts.development >= 78) return "advanced";
  if (facts.tags.includes("agricultural") || facts.tags.includes("livestock")) return "agricultural";
  if (facts.tags.includes("mineral")) return "mining";
  if (facts.development >= 54 || facts.tags.includes("structural") || facts.tags.includes("component")) {
    return "industrial";
  }
  if (facts.port && facts.population >= 1_000_000) return "trade";
  if (facts.development < 34) return "frontier";
  return "settled";
}

export function isLowTech(
  cell: number,
  development: number,
  stateAt: (cellId: number) => number,
  neighbors: number[]
): boolean {
  if (development <= 0 || development >= 54) return false;
  const neighborStates = new Set(neighbors.map(stateAt).filter(state => state > 0 && state !== stateAt(cell)));
  const neighborDevelopment = Math.max(
    0,
    ...[...neighborStates].map(stateId => pack.cultures?.[pack.states?.[stateId]?.culture ?? 0]?.development ?? 0)
  );
  return neighborDevelopment - development >= 25;
}

export function laneCount(cell: number): number {
  const links = pack.cells?.routes?.[cell];
  return links ? Object.keys(links).length : 0;
}

/** Anomalies on the system's own cell or within a short hop of it. */
export function anomaliesNear(cell: number, x: number, y: number): string[] {
  const reach = (typeof options === "undefined" ? 1000 : (options?.map?.graph?.width ?? 1000)) * 0.06;
  const found = new Set<string>();
  for (const marker of pack.markers ?? []) {
    if (marker.hidden) continue;
    const reading = readingOf(marker.type);
    if (!reading) continue;
    if (marker.cell !== cell && Math.hypot(marker.x - x, marker.y - y) > reach) continue;
    found.add(capitalize(reading.reading));
  }
  return [...found];
}
