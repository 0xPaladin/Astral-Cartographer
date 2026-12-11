import "@/ui/elements/fill-box";
import { listSystemNodes } from "@/bridge/system/system-nodes";
import { Controllers } from "@/controllers";
import { formatAssetBenefits } from "@/controllers/political/factions-editor";
import { ALIGNMENTS, type Alignment } from "@/data/culture-traits";
import { FACTION_ASSETS_CATALOG, getFactionAsset } from "@/data/faction-assets";
import { factionAssetLabel, factionCategoryLabel } from "@/data/settings/terms";
import { type SystemFactionRecord, systemFactionMetrics } from "@/model/system/system-factions";
import { Csv } from "@/services/io/csv";
import type { AstralShellController } from "@/shell/shell-state";
import type { FactionAllegiance, FactionCategory } from "@/types/factions";
import { Dialog } from "@/ui/dialog/dialog";
import { bindColumnSorting, sortDataByColumns } from "@/ui/dialog/sorting";
import { dialogState } from "@/ui/dialog/state";
import {
  type EditorColumn,
  initColumnVisibility,
  initEditorTable,
  renderEditorHeader,
  renderEditorPagination,
  type TableView
} from "@/ui/dialog/table";
import { renderProsperityPercent } from "@/ui/economy-view";
import type { FillBoxElement } from "@/ui/elements/fill-box";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { minmax, rn } from "@/utils/number-utils";
import { capitalize, escapeHtml } from "@/utils/string-utils";

const dialogId = "systemFactionsEditor" as const;
const detailsId = "systemFactionDetailsDialog" as const;
const DIALOG_POSITION = { my: "right top", at: "right-10 top+10", of: window } as const;

const CATEGORIES: readonly FactionCategory[] = [
  "commercial",
  "adventuring",
  "underworld",
  "religious",
  "political",
  "martial"
];
const ALLEGIANCES: readonly FactionAllegiance[] = ["state_arm", "chartered", "autonomous", "clandestine", "hostile"];
const CSV_COLUMNS = [
  "Id",
  "Name",
  "Category",
  "Allegiance",
  "Alignment",
  "HQ Node",
  "Outposts",
  "Income",
  "Prosperity (%)",
  "Stability (%)",
  "Forces",
  "Color"
];

export interface EditorPanelMount {
  refresh(): void;
  destroy(): void;
}

function ensureDialogsHost(): HTMLElement {
  let host = document.getElementById("dialogs");
  if (!host) {
    host = document.createElement("div");
    host.id = "dialogs";
    document.body.append(host);
  }
  return host;
}

function nodeNameMap(controller: AstralShellController): Map<string, string> {
  const model = controller.getState().system;
  return new Map(model ? listSystemNodes(model).map(node => [node.id, node.name]) : []);
}

function settingOf(controller: AstralShellController): string | undefined {
  return controller.getState().system?.society?.settingId;
}

const columns: EditorColumn<SystemFactionRecord>[] = [
  { key: "locate", width: "1.2em", permanent: true },
  { key: "color", width: "1.2em", permanent: true },
  { key: "name", label: t("Faction"), width: "10em", permanent: true, sortBy: f => f.name, sortType: "alpha" },
  { key: "icon", width: "1.6em" },
  { key: "category", label: t("Category"), width: "7.5em", sortBy: f => f.category, sortType: "alpha" },
  { key: "allegiance", label: t("Allegiance"), width: "7em", sortBy: f => f.allegiance, sortType: "alpha" },
  { key: "alignment", label: t("Alignment"), width: "6.5em", sortBy: f => f.alignment, sortType: "alpha" },
  { key: "hq", label: t("HQ"), width: "8em", sortBy: f => f.hqNodeId, sortType: "alpha" },
  { key: "outposts", label: t("Outposts"), width: "4.5em", sortBy: f => f.outposts.length, sortType: "number" },
  {
    key: "income",
    label: t("Income"),
    width: "5em",
    sortBy: f => systemFactionMetrics(f).dailyIncome,
    sortType: "number"
  },
  {
    key: "prosperity",
    label: t("Prosperity"),
    width: "5em",
    sortBy: f => systemFactionMetrics(f).prosperity,
    sortType: "number"
  },
  {
    key: "stability",
    label: t("Stability"),
    width: "5em",
    sortBy: f => systemFactionMetrics(f).stability,
    sortType: "number"
  },
  { key: "forces", label: t("Forces"), width: "4.5em", sortBy: f => f.forceStrength, sortType: "number" },
  { key: "lock", width: "1.2em" },
  { key: "details", width: "1.2em" },
  { key: "remove", width: "1.2em", permanent: true }
];

