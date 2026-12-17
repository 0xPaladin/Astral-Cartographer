// Shared FATE character sheet view & delegated event binding for Organizations, Kingdoms, and Heroes.

import { FateSheets } from "@/model/political/fate-sheets";
import type { FateFeatType, FateSheet } from "@/types/fate";
import { escapeHtml } from "@/utils";
import { t } from "@/utils/i18n";

const SKILL_LADDER: Record<number, string> = {
  1: "Average",
  2: "Fair",
  3: "Good",
  4: "Great",
  5: "Superb",
  6: "Fantastic",
  7: "Epic",
  8: "Legendary"
};

const FEAT_TYPES: readonly { id: FateFeatType; label: string }[] = [
  { id: "bonus", label: "Bonus" },
  { id: "swap", label: "Swap" },
  { id: "exception", label: "Exception" }
];

const ASPECT_SLOTS = ["High Concept", "Trouble"] as const;
const CONSEQUENCE_SLOTS = ["Mild -2", "Mod -4", "Sev -6"] as const;

function aspectSlotTag(index: number): { code: string; tip: string } {
  if (index === 0) return { code: "HC", tip: t(ASPECT_SLOTS[0]) };
  if (index === 1) return { code: "TR", tip: t(ASPECT_SLOTS[1]) };
  return { code: `#${index + 1}`, tip: `${t("Aspect")} ${index + 1}` };
}

function rankBand(bonus: number): "high" | "mid" | "low" {
  if (bonus >= 5) return "high";
  if (bonus >= 3) return "mid";
  return "low";
}

