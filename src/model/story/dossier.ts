// The system dossier: a seeded reading of one star system from the chart's own facts. Nothing is
// stored until the GM keeps it; the kept text lives in burg.note above an <hr>, and a reroll
// replaces only the part above that divider. See docs/plans/setting-content.md §7.
import { readingOf } from "@/data/astral-markers";
import { valuesText } from "@/data/culture-traits";
import { type DossierSlot, resolveDossier } from "@/data/settings";
import { Goods } from "@/model/economy/goods-generator";
import { isCapital, peopleOf, starClassFor, systemTraits } from "@/model/physical/astral-naming";
import { si } from "@/utils/number-utils";
import { capitalize, escapeHtml } from "@/utils/string-utils";

/** Names the kept dossier's block; a visible heading so the rich-text editor keeps it through an edit. */
export const DOSSIER_MARKER = "<p><strong>Dossier</strong></p>";
/** Separates the kept dossier from the GM's own note. */
export const DOSSIER_DIVIDER = "<hr>";

export interface DossierFact {
  label: string;
  value: string;
}

export interface DossierHook {
  family: string;
  label: string;
  text: string;
}

export interface Dossier {
  burgId: number;
  salt: number;
  /** the four slots as one paragraph */
  paragraph: string;
  facts: DossierFact[];
  hook: DossierHook;
  /** semantic HTML, safe to render in the inspector or store in a note */
  html: string;
  /** the same readout as plain text, for exports */
  text: string;
}

/** The in-memory reroll counter; not persisted, so a fresh open starts from the first reading. */
const salts = new Map<number, number>();

export function dossierSalt(burgId: number): number {
  return salts.get(burgId) ?? 0;
}

/** Bump the reading's seed. A kept dossier is rewritten above its divider; an unkept one is not stored. */
export function rerollDossier(burgId: number): Dossier | null {
  const salt = dossierSalt(burgId) + 1;
  salts.set(burgId, salt);
  const dossier = buildDossier(burgId, salt);
  if (dossier && keptDossier(burgId) !== null) keepDossier(burgId, salt);
  return dossier;
}

/** Store the dossier in burg.note above the divider, keeping the GM's note below it. */
export function keepDossier(burgId: number, salt = dossierSalt(burgId)): boolean {
  if (typeof pack === "undefined" || !pack?.burgs?.[burgId]) return false;
  const burg = pack.burgs[burgId]!;
  if (burg.removed) return false;
  const dossier = buildDossier(burgId, salt);
  if (!dossier) return false;

  const note = burg.note ?? "";
  const gmNote = noteAfterDivider(note);
  burg.note = `${DOSSIER_MARKER}${dossier.html}${DOSSIER_DIVIDER}${gmNote}`;
  return true;
}

/** The kept dossier's HTML, or null when this system has no kept dossier. */
export function keptDossier(burgId: number): string | null {
  if (typeof pack === "undefined" || !pack?.burgs?.[burgId]) return null;
  const note = pack.burgs[burgId]!.note ?? "";
  const start = note.indexOf(DOSSIER_MARKER);
  if (start < 0) return null;
  const from = start + DOSSIER_MARKER.length;
  const divider = note.indexOf(DOSSIER_DIVIDER, from);
  return divider < 0 ? note.slice(from) : note.slice(from, divider);
}

/** The hook's short name, for the Star Systems list. */
export function hookLabelFor(burgId: number): string | null {
  return buildDossier(burgId)?.hook.label ?? null;
}

