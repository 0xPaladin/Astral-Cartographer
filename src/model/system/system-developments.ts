// Pure helpers for location-anchored system developments. See docs/plans/system-developments.md.
import type { SystemModel } from "@/bridge/system/system-model";
import { DEVELOPMENTS_BY_ID } from "@/data/developments";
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
