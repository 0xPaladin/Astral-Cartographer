// Pure helpers for location-anchored system developments. See docs/plans/system-developments.md.
import type { SystemModel } from "@/bridge/system/system-model";
import { DEVELOPMENTS_BY_ID } from "@/data/developments";
import { developmentName } from "@/data/settings/terms";
import { type SpaceportTier, spaceportTierForBurgClass } from "@/model/physical/astral-spaceports";
import { composeSystemSeed } from "@/model/system/system-seed";
import type { DevelopmentAnchor, DevelopmentStatus, DevelopmentTier, SystemDevelopment } from "@/types/development";

export interface AddDevelopmentInput {
  id?: string;
  defId: string;
  name?: string;
  anchor: DevelopmentAnchor;
  status?: DevelopmentStatus;
  tier?: DevelopmentTier;
  ownerPolityId?: string;
  population?: number;
  notes?: string;
  lock?: boolean;
  source?: SystemDevelopment["source"];
  kingdomLink?: SystemDevelopment["kingdomLink"];
}

export const INSTALLATION_FEATURES = ["capital", "port", "citadel", "walls", "plaza", "temple", "shanty"] as const;
export type InstallationFeature = (typeof INSTALLATION_FEATURES)[number];

/** The development tag behind each legacy FMG installation icon; capital stays a burg status. */
export const INSTALLATION_TAGS: Record<Exclude<InstallationFeature, "capital">, string> = {
  port: "port",
  citadel: "citadel",
  walls: "walls",
  plaza: "plaza",
  temple: "temple",
  shanty: "shanty"
};

export interface InstallationSummaryEntry {
  active: boolean;
  legacy: boolean;
  /** Active developments behind the icon; legacy flags do not increment this. */
  count: number;
  names: string[];
  tier?: DevelopmentTier;
}

export type InstallationSummary = Record<InstallationFeature, InstallationSummaryEntry>;

export interface LegacyInstallationBurg {
  capital?: number;
  port?: number;
  citadel?: number;
  walls?: number;
  plaza?: number;
  temple?: number;
  shanty?: number;
  /** sector system population points; > 0 marks an inhabited system */
  population?: number;
  /** FMG settlement class: capital, city, town, village, hamlet, or a custom group */
  group?: string;
  /** the spaceport tier derived from the system's burg class */
  spaceportTier?: SpaceportTier;
  /** whether the system has a spaceport regardless of the legacy port flag */
  spaceport?: boolean;
}

export function developmentDef(id: string) {
  return DEVELOPMENTS_BY_ID[id];
}

/** Stable key for uniqueness and debugging; not a persisted id. */
export function developmentAnchorKey(anchor: DevelopmentAnchor): string {
  if (anchor.type === "region") return `region:${anchor.bodyId}/${anchor.regionId}`;
  if (anchor.type === "belt") return `belt:${anchor.beltId}`;
  if (anchor.type === "structure") return `structure:${anchor.structureId}`;
  if (anchor.type === "body") return `body:${anchor.bodyId}/${anchor.zone}`;
  return `star:${anchor.orbitAU}`;
}

export function validateDevelopmentAnchor(anchor: DevelopmentAnchor, model: SystemModel): string | null {
  if (anchor.type === "region") {
    if (!model.bodies.some(body => body.id === anchor.bodyId)) return "Unknown body";
    const region = model.society?.bodies[anchor.bodyId]?.regionMap?.regions.some(entry => entry.id === anchor.regionId);
    if (!region) return "Unknown region";
    return null;
  }
  if (anchor.type === "belt") {
    return model.belts.some(belt => belt.id === anchor.beltId) ? null : "Unknown belt";
  }
  if (anchor.type === "structure") {
    return model.structures.some(structure => structure.id === anchor.structureId) ? null : "Unknown structure";
  }
  if (anchor.type === "body") {
    return model.bodies.some(body => body.id === anchor.bodyId) ? null : "Unknown body";
  }
  return Number.isFinite(anchor.orbitAU) && anchor.orbitAU > 0 ? null : "Orbit must be positive";
}

