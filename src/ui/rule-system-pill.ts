// Colored rule-system pill (Pathfinder / Astral / FATE) shared by Kingdoms, Burg Orgs, and Hero sheets.

import { FateSheets } from "@/model/political/fate-sheets";
import type { RuleSystem } from "@/types/fate";
import { t } from "@/utils/i18n";

export interface RuleSystemPillOptions {
  primaryLabel?: string;
  primaryVariant?: "pathfinder" | "astral";
}

export function ruleSystemPillStyle(scopeSelector: string): string {
  return /* css */ `
    ${scopeSelector} .ruleSystemPicker {
      position: relative;
      display: inline-flex;
      align-items: center;
      font-family: var(--ac-font, Inter, system-ui, -apple-system, "Segoe UI", sans-serif);
    }
    ${scopeSelector} .ruleSystemPill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border-radius: var(--ac-radius-full, 999px);
      padding: 2px 10px;
      font-family: inherit;
      font-size: var(--ac-text-xs, 11px);
      font-weight: 700;
      letter-spacing: 0.03em;
      cursor: pointer;
      line-height: 1.5;
      white-space: nowrap;
      transition: filter 0.15s, border-color 0.15s, background-color 0.15s;
    }
    ${scopeSelector} .ruleSystemPill:hover { filter: brightness(1.08); }
    ${scopeSelector} .ruleSystemPill:focus-visible { outline: 2px solid var(--ac-accent, #0284c7); outline-offset: 2px; }
    ${scopeSelector} .ruleSystem--pathfinder {
      background: var(--ac-danger-bg, #fee2e2);
      border: 1px solid var(--ac-danger-border, #fca5a5);
      color: var(--ac-danger-text, #991b1b);
    }
    ${scopeSelector} .ruleSystem--astral {
      background: var(--ac-accent-tint, #e0f2fe);
      border: 1px solid rgba(var(--ac-accent-rgb, 2, 132, 199), 0.48);
      color: var(--ac-accent, #0369a1);
    }
    ${scopeSelector} .ruleSystem--fate {
      background: rgba(129, 140, 248, 0.18);
      border: 1px solid rgba(129, 140, 248, 0.5);
      color: var(--ac-accent-2, #4338ca);
    }
    ${scopeSelector} .ruleSystemMenu {
      position: absolute;
      right: 0;
      top: calc(100% + 4px);
      z-index: 30;
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 9.5em;
      background: var(--ac-bg-solid, #ffffff);
      border: 1px solid var(--ac-border, #cbd5e1);
      border-radius: var(--ac-radius-md, 8px);
      box-shadow: var(--ac-shadow, 0 8px 24px rgba(15, 23, 42, 0.18));
      padding: 4px;
    }
    ${scopeSelector} .ruleSystemMenu[hidden] { display: none; }
    ${scopeSelector} .ruleSystemOption {
      border: 0;
      background: transparent;
      color: var(--ac-text, #1e293b);
      font-family: inherit;
      text-align: left;
      padding: 5px 8px;
      cursor: pointer;
      border-radius: var(--ac-radius-sm, 6px);
      font-size: var(--ac-text-sm, 12px);
      font-weight: 500;
      white-space: nowrap;
    }
    ${scopeSelector} .ruleSystemOption:hover {
      background: var(--ac-accent-tint, #e0f2fe);
      color: var(--ac-text-bright, #0f172a);
    }
    ${scopeSelector} .ruleSystemOption.active {
      font-weight: 700;
      color: var(--ac-accent, #0284c7);
    }
  `;
}

export function renderRuleSystemPill(
  system: RuleSystem = FateSheets.getRuleSystem(),
  options?: RuleSystemPillOptions
): string {
  const primaryLabel = options?.primaryLabel ?? "Pathfinder";
  const primaryVariant = options?.primaryVariant ?? "pathfinder";
  const labels: Record<RuleSystem, string> = {
    pathfinder: primaryLabel,
    fate: "FATE"
  };

  const menuOptions = (["pathfinder", "fate"] as const)
    .map(key => {
      const active = key === system;
      const prefix = active ? "✓ " : "";
      return `<button type="button" class="ruleSystemOption ${active ? "active" : ""}" data-rule-system="${key}">${prefix}${t(labels[key])}</button>`;
    })
    .join("");

  const variantClass =
    system === "pathfinder" && primaryVariant === "astral"
      ? "ruleSystem--pathfinder ruleSystem--astral"
      : `ruleSystem--${system}`;

  return `<div class="ruleSystemPicker">
    <button
      type="button"
      class="ruleSystemPill ${variantClass}"
      data-action="toggle-rule-menu"
      data-tip="${t("Click to switch rule system")}"
      aria-haspopup="menu"
    >${t(labels[system])} ▾</button>
    <div class="ruleSystemMenu" role="menu" hidden>${menuOptions}</div>
  </div>`;
}

export function bindRuleSystemPill(root: HTMLElement, onSwitch: (next: RuleSystem) => void): () => void {
  const closeMenus = () => {
    root.querySelectorAll<HTMLElement>(".ruleSystemMenu").forEach(menu => {
      menu.hidden = true;
    });
  };

  const onRootClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    const toggle = target.closest<HTMLElement>('[data-action="toggle-rule-menu"]');
    if (toggle) {
      const menu = toggle.parentElement?.querySelector<HTMLElement>(".ruleSystemMenu");
      if (!menu) return;
      const opening = menu.hidden;
      closeMenus();
      menu.hidden = !opening;
      return;
    }

    const option = target.closest<HTMLElement>("[data-rule-system]");
    if (!option?.dataset.ruleSystem) return;
    const next = option.dataset.ruleSystem as RuleSystem;
    closeMenus();
    FateSheets.setRuleSystem(next);
    onSwitch(next);
  };

  const onDocumentClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    if (!target?.closest(".ruleSystemPicker")) closeMenus();
  };

  const onDocumentKeydown = (event: KeyboardEvent) => {
    if (event.key === "Escape") closeMenus();
  };

  root.addEventListener("click", onRootClick);
  document.addEventListener("click", onDocumentClick);
  document.addEventListener("keydown", onDocumentKeydown);

  return () => {
    root.removeEventListener("click", onRootClick);
    document.removeEventListener("click", onDocumentClick);
    document.removeEventListener("keydown", onDocumentKeydown);
  };
}
