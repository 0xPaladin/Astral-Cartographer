import type { SystemModel } from "@/bridge/system/system-model";
import { listSystemNodes } from "@/bridge/system/system-nodes";
import {
  DYSON_VARIANTS,
  type DysonVariant,
  STATION_GRAVITIES,
  STATION_ROLES,
  STATION_TIERS,
  STRUCTURE_ANCHOR_ZONES,
  STRUCTURE_STATUSES,
  type StationGravity,
  type StationRole,
  type StationTier,
  type StructureAnchor,
  type StructureAnchorZone,
  type StructureKind,
  type StructureStatus,
  type SystemStructure
} from "@/model/system/system-structures";
import { escapeHtml } from "@/utils/string-utils";

export const STRUCTURE_SWATCH: Record<StructureKind, string> = {
  station: "#38bdf8",
  orbital: "#22c55e",
  ringworld: "#eab308",
  dyson: "#f59e0b"
};

export const STRUCTURE_KIND_LABELS: Record<StructureKind, string> = {
  station: "Station",
  orbital: "Orbital",
  ringworld: "Ringworld",
  dyson: "Dyson"
};

export const STRUCTURE_ATMOSPHERES = [
  "Breathable",
  "Filterable",
  "Inert",
  "Corrosive",
  "Toxic",
  "Trace",
  "Crushing"
] as const;

export function defaultStructureAnchor(model: SystemModel, kind: StructureKind): StructureAnchor {
  const home = model.bodies.find(b => b.id === model.homeworldId);
  const homeAU = home?.orbit.semiMajorAxisAU ?? 1;
  if (kind === "station" && model.homeworldId) {
    return { type: "body", parentId: model.homeworldId, zone: "high" };
  }
  if (kind === "dyson") {
    return { type: "star", orbitAU: 0.35 };
  }
  return { type: "star", orbitAU: +(homeAU + 0.15).toFixed(2) };
}

export function structureAnchorLabel(
  model: SystemModel,
  structure: SystemStructure,
  names = new Map(listSystemNodes(model).map(n => [n.id, n.name]))
): string {
  const { anchor } = structure;
  if (anchor.type === "star") return `Star ${anchor.orbitAU.toFixed(2)} AU`;
  if (anchor.type === "body") return `${names.get(anchor.parentId) ?? anchor.parentId} (${anchor.zone})`;
  return names.get(anchor.beltId) ?? anchor.beltId;
}

export function anchorTargetOptionsHtml(model: SystemModel, structure: SystemStructure): string {
  const anchor = structure.anchor;
  if (structure.kind !== "station") {
    return `<option value="star" selected>Star</option>`;
  }
  const currentVal =
    anchor.type === "star" ? "star" : anchor.type === "body" ? `body:${anchor.parentId}` : `belt:${anchor.beltId}`;
  const bodyOpts = model.bodies.map(
    b =>
      `<option value="body:${escapeHtml(b.id)}"${currentVal === `body:${b.id}` ? " selected" : ""}>${escapeHtml(b.name)}</option>`
  );
  const beltOpts = model.belts.map(
    b =>
      `<option value="belt:${escapeHtml(b.id)}"${currentVal === `belt:${b.id}` ? " selected" : ""}>${escapeHtml(b.name)}</option>`
  );
  return `<option value="star"${currentVal === "star" ? " selected" : ""}>Star (AU)</option>${
    bodyOpts.length ? `<optgroup label="Worlds">${bodyOpts.join("")}</optgroup>` : ""
  }${beltOpts.length ? `<optgroup label="Belts">${beltOpts.join("")}</optgroup>` : ""}`;
}

export function renderStructureAnchorCell(model: SystemModel, structure: SystemStructure): string {
  const anchor = structure.anchor;
  const targetSelect =
    structure.kind === "station"
      ? `<select data-col="anchorTarget" style="max-width: 7em">${anchorTargetOptionsHtml(model, structure)}</select>`
      : `<span class="astral-caption">Star</span>`;
  const subControl =
    anchor.type === "star"
      ? `<input data-col="orbitAU" type="number" min="0.05" max="100" step="0.05" value="${anchor.orbitAU.toFixed(2)}" style="width: 4.4em" />`
      : anchor.type === "body"
        ? `<select data-col="zone" style="width: 4.8em">${STRUCTURE_ANCHOR_ZONES.map(
            z => `<option value="${z}"${z === anchor.zone ? " selected" : ""}>${z}</option>`
          ).join("")}</select>`
        : `<span class="astral-caption">belt</span>`;
  return `<div data-col="anchor" style="display:flex;align-items:center;gap:0.25em">${targetSelect}${subControl}</div>`;
}

