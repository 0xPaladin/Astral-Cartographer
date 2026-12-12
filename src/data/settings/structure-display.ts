// Display-only formatting for structure reference text; mechanics keep the catalog strings.
import { SKILL_LABELS } from "@/data/kingmaker";
import { ACTIVITIES } from "@/data/kingmaker-activities";
import type { KingdomSkill } from "@/types/kingdom";
import { activityName, skillName } from "./terms";

const ACTIVITY_BY_NAME = new Map(ACTIVITIES.map(activity => [activity.name.toLowerCase(), activity.id]));

function formatQualifier(qualifier: string, settingId?: string): string {
  const skill = (Object.keys(SKILL_LABELS) as KingdomSkill[]).find(
    candidate => SKILL_LABELS[candidate].toLowerCase() === qualifier.toLowerCase()
  );
  return skill ? skillName(skill, settingId) : qualifier;
}

/** Resolve activity and skill names inside an item-bonus target string. */
export function formatStructureTargets(targets: string, settingId?: string): string {
  return targets
    .split(/([;,/&])/)
    .map(part => {
      if (/^[;,/&]$/.test(part)) return part;
      const trimmed = part.trim();
      if (!trimmed) return part;
      const match = trimmed.match(/^(.+?)(?:\s*\(([^)]+)\))?$/);
      if (!match) return part;
      const base = match[1].trim();
      const qualifier = match[2]?.trim();
      const activityId = ACTIVITY_BY_NAME.get(base.toLowerCase());
      const label = activityId ? activityName(activityId, base, settingId) : base;
      const formatted = qualifier ? `${label} (${formatQualifier(qualifier, settingId)})` : label;
      return part.replace(trimmed, formatted);
    })
    .join("");
}
