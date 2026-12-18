// Shared formatting for system development economy effects in editors, capacity dialogs and CSV.
import type { DevelopmentEffectKey } from "@/model/system/development-effects";
import { t } from "@/utils/i18n";
import { rn } from "@/utils/number-utils";

type EffectKind = "percent" | "points" | "capacity" | "days";

interface DevelopmentEffectMeta {
  key: DevelopmentEffectKey;
  label: string;
  kind: EffectKind;
  higherIsBetter: boolean;
}

export const DEVELOPMENT_EFFECT_META: readonly DevelopmentEffectMeta[] = [
  { key: "productivityPct", label: "Production", kind: "percent", higherIsBetter: true },
  { key: "capacityFlat", label: "Capacity", kind: "capacity", higherIsBetter: true },
  { key: "corruptionPoints", label: "Corruption", kind: "points", higherIsBetter: false },
  { key: "adminFrictionDelta", label: "Admin friction", kind: "percent", higherIsBetter: false },
  { key: "reachPct", label: "Reach friction", kind: "percent", higherIsBetter: false },
  { key: "frictionRateDelta", label: "General friction", kind: "percent", higherIsBetter: false },
  { key: "populationUpkeepPct", label: "Population upkeep", kind: "percent", higherIsBetter: false },
  { key: "infrastructureUpkeepPct", label: "Infrastructure upkeep", kind: "percent", higherIsBetter: false },
  { key: "garrisonUpkeepFlat", label: "Garrison upkeep", kind: "capacity", higherIsBetter: false },
  { key: "stationUpkeepFlat", label: "Station upkeep", kind: "capacity", higherIsBetter: false },
  { key: "upkeepFlat", label: "General upkeep", kind: "capacity", higherIsBetter: false },
  { key: "unrestFlat", label: "Unrest", kind: "percent", higherIsBetter: false },
  { key: "unrestPct", label: "Unrest pressure", kind: "percent", higherIsBetter: false },
  { key: "accessFlat", label: "Access", kind: "percent", higherIsBetter: true },
  { key: "infrastructureProvision", label: "Infrastructure provision", kind: "percent", higherIsBetter: true },
  { key: "stockpileDays", label: "Stockpile cap", kind: "days", higherIsBetter: true }
];

const META_BY_KEY = new Map(DEVELOPMENT_EFFECT_META.map(meta => [meta.key, meta]));

export interface DevelopmentEffectPart {
  key: DevelopmentEffectKey;
  label: string;
  value: number;
  text: string;
  /** CSS tone for rows: positive improves the system, negative hurts it. */
  tone: "" | "positive" | "negative";
}

function formatValue(kind: EffectKind, value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const abs = Math.abs(value);
  if (kind === "percent") return `${sign}${rn(abs * 100, 1)}%`;
  if (kind === "points") return `${sign}${rn(abs, 1)} pts`;
  if (kind === "days") return `${sign}${rn(abs, 0)} d`;
  return `${sign}${rn(abs, 2)}`;
}

export function developmentEffectTone(key: DevelopmentEffectKey, value: number): "" | "positive" | "negative" {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-9) return "";
  const higherIsBetter = META_BY_KEY.get(key)?.higherIsBetter ?? true;
  return value > 0 === higherIsBetter ? "positive" : "negative";
}

export function developmentEffectParts(
  effects: Partial<Record<DevelopmentEffectKey, number>> | null | undefined
): DevelopmentEffectPart[] {
  if (!effects) return [];
  const parts: DevelopmentEffectPart[] = [];
  for (const meta of DEVELOPMENT_EFFECT_META) {
    const value = effects[meta.key];
    if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) < 1e-9) continue;
    parts.push({
      key: meta.key,
      label: t(meta.label),
      value,
      text: formatValue(meta.kind, value),
      tone: developmentEffectTone(meta.key, value)
    });
  }
  return parts;
}

/** Compact one-line summary, e.g. "Production +3% · Access +1%". Empty when nothing applies. */
export function developmentEffectSummary(
  effects: Partial<Record<DevelopmentEffectKey, number>> | null | undefined
): string {
  return developmentEffectParts(effects)
    .map(part => `${part.label} ${part.text}`)
    .join(" · ");
}

/** Tooltip text for an aggregate summary, optionally carrying per-development lines. */
export function developmentEffectLinesTip(
  summary:
    | (Partial<Record<DevelopmentEffectKey, number>> & {
        lines?: readonly { name: string; effects: Partial<Record<DevelopmentEffectKey, number>> }[];
      })
    | null
    | undefined
): string {
  if (!summary) return "";
  const aggregate = developmentEffectSummary(summary);
  if (!aggregate) return "";
  const lines = summary.lines ?? [];
  if (!lines.length) return aggregate;
  if (lines.length === 1) {
    const text = developmentEffectSummary(lines[0]!.effects);
    return text ? `${lines[0]!.name}: ${text}` : aggregate;
  }
  const detail = lines
    .map(line => {
      const text = developmentEffectSummary(line.effects);
      return text ? `${line.name}: ${text}` : "";
    })
    .filter(Boolean)
    .join("; ");
  return detail ? `${t("Total")}: ${aggregate}. ${detail}` : aggregate;
}
