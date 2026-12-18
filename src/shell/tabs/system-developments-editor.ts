// System Developments Editor: the location layer behind the Astral installation icons.
// See docs/plans/system-developments.md.
import type { SystemModel } from "@/bridge/system/system-model";
import { DEVELOPMENTS, DEVELOPMENTS_BY_ID } from "@/data/developments";
import { STRUCTURES_BY_ID } from "@/data/kingmaker-structures";
import { developmentName, structureName } from "@/data/settings/terms";
import { resolveDevelopmentEffects } from "@/model/system/development-effects";
import { developmentAnchorKey, validateDevelopmentAnchor } from "@/model/system/system-developments";
import { Csv } from "@/services/io/csv";
import {
  DEVELOPMENT_STATUSES,
  DEVELOPMENT_TIERS,
  type DevelopmentAnchor,
  type DevelopmentAnchorType,
  type DevelopmentTier,
  type SystemDevelopment
} from "@/types/development";
import { developmentEffectLinesTip, developmentEffectSummary } from "@/ui/development-effects-view";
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
import { ensureEl } from "@/utils/node-utils";
import { escapeHtml } from "@/utils/string-utils";
import type { AstralShellController } from "../shell-state";
import type { EditorPanelMount } from "./system-editors";

const DIALOG_POSITION = { my: "right top", at: "right-10 top+10", of: window } as const;
const developmentsDialogId = "systemDevelopmentsEditor" as const;
const settlementLinkDialogId = "developmentSettlementLink" as const;

const ANCHOR_LABELS: Record<DevelopmentAnchorType, string> = {
  region: "Region",
  belt: "Belt",
  structure: "Structure",
  body: "Body orbit",
  star: "Star orbit"
};

interface DevelopmentFilters {
  search: string;
  anchorType: DevelopmentAnchorType | "all";
  locationKey: string;
  tag: string;
  [key: string]: string;
}

interface DevelopmentRow {
  development: SystemDevelopment;
  template: string;
  category: string;
  icon: string;
  location: string;
  orphan: string | null;
  settlement: string;
  effects: string;
  effectsTip: string;
}

const columns: EditorColumn<DevelopmentRow>[] = [
  { key: "icon", width: "1.2em", permanent: true, sortBy: r => r.template, sortType: "alpha" },
  {
    key: "name",
    label: "Development",
    width: "12em",
    permanent: true,
    sortBy: r => r.development.name ?? r.template,
    sortType: "alpha"
  },
  { key: "template", label: "Template", width: "11em", sortBy: r => r.template, sortType: "alpha" },
  { key: "location", label: "Location", width: "15em", sortBy: r => r.location, sortType: "alpha" },
  { key: "category", label: "Category", width: "8em", sortBy: r => r.category, sortType: "alpha" },
  { key: "effects", label: "Effects", width: "16em", sortBy: r => r.effects, sortType: "alpha" },
  { key: "status", label: "Status", width: "7em", sortBy: r => r.development.status, sortType: "alpha" },
  { key: "tier", label: "Tier", width: "6em", sortBy: r => r.development.tier ?? "", sortType: "alpha" },
  { key: "owner", label: "Owner", width: "9em", sortBy: r => r.development.ownerPolityId ?? "", sortType: "alpha" },
  { key: "notes", label: "Notes", width: "14em", sortBy: r => r.development.notes ?? "", sortType: "alpha" },
  {
    key: "settlement",
    label: "Settlement",
    width: "13em",
    sortBy: r => r.settlement,
    sortType: "alpha"
  },
  { key: "remove", width: "1.4em", permanent: true, sortBy: r => r.development.id, sortType: "alpha" }
];

function dialogsHost(): HTMLElement {
  const existing = document.getElementById("dialogs");
  if (existing) return existing;
  const host = document.createElement("div");
  host.id = "dialogs";
  document.body.appendChild(host);
  return host;
}

function withSuppressed(suppressRef: { active: boolean }, fn: () => void): void {
  suppressRef.active = true;
  try {
    fn();
  } finally {
    suppressRef.active = false;
  }
}

