// The system's world tags: two catalog ids, shown as formatted readouts in the editor and the
// inspector. A system without a stored pair reads a seeded roll — drawn from the tags its chart can
// support — and rolling or picking writes the ids onto the burg. See docs/plans/world-tags.md.

import { readingOf } from "@/data/astral-markers";
import {
  conflictsOf,
  WORLD_TAG_IDS,
  WORLD_TAGS,
  type WorldTag,
  type WorldTagRequirement,
  worldTag
} from "@/data/world-tags";
import { isCapital, isCoreOrCapital } from "@/model/physical/astral-naming";
import { escapeHtml } from "@/utils/string-utils";

export interface SystemWorldTags {
  burgId: number;
  /** the pair as stored or rolled; what a save carries */
  ids: [string, string];
  /** the same pair resolved from the catalog */
  tags: [WorldTag, WorldTag];
}

/** how many salts a roll may pass over before it settles for the first alternative */
const ROLL_SALTS = 50;

/** the development a chart needs before its high-tech tags roll */
const ADVANCED_DEVELOPMENT = 78;

/** The chart facts a tag's requirements read, from the burg and its cell */
type ChartFacts = Record<WorldTagRequirement, boolean>;

/** the burg shape the tag facts read; a system is a burg */
interface TaggedBurg {
  i: number;
  removed?: boolean;
  cell: number;
  x: number;
  y: number;
  capital?: number;
  port?: number;
  state?: number;
  culture?: number;
  worldTags?: string[];
}

interface TagRead {
  facts: ChartFacts;
  ids: [string, string];
}

/** The system's two tags: its stored pair when valid, else the chart's seeded roll. */
export function worldTagsFor(burgId: number): SystemWorldTags | null {
  if (typeof pack === "undefined" || !pack?.burgs?.[burgId]) return null;
  const burg = pack.burgs[burgId] as TaggedBurg | undefined;
  if (!burg || burg.removed) return null;
  const ids = storedIds(burg) ?? rollTags(burgId, 0, chartFacts(burg));
  return { burgId, ids, tags: [worldTag(ids[0])!, worldTag(ids[1])!] };
}

/** A fresh seeded pair that differs from the system's current one, for the Roll button. */
export function nextWorldTags(burgId: number): [string, string] | null {
  const read = readFor(burgId);
  if (!read) return null;
  for (let salt = 1; salt <= ROLL_SALTS; salt++) {
    const pair = rollTags(burgId, salt, read.facts);
    if (pair[0] !== read.ids[0] || pair[1] !== read.ids[1]) return pair;
  }
  return rollTags(burgId, 1, read.facts);
}

/** The pool a system's rolls draw from: the catalog minus the tags its chart cannot support. */
export function eligibleWorldTags(burgId: number): string[] {
  const read = readFor(burgId);
  if (!read) return [];
  return WORLD_TAG_IDS.filter(id => eligibleByFacts(id, read.facts));
}

/** The chart facts and ids a system reads now: stored when valid, else the seeded pair. */
function readFor(burgId: number): TagRead | null {
  if (typeof pack === "undefined" || !pack?.burgs?.[burgId]) return null;
  const burg = pack.burgs[burgId] as TaggedBurg | undefined;
  if (!burg || burg.removed) return null;
  const facts = chartFacts(burg);
  return { facts, ids: storedIds(burg) ?? rollTags(burgId, 0, facts) };
}

/** The burg's stored pair, as long as both ids resolve and differ; junk never throws. */
function storedIds(burg: TaggedBurg): [string, string] | null {
  const ids = burg.worldTags;
  if (!Array.isArray(ids) || ids.length !== 2) return null;
  const [first, second] = ids;
  if (first === second || !worldTag(first) || !worldTag(second)) return null;
  return [first, second];
}