export function fateSheetStyle(scopeSelector: string): string {
  return /* css */ `
    ${scopeSelector} .fateBody {
      --fs-surface: var(--ac-well-soft, #f8fafc);
      --fs-well: var(--ac-well, #ffffff);
      --fs-raised: var(--ac-raised, #f1f5f9);
      --fs-border: var(--ac-border, #cbd5e1);
      --fs-border-soft: var(--ac-border-soft, #e2e8f0);
      --fs-text: var(--ac-text, #1e293b);
      --fs-bright: var(--ac-text-bright, #0f172a);
      --fs-muted: var(--ac-muted, #64748b);
      --fs-accent: var(--ac-accent, #0284c7);
      --fs-accent-2: var(--ac-accent-2, #4f46e5);
      --fs-accent-tint: var(--ac-accent-tint, rgba(2, 132, 199, 0.1));
      --fs-warning: var(--ac-warning, #d97706);
      --fs-danger: var(--ac-danger-text, #dc2626);
      --fs-danger-bg: var(--ac-danger-bg, rgba(220, 38, 38, 0.12));
      --fs-radius-sm: var(--ac-radius-sm, 6px);
      --fs-radius-md: var(--ac-radius-md, 8px);
      --fs-font: var(--ac-font, Inter, system-ui, -apple-system, "Segoe UI", sans-serif);

      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 6px;
      font-family: var(--fs-font);
      font-size: var(--ac-text-sm, 12px);
      color: var(--fs-text);
    }

    ${scopeSelector} .fateBody :is(input, select, textarea) {
      height: auto;
      min-height: 26px;
      box-sizing: border-box;
      padding: 3px 7px;
      border: 1px solid var(--fs-border);
      border-radius: var(--fs-radius-sm);
      background: var(--fs-well);
      color: var(--fs-text);
      font-family: inherit;
      font-size: inherit;
      line-height: 1.35;
      text-indent: 0;
    }

    ${scopeSelector} .fateBody :is(input, select, textarea)::placeholder {
      color: var(--fs-muted);
    }

    ${scopeSelector} .fateBody :is(input, select, textarea):focus-visible {
      outline: 2px solid var(--fs-accent);
      outline-offset: 1px;
    }

    ${scopeSelector} .fateSection {
      display: flex;
      flex-direction: column;
      gap: 6px;
      border: 1px solid var(--fs-border-soft);
      border-radius: var(--fs-radius-md);
      padding: 8px 10px;
      background: var(--fs-surface);
      color: var(--fs-text);
    }

    ${scopeSelector} .fateSectionHead {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    ${scopeSelector} .fateSectionTitle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--fs-muted);
      font-size: var(--ac-text-xs, 10px);
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    ${scopeSelector} .fateCount {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 1.4em;
      padding: 0 5px;
      border: 1px solid var(--fs-border-soft);
      border-radius: 999px;
      background: var(--fs-well);
      color: var(--fs-muted);
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0;
      font-variant-numeric: tabular-nums;
    }

    ${scopeSelector} .fateAddBtn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 3px;
      padding: 2px 8px;
      border: 1px solid var(--fs-border);
      border-radius: var(--fs-radius-sm);
      background: var(--fs-well);
      color: var(--fs-text);
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.4;
      cursor: pointer;
      transition: border-color 0.15s, background-color 0.15s, color 0.15s;
    }

    ${scopeSelector} .fateAddBtn:hover {
      border-color: var(--fs-accent);
      background: var(--fs-accent-tint);
      color: var(--fs-bright);
    }

    ${scopeSelector} .fateList {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    ${scopeSelector} .fateRow {
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }

    ${scopeSelector} .fateRow input,
    ${scopeSelector} .fateRow select {
      min-width: 0;
    }

    ${scopeSelector} .fateGrow {
      flex: 1 1 auto;
    }

    ${scopeSelector} .fateSlotBadge {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 2.3em;
      padding: 2px 5px;
      border: 1px solid var(--fs-border-soft);
      border-radius: var(--fs-radius-sm);
      background: var(--fs-raised);
      color: var(--fs-muted);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }

    ${scopeSelector} .fateSlotBadge--primary {
      border-color: rgba(129, 140, 248, 0.42);
      background: rgba(129, 140, 248, 0.14);
      color: var(--fs-accent-2);
    }

    /* Skills ladder */

    ${scopeSelector} .fateSkillRow {
      display: grid;
      grid-template-columns: 9.5em minmax(0, 1fr) auto;
      align-items: start;
      gap: 6px;
      padding: 5px 0;
      border-bottom: 1px solid var(--fs-border-soft);
    }

    ${scopeSelector} .fateSkillRow:last-child {
      border-bottom: 0;
      padding-bottom: 0;
    }

    ${scopeSelector} .fateSkillBonus {
      width: 100%;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    ${scopeSelector} .fateSkillBonus[data-band="high"] {
      border-color: rgba(245, 158, 11, 0.5);
      color: var(--fs-warning);
    }

    ${scopeSelector} .fateSkillBonus[data-band="mid"] {
      border-color: rgba(var(--ac-accent-rgb, 2, 132, 199), 0.45);
      color: var(--fs-accent);
    }

    ${scopeSelector} .fateSkillChips {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }

    ${scopeSelector} .fateSkillChip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: var(--fs-accent-tint);
      border: 1px solid rgba(var(--ac-accent-rgb, 2, 132, 199), 0.4);
      color: var(--fs-bright);
      border-radius: 999px;
      padding: 1px 4px 1px 8px;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.45;
    }

    ${scopeSelector} .fateSkillComposer {
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--fs-border);
      border-radius: 999px;
      background: var(--fs-well);
      overflow: hidden;
    }

    ${scopeSelector} .fateSkillComposer:focus-within {
      border-color: var(--fs-accent);
    }

    ${scopeSelector} .fateBody .fateSkillNew {
      width: 7.5em;
      min-height: 22px;
      padding: 1px 7px;
      border: 0;
      border-radius: 0;
      background: transparent;
      font-size: 11px;
    }

    ${scopeSelector} .fateBody .fateSkillNew:focus-visible {
      outline: none;
    }

    ${scopeSelector} .fateSkillAddBtn {
      border: 0;
      border-left: 1px solid var(--fs-border-soft);
      background: var(--fs-raised);
      color: var(--fs-accent);
      font-weight: 700;
      font-size: 12px;
      padding: 1px 7px;
      cursor: pointer;
      line-height: 1.5;
    }

    ${scopeSelector} .fateSkillAddBtn:hover {
      background: var(--fs-accent-tint);
      color: var(--fs-bright);
    }

    /* Feats */

    ${scopeSelector} .fateFeatRow {
      display: grid;
      grid-template-columns: minmax(7em, 10.5em) 7.2em minmax(0, 1fr) auto;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }

    ${scopeSelector} .fateFeatName {
      font-weight: 600;
    }

    ${scopeSelector} .fateFeatType {
      font-weight: 600;
    }

    ${scopeSelector} .fateFeatType[data-feat-type="bonus"] {
      color: var(--fs-accent);
    }

    ${scopeSelector} .fateFeatType[data-feat-type="swap"] {
      color: var(--fs-accent-2);
    }

    ${scopeSelector} .fateFeatType[data-feat-type="exception"] {
      color: var(--fs-warning);
    }

    /* Condition grid: Stress + Consequences */

    ${scopeSelector} .fateConditionGrid {
      display: grid;
      grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
      gap: 8px;
    }

    @media (max-width: 520px) {
      ${scopeSelector} .fateConditionGrid {
        grid-template-columns: 1fr;
      }
      ${scopeSelector} .fateFeatRow {
        grid-template-columns: minmax(0, 1fr) 7em auto;
      }
      ${scopeSelector} .fateFeatRow .fateFeatText {
        grid-column: 1 / -1;
      }
    }

    ${scopeSelector} .fateStressTrack {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }

    ${scopeSelector} .fateStressItem {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px 4px 2px 2px;
      border: 1px solid var(--fs-border-soft);
      border-radius: var(--fs-radius-sm);
      background: var(--fs-well);
    }

    ${scopeSelector} .fateStressBox {
      min-width: 2.1em;
      height: 2.1em;
      border: 1.5px solid var(--fs-accent-2);
      border-radius: 5px;
      background: var(--fs-raised);
      color: var(--fs-bright);
      font-family: inherit;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      padding: 0 5px;
      transition: background-color 0.15s, border-color 0.15s, color 0.15s;
    }

    ${scopeSelector} .fateStressBox:hover {
      border-color: var(--fs-accent);
      background: var(--fs-accent-tint);
    }

    ${scopeSelector} .fateStressBox.filled {
      background: var(--fs-accent-2);
      border-color: var(--fs-accent-2);
      color: #ffffff;
    }

    ${scopeSelector} .fateBody .fateStressVal {
      width: 2.8em;
      min-height: 22px;
      padding: 1px 3px;
      text-align: center;
      font-size: 11px;
      font-variant-numeric: tabular-nums;
      border-color: transparent;
      background: transparent;
      color: var(--fs-muted);
    }

    ${scopeSelector} .fateBody .fateStressVal:focus {
      border-color: var(--fs-border);
      background: var(--fs-well);
      color: var(--fs-text);
    }

    ${scopeSelector} .fateDescription {
      width: 100%;
      min-height: 4.5em;
      resize: vertical;
    }

    ${scopeSelector} .fateRemoveBtn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      border: 0;
      border-radius: 4px;
      background: transparent;
      color: var(--fs-muted);
      cursor: pointer;
      font-size: 13px;
      font-weight: 700;
      line-height: 1;
      padding: 0;
      flex: none;
      transition: background-color 0.15s, color 0.15s;
    }

    ${scopeSelector} .fateRemoveBtn:hover {
      background: var(--fs-danger-bg);
      color: var(--fs-danger);
    }

    ${scopeSelector} .fateMuted {
      color: var(--fs-muted);
      font-size: 11px;
      font-style: italic;
      padding: 2px 0;
    }
  `;
}