function clearTableRows(body: HTMLElement): void {
  body.querySelectorAll(".states").forEach(row => {
    row.remove();
  });
}

function bodyName(model: SystemModel, bodyId: string): string {
  return model.bodies.find(body => body.id === bodyId)?.name ?? bodyId;
}

function locationLabel(model: SystemModel, anchor: DevelopmentAnchor): string {
  if (anchor.type === "region") {
    const region = model.society?.bodies[anchor.bodyId]?.regionMap?.regions.find(entry => entry.id === anchor.regionId);
    return `${bodyName(model, anchor.bodyId)} / ${region?.name ?? anchor.regionId}`;
  }
  if (anchor.type === "belt") {
    return `${model.belts.find(belt => belt.id === anchor.beltId)?.name ?? anchor.beltId} (belt)`;
  }
  if (anchor.type === "structure") {
    return `${model.structures.find(structure => structure.id === anchor.structureId)?.name ?? anchor.structureId} (structure)`;
  }
  if (anchor.type === "body") return `${bodyName(model, anchor.bodyId)} (${anchor.zone} orbit)`;
  return `Star orbit ${anchor.orbitAU.toFixed(2)} AU`;
}

function locationOptions(model: SystemModel, type: DevelopmentAnchorType): string {
  if (type === "region") {
    return Object.entries(model.society?.bodies ?? {})
      .filter(([, body]) => Boolean(body.regionMap?.regions.length))
      .map(([bodyId, body]) => {
        const name = bodyName(model, bodyId);
        return `<optgroup label="${escapeHtml(name)}">${body
          .regionMap!.regions.map(
            region =>
              `<option value="${escapeHtml(`${bodyId}::${region.id}`)}">${escapeHtml(
                region.name ?? region.id
              )}</option>`
          )
          .join("")}</optgroup>`;
      })
      .join("");
  }
  if (type === "belt") {
    return model.belts.map(belt => `<option value="${escapeHtml(belt.id)}">${escapeHtml(belt.name)}</option>`).join("");
  }
  if (type === "structure") {
    return model.structures
      .map(
        structure =>
          `<option value="${escapeHtml(structure.id)}">${escapeHtml(structure.name)} (${escapeHtml(
            structure.kind
          )})</option>`
      )
      .join("");
  }
  if (type === "body") {
    return model.bodies
      .map(body => `<option value="${escapeHtml(body.id)}">${escapeHtml(body.name)}</option>`)
      .join("");
  }
  return "";
}

interface SettlementChoice {
  burgId: number;
  name: string;
  structures: Array<{ id: string; name: string }>;
}

function settlementChoices(controller: AstralShellController): SettlementChoice[] {
  return controller.listSettlementStructures().map(choice => ({
    burgId: choice.burgId,
    name: choice.name,
    structures: choice.structures.map(structure => ({
      id: structure.id,
      name: structureName(structure.structureId, STRUCTURES_BY_ID[structure.structureId]?.name ?? "Structure")
    }))
  }));
}

function settlementLabel(development: SystemDevelopment, choices: SettlementChoice[]): string {
  if (!development.kingdomLink) return "—";
  const choice = choices.find(entry => entry.burgId === development.kingdomLink!.burgId);
  const structure = choice?.structures.find(entry => entry.id === development.kingdomLink!.structureInstanceId);
  return choice && structure ? `${choice.name} — ${structure.name}` : "Missing link";
}

function developmentRowEffects(development: SystemDevelopment): { effects: string; effectsTip: string } {
  const effectSummary = resolveDevelopmentEffects([development]);
  const effects = developmentEffectSummary(effectSummary);
  return {
    effects: effects || "—",
    effectsTip: effectSummary.lines.length
      ? developmentEffectLinesTip(effectSummary)
      : "No economy effect while inactive"
  };
}

function templateOptions(type: DevelopmentAnchorType): string {
  return DEVELOPMENTS.filter(development => development.allowedAnchors.includes(type))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(
      development =>
        `<option value="${escapeHtml(development.id)}">${escapeHtml(developmentName(development.id))}</option>`
    )
    .join("");
}

