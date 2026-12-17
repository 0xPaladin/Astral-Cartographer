import { Controllers } from "@/controllers";
import { getSettingDevelopment, getSettingEras } from "@/data/settings";
import { Options } from "@/model/options/options-model";
import { Development } from "@/model/society/development-generator";
import { getEraColor } from "@/renderers/overlays/development-overlay";
import { isAstralView } from "@/renderers/view-mode";
import { Csv } from "@/services/io/csv";
import { eraName } from "@/ui/development-view";
import { Dialog } from "@/ui/dialog/dialog";
import { bindColumnSorting, sortDataByColumns } from "@/ui/dialog/sorting";
import {
  type EditorColumn,
  getRowId,
  initColumnVisibility,
  renderEditorHeader,
  syncTableEditorColumns
} from "@/ui/dialog/table";
import { tip } from "@/ui/tooltips";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { escapeHtml } from "@/utils/string-utils";

const dialogId = "erasEditor" as const;
const position = { my: "center", at: "center", of: "svg" };

type EraRow = { i: number; level: number; to: number; name: string };

const columns: EditorColumn<EraRow>[] = [
  { key: "name", label: t("Era"), width: "14em", permanent: true, sortBy: r => eraName(r.name), sortType: "alpha" },
  { key: "levels", label: t("Levels"), width: "5em", sortBy: r => r.level, sortType: "number", defaultSort: "asc" }
];

function open(): void {
  if (options.app.mode) return;
  Dialog.closeAll(`#${dialogId}, .stable`);

  renderDialog();
  renderEras();

  Dialog.open(dialogId, {
    title: t("Eras"),
    width: 1000,
    resizable: false,
    position,
    onClose: () => Dialog.destroy(dialogId)
  });
}

function renderDialog(): void {
  Dialog.destroy(dialogId);

  const html = /* html */ `<div id="${dialogId}" class="dialog stable editorDialog tableEditorDialog">
    <div id="erasBody" class="table">${renderEditorHeader({ dialogId, columns })}</div>
    <div id="erasFooter" class="totalLine"><div>${t("Eras")}: <span id="erasCount">0</span></div></div>
    <div id="erasBottom" class="editorToolbar">
      <button id="erasRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="erasRestore" data-tip="${t("Restore default era names")}" class="icon-ccw"></button>
      <button id="erasExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
    </div>
  </div>`;
  ensureEl("dialogs").insertAdjacentHTML("beforeend", html);

  bindColumnSorting(dialogId, renderEras);
  initColumnVisibility({
    dialogId,
    columns,
    onUpdate: () => Dialog.update(dialogId, { position })
  });
  ensureEl("erasRefresh").addEventListener("click", renderEras);
  ensureEl("erasRestore").addEventListener("click", confirmRestore);
  ensureEl("erasExport").addEventListener("click", () => {
    const { eras } = Development;
    Csv.download(
      "Eras",
      ["Id", "Era", "From", "To"],
      eras.map((era, i) => [i, eraName(era.name), era.level, (eras[i + 1]?.level ?? 101) - 1])
    );
  });
}

function renderEras(): void {
  const { eras } = Development;
  const rows: EraRow[] = eras.map(({ level, name }, i) => ({
    i,
    level,
    name,
    to: (eras[i + 1]?.level ?? 101) - 1
  }));
  const sorted = sortDataByColumns(dialogId, rows, columns);
  const body = ensureEl("erasBody");
  body.querySelectorAll(":scope > .states").forEach(row => {
    row.remove();
  });

  const lines = sorted.map(({ i, level, to, name }) => {
    return /* html */ `<div class="states" data-id="${i}">
      <div data-col="name">
        <fill-box fill="${getEraColor(i)}" disabled></fill-box>
        <input class="eraName" value="${escapeHtml(eraName(name))}" data-tip="${t("Name")}" />
      </div>
      <div data-col="levels" data-tip="${t("Development levels of the era")}">${level === to ? level : `${level}-${to}`}</div>
    </div>`;
  });
  body.insertAdjacentHTML("beforeend", lines.join(""));
  ensureEl("erasCount").textContent = String(sorted.length);

  body.querySelectorAll<HTMLInputElement>(".eraName").forEach(input => {
    input.addEventListener("change", onNameChange);
  });
  syncTableEditorColumns(dialogId);
}

function onNameChange(this: HTMLInputElement): void {
  const era = Development.eras[getRowId(this)];
  const name = this.value.trim();
  if (!name) {
    this.value = eraName(era.name);
    tip(t("Name cannot be empty"), true, "error", 8000);
    return;
  }

  era.name = name;
  saved();
}

function confirmRestore(): void {
  Dialog.confirm({
    title: t("Restore default era names"),
    message: t("Restore the default era names? Your names will be lost"),
    confirm: t("Restore"),
    onConfirm: () => {
      const settingId = options.generation?.setting;
      options.map.eras =
        isAstralView() && !getSettingDevelopment(settingId) ? Development.getAstralEras() : getSettingEras(settingId);
      saved();
      renderEras();
    }
  });
}

function saved(): void {
  Options.save();
  if (findEl("developmentEditor")) void Controllers.DevelopmentEditor.refreshNames();
}

export const ErasEditor = { open };
