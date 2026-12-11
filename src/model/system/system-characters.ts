import { heroStartingPackage, rollHeroAttributes } from "@/data/character-actions";
import { type Alignment, rollAlignment, rollFigureTraits } from "@/data/culture-traits";
import { defaultHeroCondition } from "@/data/hero-vitals";
import { Names } from "@/model/society/names-generator";
import type { SystemFactionRecord } from "@/model/system/system-factions";
import type { SystemSociety } from "@/model/system/system-society";
import type { CharacterStatus, HeroSheet } from "@/types/character";
import type { FactionRelation } from "@/types/factions";
import type { HistoricalRoleType } from "@/types/history";
import type { HeroArchetypeId } from "@/types/living";
import { createRng } from "@/utils/rng";

export type SystemRoleTargetKind = "polity" | "body" | "belt" | "structure" | "faction" | "culture";

export interface SystemCharacterRole {
  type: HistoricalRoleType;
  targetKind: SystemRoleTargetKind;
  targetId: string;
  from: number;
  to?: number;
  specialty?: string;
}

export interface SystemCharacterRecord {
  id: string;
  name: string;
  cultureId?: string;
  birth: number;
  death?: number;
  gender?: string;
  alignment?: Alignment;
  virtues?: string[];
  vices?: string[];
  locationNodeId?: string;
  roles: SystemCharacterRole[];
  factionIds: string[];
  relations?: Record<string, FactionRelation>;
  hero?: HeroSheet;
  tags?: string[];
  note?: string;
  manual?: boolean;
  lock?: boolean;
  removed?: boolean;
}

const FALLBACK_NAMES = [
  "Kaelen Vance",
  "Soraia Thorne",
  "Darius Solis",
  "Lyra Chen",
  "Orin Calder",
  "Talia Marek",
  "Ronan Kessler",
  "Nadia Valen"
];

/** Compute active/dead/retired status from death year, open roles, and faction ties. */
export function systemCharacterStatus(character: SystemCharacterRecord): CharacterStatus {
  if (character.death !== undefined) return "dead";
  const openRole = character.roles.some(role => role.to === undefined);
  return openRole || character.factionIds.length > 0 ? "active" : "retired";
}

function generateSystemPersonName(baseId: string | undefined, seed: string, index: number): string {
  const rng = createRng(seed);
  const oldRandom = Math.random;
  Math.random = () => rng.next();
  try {
    if (baseId) {
      const first = Names.getBase(baseId);
      const second = Names.getBase(baseId);
      if (first && first !== "ERROR" && second && second !== "ERROR") {
        return first === second ? first : `${first} ${second}`;
      }
    }
  } catch {
    // headless tests may omit loaded namebases
  } finally {
    Math.random = oldRandom;
  }
  return FALLBACK_NAMES[index % FALLBACK_NAMES.length]!;
}

/** Build a fresh HeroSheet for a system character. */
export function buildSystemHeroSheet(seed: string, archetype: HeroArchetypeId = "freeblade"): HeroSheet {
  const start = heroStartingPackage(archetype);
  return {
    archetype,
    attributes: rollHeroAttributes(createRng(`${seed}:attrs`)),
    actions: { ...start.actions },
    abilities: [start.ability],
    xp: 0,
    condition: defaultHeroCondition(archetype, 1)
  };
}

const ARCHETYPES_BY_CATEGORY: Record<string, HeroArchetypeId> = {
  commercial: "factor",
  adventuring: "ranger",
  underworld: "shadow",
  religious: "priest",
  political: "envoy",
  martial: "warden"
};

/** Deterministically seed system-level characters from polities and system factions. */
export function generateSystemCharacters(input: {
  systemSeed: string;
  societySeed?: string;
  society: SystemSociety;
  factions: readonly SystemFactionRecord[];
  currentYear?: number;
}): SystemCharacterRecord[] {
  const { systemSeed, societySeed, society, factions, currentYear = 1000 } = input;
  const seed = societySeed ?? systemSeed;
  const characters: SystemCharacterRecord[] = [];
  const cultureById = new Map(society.cultures.map(c => [c.id, c]));
  let idx = 1;

  // 1. Seed rulers / leaders for top polities across bodies
  const seenPolities = new Set<string>();
  for (const [bodyId, bodySoc] of Object.entries(society.bodies)) {
    for (const polity of bodySoc.polities) {
      if (seenPolities.has(polity.id) || characters.length >= 4) continue;
      seenPolities.add(polity.id);
      const culture = cultureById.get(polity.cultureId) ?? society.cultures[0];
      const rng = createRng(`${seed}/sys-char/polity/${polity.id}`);
      const alignment = rollAlignment(rng, culture?.alignment);
      const { virtues, vices } = rollFigureTraits(rng, alignment);
      const age = Math.floor(28 + rng.next() * 28);
      characters.push({
        id: `sys-char-${idx}`,
        name: generateSystemPersonName(culture?.base, `${seed}/name/${idx}`, idx - 1),
        cultureId: culture?.id,
        birth: currentYear - age,
        alignment,
        virtues,
        vices,
        locationNodeId: bodyId,
        roles: [
          { type: "ruler", targetKind: "polity", targetId: polity.id, from: currentYear - Math.min(12, age - 18) }
        ],
        factionIds: []
      });
      idx += 1;
    }
  }

  // 2. Seed faction leaders / heroes
  for (const faction of factions) {
    if (faction.removed) continue;
    const culture = (faction.cultureId ? cultureById.get(faction.cultureId) : undefined) ?? society.cultures[0];
    const rng = createRng(`${seed}/sys-char/faction/${faction.id}`);
    const alignment = rollAlignment(rng, faction.alignment ?? culture?.alignment);
    const { virtues, vices } = rollFigureTraits(rng, alignment);
    const age = Math.floor(24 + rng.next() * 24);
    const isHero = faction.category === "adventuring" || faction.category === "martial" || idx <= 3;
    const archetype = ARCHETYPES_BY_CATEGORY[faction.category] ?? "freeblade";
    const roleType: HistoricalRoleType =
      faction.category === "martial"
        ? "general"
        : faction.category === "adventuring"
          ? "adventurer"
          : faction.category === "religious"
            ? "prophet"
            : faction.category === "underworld"
              ? "agent"
              : "specialist";

    characters.push({
      id: `sys-char-${idx}`,
      name: generateSystemPersonName(culture?.base, `${seed}/name/${idx}`, idx - 1),
      cultureId: culture?.id,
      birth: currentYear - age,
      alignment,
      virtues,
      vices,
      locationNodeId: faction.hqNodeId,
      roles: [
        {
          type: roleType,
          targetKind: "faction",
          targetId: faction.id,
          from: currentYear - Math.min(10, age - 16)
        }
      ],
      factionIds: [faction.id],
      ...(isHero ? { hero: buildSystemHeroSheet(`${seed}/hero/${idx}`, archetype) } : {})
    });
    idx += 1;
  }

  return characters;
}