function anchorFromForm(type: DevelopmentAnchorType): DevelopmentAnchor | null {
  const host = ensureEl<HTMLSelectElement>("sysDevHost").value;
  if (type === "region") {
    const [bodyId, regionId] = host.split("::");
    return bodyId && regionId ? { type: "region", bodyId, regionId } : null;
  }
  if (type === "belt") return host ? { type: "belt", beltId: host } : null;
  if (type === "structure") return host ? { type: "structure", structureId: host } : null;
  if (type === "body") {
    const zone = ensureEl<HTMLSelectElement>("sysDevZone").value as "low" | "high" | "lagrange";
    return host ? { type: "body", bodyId: host, zone } : null;
  }
  const orbitAU = ensureEl<HTMLInputElement>("sysDevOrbit").valueAsNumber;
  return Number.isFinite(orbitAU) && orbitAU > 0 ? { type: "star", orbitAU } : null;
}

/** Link a development to an existing settlement structure, or create its suggested one. */
function openDevelopmentSettlementDialog(controller: AstralShellController, developmentId: string): void {
  const model = controller.getState().system;
  const development = model?.developments.find(entry => entry.id === developmentId);
  if (!development) return;
  const def = DEVELOPMENTS_BY_ID[development.defId];
  const suggested = def?.kingdomStructureId ? STRUCTURES_BY_ID[def.kingdomStructureId] : undefined;
  const choices = settlementChoices(controller);
  const current = development.kingdomLink;
  const initialBurgId = current?.burgId ?? choices[0]?.burgId;

  Dialog.close(settlementLinkDialogId);
  Dialog.destroy(settlementLinkDialogId);
  dialogsHost().insertAdjacentHTML(
    "beforeend",
    /* html */ `<div id="${settlementLinkDialogId}" class="dialog stable" style="width: 28em">
      <div class="astral-section">
        <div class="astral-field">
          <label class="astral-field__label" for="devLinkSettlement">Settlement</label>
          <select id="devLinkSettlement">
            ${choices.length ? choices.map(choice => `<option value="${choice.burgId}">${escapeHtml(choice.name)}</option>`).join("") : `<option value="">No settlements with a kingdom</option>`}
          </select>
        </div>
        <div class="astral-field">
          <label class="astral-field__label" for="devLinkStructure">Structure</label>
          <select id="devLinkStructure"></select>
        </div>
        <div id="devLinkMessage" class="astral-caption"></div>
        <div class="astral-row astral-row--split">
          <button type="button" id="devLinkConfirm" class="astral-btn astral-btn--primary">Link</button>
          ${
            suggested
              ? `<button type="button" id="devCreateStructure" class="astral-btn">Create ${escapeHtml(
                  structureName(suggested.id, suggested.name)
                )}</button>`
              : ""
          }
          <button type="button" id="devUnlink" class="astral-btn astral-btn--ghost">Unlink</button>
          <button type="button" id="devLinkCancel" class="astral-btn astral-btn--ghost">Cancel</button>
        </div>
      </div>
    </div>`
  );

  const settlementSelect = ensureEl<HTMLSelectElement>("devLinkSettlement");
  const structureSelect = ensureEl<HTMLSelectElement>("devLinkStructure");
  const message = ensureEl("devLinkMessage");
  const syncStructures = () => {
    const burgId = Number(settlementSelect.value);
    const choice = choices.find(entry => entry.burgId === burgId);
    structureSelect.innerHTML = choice?.structures.length
      ? choice.structures
          .map(structure => `<option value="${escapeHtml(structure.id)}">${escapeHtml(structure.name)}</option>`)
          .join("")
      : `<option value="">No settlement structures</option>`;
    if (current?.burgId === burgId) structureSelect.value = current.structureInstanceId;
  };
  if (initialBurgId !== undefined) settlementSelect.value = String(initialBurgId);
  syncStructures();

  settlementSelect.addEventListener("change", syncStructures);
  ensureEl("devLinkConfirm").addEventListener("click", () => {
    const burgId = Number(settlementSelect.value);
    const structureInstanceId = structureSelect.value;
    if (!burgId || !structureInstanceId) {
      message.textContent = "Choose a settlement structure";
      return;
    }
    const error = controller.linkSystemDevelopment(development.id, burgId, structureInstanceId);
    if (error) message.textContent = error;
    else Dialog.close(settlementLinkDialogId);
  });
  document.getElementById("devCreateStructure")?.addEventListener("click", () => {
    const burgId = Number(settlementSelect.value);
    if (!burgId) {
      message.textContent = "Choose a settlement";
      return;
    }
    const error = controller.createSettlementStructureForDevelopment(development.id, burgId);
    if (error) message.textContent = error;
    else Dialog.close(settlementLinkDialogId);
  });
  ensureEl("devUnlink").addEventListener("click", () => {
    controller.unlinkSystemDevelopment(development.id);
    Dialog.close(settlementLinkDialogId);
  });
  ensureEl("devLinkCancel").addEventListener("click", () => Dialog.close(settlementLinkDialogId));

  Dialog.open(settlementLinkDialogId, {
    title: "Settlement structure",
    width: "fit-content",
    resizable: false,
    position: DIALOG_POSITION
  });
}

