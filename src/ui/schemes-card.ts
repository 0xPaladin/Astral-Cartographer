// Scheme card markup and Astral/classic styling shared by SchemesOverview and the Character Sheet Villain tab.
import { powerTierLabel } from "@/data/character-powers";
import { SCHEME_GOAL_BY_ID, SCHEME_VERB_LABELS } from "@/data/scheme-goals";
import type { HistRef } from "@/types/history";
import type { Scheme, SchemeStepStatus } from "@/types/schemes";
import { escapeHtml } from "@/utils";
import { t } from "@/utils/i18n";

const STATUS_ICONS: Record<SchemeStepStatus, string> = {
  done: "✓",
  active: "▶",
  pending: "·",
  failed: "✗"
};

export function schemeTargetLabel(ref: HistRef): string {
  switch (ref.kind) {
    case "figure":
      return pack.history?.figures?.find(figure => figure.i === ref.id)?.name ?? `Figure ${ref.id}`;
    case "state":
      return pack.states?.[ref.id]?.name ?? `State ${ref.id}`;
    case "religion":
      return pack.religions?.[ref.id]?.name ?? `Religion ${ref.id}`;
    case "faction":
      return pack.factions?.find(faction => faction.i === ref.id)?.name ?? `Faction ${ref.id}`;
    case "burg":
      return pack.burgs?.[ref.id]?.name ?? `Burg ${ref.id}`;
    case "realm":
      return pack.history?.realms?.find(realm => realm.i === ref.id)?.name ?? `Realm ${ref.id}`;
    case "culture":
      return pack.cultures?.[ref.id]?.name ?? `Culture ${ref.id}`;
    case "polity":
      return pack.history?.polities?.find(polity => polity.id === ref.id)?.name ?? `Polity ${ref.id}`;
    default:
      return `${ref.kind} ${ref.id}`;
  }
}

export function schemeMastermindLabel(ref: HistRef): string {
  const prefix =
    ref.kind === "state" ? "State" : ref.kind === "religion" ? "Faith" : ref.kind === "faction" ? "Faction" : ref.kind;
  return `${prefix}: ${schemeTargetLabel(ref)}`;
}

