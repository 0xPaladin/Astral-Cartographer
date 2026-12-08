import type { Belt } from "@/model/physical/astral-system/system";
import type { CelestialBody } from "@/model/system/solar-system";
import type { SystemStructure } from "@/model/system/system-structures";
import { isGiantBody } from "./system-look";

export type SystemNodeKind = "planet" | "moon" | "belt" | "station" | "orbital" | "ringworld" | "dyson";

export interface SystemNode {
  id: string;
  name: string;
  nodeKind: SystemNodeKind;
  parentId: string | null;
  orbitAU: number;
  claimable: boolean;
  routeable: boolean;
  body?: CelestialBody;
  belt?: Belt;
  structure?: SystemStructure;
}

export interface SystemNodeSource {
  bodies: readonly CelestialBody[];
  belts: readonly Belt[];
  structures?: readonly SystemStructure[];
}

const beltMidpointAU = (belt: Belt): number => Math.round(((belt.innerAU + belt.outerAU) / 2) * 1000) / 1000;

/** Resolve the heliocentric semi-major axis (AU) for any body, belt, or structure. */
export function resolveNodeOrbitAU(source: SystemNodeSource, id: string): number | null {
  const body = source.bodies.find(entry => entry.id === id);
  if (body) {
    if (body.kind === "planet") return body.orbit.semiMajorAxisAU;
    const parent = body.parentId ? source.bodies.find(entry => entry.id === body.parentId) : undefined;
    return parent ? parent.orbit.semiMajorAxisAU : 0;
  }

  const belt = source.belts.find(entry => entry.id === id);
  if (belt) return beltMidpointAU(belt);

  const structure = source.structures?.find(entry => entry.id === id);
  if (!structure) return null;
  const anchor = structure.anchor;
  if (anchor.type === "star") return anchor.orbitAU;
  if (anchor.type === "body") return resolveNodeOrbitAU(source, anchor.parentId) ?? 0;
  const hostBelt = source.belts.find(entry => entry.id === anchor.beltId);
  return hostBelt ? beltMidpointAU(hostBelt) : 0;
}

/** Project planets, moons, belts, and structures into a unified read-only node list. */
export function listSystemNodes(source: SystemNodeSource): SystemNode[] {
  const nodes: SystemNode[] = [];

  for (const body of source.bodies) {
    nodes.push({
      id: body.id,
      name: body.name,
      nodeKind: body.kind,
      parentId: body.parentId,
      orbitAU: resolveNodeOrbitAU(source, body.id) ?? 0,
      claimable: body.colonizable && !isGiantBody(body),
      routeable: body.kind === "planet",
      body
    });
  }

  for (const belt of source.belts) {
    nodes.push({
      id: belt.id,
      name: belt.name,
      nodeKind: "belt",
      parentId: null,
      orbitAU: beltMidpointAU(belt),
      claimable: true,
      routeable: true,
      belt
    });
  }

  for (const structure of source.structures ?? []) {
    const parentId =
      structure.anchor.type === "body"
        ? structure.anchor.parentId
        : structure.anchor.type === "belt"
          ? structure.anchor.beltId
          : null;
    nodes.push({
      id: structure.id,
      name: structure.name,
      nodeKind: structure.kind,
      parentId,
      orbitAU: resolveNodeOrbitAU(source, structure.id) ?? 0,
      claimable: true,
      routeable: true,
      structure
    });
  }

  return nodes;
}

/** Look up a single system node by ID across bodies, belts, and structures. */
export function getSystemNode(source: SystemNodeSource, id: string): SystemNode | null {
  return listSystemNodes(source).find(node => node.id === id) ?? null;
}

/** Set of every valid node ID in the system for validating routes, portals, and claims. */
export function knownNodeIds(source: SystemNodeSource): Set<string> {
  const ids = new Set<string>();
  for (const body of source.bodies) ids.add(body.id);
  for (const belt of source.belts) ids.add(belt.id);
  for (const structure of source.structures ?? []) ids.add(structure.id);
  return ids;
}