export function renderFateSheetBody(scopeKey: string, sheet: FateSheet): string {
  const scope = escapeHtml(scopeKey);

  const aspectsHtml = sheet.aspects.length
    ? sheet.aspects
        .map((aspect, index) => {
          const slot = aspectSlotTag(index);
          return `<div class="fateRow">
            <span class="fateSlotBadge${index < 2 ? " fateSlotBadge--primary" : ""}" data-tip="${escapeHtml(slot.tip)}">${escapeHtml(slot.code)}</span>
            <input class="fateAspectInput fateGrow" data-fate-scope="${scope}" data-index="${index}" value="${escapeHtml(aspect)}" placeholder="${t("Aspect (e.g. High Concept, Trouble…)")}" />
            <button type="button" class="fateRemoveBtn" data-fate-action="remove-aspect" data-fate-scope="${scope}" data-index="${index}" data-tip="${t("Remove")}">×</button>
          </div>`;
        })
        .join("")
    : `<div class="fateMuted">${t("No aspects")}</div>`;

  const skillsHtml = sheet.skills.length
    ? sheet.skills
        .map((tier, tierIndex) => {
          const bonusOptions = [8, 7, 6, 5, 4, 3, 2, 1]
            .map(
              rank =>
                `<option value="${rank}" ${tier.bonus === rank ? "selected" : ""}>+${rank} (${t(SKILL_LADDER[rank])})</option>`
            )
            .join("");
          const chips = tier.skills
            .map(
              (skill, skillIndex) => `<span class="fateSkillChip">
                ${escapeHtml(skill)}
                <button type="button" class="fateRemoveBtn" data-fate-action="remove-skill" data-fate-scope="${scope}" data-tier="${tierIndex}" data-skill="${skillIndex}" data-tip="${t("Remove")}">×</button>
              </span>`
            )
            .join("");
          return `<div class="fateSkillRow" data-tier="${tierIndex}">
            <select class="fateSkillBonus" data-band="${rankBand(tier.bonus)}" data-fate-scope="${scope}" data-tier="${tierIndex}">${bonusOptions}</select>
            <div class="fateSkillChips">
              ${chips}
              <span class="fateSkillComposer">
                <input class="fateSkillNew" data-fate-scope="${scope}" data-tier="${tierIndex}" placeholder="${t("+ skill")}" />
                <button type="button" class="fateSkillAddBtn" data-fate-action="add-skill" data-fate-scope="${scope}" data-tier="${tierIndex}">+</button>
              </span>
            </div>
            <button type="button" class="fateRemoveBtn" data-fate-action="remove-skill-tier" data-fate-scope="${scope}" data-tier="${tierIndex}" data-tip="${t("Remove tier")}">×</button>
          </div>`;
        })
        .join("")
    : `<div class="fateMuted">${t("No skills")}</div>`;

  const featsHtml = sheet.feats.length
    ? sheet.feats
        .map((feat, index) => {
          const typeOptions = FEAT_TYPES.map(
            opt => `<option value="${opt.id}" ${feat.type === opt.id ? "selected" : ""}>${t(opt.label)}</option>`
          ).join("");
          return `<div class="fateFeatRow">
            <input class="fateFeatName" data-fate-scope="${scope}" data-index="${index}" value="${escapeHtml(feat.name)}" placeholder="${t("Feat / Stunt name")}" />
            <select class="fateFeatType" data-feat-type="${feat.type}" data-fate-scope="${scope}" data-index="${index}">${typeOptions}</select>
            <input class="fateFeatText" data-fate-scope="${scope}" data-index="${index}" value="${escapeHtml(feat.text)}" placeholder="${t("Effect")}" />
            <button type="button" class="fateRemoveBtn" data-fate-action="remove-feat" data-fate-scope="${scope}" data-index="${index}" data-tip="${t("Remove")}">×</button>
          </div>`;
        })
        .join("")
    : `<div class="fateMuted">${t("No feats")}</div>`;

  const stressBoxesHtml = sheet.stress.boxes.length
    ? sheet.stress.boxes
        .map((boxValue, index) => {
          const filled = Boolean(sheet.stress.filled[index]);
          return `<span class="fateStressItem">
            <button
              type="button"
              class="fateStressBox ${filled ? "filled" : ""}"
              data-fate-action="toggle-stress"
              data-fate-scope="${scope}"
              data-index="${index}"
              aria-pressed="${filled}"
              data-tip="${t("Click to mark/clear stress")}"
            >${boxValue}</button>
            <input
              type="number"
              class="fateStressVal"
              data-fate-scope="${scope}"
              data-index="${index}"
              min="1"
              step="1"
              value="${boxValue}"
              data-tip="${t("Stress box value")}"
            />
            <button type="button" class="fateRemoveBtn" data-fate-action="remove-stress" data-fate-scope="${scope}" data-index="${index}" data-tip="${t("Remove box")}">×</button>
          </span>`;
        })
        .join("")
    : `<span class="fateMuted">${t("No stress boxes")}</span>`;

  const consequencesHtml = sheet.consequences.length
    ? sheet.consequences
        .map((consequence, index) => {
          const slotLabel = CONSEQUENCE_SLOTS[index] ?? `#${index + 1}`;
          return `<div class="fateRow">
            <span class="fateSlotBadge">${escapeHtml(t(slotLabel))}</span>
            <input class="fateConsequenceInput fateGrow" data-fate-scope="${scope}" data-index="${index}" value="${escapeHtml(consequence)}" placeholder="${t("Consequence (e.g. Mild -2: …)")}" />
            <button type="button" class="fateRemoveBtn" data-fate-action="remove-consequence" data-fate-scope="${scope}" data-index="${index}" data-tip="${t("Remove")}">×</button>
          </div>`;
        })
        .join("")
    : `<div class="fateMuted">${t("No consequences")}</div>`;

  const totalSkills = sheet.skills.reduce((sum, tier) => sum + tier.skills.length, 0);

  return `<div class="fateBody" data-fate-scope="${scope}">
    <div class="fateSection">
      <div class="fateSectionHead">
        <span class="fateSectionTitle">${t("Aspects")}<span class="fateCount">${sheet.aspects.length}</span></span>
        <button type="button" class="fateAddBtn" data-fate-action="add-aspect" data-fate-scope="${scope}">${t("+ Aspect")}</button>
      </div>
      <div class="fateList">${aspectsHtml}</div>
    </div>
    <div class="fateSection">
      <div class="fateSectionHead">
        <span class="fateSectionTitle">${t("Skills")}<span class="fateCount">${totalSkills}</span></span>
        <button type="button" class="fateAddBtn" data-fate-action="add-skill-tier" data-fate-scope="${scope}">${t("+ Skill Tier")}</button>
      </div>
      <div class="fateList">${skillsHtml}</div>
    </div>
    <div class="fateSection">
      <div class="fateSectionHead">
        <span class="fateSectionTitle">${t("Feats")}<span class="fateCount">${sheet.feats.length}</span></span>
        <button type="button" class="fateAddBtn" data-fate-action="add-feat" data-fate-scope="${scope}">${t("+ Feat")}</button>
      </div>
      <div class="fateList">${featsHtml}</div>
    </div>
    <div class="fateConditionGrid">
      <div class="fateSection">
        <div class="fateSectionHead">
          <span class="fateSectionTitle">${t("Stress")}<span class="fateCount">${sheet.stress.boxes.length}</span></span>
          <button type="button" class="fateAddBtn" data-fate-action="add-stress" data-fate-scope="${scope}">${t("+ Box")}</button>
        </div>
        <div class="fateStressTrack">${stressBoxesHtml}</div>
      </div>
      <div class="fateSection">
        <div class="fateSectionHead">
          <span class="fateSectionTitle">${t("Consequences")}<span class="fateCount">${sheet.consequences.length}</span></span>
          <button type="button" class="fateAddBtn" data-fate-action="add-consequence" data-fate-scope="${scope}">${t("+ Consequence")}</button>
        </div>
        <div class="fateList">${consequencesHtml}</div>
      </div>
    </div>
    <div class="fateSection">
      <div class="fateSectionHead"><span class="fateSectionTitle">${t("Description")}</span></div>
      <textarea class="fateDescription" data-fate-scope="${scope}" placeholder="${t("Description")}">${escapeHtml(sheet.description)}</textarea>
    </div>
  </div>`;
}