export function schemeCardStyle(scopeSelector: string): string {
  return /* css */ `
    ${scopeSelector} .schemeList {
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }

    ${scopeSelector} .schemeCard {
      --sc-surface: var(--ac-well-soft, #f8fafc);
      --sc-well: var(--ac-well, #ffffff);
      --sc-raised: var(--ac-raised, #f1f5f9);
      --sc-border: var(--ac-border, #cbd5e1);
      --sc-border-soft: var(--ac-border-soft, #e2e8f0);
      --sc-text: var(--ac-text, #1e293b);
      --sc-bright: var(--ac-text-bright, #0f172a);
      --sc-muted: var(--ac-muted, #64748b);
      --sc-accent: var(--ac-accent, #0284c7);
      --sc-accent-2: var(--ac-accent-2, #4f46e5);
      --sc-accent-tint: var(--ac-accent-tint, rgba(2, 132, 199, 0.1));
      --sc-ok: var(--ac-ok-text, #059669);
      --sc-ok-bg: var(--ac-ok-bg, rgba(5, 150, 105, 0.12));
      --sc-ok-border: var(--ac-ok-border, rgba(5, 150, 105, 0.35));
      --sc-warn: var(--ac-warn-text, #d97706);
      --sc-warn-bg: var(--ac-warn-bg, rgba(217, 119, 6, 0.12));
      --sc-danger: var(--ac-danger-text, #dc2626);
      --sc-danger-bg: var(--ac-danger-bg, rgba(220, 38, 38, 0.14));
      --sc-danger-border: var(--ac-danger-border, rgba(220, 38, 38, 0.4));
      --sc-radius-sm: var(--ac-radius-sm, 6px);
      --sc-radius-md: var(--ac-radius-md, 8px);
      --sc-font: var(--ac-font, Inter, system-ui, -apple-system, "Segoe UI", sans-serif);

      display: flex;
      flex-direction: column;
      gap: 8px;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      border: 1px solid var(--sc-border-soft);
      border-radius: var(--sc-radius-md);
      background: var(--sc-surface);
      color: var(--sc-text);
      font-family: var(--sc-font);
      font-size: var(--ac-text-sm, 12px);
    }

    ${scopeSelector} .schemeCard__head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }

    ${scopeSelector} .schemeCard__titles {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    ${scopeSelector} .schemeCard__goal {
      color: var(--sc-bright);
      font-size: var(--ac-text-md, 13px);
      font-weight: 700;
      line-height: 1.3;
    }

    ${scopeSelector} .schemeCard__template {
      color: var(--sc-muted);
      font-weight: 500;
    }

    ${scopeSelector} .schemeCard__meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      color: var(--sc-muted);
      font-size: 11px;
    }

    ${scopeSelector} .schemeCard__badges {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
      flex: none;
    }

    ${scopeSelector} .schemeCard__pill {
      display: inline-flex;
      align-items: center;
      padding: 1px 8px;
      border: 1px solid var(--sc-border);
      border-radius: 999px;
      background: var(--sc-well);
      color: var(--sc-muted);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      white-space: nowrap;
    }

    ${scopeSelector} .schemeCard__pill--active {
      border-color: rgba(129, 140, 248, 0.45);
      background: rgba(129, 140, 248, 0.16);
      color: var(--sc-accent-2);
    }

    ${scopeSelector} .schemeCard__pill--complete {
      border-color: var(--sc-ok-border);
      background: var(--sc-ok-bg);
      color: var(--sc-ok);
    }

    ${scopeSelector} .schemeCard__pill--exposed {
      border-color: var(--sc-danger-border);
      background: var(--sc-danger-bg);
      color: var(--sc-danger);
    }

    ${scopeSelector} .schemeCard__link {
      border: 0;
      background: none;
      padding: 0;
      color: var(--sc-accent);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      text-decoration: underline;
    }

    ${scopeSelector} .schemeCard__link:hover {
      color: var(--sc-bright);
    }

    ${scopeSelector} .schemeCard__meter {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: 8px;
      padding: 6px 8px;
      border: 1px solid var(--sc-border-soft);
      border-radius: var(--sc-radius-sm);
      background: var(--sc-well);
      font-size: 11px;
    }

    ${scopeSelector} .schemeCard__meter-label {
      color: var(--sc-muted);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    ${scopeSelector} .schemeCard__meter-val {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--sc-text);
    }

    ${scopeSelector} .schemeCard__meter-val--exposed {
      color: var(--sc-danger);
    }

    ${scopeSelector} .schemeCard__bar {
      height: 5px;
      border-radius: 999px;
      background: var(--sc-border-soft);
      overflow: hidden;
    }

    ${scopeSelector} .schemeCard__bar > i {
      display: block;
      height: 100%;
      border-radius: 999px;
      background: var(--sc-accent-2);
      transition: width 0.15s;
    }

    ${scopeSelector} .schemeCard__bar--exposed > i {
      background: var(--sc-danger);
    }

    ${scopeSelector} .schemeCard__steps {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    ${scopeSelector} .schemeCard__step {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 8px;
      border: 1px solid var(--sc-border-soft);
      border-radius: var(--sc-radius-sm);
      background: var(--sc-well);
      font-size: 11px;
    }

    ${scopeSelector} .schemeCard__step--active {
      border-color: rgba(var(--ac-accent-rgb, 2, 132, 199), 0.45);
      background: var(--sc-accent-tint);
    }

    ${scopeSelector} .schemeCard__step--done {
      opacity: 0.68;
    }

    ${scopeSelector} .schemeCard__step--failed {
      border-color: var(--sc-danger-border);
      background: var(--sc-danger-bg);
    }

    ${scopeSelector} .schemeCard__step-main {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    ${scopeSelector} .schemeCard__step-icon {
      flex: none;
      width: 1.3em;
      text-align: center;
      font-weight: 700;
      color: var(--sc-muted);
    }

    ${scopeSelector} .schemeCard__step--active .schemeCard__step-icon {
      color: var(--sc-accent);
    }

    ${scopeSelector} .schemeCard__step--done .schemeCard__step-icon {
      color: var(--sc-ok);
    }

    ${scopeSelector} .schemeCard__step--failed .schemeCard__step-icon {
      color: var(--sc-danger);
    }

    ${scopeSelector} .schemeCard__step-text {
      color: var(--sc-text);
      overflow: hidden;
      text-overflow: ellipsis;
    }

    ${scopeSelector} .schemeCard__step--active .schemeCard__step-text {
      color: var(--sc-bright);
      font-weight: 600;
    }

    ${scopeSelector} .schemeCard__step-meta {
      flex: none;
      color: var(--sc-muted);
      font-size: 10px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    ${scopeSelector} .schemeCard__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding-top: 2px;
    }

    ${scopeSelector} .schemeCard__btn {
      padding: 3px 9px;
      border: 1px solid var(--sc-border);
      border-radius: var(--sc-radius-sm);
      background: var(--sc-well);
      color: var(--sc-text);
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.35;
      cursor: pointer;
      transition: border-color 0.15s, background-color 0.15s, color 0.15s;
    }

    ${scopeSelector} .schemeCard__btn:hover:not(:disabled) {
      border-color: var(--sc-accent);
      background: var(--sc-accent-tint);
      color: var(--sc-bright);
    }

    ${scopeSelector} .schemeCard__btn--danger:hover:not(:disabled) {
      border-color: var(--sc-danger-border);
      background: var(--sc-danger-bg);
      color: var(--sc-danger);
    }

    ${scopeSelector} .schemeCard__btn:disabled {
      opacity: 0.42;
      cursor: not-allowed;
    }
  `;
}

