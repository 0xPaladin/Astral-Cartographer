// The villain scheme sheet opened from the Characters editor. See docs/plans/villain-schemes.md.
import { Controllers } from "@/controllers";
import { Living } from "@/model/physical/living-generator";
import { Schemes } from "@/model/story/schemes-generator";
import type { Scheme } from "@/types/schemes";
import { Dialog } from "@/ui/dialog/dialog";
import { renderSchemeCard, schemeCardStyle } from "@/ui/schemes-card";
import { findEl } from "@/utils";
import { t } from "@/utils/i18n";

const DIALOG_ID = "schemeOverview";

let current: { schemeId?: number; villainFigure?: number } = {};

const STYLE = /* html */ `<style>
  #${DIALOG_ID} {
    font-family: var(--ac-font, Inter, system-ui, -apple-system, "Segoe UI", sans-serif);
    color: var(--ac-text, #1e293b);
  }
  #${DIALOG_ID} .schemeOverview__empty {
    color: var(--ac-muted, #64748b);
    font-size: 12px;
    font-style: italic;
    padding: 8px 0;
  }
  ${schemeCardStyle(`#${DIALOG_ID}`)}
</style>`;

function matchingSchemes(): Scheme[] {
  return Schemes.ensureSchemes().filter(scheme =>
    current.schemeId !== undefined
      ? scheme.i === current.schemeId
      : current.villainFigure !== undefined
        ? scheme.villainFigure === current.villainFigure
        : false
  );
}

function content(): string {
  const schemes = matchingSchemes();
  return `${STYLE}<div class="schemeList">${
    schemes.length
      ? schemes.map(scheme => renderSchemeCard(scheme)).join("")
      : `<div class="schemeOverview__empty">${t("No scheme found for this character.")}</div>`
  }</div>`;
}

function open(options: { schemeId?: number; villainFigure?: number } = {}): void {
  current = options;
  Dialog.destroy(DIALOG_ID);
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div id="${DIALOG_ID}" class="dialog stable" style="width: 38em; max-height: 75vh; overflow-y: auto;">${content()}</div>`
  );
  bind();
  Dialog.open(DIALOG_ID, {
    title: t("Villain Scheme"),
    width: "38em",
    onClose: () => Dialog.destroy(DIALOG_ID)
  });
}

function bind(): void {
  const dialog = findEl(DIALOG_ID);
  if (!dialog) return;

  for (const button of dialog.querySelectorAll<HTMLElement>("[data-god]")) {
    button.addEventListener("click", () => runAction(button));
  }
  for (const button of dialog.querySelectorAll<HTMLElement>("[data-open='figure']")) {
    button.addEventListener("click", () => {
      const figureId = Number(button.dataset.id ?? Number.NaN);
      if (Number.isFinite(figureId)) void Controllers.CharactersEditor.openDetails(figureId);
    });
  }
}

function runAction(button: HTMLElement): void {
  const schemeId = Number(button.dataset.scheme ?? 0);
  if (!schemeId) return;

  switch (button.dataset.god) {
    case "scheme-force":
      Living.forceSchemeStep(schemeId);
      break;
    case "scheme-expose":
      Living.exposeScheme(schemeId);
      break;
    case "scheme-abort":
      Living.abortScheme(schemeId);
      break;
    case "scheme-reroll":
      Living.rerollScheme(schemeId);
      break;
    default:
      return;
  }

  const dialog = findEl(DIALOG_ID);
  if (!dialog) return;
  dialog.innerHTML = content();
  bind();
}

export const SchemesOverview = { open };