/** The chart's roll for a system: two distinct eligible tags, the second outside the first's conflicts. */
function rollTags(burgId: number, salt: number, facts: ChartFacts): [string, string] {
  const seed = `${mapSeed()}/astral/worldtags/${burgId}/${salt}`;
  const eligible = WORLD_TAG_IDS.filter(id => eligibleByFacts(id, facts));
  const pool = eligible.length >= 2 ? eligible : WORLD_TAG_IDS; // a chart that fits nothing still rolls
  const first = pick(pool, `${seed}/0`);
  const excluded = conflictsOf(first);
  excluded.add(first);
  const rest = pool.filter(id => !excluded.has(id));
  return [first, pick(rest.length ? rest : pool, `${seed}/1`)];
}

function eligibleByFacts(id: string, facts: ChartFacts): boolean {
  const requires = WORLD_TAGS[id]?.requires;
  return !requires || requires.every(key => facts[key]);
}

/** The chart facts a tag's requirements read, from the burg and its cell */
function chartFacts(burg: TaggedBurg): ChartFacts {
  const stateId = burg.state ?? 0;
  const neighbors = pack.cells?.c?.[burg.cell] ?? [];
  const stateAt = (cellId: number) => pack.cells?.state?.[cellId] ?? 0;
  const development = pack.cells?.development?.[burg.cell] ?? pack.cultures?.[burg.culture ?? 0]?.development ?? 0;
  const state = pack.states?.[stateId];
  return {
    anomaly: hasAnomalyNear(burg.cell, burg.x, burg.y),
    border: neighbors.some(neighbor => stateAt(neighbor) !== stateId),
    capital: Boolean(burg.capital) || isCapital(burg),
    highTech: development >= ADVANCED_DEVELOPMENT,
    junction: laneCount(burg.cell) >= 3,
    lowTech: isLowTech(burg.cell, development, stateAt, neighbors),
    outpost: !isCoreOrCapital(burg),
    shipyard: Boolean(burg.port),
    unstable: (state?.kingdom?.unrest ?? 0) >= 2 || (state?.alert ?? 0) >= 3
  };
}

const TAG_LISTS = [
  ["enemies", "Enemies"],
  ["friends", "Friends"],
  ["complications", "Complications"],
  ["things", "Things"],
  ["places", "Places"]
] as const;

/** The body of a single world tag (description and lists, without its title). */
export function worldTagBodyHtml(tag: WorldTag): string {
  return (
    `<p class="astral-tag__description">${escapeHtml(tag.description)}</p>` +
    TAG_LISTS.map(
      ([list, label]) =>
        `<div class="astral-tag__list"><strong>${label}:</strong> ${tag[list].map(escapeHtml).join(", ")}</div>`
    ).join("")
  );
}

/** The formatted readout for a system's two tags; the one HTML both surfaces render. */
export function worldTagsHtml(tags: readonly [WorldTag, WorldTag]): string {
  return tags
    .map(
      tag =>
        `<div class="astral-tag"><div class="astral-tag__name">${escapeHtml(tag.name)}</div>${worldTagBodyHtml(tag)}</div>`
    )
    .join("");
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

// Chart facts: the reading helpers the tag eligibility draws on.

function isLowTech(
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

function laneCount(cell: number): number {
  const links = pack.cells?.routes?.[cell];
  return links ? Object.keys(links).length : 0;
}

/** Whether an anomaly marker sits on the system's own cell or within a short hop of it. */
function hasAnomalyNear(cell: number, x: number, y: number): boolean {
  const reach = (typeof options === "undefined" ? 1000 : (options?.map?.graph?.width ?? 1000)) * 0.06;
  const reachSq = reach * reach;
  for (const marker of pack.markers ?? []) {
    if (marker.hidden || !readingOf(marker.type)) continue;
    if (marker.cell === cell) return true;
    const dx = marker.x - x;
    const dy = marker.y - y;
    if (dx * dx + dy * dy <= reachSq) return true;
  }
  return false;
}
