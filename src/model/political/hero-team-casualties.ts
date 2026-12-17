// Battle-to-character casualty mapping for hero strike teams. See docs/plans/cosmic-supers-teams.md
import { championUnitTypeId } from "@/data/character-powers";
import { ensureHeroGuildState, livingTickNow } from "@/model/physical/living-heroes";
import { Characters } from "@/model/society/characters";
import type { ArmyBlock } from "@/types/battle";
import type { HistoricalFigure } from "@/types/history";
import { createRng } from "@/utils/rng";
import { type Formation, isHeroTeam } from "./astral-forces";

export interface HeroTeamCasualtyInput {
  stateId: number;
  teamId: number;
  /** the team's blocks before the battle */
  before: readonly ArmyBlock[];
  /** the team's blocks after the battle (survivors only, or empty) */
  after: readonly ArmyBlock[];
  /** living tick for injury and down durations; defaults to the active Living tick */
  tick?: number;
  /** stable key deciding which members are hit when a tier group loses some blocks */
  seed?: string;
}

export interface HeroTeamCasualtyResult {
  /** members benched with a temporary injury */
  wounded: number[];
  /** members lost when the team was wiped */
  lost: number[];
}

/** Apply battle losses to a hero team's members: destroyed blocks bench the member, a wiped team loses everyone. */
export function applyHeroTeamCasualties(input: HeroTeamCasualtyInput): HeroTeamCasualtyResult {
  const result: HeroTeamCasualtyResult = { wounded: [], lost: [] };
  const team = findHeroTeam(input.stateId, input.teamId);
  if (!team) return result;
  const members = teamMembers(team);
  if (!members.length) return result;

  const before = countSurvivors(input.before);
  const after = countSurvivors(input.after);
  const beforeTotal = sumCounts(before);
  const afterTotal = sumCounts(after);
  if (beforeTotal === 0 || afterTotal >= beforeTotal) return result;

  const tick = input.tick ?? livingTickNow();
  const downUntil = tick + 2;

  if (afterTotal === 0) {
    for (const member of members) {
      markCasualty(member, "lost", undefined, downUntil);
      result.lost.push(member.i);
    }
    return result;
  }

  const rng = createRng(`${input.seed ?? `${input.stateId}-${input.teamId}`}:team-casualties`);
  let remaining = beforeTotal - afterTotal;
  for (const [type, count] of before) {
    if (remaining <= 0) break;
    const losses = Math.min(count - (after.get(type) ?? 0), remaining);
    if (losses <= 0) continue;
    const candidates = members.filter(member => championUnitTypeId(member.powerTier ?? 0) === type);
    const shuffled = [...candidates];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    for (const member of shuffled.slice(0, losses)) {
      const kind = rng.next() < 0.5 ? "wounded" : "shaken";
      markCasualty(member, kind, tick + 2, downUntil);
      result.wounded.push(member.i);
      remaining -= 1;
    }
  }
  return result;
}

/** The hero-team formation a regiment belongs to, when any. */
export function heroTeamOfRegiment(regiment: {
  state?: number;
  formationId?: number;
  tags?: string[];
}): Formation | undefined {
  if (!regiment.tags?.includes("hero_team") && regiment.formationId === undefined) return undefined;
  const formations = (regiment.state ? pack.states?.[regiment.state]?.formations : undefined) ?? [];
  const formation =
    regiment.formationId === undefined ? undefined : formations.find(candidate => candidate.i === regiment.formationId);
  return formation && isHeroTeam(formation) ? formation : undefined;
}

/** Apply a battle's block delta to the team behind a regiment; no-op for non-team regiments. */
export function applyHeroTeamRegimentCasualties(
  regiment: { state?: number; formationId?: number; tags?: string[] },
  before: readonly ArmyBlock[],
  after: readonly ArmyBlock[],
  seed?: string,
  tick?: number
): HeroTeamCasualtyResult | undefined {
  const team = heroTeamOfRegiment(regiment);
  if (!team || regiment.state === undefined) return undefined;
  return applyHeroTeamCasualties({
    stateId: regiment.state,
    teamId: team.i,
    before,
    after,
    seed,
    tick
  });
}

function findHeroTeam(stateId: number, teamId: number): Formation | undefined {
  const state = pack.states?.[stateId];
  return state?.formations?.find(candidate => candidate.i === teamId && isHeroTeam(candidate));
}

function teamMembers(team: Formation): HistoricalFigure[] {
  const members: HistoricalFigure[] = [];
  for (const id of team.characterIds ?? []) {
    const figure = Characters.get(id);
    if (figure && !figure.removed && figure.death === undefined) members.push(figure);
  }
  return members;
}

function countSurvivors(blocks: readonly ArmyBlock[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const block of blocks) {
    if (block.hp <= 0) continue;
    counts.set(block.type, (counts.get(block.type) ?? 0) + 1);
  }
  return counts;
}

function sumCounts(counts: Map<string, number>): number {
  let total = 0;
  for (const count of counts.values()) total += count;
  return total;
}

function markCasualty(
  member: HistoricalFigure,
  kind: "wounded" | "shaken" | "lost",
  untilTick: number | undefined,
  downUntilTick: number
): void {
  const state = ensureHeroGuildState(member);
  state.injuries.push(untilTick === undefined ? { kind } : { kind, untilTick });
  state.downUntilTick = Math.max(state.downUntilTick ?? 0, downUntilTick);
}