export function bindFateSheetEvents(
  root: HTMLElement,
  mutateSheet: (scopeKey: string, apply: (sheet: FateSheet) => void) => void
): void {
  root.addEventListener("click", event => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-fate-action]");
    if (!button) return;
    const action = button.dataset.fateAction;
    const scope = button.dataset.fateScope;
    if (!action || !scope) return;

    if (action === "add-aspect") {
      mutateSheet(scope, sheet => FateSheets.addAspect(sheet));
    } else if (action === "remove-aspect") {
      mutateSheet(scope, sheet => FateSheets.removeAspect(sheet, Number(button.dataset.index)));
    } else if (action === "add-skill-tier") {
      mutateSheet(scope, sheet => {
        FateSheets.addSkillTier(sheet);
      });
    } else if (action === "remove-skill-tier") {
      mutateSheet(scope, sheet => FateSheets.removeSkillTier(sheet, Number(button.dataset.tier)));
    } else if (action === "add-skill") {
      const tier = Number(button.dataset.tier);
      const row = button.closest(".fateSkillRow");
      const input = row?.querySelector<HTMLInputElement>(".fateSkillNew");
      if (!input?.value.trim()) return;
      mutateSheet(scope, sheet => FateSheets.addSkill(sheet, tier, input.value));
    } else if (action === "remove-skill") {
      mutateSheet(scope, sheet =>
        FateSheets.removeSkill(sheet, Number(button.dataset.tier), Number(button.dataset.skill))
      );
    } else if (action === "add-feat") {
      mutateSheet(scope, sheet => {
        FateSheets.addFeat(sheet);
      });
    } else if (action === "remove-feat") {
      mutateSheet(scope, sheet => FateSheets.removeFeat(sheet, Number(button.dataset.index)));
    } else if (action === "toggle-stress") {
      mutateSheet(scope, sheet => FateSheets.toggleStressBox(sheet, Number(button.dataset.index)));
    } else if (action === "add-stress") {
      mutateSheet(scope, sheet => FateSheets.addStressBox(sheet));
    } else if (action === "remove-stress") {
      mutateSheet(scope, sheet => FateSheets.removeStressBox(sheet, Number(button.dataset.index)));
    } else if (action === "add-consequence") {
      mutateSheet(scope, sheet => FateSheets.addConsequence(sheet));
    } else if (action === "remove-consequence") {
      mutateSheet(scope, sheet => FateSheets.removeConsequence(sheet, Number(button.dataset.index)));
    }
  });

  root.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    const target = event.target as HTMLElement;
    if (!target.classList.contains("fateSkillNew")) return;
    const input = target as HTMLInputElement;
    const scope = input.dataset.fateScope;
    const value = input.value.trim();
    if (!scope || !value) return;
    event.preventDefault();
    mutateSheet(scope, sheet => FateSheets.addSkill(sheet, Number(input.dataset.tier), value));
  });

  root.addEventListener("change", event => {
    const target = event.target as HTMLElement;
    const scope = target.dataset.fateScope;
    if (!scope) return;

    if (target.classList.contains("fateAspectInput")) {
      const input = target as HTMLInputElement;
      mutateSheet(scope, sheet => FateSheets.setAspect(sheet, Number(input.dataset.index), input.value));
    } else if (target.classList.contains("fateSkillBonus")) {
      const select = target as HTMLSelectElement;
      mutateSheet(scope, sheet =>
        FateSheets.setSkillTierBonus(sheet, Number(select.dataset.tier), Number(select.value))
      );
    } else if (target.classList.contains("fateSkillNew")) {
      const input = target as HTMLInputElement;
      if (!input.value.trim()) return;
      mutateSheet(scope, sheet => FateSheets.addSkill(sheet, Number(input.dataset.tier), input.value));
    } else if (target.classList.contains("fateFeatName")) {
      const input = target as HTMLInputElement;
      mutateSheet(scope, sheet => FateSheets.updateFeat(sheet, Number(input.dataset.index), { name: input.value }));
    } else if (target.classList.contains("fateFeatType")) {
      const select = target as HTMLSelectElement;
      mutateSheet(scope, sheet =>
        FateSheets.updateFeat(sheet, Number(select.dataset.index), { type: select.value as FateFeatType })
      );
    } else if (target.classList.contains("fateFeatText")) {
      const input = target as HTMLInputElement;
      mutateSheet(scope, sheet => FateSheets.updateFeat(sheet, Number(input.dataset.index), { text: input.value }));
    } else if (target.classList.contains("fateStressVal")) {
      const input = target as HTMLInputElement;
      mutateSheet(scope, sheet =>
        FateSheets.setStressBoxValue(sheet, Number(input.dataset.index), input.valueAsNumber)
      );
    } else if (target.classList.contains("fateConsequenceInput")) {
      const input = target as HTMLInputElement;
      mutateSheet(scope, sheet => FateSheets.setConsequence(sheet, Number(input.dataset.index), input.value));
    } else if (target.classList.contains("fateDescription")) {
      const textarea = target as HTMLTextAreaElement;
      mutateSheet(scope, sheet => FateSheets.setDescription(sheet, textarea.value));
    }
  });
}