export function renderSchemeCard(scheme: Scheme, options: { showVillainLink?: boolean } = {}): string {
  const showVillainLink = options.showVillainLink ?? true;
  const villain = pack.history?.figures?.find(figure => figure.i === scheme.villainFigure);
  const goal = SCHEME_GOAL_BY_ID[scheme.goal];
  const template = goal?.templates.find(entry => entry.id === scheme.template)?.label ?? scheme.template;
  const active = scheme.steps.find(step => step.status === "active");
  const done = scheme.steps.filter(step => step.status === "done").length;
  const stepProgress = `${done}/${scheme.steps.length} ${t("steps")}`;
  const statusPillClass =
    scheme.status === "active"
      ? " schemeCard__pill--active"
      : scheme.status === "complete"
        ? " schemeCard__pill--complete"
        : "";
  const exposedBadge = scheme.exposed
    ? `<span class="schemeCard__pill schemeCard__pill--exposed">${t("Exposed")}</span>`
    : "";
  const villainHtml = showVillainLink
    ? `<button type="button" class="schemeCard__link" data-open="figure" data-id="${scheme.villainFigure}" data-tip="${t("Open the villain's character sheet")}">${escapeHtml(villain?.name ?? t("Unknown hand"))}</button> · `
    : "";

  const steps = scheme.steps
    .map((step, index) => {
      const label = SCHEME_VERB_LABELS[step.verb] ?? step.verb;
      const relic =
        step.relicId !== undefined ? pack.history?.relics?.find(entry => entry.i === step.relicId) : undefined;
      const relicText = relic
        ? `${relic.name}${relic.grantsTier ? ` (${powerTierLabel(relic.grantsTier)} relic)` : ""}${relic.holder?.kind === "figure" ? " — seized" : ""}`
        : "";
      const targets = step.targets.map(schemeTargetLabel).filter(Boolean).join(", ");
      const targetText = [targets, relicText].filter(Boolean).join(" · ");
      const metaParts: string[] = [];
      if (step.progress !== undefined) {
        metaParts.push(`${step.progress} ${step.progress === 1 ? t("season left") : t("seasons left")}`);
      }
      if (step.attempts) {
        metaParts.push(`${step.attempts} ${step.attempts === 1 ? t("push") : t("pushes")}`);
      }
      return /* html */ `
        <li class="schemeCard__step schemeCard__step--${step.status}">
          <span class="schemeCard__step-main">
            <span class="schemeCard__step-icon">${STATUS_ICONS[step.status]}</span>
            <span class="schemeCard__step-text">${index + 1}. ${escapeHtml(label)}${targetText ? ` — ${escapeHtml(targetText)}` : ""}</span>
          </span>
          ${metaParts.length ? `<span class="schemeCard__step-meta">${escapeHtml(metaParts.join(" · "))}</span>` : ""}
        </li>`;
    })
    .join("");

  const disabled = scheme.status === "active" ? "" : " disabled";
  const exposeDisabled = scheme.status === "active" && !scheme.exposed ? "" : " disabled";
  const secrecy = Math.max(0, Math.min(100, Math.round(scheme.secrecy)));

  return /* html */ `
    <div class="schemeCard">
      <div class="schemeCard__head">
        <div class="schemeCard__titles">
          <div class="schemeCard__goal">${escapeHtml(goal?.label ?? scheme.goal)} <span class="schemeCard__template">· ${escapeHtml(template)}</span></div>
          <div class="schemeCard__meta">
            <span>${villainHtml}${escapeHtml(schemeMastermindLabel(scheme.mastermind))}</span>
            <span>· ${stepProgress}</span>
            <span>· ${t("Since")} ${scheme.startedYear}</span>
            ${active ? `<span>· ${t("Now")}: ${escapeHtml(SCHEME_VERB_LABELS[active.verb] ?? active.verb)}</span>` : ""}
          </div>
        </div>
        <div class="schemeCard__badges">
          <span class="schemeCard__pill${statusPillClass}">${escapeHtml(scheme.status)}</span>
          ${exposedBadge}
        </div>
      </div>

      <div class="schemeCard__meter" data-tip="${t("Secrecy")} ${secrecy}%${scheme.exposed ? ` (${t("exposed")})` : ""}">
        <span class="schemeCard__meter-label">${t("Secrecy")}</span>
        <div class="schemeCard__bar${scheme.exposed ? " schemeCard__bar--exposed" : ""}"><i style="width:${secrecy}%"></i></div>
        <span class="schemeCard__meter-val${scheme.exposed ? " schemeCard__meter-val--exposed" : ""}">${scheme.exposed ? t("Exposed") : `${secrecy}%`}</span>
      </div>

      <ul class="schemeCard__steps">${steps}</ul>

      <div class="schemeCard__actions">
        <button type="button" class="schemeCard__btn" data-god="scheme-force" data-scheme="${scheme.i}"${disabled}>${t("Force step")}</button>
        <button type="button" class="schemeCard__btn" data-god="scheme-expose" data-scheme="${scheme.i}"${exposeDisabled}>${t("Expose")}</button>
        <button type="button" class="schemeCard__btn schemeCard__btn--danger" data-god="scheme-abort" data-scheme="${scheme.i}"${disabled}>${t("Abort")}</button>
        <button type="button" class="schemeCard__btn" data-god="scheme-reroll" data-scheme="${scheme.i}"${disabled}>${t("Re-roll")}</button>
      </div>
    </div>`;
}