/** Build one reading from the chart, seeded by the map and the system; pure until Keep. */
export function buildDossier(burgId: number, salt = dossierSalt(burgId)): Dossier | null {
  if (typeof pack === "undefined" || !pack?.burgs?.[burgId]) return null;
  const burg = pack.burgs[burgId]!;
  if (burg.removed) return null;

  const tables = resolveDossier(settingId());
  const seed = `${mapSeed()}/astral/dossier/${burgId}`;
  const cell = burg.cell;
  const stateId = burg.state ?? 0;
  const state = pack.states?.[stateId];
  const cultureId = burg.culture ?? 0;
  const culture = pack.cultures?.[cultureId];
  const provinceId = pack.cells?.province?.[cell] ?? 0;
  const province = provinceId ? pack.provinces?.[provinceId] : undefined;
  const neighbors = pack.cells?.c?.[cell] ?? [];
  const stateAt = (cellId: number) => pack.cells?.state?.[cellId] ?? 0;

  const { class: starClass, name: starName } = starClassFor(burg);
  const population = peopleOf(burg);
  const development = pack.cells?.development?.[cell] ?? culture?.development ?? 0;
  const good = goodOf(cell);
  const goodTags = good?.tags ?? [];
  const facilities = facilitiesPhrase(systemFacilities(burg));
  const capital = Boolean(burg.capital) || isCapital(burg);
  const independent = stateId === 0;
  const besideEmpire = independent && neighbors.some(neighbor => stateAt(neighbor) > 0);
  const neighborEmpire = neighborEmpireName(neighbors, stateAt);
  const border = neighbors.some(neighbor => stateAt(neighbor) !== stateId);
  const lanes = laneCount(cell);
  const anomalies = anomaliesNear(cell, burg.x, burg.y);
  const religionId = pack.cells?.religion?.[cell] ?? 0;
  const religion = pack.religions?.[religionId];
  const creed = religion?.name
    ? religion.name.toLowerCase().endsWith("faith")
      ? religion.name
      : `${religion.name} faith`
    : "unclaimed faith";
  const people = culture?.name || "unaligned crews";
  const values = valuesText(culture?.values) || "no single value";
  const empire = state?.fullName || state?.name || "Independent";
  const sector = province?.fullName || province?.name || "sector";
  const techBand = techBandFor(development);
  const worldTypeId = worldTypeFor({
    population,
    capital,
    development,
    port: Boolean(burg.port),
    tags: goodTags,
    alignment: state?.alignment ?? culture?.alignment
  });
  const worldType = tables.worldTypes[worldTypeId] ?? tables.worldTypes.settled ?? "settled world";
  const unstable = (state?.kingdom?.unrest ?? 0) >= 2 || (state?.alert ?? 0) >= 3;
  const richDeposit = Boolean(good && (good.value >= 10 || goodTags.includes("luxury")));
  const creedAtOdds = Boolean(
    religion &&
      (religion.type === "Heresy" ||
        (religion.culture != null && state?.culture != null && religion.culture !== state.culture))
  );
  const lowTech = isLowTech(cell, development, stateAt, neighbors);
  const newlyClaimed = Boolean(province?.formName && /colony|territory|frontier|outpost/i.test(province.formName));
  const family = hookFamilyFor({
    independent,
    besideEmpire,
    border,
    anomalies,
    good,
    richDeposit,
    unstable,
    creedAtOdds,
    lowTech,
    shipyard: Boolean(burg.port && !burg.citadel),
    lanes,
    newlyClaimed
  });

  const tokens: Record<string, string> = {
    system: burg.name || `System ${burgId}`,
    starClass,
    starName,
    worldType,
    population: si(population),
    techBand,
    facilities,
    sector,
    people,
    values,
    empire,
    neighborEmpire,
    seat: capital ? ", its capital" : border ? ", on the border" : independent ? ", independent" : "",
    creed,
    pressure: tables.pressures[family] ?? tables.pressures.fallback ?? "a quiet system",
    good: good?.name ?? "nothing worth trading",
    lanes: String(lanes),
    laneWord: lanes === 1 ? "lane" : "lanes",
    anomaly: anomalies[0] ?? "An anomaly"
  };

  const paragraph = (Object.keys(tables.slots) as DossierSlot[])
    .map(slot => fill(pick(tables.slots[slot], `${seed}/${slot}/${salt}`), tokens))
    .join(" ");

  const hooks = tables.hooks[family] ?? tables.hookFallback;
  const hookText = fill(pick(hooks, `${seed}/hook/${salt}`), tokens);
  const hookLabel = tables.hookLabels[family] ?? "Quiet system";
  const facts: DossierFact[] = [
    { label: "Empire", value: empire },
    { label: "People", value: values ? `${people} · ${values}` : people },
    { label: "Pressure", value: capitalize(tokens.pressure) }
  ];

  const html = [
    `<p>${paragraph}</p>`,
    `<p>${facts.map(fact => `<strong>${escapeHtml(fact.label)}:</strong> ${escapeHtml(fact.value)}`).join("<br>")}</p>`,
    `<p><strong>${escapeHtml(hookLabel)}:</strong> ${hookText}</p>`
  ].join("");
  const text = [paragraph, ...facts.map(fact => `${fact.label}: ${fact.value}`), `${hookLabel}: ${hookText}`].join(
    "\n"
  );

  return { burgId, salt, paragraph, facts, hook: { family, label: hookLabel, text: hookText }, html, text };
}

