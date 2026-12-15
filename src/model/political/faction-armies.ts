import { getPfTeam } from "@/data/pathfinder-downtime";
import type { UnitType } from "@/data/roster-content";
import { currentContent } from "@/data/roster-store";
import { isMartialCrew } from "@/model/physical/living-faction-economy";
import { defaultFactionScale } from "@/model/political/faction-scale";
import {
  Military,
  type Regiment,
  reconcileRegimentBlocks,
  syncRegimentTotals
} from "@/model/political/military-generator";
import type { Faction, FactionHq, FactionOutpost } from "@/types/factions";

interface CachedArmies {
  signature: string;
  regiments: Regiment[];
}

const cache = new Map<number, CachedArmies>();
let packRef: unknown;

function ensurePack(): void {
  if (packRef !== pack) {
    cache.clear();
    packRef = pack;
  }
}

function activeNodes(faction: Faction): { node: FactionHq | FactionOutpost; isHq: boolean }[] {
  const nodes: { node: FactionHq | FactionOutpost; isHq: boolean }[] = [];
  if (faction.hq && !faction.hq.pillaged) nodes.push({ node: faction.hq, isHq: true });
  for (const node of faction.outposts ?? []) if (!node.pillaged) nodes.push({ node, isHq: false });
  return nodes;
}

/** Team counts and node anchors; a change here rebuilds the derived army. */
function armySignature(faction: Faction): string {
  const nodes = activeNodes(faction).map(({ node }) => {
    const teams = (node.teams ?? []).map(team => `${team.teamId}x${team.count ?? 1}`).join(",");
    return `${node.burgId ?? node.cell}:${teams}`;
  });
  return `${faction.scale ?? defaultFactionScale()}|${faction.rosterId ?? ""}|${nodes.join("|")}`;
}

function rosterUnits(faction: Faction): Record<string, UnitType> {
  try {
    const roster = faction.rosterId ? currentContent().content.rosters[faction.rosterId] : undefined;
    return roster?.units ?? Military.getUnitTypes();
  } catch {
    return {};
  }
}

function teamCategory(teamId: string): UnitType["category"] {
  if (teamId.includes("archer")) return "ranged";
  if (teamId.includes("cavalry")) return "cavalry";
  if (teamId.includes("artillery")) return "artillery";
  return "melee";
}

function unitForTeam(teamId: string, faction: Faction, units: Record<string, UnitType>): string | undefined {
  if (units[teamId]) return teamId;
  let roster: { units: Record<string, UnitType> } | undefined;
  try {
    roster = faction.rosterId ? currentContent().content.rosters[faction.rosterId] : undefined;
  } catch {
    roster = undefined;
  }
  const pool = Object.entries(roster?.units ?? units);
  const category = teamCategory(teamId);
  return (pool.find(([, unit]) => unit.category === category) ?? pool[0])?.[0];
}

function buildArmies(faction: Faction): Regiment[] {
  const units = rosterUnits(faction);
  if (!Object.keys(units).length) return [];
  const scale = faction.scale ?? defaultFactionScale();
  let maxSlots = 20;
  try {
    maxSlots = currentContent().config.military.maxUnitsPerArmy;
  } catch {
    maxSlots = 20;
  }
  const regiments: Regiment[] = [];
  let nextId = 1;

  for (const { node, isHq } of activeNodes(faction)) {
    const composition: Record<string, number> = {};
    for (const team of node.teams ?? []) {
      if (!isMartialCrew(team.teamId)) continue;
      const def = getPfTeam(team.teamId);
      const unitId = def ? unitForTeam(team.teamId, faction, units) : undefined;
      if (!def || !unitId) continue;
      composition[unitId] = (composition[unitId] ?? 0) + def.sizePeople * scale * (team.count ?? 1);
    }
    if (!Object.keys(composition).length) continue;

    const [x, y] = pack.cells?.p?.[node.cell] ?? [0, 0];
    const regiment: Regiment = {
      i: nextId++,
      name: `${faction.name} ${isHq ? "HQ" : "Outpost"} Host`,
      a: 0,
      cell: node.cell,
      x,
      y,
      bx: x,
      by: y,
      province: pack.cells?.province?.[node.cell],
      u: composition,
      n: 0,
      icon: "⚔️",
      state: 0,
      rosterId: faction.rosterId,
      tags: ["faction"]
    };
    reconcileRegimentBlocks(regiment, units, maxSlots);
    regiments.push(regiment);
  }
  return regiments;
}

function normalizeArmies(faction: Faction, regiments: Regiment[]): void {
  const units = rosterUnits(faction);
  for (const regiment of regiments) {
    regiment.rosterId ??= faction.rosterId;
    if (!regiment.units?.length && regiment.u && Object.keys(regiment.u).length > 0) {
      reconcileRegimentBlocks(regiment, units);
    } else if (regiment.units?.length) {
      syncRegimentTotals(regiment, units);
    }
  }
}

/** Runtime martial crews; never persisted on the faction. */
export const FactionArmies = {
  get(faction: Faction): Regiment[] {
    ensurePack();
    const signature = armySignature(faction);
    const cached = cache.get(faction.i);
    if (cached?.signature === signature) return cached.regiments;
    const regiments = buildArmies(faction);
    cache.set(faction.i, { signature, regiments });
    return regiments;
  },

  set(faction: Faction, regiments: Regiment[]): void {
    ensurePack();
    normalizeArmies(faction, regiments);
    cache.set(faction.i, { signature: armySignature(faction), regiments });
  },

  sync(faction: Faction): Regiment[] {
    ensurePack();
    const regiments = buildArmies(faction);
    cache.set(faction.i, { signature: armySignature(faction), regiments });
    return regiments;
  },

  invalidate(factionId: number): void {
    cache.delete(factionId);
  },

  clear(): void {
    cache.clear();
  }
};

/** Replace a stored `military` array with the derived runtime accessor. */
export function defineFactionArmyAlias(faction: Faction): void {
  if (!faction?.i) return;
  Object.defineProperty(faction, "military", {
    configurable: true,
    enumerable: false,
    get: () => FactionArmies.get(faction),
    set: (value: Regiment[] | undefined) => FactionArmies.set(faction, value ?? [])
  });
}