/** Open the system developments editor, optionally focused on one anchor. */
export function openSystemDevelopmentsEditor(
  controller: AstralShellController,
  focus?: { anchorType?: DevelopmentAnchorType; hostId?: string; regionId?: string; tag?: string; burgId?: number }
): void {
  if (focus?.burgId !== undefined && controller.getState().activeSystemBurgId !== focus.burgId) {
    controller.ensureSystemModel(focus.burgId);
  }
  if (!controller.getState().system) return;
  const filterState = dialogState.get<DevelopmentFilters>(developmentsDialogId, "filters", () => ({
    search: "",
    anchorType: "all",
    locationKey: "",
    tag: ""
  }));
  if (focus) {
    filterState.anchorType = focus.anchorType ?? "all";
    const anchor: DevelopmentAnchor | null =
      focus.anchorType === "region" && focus.hostId && focus.regionId
        ? { type: "region", bodyId: focus.hostId, regionId: focus.regionId }
        : focus.anchorType === "belt" && focus.hostId
          ? { type: "belt", beltId: focus.hostId }
          : focus.anchorType === "structure" && focus.hostId
            ? { type: "structure", structureId: focus.hostId }
            : focus.anchorType === "body" && focus.hostId
              ? { type: "body", bodyId: focus.hostId, zone: "high" }
              : null;
    filterState.locationKey = anchor ? developmentAnchorKey(anchor) : "";
    filterState.tag = focus.tag ?? "";
    dialogState.set(developmentsDialogId, "filters", filterState);
  } else {
    filterState.anchorType = "all";
    filterState.locationKey = "";
    filterState.tag = "";
    dialogState.set(developmentsDialogId, "filters", filterState);
  }

  Dialog.close(developmentsDialogId);
  Dialog.destroy(developmentsDialogId);
  const html = /* html */ `<div id="${developmentsDialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  dialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(developmentsDialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemDevelopmentsEditorPanel(controller, mountEl, focus?.burgId);
  Dialog.open(developmentsDialogId, {
    title: "System Developments Editor",
    width: 1000,
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
}

/** Embed the developments editor in `container`; refresh or tear it down via the returned handle. */
export function mountSystemDevelopmentsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement,
  burgId?: number
): EditorPanelMount {
  if (!controller.getState().system) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get<DevelopmentFilters>(developmentsDialogId, "filters", () => ({
    search: "",
    anchorType: "all",
    locationKey: "",
    tag: ""
  }));
  if (Dialog.isOpen(developmentsDialogId)) Dialog.close(developmentsDialogId);

  const suppressRef = { active: false };
  const getRows = (): DevelopmentRow[] => {
    const model = controller.getState().system;
    if (!model) return [];
    const settlements = settlementChoices(controller);
    const query = filterState.search.trim().toLowerCase();
    return model.developments
      .filter(development => !development.removed)
      .filter(development => filterState.anchorType === "all" || development.anchor.type === filterState.anchorType)
      .filter(
        development =>
          !filterState.tag || Boolean(DEVELOPMENTS_BY_ID[development.defId]?.tags.includes(filterState.tag))
      )
      .filter(
        development => !filterState.locationKey || developmentAnchorKey(development.anchor) === filterState.locationKey
      )
      .map(development => {
        const def = DEVELOPMENTS_BY_ID[development.defId];
        const orphan = validateDevelopmentAnchor(development.anchor, model);
        return {
          development,
          template: developmentName(development.defId),
          category: def?.category ?? "—",
          icon: def?.icon ?? "icon-help",
          location: locationLabel(model, development.anchor),
          orphan,
          settlement: settlementLabel(development, settlements),
          ...developmentRowEffects(development)
        };
      })
      .filter(row => {
        if (!query) return true;
        return `${row.development.name ?? ""} ${row.template} ${row.location} ${row.category} ${row.development.status}`
          .toLowerCase()
          .includes(query);
      });
  };

  const renderRows = (view: TableView<DevelopmentRow>) => {
    const body = ensureEl("sysDevBody");
    clearTableRows(body);
    if (!view.rows.length) {
      body.insertAdjacentHTML(
        "beforeend",
        `<div class="empty astral-caption">${escapeHtml("No developments for this filter")}</div>`
      );
    } else {
      body.insertAdjacentHTML(
        "beforeend",
        view.rows
          .map(
            ({
              development,
              template,
              category,
              icon,
              location,
              orphan,
              settlement,
              effects,
              effectsTip
            }) => /* html */ `<div class="states" data-id="${escapeHtml(development.id)}">
              <span data-col="icon" class="${escapeHtml(icon)}"></span>
              <input data-col="name" value="${escapeHtml(development.name ?? template)}" />
              <div data-col="template">${escapeHtml(template)}</div>
              <div data-col="location" data-tip="${escapeHtml(orphan ?? "Location")}">${escapeHtml(
                location
              )}${orphan ? " ⚠" : ""}</div>
              <div data-col="category">${escapeHtml(category)}</div>
              <div data-col="effects" data-tip="${escapeHtml(effectsTip)}">${escapeHtml(effects)}</div>
              <select data-col="status">${DEVELOPMENT_STATUSES.map(
                status =>
                  `<option value="${status}"${status === development.status ? " selected" : ""}>${status}</option>`
              ).join("")}</select>
              <select data-col="tier">
                <option value="">—</option>
                ${DEVELOPMENT_TIERS.map(
                  tier => `<option value="${tier}"${tier === development.tier ? " selected" : ""}>${tier}</option>`
                ).join("")}
              </select>
              <input data-col="owner" value="${escapeHtml(development.ownerPolityId ?? "")}" placeholder="Unclaimed" />
              <input data-col="notes" value="${escapeHtml(development.notes ?? "")}" placeholder="Notes" />
              <div data-col="settlement" data-tip="Link or create a settlement structure" class="pointer">${escapeHtml(
                settlement
              )}</div>
              <span data-col="remove" data-tip="Remove development" class="icon-trash-empty pointer"></span>
            </div>`
          )
          .join("")
      );
    }
    ensureEl("sysDevCount").textContent = String(view.all.length);
    updateEffectsSummary();
    renderEditorPagination(ensureEl("sysDevFooter"), view, page => table.goto(page));
  };

  const updateEffectsSummary = () => {
    const systemEffects = resolveDevelopmentEffects(controller.getState().system?.developments);
    const summaryText = developmentEffectSummary(systemEffects);
    const effectsSummary = ensureEl("sysDevEffects");
    effectsSummary.textContent = summaryText ? `Effects: ${summaryText}` : "Effects: none";
    effectsSummary.dataset.tip = developmentEffectLinesTip(systemEffects) || "No active development effects";
  };

  const refreshRowEffects = (id: string) => {
    const current = controller.getState().system?.developments.find(entry => entry.id === id);
    if (!current) return;
    const info = developmentRowEffects(current);
    const cell = document.querySelector<HTMLElement>(`#sysDevBody .states[data-id="${id}"] [data-col="effects"]`);
    if (cell) {
      cell.textContent = info.effects;
      cell.dataset.tip = info.effectsTip;
    }
    updateEffectsSummary();
  };

  const table = initEditorTable<DevelopmentRow>({
    dialogId: developmentsDialogId,
    getData: () => sortDataByColumns(developmentsDialogId, getRows(), columns),
    onUpdate: renderRows
  });

  const activeFilters =
    filterState.locationKey || filterState.tag
      ? `<span class="astral-caption">Filter active</span> <button type="button" id="sysDevClearFilters">Clear</button>`
      : "";

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysDevAddBar" class="editorTopBar">
      <label for="sysDevHost" style="display: flex; align-items: center; gap: 0.3em; flex: 1 1 0; min-width: 0; white-space: nowrap;">Add to: <select id="sysDevHost" style="flex: 1 1 0; min-width: 0;"></select></label>
      <select id="sysDevZone" title="Orbit" style="flex: 0 0 auto;">
        <option value="low">low orbit</option>
        <option value="high">high orbit</option>
        <option value="lagrange">Lagrange</option>
      </select>
      <input id="sysDevOrbit" type="number" min="0.01" step="0.05" value="1" title="Orbit AU" style="width: 5em; flex: 0 0 auto;" />
      <select id="sysDevTemplate" style="flex: 1 1 0; min-width: 0;"></select>
      <button type="button" id="sysDevAdd" style="flex: 0 0 auto; white-space: nowrap;">Add development</button>
    </div>
    <div id="sysDevBody" class="table">${renderEditorHeader({ dialogId: developmentsDialogId, columns })}</div>
    <div id="sysDevFilters" class="editorFilters">
      <label for="sysDevSearch">Search: <input id="sysDevSearch" type="search" autocomplete="off" /></label>
      <label for="sysDevAnchorType">Location type: <select id="sysDevAnchorType">
        <option value="all">All</option>
        ${Object.entries(ANCHOR_LABELS)
          .map(([key, label]) => `<option value="${key}">${label}</option>`)
          .join("")}
      </select></label>
      ${activeFilters}
    </div>
    <div id="sysDevFooter" class="totalLine">
      <div style="margin-left: 5px">Developments:&nbsp;<span id="sysDevCount">0</span></div>
      <div id="sysDevEffects" style="margin-left: 12px" data-tip=""></div>
    </div>
    <div id="sysDevBottom" class="editorToolbar">
      <button id="sysDevRefresh" data-tip="Refresh" class="icon-cw"></button>
      ${
        burgId !== undefined
          ? `<button id="sysDevAdoptLegacy" data-tip="Adopt the system's legacy FMG installations">Adopt legacy</button>`
          : ""
      }
      <button id="sysDevExport" data-tip="Save data as a CSV file" class="icon-download"></button>
    </div>`;
  ensureEl<HTMLInputElement>("sysDevSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("sysDevAnchorType").value = filterState.anchorType;

  const resolveAddAnchorType = (): DevelopmentAnchorType => {
    const type = ensureEl<HTMLSelectElement>("sysDevAnchorType").value as DevelopmentAnchorType | "all";
    if (type !== "all") return type;
    const system = controller.getState().system!;
    const candidates: DevelopmentAnchorType[] = ["region", "belt", "structure", "body", "star"];
    return candidates.find(candidate => candidate === "star" || locationOptions(system, candidate) !== "") ?? "star";
  };

  const syncAddForm = () => {
    const anchorType = resolveAddAnchorType();
    const host = ensureEl<HTMLSelectElement>("sysDevHost");
    const template = ensureEl<HTMLSelectElement>("sysDevTemplate");
    const zone = ensureEl<HTMLSelectElement>("sysDevZone");
    const orbit = ensureEl<HTMLInputElement>("sysDevOrbit");
    host.innerHTML = locationOptions(controller.getState().system!, anchorType);
    template.innerHTML = templateOptions(anchorType);
    zone.hidden = anchorType !== "body";
    orbit.hidden = anchorType !== "star";
    host.hidden = anchorType === "star";
    ensureEl<HTMLButtonElement>("sysDevAdd").disabled =
      (anchorType !== "star" && !host.options.length) || !template.options.length;
  };
  if (filterState.anchorType !== "all") ensureEl<HTMLSelectElement>("sysDevAnchorType").value = filterState.anchorType;
  syncAddForm();

  bindColumnSorting(developmentsDialogId, table.reset);
  initColumnVisibility({
    dialogId: developmentsDialogId,
    columns,
    onUpdate: () => {
      if (document.getElementById(developmentsDialogId))
        Dialog.update(developmentsDialogId, { position: DIALOG_POSITION });
    }
  });

  ensureEl("sysDevBody").addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    const col = target.dataset.col;
    if (!id || !col || !["name", "owner", "notes"].includes(col)) return;
    const patch =
      col === "name"
        ? { name: target.value, lock: true }
        : col === "owner"
          ? { ownerPolityId: target.value, lock: true }
          : { notes: target.value, lock: true };
    withSuppressed(suppressRef, () => controller.updateSystemDevelopment(id, patch));
  });
  ensureEl("sysDevBody").addEventListener("change", event => {
    const target = event.target as HTMLSelectElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    const col = target.dataset.col;
    if (!id || !col) return;
    if (col === "status") {
      withSuppressed(suppressRef, () =>
        controller.updateSystemDevelopment(id, { status: target.value as SystemDevelopment["status"], lock: true })
      );
      refreshRowEffects(id);
    } else if (col === "tier") {
      withSuppressed(suppressRef, () =>
        controller.updateSystemDevelopment(id, {
          tier: target.value ? (target.value as DevelopmentTier) : undefined,
          lock: true
        })
      );
      refreshRowEffects(id);
    }
  });
  ensureEl("sysDevBody").addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>(".states")?.dataset.id;
    if (id && target.dataset.col === "settlement") openDevelopmentSettlementDialog(controller, id);
    else if (id && target.dataset.col === "remove") controller.removeSystemDevelopment(id);
  });
  ensureEl("sysDevSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(developmentsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysDevAnchorType").addEventListener("change", event => {
    filterState.anchorType = (event.target as HTMLSelectElement).value as DevelopmentFilters["anchorType"];
    dialogState.set(developmentsDialogId, "filters", filterState);
    syncAddForm();
    table.reset();
  });
  document.getElementById("sysDevClearFilters")?.addEventListener("click", () => {
    filterState.locationKey = "";
    filterState.tag = "";
    dialogState.set(developmentsDialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysDevRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysDevExport").addEventListener("click", () => {
    const rows = getRows().map(r => [
      r.development.id,
      r.development.name ?? r.template,
      r.template,
      r.location,
      r.category,
      r.development.status,
      r.development.tier ?? "",
      r.effects,
      r.development.ownerPolityId ?? "",
      r.development.notes ?? "",
      r.settlement
    ]);
    Csv.download(
      "System_Developments",
      ["Id", "Name", "Template", "Location", "Category", "Status", "Tier", "Effects", "Owner", "Notes", "Settlement"],
      rows
    );
  });
  document.getElementById("sysDevAdoptLegacy")?.addEventListener("click", () => {
    if (burgId === undefined) return;
    controller.adoptLegacySystemDevelopments(burgId);
    table.refresh();
  });
  ensureEl("sysDevAdd").addEventListener("click", () => {
    if (!controller.getState().system) return;
    const anchorType = resolveAddAnchorType();
    const anchor = anchorFromForm(anchorType);
    const defId = ensureEl<HTMLSelectElement>("sysDevTemplate").value;
    if (!anchor || !defId) return;
    controller.addSystemDevelopment({ defId, anchor, status: "active", lock: true });
    table.refresh();
  });

  table.reset();
  const unsub = controller.subscribe(state => {
    if (suppressRef.active) return;
    if (!state.system) return;
    table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
      container.innerHTML = "";
    }
  };
}