interface WorldTypeFacts {
  population: number;
  capital: boolean;
  development: number;
  port: boolean;
  tags: string[];
  alignment?: string;
}

function worldTypeFor(facts: WorldTypeFacts): string {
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

interface HookFacts {
  independent: boolean;
  besideEmpire: boolean;
  border: boolean;
  anomalies: string[];
  good?: { value: number };
  richDeposit: boolean;
  unstable: boolean;
  creedAtOdds: boolean;
  lowTech: boolean;
  shipyard: boolean;
  lanes: number;
  newlyClaimed: boolean;
}

/** The most specific fact wins; a quiet system falls through to the fallback lines. */
function hookFamilyFor(facts: HookFacts): string {
  if (facts.independent && facts.besideEmpire) return "independent";
  if (facts.good && facts.richDeposit && facts.unstable) return "deposits";
  if (facts.anomalies.length) return "anomaly";
  if (facts.creedAtOdds) return "creed";
  if (facts.lowTech) return "lowTech";
  if (facts.shipyard) return "shipyard";
  if (facts.lanes >= 3) return "junction";
  if (facts.lanes === 1) return "deadEnd";
  if (facts.newlyClaimed) return "province";
  if (facts.border) return "border";
  return "fallback";
}

/** The empire on the other side of an independent system's border, for its hook. */
function neighborEmpireName(neighbors: number[], stateAt: (cellId: number) => number): string {
  for (const neighbor of neighbors) {
    const state = pack.states?.[stateAt(neighbor)];
    if (state?.i && !state.removed && (state.fullName || state.name)) return state.fullName || state.name;
  }
  return "empire next door";
}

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

/** Anomalies on the system's own cell or within a short hop of it. */
function anomaliesNear(cell: number, x: number, y: number): string[] {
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

function systemFacilities(burg: {
  port?: number;
  citadel?: number;
  plaza?: number;
  shanty?: number;
  temple?: number;
  walls?: number;
  spaceGate?: number;
  waystation?: 1 | 2;
}): string[] {
  const facilities = systemTraits(burg);
  if (burg.spaceGate) facilities.push("space gate");
  if (burg.waystation === 1) facilities.push("waystation");
  else if (burg.waystation === 2) facilities.push("derelict waystation");
  return facilities;
}

function facilitiesPhrase(facilities: string[]): string {
  if (!facilities.length) return "no fixed installations";
  if (facilities.length === 1) return `a ${facilities[0]}`;
  return `${facilities
    .slice(0, -1)
    .map(facility => `a ${facility}`)
    .join(", ")} and a ${facilities[facilities.length - 1]}`;
}

function goodOf(cell: number): { name: string; value: number; tags: string[] } | undefined {
  const id = pack.cells?.good?.[cell] ?? 0;
  if (!id) return undefined;
  const goods = typeof options === "undefined" ? undefined : options?.map?.goods;
  const good = Goods.get(id) ?? goods?.find(item => item.i === id);
  if (!good) return undefined;
  return { name: good.name, value: good.value, tags: good.tags };
}

function techBandFor(development: number): string {
  if (development <= 0) return "no industry";
  if (typeof options === "undefined" || !options?.map?.eras?.length)
    return `TL${Math.max(0, Math.floor(development / 15))}`;
  let name = options.map.eras[0].name;
  for (const era of options.map.eras) if (development >= era.level) name = era.name;
  return name;
}

function settingId(): string | undefined {
  return typeof options === "undefined" ? undefined : options.generation?.setting;
}

function mapSeed(): string {
  return typeof options === "undefined" ? "" : (options?.map?.seed ?? "");
}

/** The GM's own note: everything after our divider, or the whole note when no dossier is kept. */
function noteAfterDivider(note: string): string {
  const marker = note.indexOf(DOSSIER_MARKER);
  if (marker < 0) return note;
  const divider = note.indexOf(DOSSIER_DIVIDER, marker);
  return divider < 0 ? "" : note.slice(divider + DOSSIER_DIVIDER.length);
}

/** Fill {tokens}, escaping every value; an unknown token is left alone. */
function fill(template: string, tokens: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in tokens ? escapeHtml(tokens[key]!) : match));
}

/** A stable pick from a list, seeded by a string (the same hash as the anomaly legends). */
function pick(words: string[], seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return words[hash % words.length];
}