export function applyStructureInputPatch(current: SystemStructure, col: string, val: number): SystemStructure {
  if (col === "orbitAU" && current.anchor.type === "star") {
    return { ...current, anchor: { type: "star", orbitAU: Math.max(0.05, val) } };
  }
  if (col === "diameterKm" && current.kind === "orbital") {
    return { ...current, diameterKm: Math.max(100, val) };
  }
  if (col === "widthKm" && (current.kind === "orbital" || current.kind === "ringworld")) {
    return { ...current, widthKm: Math.max(current.kind === "ringworld" ? 100 : 10, val) };
  }
  if (col === "gravityG" && current.kind === "orbital") {
    return { ...current, gravityG: Math.min(5, Math.max(0.05, val)) };
  }
  if (col === "rimWallKm" && current.kind === "ringworld") {
    return { ...current, rimWallKm: Math.max(10, val) };
  }
  if (col === "hydrographics" && (current.kind === "orbital" || current.kind === "ringworld")) {
    return { ...current, hydrographics: Math.min(100, Math.max(0, Math.round(val))) };
  }
  if (col === "hi" && (current.kind === "orbital" || current.kind === "ringworld")) {
    return { ...current, HI: Math.min(6, Math.max(1, Math.round(val))) };
  }
  if (col === "completionPct" && current.kind === "dyson") {
    return { ...current, completionPct: Math.min(100, Math.max(0, Math.round(val))) };
  }
  return current;
}

export function applyStructureChangePatch(
  current: SystemStructure,
  col: string,
  target: HTMLInputElement | HTMLSelectElement
): SystemStructure {
  if (col === "status") return { ...current, status: target.value as StructureStatus };
  if (col === "role" && current.kind === "station") {
    return { ...current, role: target.value as StationRole };
  }
  if (col === "tier" && current.kind === "station") {
    return { ...current, tier: target.value as StationTier };
  }
  if (col === "gravity" && current.kind === "station") {
    return { ...current, gravity: target.value as StationGravity };
  }
  if (col === "variant" && current.kind === "dyson") {
    return { ...current, variant: target.value as DysonVariant };
  }
  if (col === "shadowSquares" && current.kind === "ringworld") {
    return { ...current, shadowSquares: (target as HTMLInputElement).checked };
  }
  if (col === "atmosphere" && (current.kind === "orbital" || current.kind === "ringworld")) {
    return { ...current, atmosphere: target.value };
  }
  if (col === "zone" && current.kind === "station" && current.anchor.type === "body") {
    return { ...current, anchor: { ...current.anchor, zone: target.value as StructureAnchorZone } };
  }
  if (col === "anchorTarget" && current.kind === "station") {
    if (target.value === "star") return { ...current, anchor: { type: "star", orbitAU: 1 } };
    const [prefix, targetId] = target.value.split(":");
    if (prefix === "body" && targetId) {
      return { ...current, anchor: { type: "body", parentId: targetId, zone: "high" } };
    }
    if (prefix === "belt" && targetId) {
      return { ...current, anchor: { type: "belt", beltId: targetId } };
    }
  }
  return current;
}

export function structureSpecsSummary(structure: SystemStructure): string {
  switch (structure.kind) {
    case "station":
      return `${structure.role.replace("_", " ")} · ${structure.tier} · ${structure.gravity.replace("_", "-")}`;
    case "orbital":
      return `Ø ${Math.round(structure.diameterKm)} km · W ${Math.round(structure.widthKm)} km · ${structure.gravityG}g`;
    case "ringworld":
      return `W ${Math.round(structure.widthKm)} km · Rim ${Math.round(structure.rimWallKm)} km${
        structure.shadowSquares ? " · Shadow squares" : ""
      }`;
    case "dyson":
      return `${structure.variant} · ${structure.completionPct}%`;
  }
}

export { DYSON_VARIANTS, STATION_GRAVITIES, STATION_ROLES, STATION_TIERS, STRUCTURE_STATUSES };