function normalized(development: SystemDevelopment): SystemDevelopment {
  const { name, notes, ...rest } = development;
  return {
    ...rest,
    ...(name?.trim() ? { name: name.trim() } : {}),
    ...(notes?.trim() ? { notes: notes.trim() } : {})
  };
}

function duplicates(model: SystemModel, candidate: SystemDevelopment): boolean {
  const def = developmentDef(candidate.defId);
  if (def?.allowMultiple) return false;
  const key = developmentAnchorKey(candidate.anchor);
  return model.developments.some(
    entry =>
      entry.id !== candidate.id &&
      !entry.removed &&
      entry.defId === candidate.defId &&
      developmentAnchorKey(entry.anchor) === key
  );
}

function canPlace(model: SystemModel, candidate: SystemDevelopment): boolean {
  const def = developmentDef(candidate.defId);
  if (!def?.allowedAnchors.includes(candidate.anchor.type)) return false;
  return !validateDevelopmentAnchor(candidate.anchor, model) && !duplicates(model, candidate);
}

function nextDevelopmentId(model: SystemModel): string {
  let index = 1;
  const used = new Set(model.developments.map(development => development.id));
  while (used.has(`dev-${index}`)) index += 1;
  return `dev-${index}`;
}

/** Add a development; invalid hosts and duplicate templates leave the model unchanged. */
export function addDevelopment(model: SystemModel, input: AddDevelopmentInput): SystemModel {
  const id =
    input.id && !model.developments.some(development => development.id === input.id)
      ? input.id
      : nextDevelopmentId(model);
  const candidate: SystemDevelopment = normalized({
    id,
    defId: input.defId,
    ...(input.name !== undefined ? { name: input.name } : {}),
    anchor: input.anchor,
    status: input.status ?? "active",
    ...(input.tier !== undefined ? { tier: input.tier } : {}),
    ...(input.ownerPolityId !== undefined ? { ownerPolityId: input.ownerPolityId } : {}),
    ...(input.population !== undefined ? { population: input.population } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
    lock: input.lock ?? true,
    ...(input.source !== undefined ? { source: input.source } : { source: "manual" }),
    ...(input.kingdomLink !== undefined ? { kingdomLink: input.kingdomLink } : {})
  });
  if (!canPlace(model, candidate)) return model;
  return { ...model, developments: [...model.developments, candidate] };
}

/** Update one development; invalid anchor/template changes leave the model unchanged. */
export function updateDevelopment(
  model: SystemModel,
  id: string,
  patch: Partial<Omit<SystemDevelopment, "id">>
): SystemModel {
  const current = model.developments.find(development => development.id === id);
  if (!current) return model;
  const candidate = normalized({ ...current, ...patch, id: current.id });
  if (!candidate.removed && !canPlace(model, candidate)) return model;
  return {
    ...model,
    developments: model.developments.map(development => (development.id === id ? candidate : development))
  };
}

export function isGeneratedDevelopmentId(id: string): boolean {
  return (
    id.startsWith("hook-dev-") ||
    id.startsWith("tag-dev-") ||
    id.startsWith("legacy-dev-") ||
    id === "seed-dev-fallback"
  );
}

/** Remove a development; generated records are tombstoned so procedural edits stay reversible. */
export function removeDevelopment(model: SystemModel, id: string): SystemModel {
  const current = model.developments.find(development => development.id === id);
  if (!current) return model;
  if (current.source === "generated" || isGeneratedDevelopmentId(current.id)) {
    return updateDevelopment(model, id, { removed: true });
  }
  return { ...model, developments: model.developments.filter(development => development.id !== id) };
}

export function developmentsForAnchor(model: SystemModel, anchor: DevelopmentAnchor): SystemDevelopment[] {
  const key = developmentAnchorKey(anchor);
  return model.developments.filter(
    development => !development.removed && developmentAnchorKey(development.anchor) === key
  );
}

export function developmentsWithTag(model: SystemModel, tag: string): SystemDevelopment[] {
  return model.developments.filter(
    development => !development.removed && developmentDef(development.defId)?.tags.includes(tag)
  );
}

/** Resolve the FMG installation icons from active developments, falling back to legacy burg flags. */
export function resolveInstallationSummary(
  model: Pick<SystemModel, "developments"> | null | undefined,
  burg: LegacyInstallationBurg
): InstallationSummary {
  const active = (model?.developments ?? []).filter(
    development => !development.removed && development.status === "active"
  );
  const entry = (feature: Exclude<InstallationFeature, "capital">): InstallationSummaryEntry => {
    const tag = INSTALLATION_TAGS[feature];
    const matches = active.filter(development => developmentDef(development.defId)?.tags.includes(tag));
    const legacy = feature === "port" ? Boolean(burg.port || burg.spaceport) : Boolean(burg[feature]);
    const tier = matches.map(development => development.tier).find((value): value is DevelopmentTier => Boolean(value));
    return {
      active: matches.length > 0 || legacy,
      legacy,
      count: matches.length,
      names: matches.map(development => development.name ?? developmentName(development.defId)),
      ...(tier ? { tier } : {})
    };
  };
  return {
    capital: {
      active: Boolean(burg.capital),
      legacy: Boolean(burg.capital),
      count: 0,
      names: []
    },
    port: entry("port"),
    citadel: entry("citadel"),
    walls: entry("walls"),
    plaza: entry("plaza"),
    temple: entry("temple"),
    shanty: entry("shanty")
  };
}

function resolveSpaceportTier(burg?: LegacyInstallationBurg): SpaceportTier | undefined {
  if (!burg) return undefined;
  if (burg.spaceportTier) return burg.spaceportTier;
  if (!((burg.population ?? 0) > 0 || burg.port)) return undefined;
  return spaceportTierForBurgClass(burg.group, burg.population ?? 0, Boolean(burg.capital));
}

/** The homeworld's first region, or its high orbit when it has no region map. */
function bodyInstallationAnchor(model: SystemModel): DevelopmentAnchor | null {
  const bodyId = model.homeworldId || model.bodies[0]?.id;
  if (!bodyId) return null;
  const regionId = model.society?.bodies[bodyId]?.regionMap?.regions[0]?.id;
  return regionId ? { type: "region", bodyId, regionId } : { type: "body", bodyId, zone: "high" };
}

/** The anchor for a system's spaceport: its homeworld, else a belt, else a structure. */
function spaceportAnchor(model: SystemModel): DevelopmentAnchor | null {
  const bodyAnchor = bodyInstallationAnchor(model);
  if (bodyAnchor) return bodyAnchor;
  if (model.belts[0]) return { type: "belt", beltId: model.belts[0].id };
  if (model.structures[0]) return { type: "structure", structureId: model.structures[0].id };
  return null;
}

/**
 * Lightweight generated installments for an unopened sector system: its seeded spaceport plus
 * the same legacy FMG flags adoptLegacyInstallations would record. Anchors are placeholders.
 */
export function defaultSeededDevelopments(burg: LegacyInstallationBurg): SystemDevelopment[] {
  const anchor: DevelopmentAnchor = { type: "body", bodyId: "unopened", zone: "high" };
  const tier = resolveSpaceportTier(burg);
  const out: SystemDevelopment[] = [];
  const add = (id: string, defId: string, extra: Partial<SystemDevelopment> = {}) => {
    out.push({
      id,
      defId,
      anchor,
      status: "active",
      source: "generated",
      lock: false,
      ...extra
    });
  };
  if (burg.port || tier) add("unopened-spaceport", "spaceport", tier ? { tier } : {});
  if (burg.citadel) add("unopened-citadel", "bastion");
  if (burg.walls) add("unopened-walls", "shielding");
  if (burg.plaza) add("unopened-plaza", "civicCore");
  if (burg.temple) add("unopened-temple", "shrine");
  if (burg.shanty) add("unopened-shanty", "drift");
  return out;
}

/** Adopt the current legacy FMG flags as explicit development records; safe to run repeatedly. */
export function adoptLegacyInstallations(
  model: SystemModel,
  burg: LegacyInstallationBurg,
  opts?: {
    lock?: boolean;
    source?: SystemDevelopment["source"];
    idPrefix?: string;
    tombstoneIds?: ReadonlySet<string>;
  }
): SystemModel {
  const anchor = bodyInstallationAnchor(model);
  if (!anchor) return model;
  const key = developmentAnchorKey(anchor);
  const tier = resolveSpaceportTier(burg);
  const links: Array<[Exclude<InstallationFeature, "capital">, string]> = [
    ["port", "spaceport"],
    ["citadel", "bastion"],
    ["walls", "shielding"],
    ["plaza", "civicCore"],
    ["temple", "shrine"],
    ["shanty", "drift"]
  ];
  const lock = opts?.lock ?? true;
  const source = opts?.source ?? "legacy";
  const allEntries = [...model.developments, ...(model.developmentTombstones ?? [])];
  let next = model;
  for (const [feature, defId] of links) {
    if (!burg[feature]) continue;
    const deterministicId = opts?.idPrefix ? `${opts.idPrefix}-${feature}` : undefined;
    if (deterministicId && opts?.tombstoneIds?.has(deterministicId)) continue;
    if (deterministicId && next.developments.some(development => development.id === deterministicId)) continue;
    const existsOrRemoved = allEntries.some(
      development =>
        development.defId === defId &&
        developmentAnchorKey(development.anchor) === key &&
        (!development.removed || (opts?.idPrefix !== undefined && development.source === "generated"))
    );
    if (existsOrRemoved) continue;
    next = addDevelopment(next, {
      ...(deterministicId ? { id: deterministicId } : {}),
      defId,
      anchor,
      status: "active",
      ...(defId === "spaceport" && tier ? { tier } : {}),
      source,
      lock
    });
  }
  return next;
}

const MAX_SEEDED_DEVELOPMENTS = 5;
const LEGACY_INSTALLATION_TAG_SET = new Set(Object.values(INSTALLATION_TAGS));

interface RegionSlot {
  bodyId: string;
  regionId: string;
}

function collectRegionSlots(model: SystemModel): { home: RegionSlot[]; other: RegionSlot[] } {
  const homeBodyId = model.homeworldId || model.bodies[0]?.id;
  const home: RegionSlot[] = [];
  const other: RegionSlot[] = [];
  for (const body of model.bodies) {
    const regions = [...(model.society?.bodies[body.id]?.regionMap?.regions ?? [])].sort(
      (a, b) => (b.population ?? 0) - (a.population ?? 0)
    );
    for (const region of regions) {
      const slot = { bodyId: body.id, regionId: region.id };
      if (body.id === homeBodyId) home.push(slot);
      else other.push(slot);
    }
  }
  return { home, other };
}

function resolveSeedDevAnchor(
  preferred: "region" | "belt" | "structure" | "body" | "star",
  defId: string,
  source: string,
  model: SystemModel,
  slots: { home: RegionSlot[]; other: RegionSlot[] },
  tagRegionCursor: { value: number }
): DevelopmentAnchor | null {
  const def = developmentDef(defId);
  if (!def) return null;
  const isValid = (anchor: DevelopmentAnchor | null): anchor is DevelopmentAnchor =>
    Boolean(anchor && def.allowedAnchors.includes(anchor.type) && !validateDevelopmentAnchor(anchor, model));

  const primaryBody = model.bodies.find(body => body.id === model.homeworldId) ?? model.bodies[0];
  const outerBody = model.bodies.at(-1) ?? primaryBody;
  const hookStation = model.structures.find(s => s.id.startsWith("hook-struct-"));
  const anyStation = hookStation ?? model.structures[0];
  const primaryBelt = model.belts[0];
  const voidSystem = model.habitable === false || (slots.home.length === 0 && slots.other.length === 0);

  const pickRegionAnchor = (forTag: boolean): DevelopmentAnchor | null => {
    if (voidSystem) return null;
    const secondaryPool = [...slots.other, ...slots.home.slice(1)];
    const chosen = forTag
      ? secondaryPool.length > 0
        ? secondaryPool[tagRegionCursor.value++ % secondaryPool.length]!
        : slots.home[0]
      : (slots.home[0] ?? slots.other[0]);
    if (!chosen) return null;
    const anchor: DevelopmentAnchor = { type: "region", bodyId: chosen.bodyId, regionId: chosen.regionId };
    return isValid(anchor) ? anchor : null;
  };

  const candidates: Array<DevelopmentAnchor | null> = [];
  if (preferred === "region") {
    candidates.push(
      pickRegionAnchor(source.startsWith("tag:")),
      anyStation ? { type: "structure", structureId: anyStation.id } : null,
      primaryBody ? { type: "body", bodyId: primaryBody.id, zone: "high" } : null,
      primaryBelt ? { type: "belt", beltId: primaryBelt.id } : null,
      { type: "star", orbitAU: 1.2 }
    );
  } else if (preferred === "structure") {
    candidates.push(
      anyStation ? { type: "structure", structureId: anyStation.id } : null,
      primaryBody ? { type: "body", bodyId: primaryBody.id, zone: "high" } : null,
      pickRegionAnchor(source.startsWith("tag:")),
      primaryBelt ? { type: "belt", beltId: primaryBelt.id } : null,
      { type: "star", orbitAU: 1.2 }
    );
  } else if (preferred === "belt") {
    candidates.push(
      primaryBelt ? { type: "belt", beltId: primaryBelt.id } : null,
      outerBody ? { type: "body", bodyId: outerBody.id, zone: "high" } : null,
      pickRegionAnchor(false),
      anyStation ? { type: "structure", structureId: anyStation.id } : null,
      { type: "star", orbitAU: 2.5 }
    );
  } else if (preferred === "body") {
    candidates.push(
      primaryBody ? { type: "body", bodyId: primaryBody.id, zone: "high" } : null,
      anyStation ? { type: "structure", structureId: anyStation.id } : null,
      { type: "star", orbitAU: 1.2 },
      pickRegionAnchor(source.startsWith("tag:")),
      primaryBelt ? { type: "belt", beltId: primaryBelt.id } : null
    );
  } else {
    candidates.push(
      { type: "star", orbitAU: 1.2 },
      anyStation ? { type: "structure", structureId: anyStation.id } : null,
      primaryBody ? { type: "body", bodyId: primaryBody.id, zone: "high" } : null
    );
  }

  return candidates.find(isValid) ?? null;
}

function nextSeededDevId(source: string, counters: { hookCount: number; tagCounts: Map<string, number> }): string {
  if (source.startsWith("hook:")) {
    counters.hookCount += 1;
    return `hook-dev-${counters.hookCount}`;
  }
  const tagId = source.startsWith("tag:") ? source.slice(4) : source;
  const count = (counters.tagCounts.get(tagId) ?? 0) + 1;
  counters.tagCounts.set(tagId, count);
  return `tag-dev-${tagId}-${count}`;
}

function duplicatesExistingOrLegacy(
  developments: readonly SystemDevelopment[],
  defId: string,
  anchor: DevelopmentAnchor
): boolean {
  const key = developmentAnchorKey(anchor);
  const incomingTags = (developmentDef(defId)?.tags ?? []).filter(tag => LEGACY_INSTALLATION_TAG_SET.has(tag));
  for (const existing of developments) {
    if (existing.removed || developmentAnchorKey(existing.anchor) !== key) continue;
    if (existing.defId === defId) return true;
    if (existing.id.startsWith("legacy-dev-") && incomingTags.length > 0) {
      const existingTags = developmentDef(existing.defId)?.tags ?? [];
      if (incomingTags.some(tag => existingTags.includes(tag))) return true;
    }
  }
  return false;
}

/** Seed developments from legacy flags + system hook + world tags while keeping locked and tombstoned edits. */
export function seedSystemDevelopments(model: SystemModel, burg?: LegacyInstallationBurg): SystemModel {
  if (!model.bodies.length && !model.belts.length && !model.structures.length) return model;

  const tombstonesById = new Map<string, SystemDevelopment>();
  for (const entry of [...model.developments.filter(d => d.removed), ...(model.developmentTombstones ?? [])]) {
    tombstonesById.set(entry.id, entry);
  }
  const tombstoneIds = new Set<string>(tombstonesById.keys());

  let next = burg
    ? adoptLegacyInstallations(model, burg, { lock: false, source: "generated", idPrefix: "legacy-dev", tombstoneIds })
    : model;

  const tier = resolveSpaceportTier(burg);
  if (tier && !next.developments.some(development => !development.removed && development.defId === "spaceport")) {
    const anchor = spaceportAnchor(next);
    if (anchor) {
      next = addDevelopment(next, {
        defId: "spaceport",
        anchor,
        status: "active",
        tier,
        source: "generated",
        lock: false
      });
    }
  }

  const hasHookOrTags = Boolean(next.systemHook || next.worldTags?.length);
  if (hasHookOrTags && !next.isSolPreset) {
    const plan = composeSystemSeed(next.systemHook, next.worldTags);
    const slots = collectRegionSlots(next);
    const tagRegionCursor = { value: 0 };
    const counters = { hookCount: 0, tagCounts: new Map<string, number>() };
    let placedCount = next.developments.filter(
      d => !d.removed && (d.id.startsWith("hook-dev-") || d.id.startsWith("tag-dev-"))
    ).length;

    for (const spec of plan.developments) {
      const leadSource = spec.sources[0] ?? "hook:seed";
      const id = nextSeededDevId(leadSource, counters);
      if (placedCount >= MAX_SEEDED_DEVELOPMENTS) continue;
      const tombstone = tombstonesById.get(id);
      if (tombstone && tombstone.defId === spec.defId) continue;
      if (next.developments.some(d => !d.removed && d.id === id)) continue;

      const anchor = resolveSeedDevAnchor(spec.anchor, spec.defId, leadSource, next, slots, tagRegionCursor);
      if (!anchor || duplicatesExistingOrLegacy(next.developments, spec.defId, anchor)) continue;

      if (tombstone) {
        const cleanedDevs = next.developments.filter(d => !(d.id === id && d.removed));
        const cleanedTombstones = next.developmentTombstones?.filter(d => d.id !== id);
        next = {
          ...next,
          developments: cleanedDevs,
          ...(cleanedTombstones?.length
            ? { developmentTombstones: cleanedTombstones }
            : { developmentTombstones: undefined })
        };
      }

      const beforeCount = next.developments.length;
      next = addDevelopment(next, {
        id,
        defId: spec.defId,
        ...(spec.nameHint ? { name: spec.nameHint } : {}),
        anchor,
        status: spec.status ?? "active",
        source: "generated",
        lock: false
      });
      if (next.developments.length > beforeCount) placedCount += 1;
    }
    return next;
  }

  // Standalone fallback when no hook/tags drive the system
  const hasAnyActiveOrTombstoned = next.developments.length > 0 || tombstoneIds.size > 0;
  if (hasAnyActiveOrTombstoned) return next;

  const primaryBody = next.bodies.find(body => body.id === next.homeworldId) ?? next.bodies[0];
  if (primaryBody) {
    const anchor = bodyInstallationAnchor(next)!;
    return addDevelopment(next, {
      id: "seed-dev-fallback",
      defId: primaryBody.id === next.homeworldId ? "habitatCluster" : "researchOutpost",
      anchor,
      status: "active",
      source: "generated",
      lock: false
    });
  }
  if (next.belts[0]) {
    return addDevelopment(next, {
      id: "seed-dev-fallback",
      defId: "mine",
      anchor: { type: "belt", beltId: next.belts[0].id },
      status: "active",
      source: "generated",
      lock: false
    });
  }
  if (next.structures[0]) {
    const first = next.structures[0];
    return addDevelopment(next, {
      id: "seed-dev-fallback",
      defId: first.kind === "station" && first.role === "shipyard" ? "shipyard" : "habitatCluster",
      anchor: { type: "structure", structureId: first.id },
      status: "active",
      source: "generated",
      lock: false
    });
  }
  return next;
}

/** Normalize and de-duplicate saved records; anchors stay intact so the UI can report orphans. */
export function resolveDevelopments(developments: readonly SystemDevelopment[] | undefined): SystemDevelopment[] {
  if (!developments?.length) return [];
  const seen = new Set<string>();
  const out: SystemDevelopment[] = [];
  for (const entry of developments) {
    if (!entry || entry.removed || seen.has(entry.id)) continue;
    if (!developmentDef(entry.defId)) continue;
    seen.add(entry.id);
    out.push(normalized(entry));
  }
  return out;
}