/** Open the System Factions table dialog. */
export function openSystemFactionsEditor(controller: AstralShellController, focusId?: string): void {
  if (!controller.getState().system?.society) return;
  Dialog.close(dialogId);
  Dialog.destroy(dialogId);
  const html = /* html */ `<div id="${dialogId}" class="dialog stable editorDialog" style="width: fit-content"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(dialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemFactionsEditorPanel(controller, mountEl);
  Dialog.open(dialogId, {
    title: t("System Factions"),
    width: "fit-content",
    resizable: true,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
  if (focusId) openSystemFactionDetails(controller, focusId);
}

/** Embed the System Factions editor table in `container`. */
export function mountSystemFactionsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system?.society) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(dialogId, "filters", () => ({
    search: "",
    category: "all",
    allegiance: "all",
    alignment: "all"
  }));
  const suppressRef = { active: false };

  const getRows = (): SystemFactionRecord[] => {
    const model = controller.getState().system;
    if (!model?.factions) return [];
    const names = nodeNameMap(controller);
    const search = filterState.search.trim().toLowerCase();
    return model.factions.filter(f => {
      if (f.removed) return false;
      if (filterState.category !== "all" && f.category !== filterState.category) return false;
      if (filterState.allegiance !== "all" && f.allegiance !== filterState.allegiance) return false;
      if (filterState.alignment !== "all" && f.alignment !== filterState.alignment) return false;
      if (!search) return true;
      const hqName = names.get(f.hqNodeId) ?? f.hqNodeId;
      return `${f.name} ${f.category} ${f.allegiance} ${f.alignment} ${hqName}`.toLowerCase().includes(search);
    });
  };

  const renderRows = (view: TableView<SystemFactionRecord>) => {
    const body = findEl("sysFactionsRows");
    if (!body) return;
    const model = controller.getState().system;
    const settingId = settingOf(controller);
    const nodes = model ? listSystemNodes(model) : [];
    const totalActive = (model?.factions ?? []).filter(f => !f.removed).length;
    const avgIncome = view.all.length
      ? rn(view.all.reduce((sum, f) => sum + systemFactionMetrics(f).dailyIncome, 0) / view.all.length, 1)
      : 0;
    const totalOutposts = view.all.reduce((sum, f) => sum + f.outposts.length, 0);

    ensureEl("sysFactionsCount").textContent = t("{{shown}} of {{total}}", {
      shown: view.all.length,
      total: totalActive
    });
    ensureEl("sysFactionsIncome").textContent = String(avgIncome);
    ensureEl("sysFactionsOutposts").textContent = String(totalOutposts);

    body.innerHTML = view.rows
      .map(f => {
        const metrics = systemFactionMetrics(f);
        const stabTone = metrics.stability >= 0.7 ? "positive" : metrics.stability < 0.4 ? "negative" : "";
        return /* html */ `
          <div id="sysFactionRow-${escapeHtml(f.id)}" class="states" data-id="${escapeHtml(f.id)}">
            <div data-col="locate" class="pointer icon-dot-circled" data-action="locate" data-tip="${t("Locate HQ")}"></div>
            <fill-box fill="${escapeHtml(f.color)}" data-col="color" data-action="color" data-tip="${t("Change color")}"></fill-box>
            <input class="name" value="${escapeHtml(f.name)}" data-col="name" data-action="rename" />
            <span data-col="icon" class="pointer" data-action="icon" style="text-align: center;">${f.icon || "⚔️"}</span>
            <select data-col="category" data-action="category">
              ${CATEGORIES.map(c => `<option value="${c}"${f.category === c ? " selected" : ""}>${escapeHtml(factionCategoryLabel(c, settingId))}</option>`).join("")}
            </select>
            <select data-col="allegiance" data-action="allegiance">
              ${ALLEGIANCES.map(a => `<option value="${a}"${f.allegiance === a ? " selected" : ""}>${capitalize(a)}</option>`).join("")}
            </select>
            <select data-col="alignment" data-action="alignment">
              ${ALIGNMENTS.map(a => `<option value="${a}"${f.alignment === a ? " selected" : ""}>${capitalize(a)}</option>`).join("")}
            </select>
            <select data-col="hq" data-action="hq">
              ${nodes.map(n => `<option value="${escapeHtml(n.id)}"${n.id === f.hqNodeId ? " selected" : ""}>${escapeHtml(n.name)}</option>`).join("")}
            </select>
            <span data-col="outposts" class="badge pointer" data-action="details" data-tip="${t("Manage HQ, Outposts & Assets")}">${f.outposts.length}</span>
            <span data-col="income" style="text-align: center;">${metrics.dailyIncome}</span>
            <span data-col="prosperity" style="text-align: center;">${renderProsperityPercent(metrics.prosperity)}</span>
            <span data-col="stability" class="${stabTone}" style="text-align: center;">${rn(metrics.stability * 100)}%</span>
            <input data-col="forces" data-action="forces" type="number" min="0" step="10" value="${f.forceStrength}" style="width: 4em; text-align: right;" />
            <span data-col="lock" data-action="lock" class="pointer ${f.lock ? "icon-lock" : "icon-lock-open"}" data-tip="${t("Lock across regeneration")}"></span>
            <div data-col="details" class="pointer icon-pencil" data-action="details" data-tip="${t("Open faction details")}"></div>
            <div data-col="remove" class="pointer icon-trash" data-action="remove" data-tip="${t("Remove faction")}"></div>
          </div>`;
      })
      .join("");

    renderEditorPagination(ensureEl("sysFactionsFooter"), view, page => table.goto(page));
  };

  const table = initEditorTable<SystemFactionRecord>({
    dialogId,
    getData: () => sortDataByColumns(dialogId, getRows(), columns),
    onUpdate: renderRows
  });

  const settingId = settingOf(controller);
  container.innerHTML = /* html */ `
    <div id="sysFactionsBody" class="table">
      ${renderEditorHeader({ dialogId, columns })}
      <div id="sysFactionsRows"></div>
    </div>
    <div id="sysFactionsFilters" class="editorFilters">
      <label for="sysFactionsSearch">${t("Search")}: <input id="sysFactionsSearch" type="search" autocomplete="off" /></label>
      <label for="sysFactionsCategoryFilter">${t("Category")}:
        <select id="sysFactionsCategoryFilter">
          <option value="all">${t("All")}</option>
          ${CATEGORIES.map(c => `<option value="${c}">${escapeHtml(factionCategoryLabel(c, settingId))}</option>`).join("")}
        </select>
      </label>
      <label for="sysFactionsAllegianceFilter">${t("Allegiance")}:
        <select id="sysFactionsAllegianceFilter">
          <option value="all">${t("All")}</option>
          ${ALLEGIANCES.map(a => `<option value="${a}">${capitalize(a)}</option>`).join("")}
        </select>
      </label>
      <label for="sysFactionsAlignmentFilter">${t("Alignment")}:
        <select id="sysFactionsAlignmentFilter">
          <option value="all">${t("All")}</option>
          ${ALIGNMENTS.map(a => `<option value="${a}">${capitalize(a)}</option>`).join("")}
        </select>
      </label>
    </div>
    <div id="sysFactionsFooter" class="totalLine">
      <div style="margin-left: 5px">${t("Factions")}:&nbsp;<span id="sysFactionsCount">0</span></div>
      <div style="margin-left: 12px">${t("Avg daily income")}:&nbsp;<span id="sysFactionsIncome">0</span></div>
      <div style="margin-left: 12px">${t("Outposts")}:&nbsp;<span id="sysFactionsOutposts">0</span></div>
    </div>
    <div id="sysFactionsBottom" class="editorToolbar">
      <button id="sysFactionsRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="sysFactionsAdd" data-tip="${t("Add custom faction")}" class="icon-plus"></button>
      <button id="sysFactionsReset" data-tip="${t("Regenerate unlocked factions")}" class="icon-retweet"></button>
      <button id="sysFactionsExport" data-tip="${t("Export CSV")}" class="icon-download"></button>
    </div>`;

  ensureEl<HTMLInputElement>("sysFactionsSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("sysFactionsCategoryFilter").value = filterState.category;
  ensureEl<HTMLSelectElement>("sysFactionsAllegianceFilter").value = filterState.allegiance;
  ensureEl<HTMLSelectElement>("sysFactionsAlignmentFilter").value = filterState.alignment;

  bindColumnSorting(dialogId, table.reset);
  initColumnVisibility({
    dialogId,
    columns,
    onUpdate: () => {
      if (document.getElementById(dialogId)) Dialog.update(dialogId, { position: DIALOG_POSITION });
    }
  });

  const patchFaction = (id: string, fn: (f: SystemFactionRecord) => SystemFactionRecord, keepFocus = false) => {
    const list = controller.getState().system?.factions;
    if (!list) return;
    const next = list.map(f => (f.id === id ? { ...fn(f), lock: true } : f));
    if (keepFocus) {
      suppressRef.active = true;
      try {
        controller.setSystemFactions(next);
      } finally {
        suppressRef.active = false;
      }
    } else {
      controller.setSystemFactions(next);
    }
  };

  const rowsEl = ensureEl("sysFactionsRows");
  rowsEl.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    const id = target.closest<HTMLElement>("[data-id]")?.dataset.id;
    if (!id) return;
    if (target.dataset.action === "rename") {
      const val = target.value.trim();
      if (val) patchFaction(id, f => ({ ...f, name: val }), true);
    } else if (target.dataset.action === "forces") {
      const val = Math.max(0, Math.round(target.valueAsNumber || 0));
      patchFaction(id, f => ({ ...f, forceStrength: val }), true);
    }
  });

  rowsEl.addEventListener("change", event => {
    const target = event.target as HTMLSelectElement;
    const id = target.closest<HTMLElement>("[data-id]")?.dataset.id;
    if (!id) return;
    const action = target.dataset.action;
    if (action === "category") patchFaction(id, f => ({ ...f, category: target.value as FactionCategory }));
    else if (action === "allegiance") patchFaction(id, f => ({ ...f, allegiance: target.value as FactionAllegiance }));
    else if (action === "alignment") patchFaction(id, f => ({ ...f, alignment: target.value as Alignment }));
    else if (action === "hq") patchFaction(id, f => ({ ...f, hqNodeId: target.value }));
  });

  rowsEl.addEventListener("click", event => {
    const target = (event.target as HTMLElement)?.closest<HTMLElement>("[data-action]");
    const id = target?.closest<HTMLElement>("[data-id]")?.dataset.id;
    const faction = id ? controller.getState().system?.factions?.find(f => f.id === id) : undefined;
    if (!target || !id || !faction) return;
    const action = target.dataset.action;
    if (action === "locate") {
      controller.focusNode(faction.hqNodeId);
    } else if (action === "color") {
      const current = (target as FillBoxElement).fill || faction.color;
      void Controllers.ColorPicker.open(current, newColor => {
        (target as FillBoxElement).fill = newColor;
        patchFaction(id, f => ({ ...f, color: newColor }));
      });
    } else if (action === "icon") {
      void Controllers.IconPicker.open({
        current: faction.icon || "⚔️",
        onPick: newIcon => {
          if (newIcon) patchFaction(id, f => ({ ...f, icon: newIcon }));
        }
      });
    } else if (action === "lock") {
      const next = (controller.getState().system?.factions ?? []).map(f => (f.id === id ? { ...f, lock: !f.lock } : f));
      controller.setSystemFactions(next);
    } else if (action === "details") {
      openSystemFactionDetails(controller, id);
    } else if (action === "remove") {
      Dialog.confirm({
        message: `${t("Remove")} ${escapeHtml(faction.name)}?`,
        onConfirm: () => {
          const next = (controller.getState().system?.factions ?? []).map(f =>
            f.id === id ? { ...f, removed: true, lock: true } : f
          );
          controller.setSystemFactions(next);
        }
      });
    }
  });

  ensureEl("sysFactionsSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(dialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysFactionsCategoryFilter").addEventListener("change", event => {
    filterState.category = (event.target as HTMLSelectElement).value;
    dialogState.set(dialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysFactionsAllegianceFilter").addEventListener("change", event => {
    filterState.allegiance = (event.target as HTMLSelectElement).value;
    dialogState.set(dialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysFactionsAlignmentFilter").addEventListener("change", event => {
    filterState.alignment = (event.target as HTMLSelectElement).value;
    dialogState.set(dialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysFactionsRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysFactionsAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    if (!model) return;
    const existing = model.factions ?? [];
    let index = existing.length + 1;
    while (existing.some(f => f.id === `sys-faction-${index}`)) index += 1;
    const created: SystemFactionRecord = {
      id: `sys-faction-${index}`,
      name: t("New Faction"),
      category: "commercial",
      type: "merchant_consortium",
      allegiance: "autonomous",
      alignment: "neutral",
      color: "#38bdf8",
      icon: "⚔️",
      cultureId: model.society?.cultures[0]?.id,
      hqNodeId: model.homeworldId,
      hqInfluence: 70,
      hqSecrecy: 0,
      hqAssets: ["trade_depot"],
      outposts: [],
      treasury: 150,
      influence: 35,
      forceStrength: 0,
      memberIds: [],
      relations: {},
      lock: true
    };
    controller.setSystemFactions([...existing, created]);
    openSystemFactionDetails(controller, created.id);
  });
  ensureEl("sysFactionsReset").addEventListener("click", () => {
    Dialog.confirm({
      message: t("Regenerate unlocked system factions?"),
      onConfirm: () => controller.setSystemFactions(null)
    });
  });
  ensureEl("sysFactionsExport").addEventListener("click", () => {
    const names = nodeNameMap(controller);
    const rows = getRows().map(f => {
      const m = systemFactionMetrics(f);
      return [
        f.id,
        f.name,
        f.category,
        f.allegiance,
        f.alignment,
        names.get(f.hqNodeId) ?? f.hqNodeId,
        f.outposts.length,
        m.dailyIncome,
        rn(m.prosperity * 100),
        rn(m.stability * 100),
        f.forceStrength,
        f.color
      ];
    });
    Csv.download("System-Factions", CSV_COLUMNS, rows);
  });

  table.reset();
  const unsub = controller.subscribe(state => {
    if (suppressRef.active || !state.system) return;
    table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
      Dialog.close(detailsId);
      container.innerHTML = "";
    }
  };
}

/** Open HQ, Outposts, Assets & Forces management dialog for a single system faction. */
export function openSystemFactionDetails(
  controller: AstralShellController,
  factionId: string,
  activeTab: "outposts" | "assets" | "forces" = "outposts"
): void {
  const model = controller.getState().system;
  const faction = model?.factions?.find(f => f.id === factionId);
  if (!model || !faction) return;

  Dialog.destroy(detailsId);
  const settingId = settingOf(controller);
  const nodes = listSystemNodes(model);
  const names = new Map(nodes.map(n => [n.id, n.name]));
  const metrics = systemFactionMetrics(faction);
  const hqName = names.get(faction.hqNodeId) ?? faction.hqNodeId;

  const outpostChoices = nodes.filter(
    n => n.id !== faction.hqNodeId && !faction.outposts.some(op => op.nodeId === n.id)
  );
  const assetEntries = [
    ...faction.hqAssets.map((aid, idx) => ({ node: "hq" as const, opIdx: -1, idx, aid, loc: `⭐ ${hqName}` })),
    ...faction.outposts.flatMap((op, opIdx) =>
      op.assets.map((aid, idx) => ({
        node: "outpost" as const,
        opIdx,
        idx,
        aid,
        loc: names.get(op.nodeId) ?? op.nodeId
      }))
    )
  ];
  const assetLocationOpts = [
    `<option value="hq">⭐ ${escapeHtml(hqName)} (HQ)</option>`,
    ...faction.outposts.map(
      (op, idx) => `<option value="outpost:${idx}">${escapeHtml(names.get(op.nodeId) ?? op.nodeId)}</option>`
    )
  ].join("");

  const markup = /* html */ `
    <div id="${detailsId}" class="dialog stable editorDialog" style="width: 100%; min-width: 720px; max-width: 95vw; max-height: 82vh; overflow-y: auto;">
      <div style="font-size: 1.1em; font-weight: bold; margin-bottom: 4px;">
        <span style="color: ${escapeHtml(faction.color)};">${faction.icon || "⚔️"}</span> ${escapeHtml(faction.name)}
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 10px;">
        <span class="badge">${escapeHtml(factionCategoryLabel(faction.category, settingId))}</span>
        <span class="badge">${capitalize(faction.allegiance)}</span>
        <span class="badge">${capitalize(faction.alignment)}</span>
        <span class="badge">📈 ${metrics.dailyIncome}/day</span>
        <span class="badge">🏙️ ${renderProsperityPercent(metrics.prosperity)} prosperity</span>
        <span class="badge">⚖️ ${rn(metrics.stability * 100)}% stability</span>
      </div>

      <div class="dialogTabs" style="display: flex; gap: 4px; margin-bottom: 10px;">
        <button type="button" class="tabBtn ${activeTab === "outposts" ? "active" : ""}" data-tab="outposts">🏛️ ${t("HQ & Outposts")} (${1 + faction.outposts.length})</button>
        <button type="button" class="tabBtn ${activeTab === "assets" ? "active" : ""}" data-tab="assets">🪙 ${t("Assets")} (${assetEntries.length})</button>
        <button type="button" class="tabBtn ${activeTab === "forces" ? "active" : ""}" data-tab="forces">⚔️ ${t("Forces & Notes")}</button>
      </div>

      <div class="tabPanel" data-panel="outposts" style="display: ${activeTab === "outposts" ? "block" : "none"};">
        <div id="sysOutpostsTable" class="table" style="--table-columns: minmax(10em, 1.5fr) 6em 6em 6em 2.5em;">
          <div class="header">
            <div>${t("Node")}</div>
            <div>${t("Tier")}</div>
            <div>${t("Influence")}</div>
            <div>${t("Secrecy")}</div>
            <div></div>
          </div>
          <div class="states">
            <div>⭐ <b>${escapeHtml(hqName)}</b></div>
            <div>HQ</div>
            <div><input type="number" id="sysHqInfluence" min="0" max="100" value="${faction.hqInfluence}" style="width: 4em;" />%</div>
            <div><input type="number" id="sysHqSecrecy" min="0" max="100" value="${faction.hqSecrecy}" style="width: 4em;" />%</div>
            <div></div>
          </div>
          ${faction.outposts
            .map(
              (op, idx) => /* html */ `
            <div class="states">
              <div><b>${escapeHtml(names.get(op.nodeId) ?? op.nodeId)}</b></div>
              <div>
                <select class="sysOpTier" data-index="${idx}">
                  <option value="1"${op.tier === 1 ? " selected" : ""}>T1</option>
                  <option value="2"${op.tier === 2 ? " selected" : ""}>T2</option>
                  <option value="3"${op.tier === 3 ? " selected" : ""}>T3</option>
                </select>
              </div>
              <div><input type="number" class="sysOpInfluence" data-index="${idx}" min="0" max="100" value="${op.influence}" style="width: 4em;" />%</div>
              <div><input type="number" class="sysOpSecrecy" data-index="${idx}" min="0" max="100" value="${op.secrecy}" style="width: 4em;" />%</div>
              <div><button type="button" class="btn icon-trash sysRemoveOp" data-index="${idx}" data-tip="${t("Abandon outpost")}"></button></div>
            </div>`
            )
            .join("")}
        </div>
        <div style="display: flex; gap: 4px; margin-top: 6px;">
          <select id="sysNewOutpostNode" style="flex: 1;">${outpostChoices.map(n => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.name)}</option>`).join("")}</select>
          <button type="button" id="sysAddOutpostBtn" class="btn" ${outpostChoices.length ? "" : "disabled"}>${t("+ Outpost")}</button>
        </div>
      </div>

      <div class="tabPanel" data-panel="assets" style="display: ${activeTab === "assets" ? "block" : "none"};">
        <div id="sysAssetsTable" class="table" style="--table-columns: 12em 10em minmax(18em, 2fr) 2.5em;">
          <div class="header">
            <div>${t("Asset")}</div>
            <div>${t("Location")}</div>
            <div>${t("Benefits")}</div>
            <div></div>
          </div>
          ${
            assetEntries.length
              ? assetEntries
                  .map(entry => {
                    const def = getFactionAsset(entry.aid);
                    return /* html */ `
                    <div class="states">
                      <div><b>${escapeHtml(factionAssetLabel(entry.aid, def?.name ?? entry.aid, settingId))}</b></div>
                      <div>${escapeHtml(entry.loc)}</div>
                      <div>${formatAssetBenefits(entry.aid)}</div>
                      <div><button type="button" class="btn icon-trash sysRemoveAsset" data-node="${entry.node}" data-op="${entry.opIdx}" data-index="${entry.idx}"></button></div>
                    </div>`;
                  })
                  .join("")
              : `<div class="states" style="justify-content: center; opacity: 0.7;">${t("No assets installed yet.")}</div>`
          }
        </div>
        <div style="display: flex; gap: 4px; margin-top: 6px;">
          <select id="sysNewAssetLoc" style="flex: 1;">${assetLocationOpts}</select>
          <select id="sysNewAssetId" style="flex: 1.5;">
            ${Object.values(FACTION_ASSETS_CATALOG)
              .map(a => `<option value="${a.id}">${escapeHtml(factionAssetLabel(a.id, a.name, settingId))}</option>`)
              .join("")}
          </select>
          <button type="button" id="sysAddAssetBtn" class="btn">${t("+ Asset")}</button>
        </div>
      </div>

      <div class="tabPanel" data-panel="forces" style="display: ${activeTab === "forces" ? "block" : "none"};">
        <div style="display: flex; gap: 8px; margin-bottom: 8px;">
          <label style="flex: 1; display: flex; flex-direction: column;">${t("Forces")}
            <input id="sysFactionForces" type="number" min="0" step="10" value="${faction.forceStrength}" />
          </label>
          <label style="flex: 1; display: flex; flex-direction: column;">${t("Treasury")}
            <input id="sysFactionTreasury" type="number" min="0" step="10" value="${faction.treasury}" />
          </label>
          <label style="flex: 1; display: flex; flex-direction: column;">${t("Influence")}
            <input id="sysFactionInfluence" type="number" min="0" max="100" value="${faction.influence}" />
          </label>
        </div>
      </div>

      <div style="margin-top: 8px;">
        <textarea id="sysFactionNotes" placeholder="${t("Notes about this faction")}" style="width: 100%; min-height: 3.2em; resize: vertical;">${escapeHtml(faction.note ?? "")}</textarea>
      </div>
    </div>`;

  ensureDialogsHost().insertAdjacentHTML("beforeend", markup);
  Dialog.open(detailsId, {
    title: `${t("Manage Faction")} — ${faction.name}`,
    width: "auto",
    minWidth: 720,
    maxHeight: Math.round((window.innerHeight || 800) * 0.85),
    position: { my: "center", at: "center", of: window },
    onClose: () => Dialog.destroy(detailsId)
  });

  const dlg = ensureEl(detailsId);
  let tabNow = activeTab;
  const update = (fn: (cur: SystemFactionRecord) => SystemFactionRecord, reopen = true) => {
    const list = controller.getState().system?.factions;
    if (!list) return;
    controller.setSystemFactions(list.map(f => (f.id === factionId ? { ...fn(f), lock: true } : f)));
    if (reopen) openSystemFactionDetails(controller, factionId, tabNow);
  };

  dlg.querySelectorAll<HTMLButtonElement>(".tabBtn").forEach(btn => {
    btn.addEventListener("click", () => {
      const nextTab = btn.dataset.tab as typeof tabNow;
      if (!nextTab) return;
      tabNow = nextTab;
      dlg.querySelectorAll(".tabBtn").forEach(b => {
        b.classList.toggle("active", b === btn);
      });
      dlg.querySelectorAll<HTMLElement>(".tabPanel").forEach(p => {
        p.style.display = p.dataset.panel === nextTab ? "block" : "none";
      });
    });
  });

  findEl<HTMLInputElement>("sysHqInfluence")?.addEventListener("change", e => {
    const v = minmax(Math.round(Number((e.target as HTMLInputElement).value) || 0), 0, 100);
    update(f => ({ ...f, hqInfluence: v }));
  });
  findEl<HTMLInputElement>("sysHqSecrecy")?.addEventListener("change", e => {
    const v = minmax(Math.round(Number((e.target as HTMLInputElement).value) || 0), 0, 100);
    update(f => ({ ...f, hqSecrecy: v }));
  });
  dlg.querySelectorAll<HTMLSelectElement>(".sysOpTier").forEach(sel => {
    sel.addEventListener("change", () => {
      const idx = Number(sel.dataset.index);
      const tier = Number(sel.value) as 1 | 2 | 3;
      update(f => ({ ...f, outposts: f.outposts.map((op, i) => (i === idx ? { ...op, tier } : op)) }));
    });
  });
  dlg.querySelectorAll<HTMLInputElement>(".sysOpInfluence").forEach(inp => {
    inp.addEventListener("change", () => {
      const idx = Number(inp.dataset.index);
      const v = minmax(Math.round(Number(inp.value) || 0), 0, 100);
      update(f => ({ ...f, outposts: f.outposts.map((op, i) => (i === idx ? { ...op, influence: v } : op)) }));
    });
  });
  dlg.querySelectorAll<HTMLInputElement>(".sysOpSecrecy").forEach(inp => {
    inp.addEventListener("change", () => {
      const idx = Number(inp.dataset.index);
      const v = minmax(Math.round(Number(inp.value) || 0), 0, 100);
      update(f => ({ ...f, outposts: f.outposts.map((op, i) => (i === idx ? { ...op, secrecy: v } : op)) }));
    });
  });
  dlg.querySelectorAll<HTMLElement>(".sysRemoveOp").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.index);
      update(f => ({ ...f, outposts: f.outposts.filter((_, i) => i !== idx) }));
    });
  });
  findEl("sysAddOutpostBtn")?.addEventListener("click", () => {
    const nodeId = findEl<HTMLSelectElement>("sysNewOutpostNode")?.value;
    if (!nodeId) return;
    update(f => ({
      ...f,
      outposts: [
        ...f.outposts,
        { nodeId, tier: 1, influence: 35, secrecy: f.allegiance === "clandestine" ? 45 : 0, assets: [] }
      ]
    }));
  });
  findEl("sysAddAssetBtn")?.addEventListener("click", () => {
    const loc = findEl<HTMLSelectElement>("sysNewAssetLoc")?.value ?? "hq";
    const assetId = findEl<HTMLSelectElement>("sysNewAssetId")?.value;
    if (!assetId) return;
    if (loc === "hq") {
      update(f => ({ ...f, hqAssets: [...f.hqAssets, assetId] }));
    } else {
      const opIdx = Number(loc.split(":")[1]);
      update(f => ({
        ...f,
        outposts: f.outposts.map((op, i) => (i === opIdx ? { ...op, assets: [...op.assets, assetId] } : op))
      }));
    }
  });
  dlg.querySelectorAll<HTMLElement>(".sysRemoveAsset").forEach(btn => {
    btn.addEventListener("click", () => {
      const node = btn.dataset.node;
      const idx = Number(btn.dataset.index);
      if (node === "hq") {
        update(f => ({ ...f, hqAssets: f.hqAssets.filter((_, i) => i !== idx) }));
      } else {
        const opIdx = Number(btn.dataset.op);
        update(f => ({
          ...f,
          outposts: f.outposts.map((op, i) =>
            i === opIdx ? { ...op, assets: op.assets.filter((_, ai) => ai !== idx) } : op
          )
        }));
      }
    });
  });
  findEl<HTMLInputElement>("sysFactionForces")?.addEventListener("change", e => {
    const v = Math.max(0, Math.round(Number((e.target as HTMLInputElement).value) || 0));
    update(f => ({ ...f, forceStrength: v }), false);
  });
  findEl<HTMLInputElement>("sysFactionTreasury")?.addEventListener("change", e => {
    const v = Math.max(0, Math.round(Number((e.target as HTMLInputElement).value) || 0));
    update(f => ({ ...f, treasury: v }), false);
  });
  findEl<HTMLInputElement>("sysFactionInfluence")?.addEventListener("change", e => {
    const v = minmax(Math.round(Number((e.target as HTMLInputElement).value) || 0), 0, 100);
    update(f => ({ ...f, influence: v }), false);
  });
  findEl<HTMLTextAreaElement>("sysFactionNotes")?.addEventListener("input", e => {
    const note = (e.target as HTMLTextAreaElement).value;
    update(f => ({ ...f, note }), false);
  });
}
