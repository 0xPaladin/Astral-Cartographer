// The system's world tags: two catalog ids, shown as formatted readouts in the editor and the
// inspector. A system without a stored pair reads a seeded roll — drawn from the tags its chart can
// support — and rolling or picking writes the ids onto the burg. See docs/plans/world-tags.md.

import { conflictsOf, WORLD_TAG_IDS, WORLD_TAGS, type WorldTag, worldTag } from "@/data/world-tags";
import { type ChartFactBurg, type ChartFactPack, type ChartFacts, chartFacts } from "@/model/astral/chart-facts";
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

/** the burg shape the tag facts read; a system is a burg */
interface TaggedBurg extends ChartFactBurg {
  worldTags?: string[];
}

interface TagRead {
  facts: ChartFacts;
  ids: [string, string];
}

/** The system's two tags: its stored pair when valid, else the chart's seeded roll. */
export function worldTagsFor(
  burgId: number,
  graph: ChartFactPack | undefined = typeof pack === "undefined" ? undefined : pack
): SystemWorldTags | null {
  if (!graph?.burgs?.[burgId]) return null;
  const burg = graph.burgs[burgId] as TaggedBurg | undefined;
  if (!burg || burg.removed) return null;
  const ids = storedIds(burg) ?? rollTags(burgId, 0, chartFacts(burg, graph));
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
function readFor(
  burgId: number,
  graph: ChartFactPack | undefined = typeof pack === "undefined" ? undefined : pack
): TagRead | null {
  if (!graph?.burgs?.[burgId]) return null;
  const burg = graph.burgs[burgId] as TaggedBurg | undefined;
  if (!burg || burg.removed) return null;
  const facts = chartFacts(burg, graph);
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
