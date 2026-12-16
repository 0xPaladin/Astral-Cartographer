// Pure helpers for location-anchored system developments. See docs/plans/system-developments.md.
import type { SystemModel } from "@/bridge/system/system-model";
import { DEVELOPMENTS_BY_ID } from "@/data/developments";
import { type SpaceportTier, spaceportTierForDevelopment } from "@/model/physical/astral-spaceports";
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
  /** the spaceport tier derived from the system's development */
  spaceportTier?: SpaceportTier;
  /** explicit development level, when no tier is supplied */
  development?: number;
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
  if (!canPlace(model, candidate)) return model;
  return {
    ...model,
    developments: model.developments.map(development => (development.id === id ? candidate : development))
  };
}

/** Remove a development; generated records are tombstoned so procedural edits stay reversible. */
export function removeDevelopment(model: SystemModel, id: string): SystemModel {
  const current = model.developments.find(development => development.id === id);
  if (!current) return model;
  if (current.source === "generated") {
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
      names: matches.map(
        development => development.name ?? developmentDef(development.defId)?.name ?? development.defId
      ),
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

function resolveSpaceportTier(model: SystemModel, burg?: LegacyInstallationBurg): SpaceportTier | undefined {
  if (!burg) return undefined;
  if (burg.spaceportTier) return burg.spaceportTier;
  if (!((burg.population ?? 0) > 0 || burg.port)) return undefined;
  const level = burg.development ?? model.society?.profile?.development;
  return level === undefined ? "outpost" : spaceportTierForDevelopment(level);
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

/** Adopt the current legacy FMG flags as explicit development records; safe to run repeatedly. */
export function adoptLegacyInstallations(
  model: SystemModel,
  burg: LegacyInstallationBurg,
  opts?: { lock?: boolean; source?: SystemDevelopment["source"] }
): SystemModel {
  const anchor = bodyInstallationAnchor(model);
  if (!anchor) return model;
  const key = developmentAnchorKey(anchor);
  const tier = resolveSpaceportTier(model, burg);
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
  let next = model;
  for (const [feature, defId] of links) {
    if (!burg[feature]) continue;
    const exists = next.developments.some(
      development =>
        !development.removed && development.defId === defId && developmentAnchorKey(development.anchor) === key
    );
    if (exists) continue;
    next = addDevelopment(next, {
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

/** Seed initial developments when anything besides the star is present and none exist yet. */
export function seedSystemDevelopments(model: SystemModel, burg?: LegacyInstallationBurg): SystemModel {
  if (model.developments.length > 0) return model;
  if (!model.bodies.length && !model.belts.length && !model.structures.length) return model;

  const tier = resolveSpaceportTier(model, burg);
  let next = burg ? adoptLegacyInstallations(model, burg, { lock: false, source: "generated" }) : model;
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
  if (next.developments.length > 0) return next;

  const primaryBody = next.bodies.find(body => body.id === next.homeworldId) ?? next.bodies[0];
  if (primaryBody) {
    const anchor = bodyInstallationAnchor(next)!;
    return addDevelopment(next, {
      defId: primaryBody.id === next.homeworldId ? "habitatCluster" : "researchOutpost",
      anchor,
      status: "active",
      source: "generated",
      lock: false
    });
  }
  if (next.belts[0]) {
    return addDevelopment(next, {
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
