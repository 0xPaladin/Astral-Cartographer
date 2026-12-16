import { Controllers } from "@/controllers";
import {
  getPfBuilding,
  getPfManager,
  getPfRoom,
  getPfTeam,
  PF_BUILDINGS_CATALOG,
  PF_MANAGERS_CATALOG,
  PF_ROOMS_CATALOG,
  PF_TEAMS_CATALOG
} from "@/data/pathfinder-downtime";
import {
  getSettingPack,
  resolveOrganizationArchetype,
  resolveOrganizationArchetypes,
  resolveOrganizationCategories,
  resolveOrganizationPackage,
  resolveOrganizationPackages
} from "@/data/settings";
import {
  buildingName,
  capitalLabel,
  capitalShortLabel,
  factionCategoryLabel,
  managerName,
  roomName,
  scaleLabel,
  teamName,
  vehicleKindLabel
} from "@/data/settings/terms";
import { Living } from "@/model/physical/living-generator";
import {
  buildingCreateCost,
  CAPITAL_TYPES,
  computeBuildingBreakdown,
  computeUpgradeDelta,
  createRoomInstance,
  createTeamInstance,
  nextDowntimeId,
  organizationCreateCost,
  zeroCapitalPool
} from "@/model/political/downtime-engine";
import { defaultFactionScale, normalizeFactionScale } from "@/model/political/faction-scale";
import { Factions, nodeBuildings } from "@/model/political/factions-generator";
import {
  createPackageBuildings,
  createPackageTeams,
  generateOrganizationName,
  packageCapital
} from "@/model/political/organization-packages";
import {
  applySectorOrgSplit,
  collectSystemAnchorOptions,
  computeSplitShares,
  descendantOrgIds,
  describeSystemAnchor,
  parseSystemAnchor,
  remergeSectorOrgSplit,
  removeSystemOrgSlice,
  resolveAnchorNodeId,
  resolveMainWorldAnchor,
  type SectorOrgSplitRow,
  sectorOrgAllocationStatus,
  sectorSiteForBurg,
  sectorSiteTeamTargets,
  serializeSystemAnchor,
  systemOrganizationMetrics,
  validateSectorOrgSplit
} from "@/model/system/system-organizations";
import { getMoneySymbol } from "@/model/units";
import { Csv } from "@/services/io/csv";
import type { AstralShellController } from "@/shell/shell-state";
import type { Faction, FactionAllegiance, FactionRelation } from "@/types/factions";
import type {
  BurgManagerAssignment,
  BurgVehicleStatus,
  DowntimeCapitalCost,
  DowntimeCapitalType,
  SystemBuilding,
  SystemDowntimeState,
  SystemOrganization
} from "@/types/pathfinder-downtime";
import { Dialog } from "@/ui/dialog/dialog";
import { bindColumnSorting, sortDataByColumns } from "@/ui/dialog/sorting";
import {
  type EditorColumn,
  initColumnVisibility,
  initEditorTable,
  renderEditorHeader,
  renderEditorPagination,
  type TableView
} from "@/ui/dialog/table";
import { organizationOverviewColumns, renderOrganizationOverviewRow } from "@/ui/organization-overview";
import { escapeHtml } from "@/utils";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { rn } from "@/utils/number-utils";
import type { SystemEditorPanelId } from "./system-editors";

export interface EditorPanelMount {
  id?: SystemEditorPanelId;
  refresh: () => void;
  destroy: () => void;
}

const dialogId = "systemFactionsEditor" as const;
const detailsId = "systemFactionDetailsDialog" as const;
const splitDialogId = "systemFactionSplitDialog" as const;
const DIALOG_POSITION = { my: "right top", at: "right-10 top+10", of: window } as const;

const ALLEGIANCES: readonly FactionAllegiance[] = ["state_arm", "chartered", "autonomous", "clandestine", "hostile"];
const RELATIONS: readonly FactionRelation[] = ["Ally", "Friendly", "Neutral", "Suspicion", "Rival", "Enemy"];
const TEAMS = Object.values(PF_TEAMS_CATALOG).filter(team => !team.hidden);
const BUILDINGS = Object.values(PF_BUILDINGS_CATALOG);
const ROOMS = Object.values(PF_ROOMS_CATALOG).filter(room => !room.augmentation);
const MANAGERS = Object.values(PF_MANAGERS_CATALOG);
const SCALE = 10 as const;

type AnchorFilter = "all" | "region" | "node";

const columns = organizationOverviewColumns(true) as unknown as EditorColumn<SystemOrganization>[];

function activeBurgIdOf(controller: AstralShellController): number | undefined {
  const st = controller.getState();
  return st.activeSystemBurgId ?? st.system?.originContext?.burgId ?? undefined;
}

function sectorFactionsOf(controller: AstralShellController): readonly Faction[] {
  const sectorFactions = controller.getSectorFactions?.();
  if (sectorFactions?.length) return sectorFactions;
  return pack.factions ?? sectorFactions ?? [];
}

function factionLookup(factions: readonly Faction[], id: number | undefined): Faction | undefined {
  if (id === undefined) return undefined;
  return factions.find(f => f.i === id && !f.removed);
}

function moneyStr(value: number): string {
  return `${getMoneySymbol()} ${rn(value, 1)}`;
}

function formatCostStr(cost: DowntimeCapitalCost, settingId?: string): string {
  const parts: string[] = [];
  if (cost.goods) parts.push(`${cost.goods} ${capitalShortLabel("goods", settingId)}`);
  if (cost.influence) parts.push(`${cost.influence} ${capitalShortLabel("influence", settingId)}`);
  if (cost.labor) parts.push(`${cost.labor} ${capitalShortLabel("labor", settingId)}`);
  if (cost.magic) parts.push(`${cost.magic} ${capitalShortLabel("magic", settingId)}`);
  parts.push(moneyStr(cost.gp));
  return parts.join(" · ");
}

function renderAnchorSelectOptions(controller: AstralShellController, selectedValue: string): string {
  const model = controller.getState().system;
  if (!model) return "";
  const anchors = collectSystemAnchorOptions({
    society: model.society,
    bodies: model.bodies,
    belts: model.belts,
    structures: model.structures
  });
  const regions = anchors.filter(a => a.group === "region");
  const nodes = anchors.filter(a => a.group === "node");
  const opt = (a: (typeof anchors)[number]) =>
    `<option value="${escapeHtml(a.value)}" ${a.value === selectedValue ? "selected" : ""}>${escapeHtml(a.label)}</option>`;
  return [
    regions.length ? `<optgroup label="${t("Planetary Regions")}">${regions.map(opt).join("")}</optgroup>` : "",
    nodes.length ? `<optgroup label="${t("Bodies & Non-Planetoids")}">${nodes.map(opt).join("")}</optgroup>` : ""
  ].join("");
}

/** Open the floating 10x System Organizations & Facilities dialog (or focus one card). */
export function openSystemOrganizationsEditor(controller: AstralShellController, focusId?: string): void {
  const existing = findEl(dialogId);
  if (existing && Dialog.isOpen(dialogId)) {
    if (focusId) openSystemOrganizationEditor(controller, focusId);
    return;
  }
  Dialog.destroy(dialogId);
  (findEl("dialogs") ?? document.body).insertAdjacentHTML(
    "beforeend",
    `<div id="${dialogId}" class="dialog editorDialog"></div>`
  );
  const mountEl = ensureEl(dialogId);
  const panel = mountSystemOrganizationsEditorPanel(controller, mountEl);
  Dialog.open(dialogId, {
    title: t("System Organizations (10×)"),
    width: "90vw",
    minWidth: 640,
    maxWidth: Math.round((window.innerWidth || 1200) * 0.95),
    height: "auto",
    maxHeight: Math.round((window.innerHeight || 800) * 0.9),
    resizable: true,
    position: DIALOG_POSITION,
    onClose: () => {
      panel.destroy();
      Dialog.destroy(dialogId);
    }
  });
  if (focusId) openSystemOrganizationEditor(controller, focusId);
}

/** Mount the 10x System Organizations editor panel cleanly inside any host container. */
export function mountSystemOrganizationsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  controller.syncSystemSectorOrgs?.();
  let anchorFilter: AnchorFilter = "all";

  const currentSystemState = (): SystemDowntimeState => {
    const orgState = controller.getState().system?.organizations;
    return orgState ?? { organizations: [], buildings: [] };
  };

  const settingId = (): string | undefined => controller.getState().system?.society?.settingId;

  const getRows = (): SystemOrganization[] => {
    const state = currentSystemState();
    return state.organizations.filter(org => {
      if (org.removed) return false;
      if (anchorFilter !== "all" && org.anchor.kind !== anchorFilter) return false;
      return true;
    });
  };

  const commitState = (next: SystemDowntimeState | null) => {
    controller.setSystemOrganizations(next);
  };

  const archetypeOptions = () => {
    const sId = settingId();
    const archetypes = resolveOrganizationArchetypes(sId);
    return resolveOrganizationCategories(sId)
      .map(category => {
        const options = archetypes
          .filter(archetype => archetype.category === category)
          .map(
            archetype =>
              `<option value="${escapeHtml(archetype.id)}">${escapeHtml(archetype.icon)} ${escapeHtml(archetype.name)}</option>`
          )
          .join("");
        return options
          ? `<optgroup label="${escapeHtml(factionCategoryLabel(category, sId))}">${options}</optgroup>`
          : "";
      })
      .join("");
  };

  const packageOptions = () =>
    resolveOrganizationPackages(settingId())
      .map(seed => `<option value="${escapeHtml(seed.id)}">${escapeHtml(seed.name)}</option>`)
      .join("");

  const catalogNote = () => {
    const sId = settingId();
    const archetypes = resolveOrganizationArchetypes(sId);
    const label = getSettingPack(sId).label;
    return archetypes.length
      ? `${label} · ${archetypes.length} ${t("archetypes")}`
      : t("No archetypes in this setting — create a custom organization");
  };
  const defaultCatalogNote = catalogNote();

  container.innerHTML = /* html */ `
    <style>
      #systemFactionsEditor .header,
      #systemFactionsEditor .states {
        column-gap: 0.45em;
        padding: 0.15em 0.35em;
      }
    </style>
    <div id="systemFactionsAddRow" style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; width:100%; max-width:none; margin-bottom:6px; padding-bottom:6px; border-bottom:1px solid var(--ac-border, #334155);">
      <input type="text" data-sys-org-new-name placeholder="${t("Organization name")}" style="flex: 1 1 11em; min-width:0;" />
      <select data-sys-org-new-archetype style="flex: 1.5 1 13em; min-width:0;">
        <option value="">${t("Custom organization")}</option>
        ${archetypeOptions()}
      </select>
      <select data-sys-org-new-package style="flex: 1.5 1 13em; min-width:0;">
        <option value="">${t("No starting package")}</option>
        ${packageOptions()}
      </select>
      <select data-sys-org-new-anchor style="flex: 1.5 1 14em; min-width:0;"></select>
      <button type="button" class="astral-btn astral-btn--primary" data-sys-org-add>${t("+ Create")}</button>
      <span class="boMuted" data-sys-org-catalog-note style="font-size:0.8em;">${escapeHtml(defaultCatalogNote)}</span>
      <div style="margin-left: auto; display: flex; gap: 4px; align-items: center;">
        <button type="button" class="boTogglePill active" data-sys-org-filter="all">${t("All")}</button>
        <button type="button" class="boTogglePill" data-sys-org-filter="region">${t("Regions")}</button>
        <button type="button" class="boTogglePill" data-sys-org-filter="node">${t("Non-Planetoids / Nodes")}</button>
        <button type="button" data-sys-org-reset title="${t("Regenerate unlocked organizations")}">${t("Reset")}</button>
        <button type="button" data-sys-org-export class="icon-download" title="${t("Export CSV")}"></button>
      </div>
    </div>
    <div class="table" data-sys-org-table style="max-width:none; width:100%; overflow-x:auto;">
      <div data-sys-org-header></div>
      <div data-sys-org-rows></div>
    </div>
    <div class="totalLine" data-sys-org-pagination></div>
  `;

  const anchorSelect = container.querySelector<HTMLSelectElement>("[data-sys-org-new-anchor]")!;
  const populateCreateAnchors = () => {
    anchorSelect.innerHTML = renderAnchorSelectOptions(controller, anchorSelect.value);
  };
  populateCreateAnchors();

  const headerHost = container.querySelector<HTMLElement>("[data-sys-org-header]")!;
  const rowsHost = container.querySelector<HTMLElement>("[data-sys-org-rows]")!;
  const pagerHost = container.querySelector<HTMLElement>("[data-sys-org-pagination]")!;

  const renderRows = (view: TableView<SystemOrganization>) => {
    const model = controller.getState().system;
    const state = currentSystemState();
    if (!model) {
      rowsHost.innerHTML = `<div class="boEmpty">${t("No active star system")}</div>`;
      return;
    }
    const items = view.rows;
    if (!items.length) {
      rowsHost.innerHTML = `<div class="boEmpty">${t("No organizations match this filter")}</div>`;
      renderEditorPagination(pagerHost, view, page => table.goto(page));
      return;
    }

    const sectorFactions = sectorFactionsOf(controller);
    const burgId = activeBurgIdOf(controller);

    rowsHost.innerHTML = items
      .map(org => {
        const linkedFaction =
          factionLookup(sectorFactions, org.sectorFactionId) ?? ensureSectorOrganization(controller, org);
        if (!linkedFaction) return "";
        const linkedSite = burgId ? sectorSiteForBurg(linkedFaction, burgId) : undefined;
        const allocStatus = linkedSite ? sectorOrgAllocationStatus(state, linkedFaction, linkedSite.node) : undefined;
        const parentHtml =
          org.sectorFactionId !== undefined
            ? `<span title="${escapeHtml(linkedFaction.name)}">${escapeHtml(linkedFaction.name)} <strong>${rn(org.sectorShare ?? 100, 1)}%</strong>${allocStatus ? (allocStatus.valid ? ` <span class="boBadge good" title="${escapeHtml(t("Allocation balanced"))}">&#10003;</span>` : ` <span class="boBadge warn" title="${escapeHtml(t("Split mismatch: {{a}}/{{r}} staff - {{ba}}/{{br}} facilities", { a: allocStatus.allocatedStaff, r: allocStatus.requiredStaff, ba: allocStatus.allocatedBuildings, br: allocStatus.requiredBuildings }))}">&#9888;</span>`) : ""}</span>`
            : `<span class="boMuted">-</span>`;
        const extraActionsHtml = `
          <button type="button" class="icon-sliders" data-sys-org-slice="${escapeHtml(org.id)}" title="${t("Slice settings")}"></button>
          ${linkedSite ? `<button type="button" class="boTogglePill" data-sys-org-split="${linkedFaction.i}" title="${t("Split across locations")}">${t("Split")}</button>` : ""}
          <button type="button" class="boTogglePill ${org.lock ? "active" : ""}" data-sys-org-lock-toggle="${escapeHtml(org.id)}" title="${t("Lock")}">${org.lock ? "Locked" : "Unlocked"}</button>
        `;
        return renderOrganizationOverviewRow(linkedFaction, Living.getFactionYieldBreakdown(linkedFaction), {
          rowId: `systemOrgRow-${org.id}`,
          dataAttrs: `data-org-id="${escapeHtml(org.id)}"`,
          parentHtml,
          extraActionsHtml,
          detailsTip: t("Edit organization & facilities"),
          removeTip: t("Remove from system"),
          settingId: settingId(),
          categoryOptions: resolveOrganizationCategories(settingId())
        });
      })
      .join("");
    renderEditorPagination(pagerHost, view, page => table.goto(page));
  };

  headerHost.innerHTML = renderEditorHeader({ dialogId, columns });
  const table = initEditorTable<SystemOrganization>({
    dialogId,
    getData: () => sortDataByColumns(dialogId, getRows(), columns),
    onUpdate: renderRows
  });
  bindColumnSorting(dialogId, table.reset);
  initColumnVisibility({
    dialogId,
    columns,
    onUpdate: () => {
      if (document.getElementById(dialogId)) Dialog.update(dialogId, { position: DIALOG_POSITION });
    }
  });
  table.refresh();

  const onClick = (event: Event) => {
    const target = event.target as HTMLElement;
    const filterBtn = target.closest<HTMLElement>("[data-sys-org-filter]");
    if (filterBtn?.dataset.sysOrgFilter) {
      anchorFilter = filterBtn.dataset.sysOrgFilter as AnchorFilter;
      container.querySelectorAll<HTMLElement>("[data-sys-org-filter]").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.sysOrgFilter === anchorFilter);
      });
      table.refresh();
      return;
    }

    if (target.closest("[data-sys-org-add]")) {
      const model = controller.getState().system;
      if (!model) return;
      const nameInput = container.querySelector<HTMLInputElement>("[data-sys-org-new-name]")!;
      const archetypeSelect = container.querySelector<HTMLSelectElement>("[data-sys-org-new-archetype]")!;
      const packageSelect = container.querySelector<HTMLSelectElement>("[data-sys-org-new-package]")!;
      const anchor = parseSystemAnchor(anchorSelect.value) ?? { kind: "node" as const, nodeId: model.homeworldId };
      const sId = settingId();
      const archetype = archetypeSelect.value ? resolveOrganizationArchetype(archetypeSelect.value, sId) : undefined;
      const packageId = packageSelect.value || archetype?.startingPackageId || "";
      const seed = packageId ? resolveOrganizationPackage(packageId, sId) : undefined;
      const state = currentSystemState();
      const anchorLabel = describeSystemAnchor(anchor, model);
      const defaultName = archetype ? generateOrganizationName(archetype, sId, anchorLabel) : t("New Organization");
      const teams = createPackageTeams(seed);
      const buildings: SystemBuilding[] = createPackageBuildings(seed, state.buildings).map(building => ({
        ...building,
        anchor
      }));
      const capital = packageCapital(seed);
      const created: SystemOrganization = {
        id: nextDowntimeId("sys-org-", state.organizations),
        name: nameInput.value.trim() || defaultName,
        ...(packageId ? { templateId: packageId } : archetype ? { templateId: archetype.id } : {}),
        ...(archetype ? { archetypeId: archetype.id } : {}),
        scale: archetype?.defaultScale ?? SCALE,
        anchor,
        color: "#38bdf8",
        icon: archetype?.icon ?? "★",
        allegiance: archetype?.defaultAllegiance ?? "autonomous",
        ...(archetype?.defaultAlignment ? { alignment: archetype.defaultAlignment } : {}),
        ...(capital ? { treasury: capital } : {}),
        teams,
        buildingIds: buildings.map(building => building.id),
        lock: true
      };
      commitState({
        ...state,
        organizations: [...state.organizations, created],
        buildings: [...state.buildings, ...buildings]
      });
      nameInput.value = "";
      table.refresh();
      openSystemOrganizationEditor(controller, created.id);
      return;
    }

    if (target.closest("[data-sys-org-reset]")) {
      Dialog.confirm({
        title: t("Reset Organizations"),
        message: t("Regenerate all unlocked 10× system organizations from current system states and anchors?"),
        onConfirm: () => {
          commitState(null);
          table.refresh();
        }
      });
      return;
    }

    if (target.closest("[data-sys-org-export]")) {
      const model = controller.getState().system;
      const state = currentSystemState();
      const csvRows = getRows().map(o => {
        const m = systemOrganizationMetrics(state, o.id);
        return [
          o.id,
          o.name,
          o.templateId ?? "custom",
          model ? describeSystemAnchor(o.anchor, model) : serializeSystemAnchor(o.anchor),
          o.parentOrgId ?? "",
          o.sectorFactionId !== undefined ? String(o.sectorFactionId) : "",
          o.sectorFactionId !== undefined ? String(rn(o.sectorShare ?? 100, 1)) : "",
          String(m.breakdown.headcount),
          String(o.buildingIds.length),
          String(rn(m.breakdown.netTake10GpPerDay, 2))
        ];
      });
      Csv.download(
        "system-organizations.csv",
        [
          "Id",
          "Name",
          "Template",
          "Anchor",
          "Parent",
          "SectorFactionId",
          "SplitPct",
          "Headcount",
          "Facilities",
          "NetPerDay"
        ],
        csvRows
      );
      return;
    }

    const splitBtn = target.closest<HTMLElement>("[data-sys-org-split]");
    if (splitBtn?.dataset.sysOrgSplit) {
      const fid = Number(splitBtn.dataset.sysOrgSplit);
      if (Number.isFinite(fid)) openSplitSectorOrgDialog(controller, fid);
      return;
    }

    const sliceBtn = target.closest<HTMLElement>("[data-sys-org-slice]");
    if (sliceBtn?.dataset.sysOrgSlice) {
      openSystemOrganizationDetails(controller, sliceBtn.dataset.sysOrgSlice);
      return;
    }

    const lockBtn = target.closest<HTMLElement>("[data-sys-org-lock-toggle]");
    if (lockBtn?.dataset.sysOrgLockToggle) {
      const orgId = lockBtn.dataset.sysOrgLockToggle;
      const state = currentSystemState();
      commitState({
        ...state,
        organizations: state.organizations.map(o => (o.id === orgId ? { ...o, lock: !o.lock } : o))
      });
      table.refresh();
      return;
    }

    const actionEl = target.closest<HTMLElement>("[data-action]");
    if (actionEl) {
      const row = actionEl.closest<HTMLElement>("[data-org-id]");
      const orgId = row?.dataset.orgId;
      const org = orgId ? currentSystemState().organizations.find(item => item.id === orgId) : undefined;
      const linkedFaction = org
        ? (factionLookup(sectorFactionsOf(controller), org.sectorFactionId) ??
          ensureSectorOrganization(controller, org))
        : undefined;
      const action = actionEl.dataset.action;
      if (action === "details" || action === "outposts") {
        if (orgId) openSystemOrganizationEditor(controller, orgId);
        return;
      }
      if (action === "remove") {
        if (!orgId) return;
        const model = controller.getState().system;
        const state = currentSystemState();
        const targetOrg = state.organizations.find(o => o.id === orgId);
        const mainWorldAnchor = model
          ? resolveMainWorldAnchor({ homeworldId: model.homeworldId, society: model.society })
          : (targetOrg?.anchor ?? { kind: "node" as const, nodeId: "" });
        commitState(removeSystemOrgSlice(state, orgId, mainWorldAnchor));
        if (Dialog.isOpen(detailsId)) Dialog.close(detailsId);
        table.refresh();
        return;
      }
      if (action === "color" && linkedFaction) {
        void Controllers.ColorPicker.open(linkedFaction.color ?? "#38bdf8", newColor => {
          linkedFaction.color = newColor;
          table.refresh();
        });
        return;
      }
      if (action === "icon" && linkedFaction) {
        void Controllers.IconPicker.open({
          current: linkedFaction.icon ?? "",
          onPick: icon => {
            if (icon) linkedFaction.icon = icon;
            table.refresh();
          }
        });
        return;
      }
      if (action === "locate" && orgId) {
        openSystemOrganizationEditor(controller, orgId);
        return;
      }
    }

    const openBtn = target.closest<HTMLElement>("[data-sys-org-open]");
    if (openBtn?.dataset.sysOrgOpen) {
      openSystemOrganizationEditor(controller, openBtn.dataset.sysOrgOpen);
      return;
    }

    const delBtn = target.closest<HTMLElement>("[data-sys-org-remove]");
    if (delBtn?.dataset.sysOrgRemove) {
      const orgId = delBtn.dataset.sysOrgRemove;
      const model = controller.getState().system;
      const state = currentSystemState();
      const targetOrg = state.organizations.find(o => o.id === orgId);
      const mainWorldAnchor = model
        ? resolveMainWorldAnchor({ homeworldId: model.homeworldId, society: model.society })
        : (targetOrg?.anchor ?? { kind: "node" as const, nodeId: "" });
      commitState(removeSystemOrgSlice(state, orgId, mainWorldAnchor));
      if (Dialog.isOpen(detailsId)) Dialog.close(detailsId);
      table.refresh();
    }
  };

  const onChange = (event: Event) => {
    const target = event.target as HTMLInputElement;
    if (target.matches("[data-sys-org-new-archetype]")) {
      const archetype = target.value ? resolveOrganizationArchetype(target.value, settingId()) : undefined;
      const packageSelect = container.querySelector<HTMLSelectElement>("[data-sys-org-new-package]");
      if (packageSelect) packageSelect.value = archetype?.startingPackageId ?? "";
      const note = container.querySelector<HTMLElement>("[data-sys-org-catalog-note]");
      if (note) {
        note.textContent = archetype?.description || defaultCatalogNote;
        note.title = archetype?.name ?? "";
      }
      return;
    }
    const actionEl = target.closest<HTMLElement>("[data-action]");
    if (actionEl) {
      const row = actionEl.closest<HTMLElement>("[data-org-id]");
      const orgId = row?.dataset.orgId;
      const org = orgId ? currentSystemState().organizations.find(item => item.id === orgId) : undefined;
      const linkedFaction = org
        ? (factionLookup(sectorFactionsOf(controller), org.sectorFactionId) ??
          ensureSectorOrganization(controller, org))
        : undefined;
      if (!org || !linkedFaction) return;
      const action = actionEl.dataset.action;
      const patchOrg = (patch: Partial<SystemOrganization>) => {
        const state = currentSystemState();
        commitState({
          ...state,
          organizations: state.organizations.map(item => (item.id === org.id ? { ...item, ...patch } : item))
        });
      };
      if (action === "rename") {
        const value = target.value.trim();
        if (!value) return;
        linkedFaction.name = value;
        patchOrg({ name: value });
        table.refresh();
      } else if (action === "category") {
        linkedFaction.category = target.value as Faction["category"];
        table.refresh();
      } else if (action === "allegiance") {
        linkedFaction.allegiance = target.value as Faction["allegiance"];
        patchOrg({ allegiance: linkedFaction.allegiance });
        table.refresh();
      } else if (action === "alignment") {
        linkedFaction.alignment = target.value as Faction["alignment"];
        patchOrg({ alignment: linkedFaction.alignment });
        table.refresh();
      } else if (action === "scale") {
        const scale = normalizeFactionScale(target.value);
        if (scale) {
          Factions.setScale(linkedFaction.i, scale);
          patchOrg({ scale });
          table.refresh();
        }
      } else if (action === "corruption") {
        Factions.setCorruption(linkedFaction.i, Number(target.value));
        table.refresh();
      } else if (action === "stability") {
        Factions.setStability(linkedFaction.i, Number(target.value));
        table.refresh();
      }
      return;
    }

    if (target.dataset.sysOrgLock) {
      const orgId = target.dataset.sysOrgLock;
      const state = currentSystemState();
      commitState({
        ...state,
        organizations: state.organizations.map(o => (o.id === orgId ? { ...o, lock: target.checked } : o))
      });
      table.refresh();
    }
  };

  const onRefresh = () => {
    populateCreateAnchors();
    table.refresh();
  };

  container.addEventListener("click", onClick);
  container.addEventListener("change", onChange);
  container.addEventListener("system:orgs-refresh", onRefresh);

  return {
    id: "factions",
    refresh: onRefresh,
    destroy: () => {
      container.removeEventListener("click", onClick);
      container.removeEventListener("change", onChange);
      container.removeEventListener("system:orgs-refresh", onRefresh);
    }
  };
}

const FACTION_TYPE_BY_TEMPLATE: Record<string, string> = {
  artisans_guild: "merchant_consortium",
  thieves_guild: "shadow_syndicate",
  cult: "heretical_cult",
  cabal: "arcane_college",
  entourage: "noble_league",
  mercenary_company: "mercenary_company",
  bounty_hunters: "adventurer_guild",
  hunting_party: "ranger_wardens",
  brute_squad: "monster_nest",
  megacorp: "megacorp",
  trade_league: "trade_league",
  research_institute: "research_institute",
  intelligence_agency: "intelligence_agency",
  labor_combine: "labor_combine",
  media_network: "media_network",
  colonial_company: "colonial_company",
  ai_collective: "ai_collective",
  xeno_order: "xeno_order",
  ai_order: "ai_order",
  rogue_trader: "rogue_trader",
  forge_cult: "forge_cult"
};

/** Every system organization edits the same Sector organization; create one when an old local record has no link. */
function ensureSectorOrganization(controller: AstralShellController, org: SystemOrganization): Faction | undefined {
  const existing = factionLookup(sectorFactionsOf(controller), org.sectorFactionId);
  if (existing) return existing;
  const state = controller.getState().system?.organizations;
  if (!state) return undefined;
  const sId = controller.getState().system?.society?.settingId;
  const burgId = activeBurgIdOf(controller);
  const burg = burgId ? pack.burgs?.[burgId] : undefined;
  const type = org.archetypeId ?? FACTION_TYPE_BY_TEMPLATE[org.templateId ?? ""] ?? "merchant_consortium";
  const archetype = resolveOrganizationArchetype(type, sId);
  const buildings = structuredClone(state.buildings.filter(item => org.buildingIds.includes(item.id)));
  const params: Partial<Faction> = {
    name: org.name,
    category: archetype?.category ?? "commercial",
    type,
    pfTemplateId: org.templateId,
    allegiance: org.allegiance ?? archetype?.defaultAllegiance ?? "autonomous",
    alignment: org.alignment ?? archetype?.defaultAlignment ?? "neutral",
    values: archetype?.defaultValues ? [...archetype.defaultValues] : ["honor"],
    expansionScope: archetype?.defaultExpansionScope ?? "state",
    sovereignAmbition: archetype?.sovereignAmbition ?? false,
    stateForm: archetype?.stateForm,
    stateRosterId: archetype?.stateRosterId,
    color: org.color,
    icon: org.icon ?? archetype?.icon,
    note: org.note,
    treasury: org.treasury?.gp ?? 0,
    influence: 30,
    scale: org.scale ?? archetype?.defaultScale ?? 10,
    ...(org.treasury ? { capital: structuredClone(org.treasury) } : {}),
    hq: {
      cell: burg?.cell ?? 0,
      ...(burgId !== undefined ? { burgId } : {}),
      fortified: false,
      secrecy: 0,
      teams: structuredClone(org.teams),
      buildings,
      managers: structuredClone(org.managers ?? [])
    }
  };
  const faction = controller.createSectorFaction(params) ?? Factions.add(params);
  const next = {
    ...state,
    organizations: state.organizations.map(item =>
      item.id === org.id ? { ...item, sectorFactionId: faction.i, sectorShare: 100, lock: true } : item
    )
  };
  controller.setSystemOrganizations(next);
  return faction;
}

/** Open the organization editor: linked orgs use the same Sector editor; local orgs use the slice editor. */
export function openSystemOrganizationEditor(
  controller: AstralShellController,
  orgId: string,
  initialTab: "overview" | "facilities" | "diplomacy" = "overview"
): void {
  const org = controller
    .getState()
    .system?.organizations?.organizations.find(item => item.id === orgId && !item.removed);
  if (!org) return;
  const faction = ensureSectorOrganization(controller, org);
  if (!faction) return;
  void Controllers.FactionsEditor.openOutpostsDialog(
    faction.i,
    initialTab === "facilities" ? "crews" : "outposts",
    controller.getState().system?.society?.settingId
  ).then(() => {
    findEl("factionOutpostsDialog")?.addEventListener(
      "dialog:close",
      () => {
        controller.syncSystemSectorOrgs?.();
        findEl(dialogId)?.dispatchEvent(new CustomEvent("system:orgs-refresh"));
      },
      { once: true }
    );
  });
}

/** Open the detailed 10x Pathfinder card dialog for one System Organization. */
export function openSystemOrganizationDetails(
  controller: AstralShellController,
  orgId: string,
  initialTab: "overview" | "facilities" | "diplomacy" = "overview"
): void {
  const model = controller.getState().system;
  const state = model?.organizations;
  const org = state?.organizations.find(o => o.id === orgId && !o.removed);
  if (!model || !state || !org) return;

  let activeTab = initialTab;
  Dialog.destroy(detailsId);
  (findEl("dialogs") ?? document.body).insertAdjacentHTML(
    "beforeend",
    `<div id="${detailsId}" class="dialog editorDialog"></div>`
  );
  const root = ensureEl(detailsId);

  const mutate = (fn: (draft: SystemDowntimeState) => void) => {
    const cur = controller.getState().system?.organizations;
    if (!cur) return;
    const draft: SystemDowntimeState = structuredClone(cur);
    const target = draft.organizations.find(o => o.id === orgId);
    if (target) target.lock = true;
    const prevFid = target?.sectorFactionId;
    fn(draft);
    for (const gid of new Set([prevFid, target?.sectorFactionId])) {
      if (gid === undefined) continue;
      const group = draft.organizations.filter(x => !x.removed && x.sectorFactionId === gid);
      if (!group.length) continue;
      const shares = computeSplitShares(
        group.map(x => {
          const xScale = x.scale ?? SCALE;
          const staff = x.teams.reduce((sum, tm) => {
            const td = getPfTeam(tm.teamId);
            return sum + (td ? td.sizePeople * xScale * (tm.count ?? 1) : 0);
          }, 0);
          return { staff, buildingCount: x.buildingIds.length };
        })
      );
      group.forEach((x, idx) => {
        x.sectorShare = shares[idx] ?? 100;
      });
    }
    controller.setSystemOrganizations(draft);
    render();
    // Keep overview table synced if open
    findEl(dialogId)?.dispatchEvent(new CustomEvent("system:orgs-refresh"));
  };

  const sId = (): string | undefined => controller.getState().system?.society?.settingId;

  const render = () => {
    const curModel = controller.getState().system;
    const curState = curModel?.organizations;
    const curOrg = curState?.organizations.find(o => o.id === orgId && !o.removed);
    if (!curModel || !curState || !curOrg) {
      Dialog.close(detailsId);
      return;
    }
    const s = sId();
    const orgScale = curOrg.scale ?? SCALE;
    const { breakdown, rollup } = systemOrganizationMetrics(curState, orgId);
    const activeOrgs = curState.organizations.filter(o => !o.removed);
    const descendants = descendantOrgIds(activeOrgs, orgId);
    const parentChoices = activeOrgs.filter(o => o.id !== orgId && !descendants.has(o.id));
    const sectorFactions = sectorFactionsOf(controller);
    const burgId = activeBurgIdOf(controller);
    const linkedFaction = factionLookup(sectorFactions, curOrg.sectorFactionId);
    const linkedSite = linkedFaction && burgId ? sectorSiteForBurg(linkedFaction, burgId) : undefined;
    const allocStatus =
      linkedFaction && linkedSite ? sectorOrgAllocationStatus(curState, linkedFaction, linkedSite.node) : undefined;
    const characters = (curModel.characters ?? []).filter(c => !c.removed && c.death === undefined);
    const facilityWord = scaleLabel("building_10", t("Facility"), s);
    const facilitiesWord = scaleLabel("buildings_10", t("Facilities"), s);
    const modulesWord = scaleLabel("rooms_10", t("Modules"), s);

    const linkedBuildings = curOrg.buildingIds
      .map(id => curState.buildings.find(b => b.id === id))
      .filter((b): b is SystemBuilding => Boolean(b));
    const availableBuildings = curState.buildings.filter(b => !curOrg.buildingIds.includes(b.id));
    const isSciFi = Boolean(curModel.society?.settingId && curModel.society.settingId !== "fantasy");

    const parentOptionsHtml = [
      `<option value="">${t("None (Root HQ)")}</option>`,
      ...parentChoices.map(
        p =>
          `<option value="${escapeHtml(p.id)}" ${curOrg.parentOrgId === p.id ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(describeSystemAnchor(p.anchor, curModel))})</option>`
      )
    ].join("");

    const managerRowsHtml = (curOrg.managers ?? [])
      .map((mgr: BurgManagerAssignment) => {
        const def = getPfManager(mgr.managerId);
        const charOpts = [
          `<option value="">${t("Template staff")}</option>`,
          ...characters.map(
            c =>
              `<option value="${escapeHtml(c.id)}" ${mgr.characterId === c.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`
          )
        ].join("");
        return `<tr>
        <td><select data-mgr-id="${escapeHtml(mgr.id)}" data-mgr-field="managerId">${MANAGERS.map(
          m =>
            `<option value="${m.id}" ${m.id === mgr.managerId ? "selected" : ""}>${escapeHtml(managerName(m.id, m.name, s))} (${moneyStr(m.wageGp * orgScale)}/${t("d")})</option>`
        ).join("")}</select></td>
        <td><select data-mgr-id="${escapeHtml(mgr.id)}" data-mgr-field="characterId">${charOpts}</select></td>
        <td><input type="text" data-mgr-id="${escapeHtml(mgr.id)}" data-mgr-field="customName" value="${escapeHtml(mgr.customName ?? "")}" placeholder="${escapeHtml(def ? managerName(def.id, def.name, s) : "")}" /></td>
        <td><button type="button" class="boTogglePill ${mgr.active ? "active" : ""}" data-detail-action="toggle-mgr" data-mgr-id="${escapeHtml(mgr.id)}">${mgr.active ? t("Active") : t("Inactive")}</button></td>
        <td><button type="button" class="icon-trash" data-detail-action="remove-mgr" data-mgr-id="${escapeHtml(mgr.id)}"></button></td>
      </tr>`;
      })
      .join("");

    const teamRowsHtml = curOrg.teams
      .map(team => {
        const def = getPfTeam(team.teamId);
        if (!def) return "";
        const contrib = breakdown.contributions.find(c => c.source === "team" && c.sourceId === team.id);
        const eff = contrib
          ? `+${contrib.modifier}${contrib.modifier < contrib.baseBonus ? ` (${t("halved")})` : ""}`
          : "—";
        const outOpts = [
          ...def.earningsTypes.map(
            type =>
              `<option value="${type}" ${!team.private && team.targetCapital === type ? "selected" : ""}>${escapeHtml(capitalLabel(type, s))}</option>`
          ),
          `<option value="private" ${team.private ? "selected" : ""}>${t("Private")}</option>`
        ].join("");
        const upgOpts = def.upgradesTo
          .map(uid => {
            const u = getPfTeam(uid);
            if (!u) return "";
            const delta = computeUpgradeDelta(def.createCost, u.createCost, def.timeDays, u.timeDays, orgScale);
            return `<option value="${u.id}">${escapeHtml(teamName(u.id, u.name, s))} (${formatCostStr(delta.createCost, s)})</option>`;
          })
          .join("");
        const teamCount = team.count ?? 1;
        const staffCount = Math.round(def.sizePeople * orgScale * teamCount);
        const baseCount = Math.round(def.sizePeople * teamCount * 10) / 10;
        return `<tr>
        <td>${escapeHtml(team.customName?.trim() || teamName(def.id, def.name, s))}</td>
        <td>${staffCount} (${baseCount})</td>
        <td><select data-team-id="${escapeHtml(team.id)}" data-team-field="output">${outOpts}</select></td>
        <td>${eff}</td>
        <td><select data-team-id="${escapeHtml(team.id)}" data-team-field="upgrade" ${upgOpts ? "" : "disabled"}><option value="">—</option>${upgOpts}</select></td>
        <td><button type="button" class="icon-trash" data-detail-action="remove-team" data-team-id="${escapeHtml(team.id)}"></button></td>
      </tr>`;
      })
      .join("");

    const treasury = curOrg.treasury ?? zeroCapitalPool();
    const treasuryHtml = CAPITAL_TYPES.map(
      type =>
        `<label>${escapeHtml(capitalLabel(type, s))} <input type="number" data-treasury="${type}" value="${treasury[type]}" step="1" /></label>`
    ).join("");

    const facilitiesHtml = linkedBuildings
      .map(b => {
        const bldTemplate = b.templateId ? getPfBuilding(b.templateId) : undefined;
        const bCost = buildingCreateCost(b, orgScale);
        const bBreak = computeBuildingBreakdown(activeOrgs, curState.buildings, b.id, orgScale);
        const shipIcon = isSciFi ? "🚀" : "🚢";
        const caravanIcon = isSciFi ? "🚚" : "🛞";
        const vehicleBadge = b.vehicle
          ? `<span class="boBadge">${b.vehicle.kind === "ship" ? shipIcon : caravanIcon} ${escapeHtml(vehicleKindLabel(b.vehicle.kind, b.vehicle.kind === "ship" ? t("Ship") : t("Caravan"), s))}</span>`
          : "";
        const vehicleStatus = b.vehicle
          ? `<select data-bld-id="${escapeHtml(b.id)}" data-bld-field="vehicleStatus">${(
              ["docked", "traveling", "away"] as const
            )
              .map(st => `<option value="${st}" ${b.vehicle?.status === st ? "selected" : ""}>${t(st)}</option>`)
              .join("")}</select>`
          : "";
        const roomRows = b.rooms
          .map(room => {
            const rd = getPfRoom(room.roomId);
            if (!rd) return "";
            const c = bBreak.contributions.find(item => item.source === "room" && item.sourceId === room.id);
            const eff = c ? `+${c.modifier}` : "—";
            const upgs = rd.upgradesTo
              .map(uid => {
                const u = getPfRoom(uid);
                if (!u) return "";
                const d = computeUpgradeDelta(rd.createCost, u.createCost, rd.timeDays, u.timeDays, orgScale);
                return `<option value="${u.id}">${escapeHtml(roomName(u.id, u.name, s))} (${formatCostStr(d.createCost, s)})</option>`;
              })
              .join("");
            return `<tr>
          <td>${escapeHtml(room.customName?.trim() || roomName(rd.id, rd.name, s))}</td>
          <td><select data-bld-id="${escapeHtml(b.id)}" data-room-id="${escapeHtml(room.id)}" data-room-field="output">${
            rd.earningsTypes.length
              ? rd.earningsTypes
                  .map(
                    tp =>
                      `<option value="${tp}" ${!room.private && room.targetCapital === tp ? "selected" : ""}>${escapeHtml(capitalLabel(tp, s))}</option>`
                  )
                  .join("")
              : `<option value="">${t("None")}</option>`
          }<option value="private" ${room.private ? "selected" : ""}>${t("Private")}</option></select></td>
          <td>
            <button type="button" class="boTogglePill ${room.furnished ? "active" : ""}" data-detail-action="room-aug" data-aug="furnished" data-bld-id="${escapeHtml(b.id)}" data-room-id="${escapeHtml(room.id)}" title="${t("Furnished +5")}">F</button>
            <button type="button" class="boTogglePill ${room.fortified ? "active" : ""}" data-detail-action="room-aug" data-aug="fortified" data-bld-id="${escapeHtml(b.id)}" data-room-id="${escapeHtml(room.id)}" title="${t("Fortified")}">D</button>
            <button type="button" class="boTogglePill broken ${room.broken ? "active" : ""}" data-detail-action="room-aug" data-aug="broken" data-bld-id="${escapeHtml(b.id)}" data-room-id="${escapeHtml(room.id)}" title="${t("Broken (halved)")}">B</button>
          </td>
          <td>${eff}</td>
          <td><select data-bld-id="${escapeHtml(b.id)}" data-room-id="${escapeHtml(room.id)}" data-room-field="upgrade" ${upgs ? "" : "disabled"}><option value="">—</option>${upgs}</select></td>
          <td><button type="button" class="icon-trash" data-detail-action="remove-room" data-bld-id="${escapeHtml(b.id)}" data-room-id="${escapeHtml(room.id)}"></button></td>
        </tr>`;
          })
          .join("");

        return `<div class="boCard">
        <div class="boBuildingHead">
          <div class="boBuildingIdentity">
            <input type="text" data-bld-id="${escapeHtml(b.id)}" data-bld-field="name" value="${escapeHtml(b.name)}" />
          </div>
          <div class="boBuildingMeta">
            ${vehicleBadge}${vehicleStatus}
            <span class="boMuted">${escapeHtml(bldTemplate ? buildingName(bldTemplate.id, bldTemplate.name, s) : facilityWord)}</span>
          </div>
          <div class="boBuildingActions">
            <button type="button" data-detail-action="unlink-bld" data-bld-id="${escapeHtml(b.id)}">${t("Unlink")}</button>
            <button type="button" class="icon-trash" data-detail-action="remove-bld" data-bld-id="${escapeHtml(b.id)}" title="${t("Destroy facility")}"></button>
          </div>
        </div>
        <div class="boBuildingFacts">
          <div class="boBuildingToggles">
            <button type="button" class="boTogglePill private ${b.private ? "active" : ""}" data-detail-action="toggle-bld-flag" data-flag="private" data-bld-id="${escapeHtml(b.id)}">${t("Private")}</button>
            <button type="button" class="boTogglePill broken ${b.broken ? "active" : ""}" data-detail-action="toggle-bld-flag" data-flag="broken" data-bld-id="${escapeHtml(b.id)}">${t("Broken")}</button>
          </div>
          <div>${b.rooms.length} ${escapeHtml(modulesWord)} · ${describeSystemAnchor(b.anchor, curModel)}</div>
          <div>${formatCostStr(bCost, s)}</div>
        </div>
        <table class="boTable">
          <thead><tr><th>${t("Module")}</th><th>${t("Output")}</th><th>${t("Aug")}</th><th>${t("Bonus")}</th><th>${t("Upgrade")}</th><th></th></tr></thead>
          <tbody>${roomRows}</tbody>
        </table>
        <div class="boQuickInline">
          <select data-add-room-select="${escapeHtml(b.id)}">${ROOMS.map(r => `<option value="${r.id}">${escapeHtml(roomName(r.id, r.name, s))} (+${r.earningsBonus})</option>`).join("")}</select>
          <button type="button" data-detail-action="add-room" data-bld-id="${escapeHtml(b.id)}">${t("+ Add")}</button>
        </div>
      </div>`;
      })
      .join("");

    const bldStructures = BUILDINGS.filter(b => !b.vehicleKind);
    const bldShips = BUILDINGS.filter(b => b.vehicleKind === "ship");
    const bldCaravans = BUILDINGS.filter(b => b.vehicleKind === "caravan");
    const bldOpt = (list: typeof BUILDINGS) =>
      list
        .map(
          b =>
            `<option value="${b.id}">${escapeHtml(buildingName(b.id, b.name, s))} · ${moneyStr(b.referenceCost.gp * orgScale)}</option>`
        )
        .join("");

    const rivals = activeOrgs.filter(o => o.id !== orgId && !o.parentOrgId);

    const sectorOptionsHtml = [
      `<option value="">${t("None (System Local)")}</option>`,
      ...sectorFactions.map(
        f => `<option value="${f.i}" ${curOrg.sectorFactionId === f.i ? "selected" : ""}>${escapeHtml(f.name)}</option>`
      )
    ].join("");

    root.innerHTML = /* html */ `
      <div class="boSummary">
        <strong>${escapeHtml(curOrg.name)}</strong>
        <div>${t("{{scale}}× Scale", { scale: orgScale })} · ${breakdown.headcount} ${t("staff")}${rollup.branchCount ? ` · <strong>${rollup.headcount}</strong> ${t("total across {{n}} branches", { n: rollup.branchCount })}` : ""}</div>
        <div class="boSummaryRight"><span class="boBadge good">${moneyStr(breakdown.netTake10GpPerDay)}/${t("day")}</span></div>
      </div>
      <div class="dialogTabs">
        <button type="button" class="tabBtn ${activeTab === "overview" ? "active" : ""}" data-detail-tab="overview">${t("Overview & Teams")}</button>
        <button type="button" class="tabBtn ${activeTab === "facilities" ? "active" : ""}" data-detail-tab="facilities">${escapeHtml(facilitiesWord)} (${linkedBuildings.length})</button>
        <button type="button" class="tabBtn ${activeTab === "diplomacy" ? "active" : ""}" data-detail-tab="diplomacy">${t("Diplomacy")}</button>
      </div>
      <div style="max-height: calc(80vh - 9em); overflow-y: auto; padding-right: 4px;">
        <div style="${activeTab === "overview" ? "" : "display:none"}">
          <div class="boCard">
            <div class="boRow">
              <label>${t("Name")} <input type="text" data-org-field="name" value="${escapeHtml(curOrg.name)}" /></label>
              <label>${t("Color")} <input type="color" data-org-field="color" value="${escapeHtml(curOrg.color ?? "#38bdf8")}" /></label>
              <label>${t("Icon")} <input type="text" data-org-field="icon" value="${escapeHtml(curOrg.icon ?? "★")}" style="width:3.5em" /></label>
              <label>${t("Allegiance")} <select data-org-field="allegiance">${ALLEGIANCES.map(a => `<option value="${a}" ${curOrg.allegiance === a ? "selected" : ""}>${a}</option>`).join("")}</select></label>
            </div>
            <div class="boRow">
              <label style="flex:1 1 15em;">${t("Anchor")} <select data-org-field="anchor">${renderAnchorSelectOptions(controller, serializeSystemAnchor(curOrg.anchor))}</select></label>
              <label style="flex:1 1 15em;">${t("Parent HQ")} <select data-org-field="parentOrgId">${parentOptionsHtml}</select></label>
              <button type="button" class="boTogglePill private ${curOrg.private ? "active" : ""}" data-detail-action="toggle-org-private">${t("Private")}</button>
            </div>
            <div class="boRow" style="align-items:center;">
              <label style="flex:1 1 16em;">${t("Parent")} <select data-org-field="sectorFactionId">${sectorOptionsHtml}</select></label>
              ${
                curOrg.sectorFactionId !== undefined
                  ? `<span class="boBadge" data-sys-org-share-badge title="${escapeHtml(t("Computed from allocated manpower & buildings"))}">${t("Split")}: ${rn(curOrg.sectorShare ?? 100, 1)}%</span>${
                      allocStatus
                        ? allocStatus.valid
                          ? `<span class="boBadge good">✓ ${t("Balanced")}</span>`
                          : `<span class="boBadge warn">⚠ ${allocStatus.allocatedStaff}/${allocStatus.requiredStaff} ${t("staff")} · ${allocStatus.allocatedBuildings}/${allocStatus.requiredBuildings} ${t("fac.")}</span>`
                        : ""
                    }${
                      linkedSite
                        ? `<button type="button" class="astral-btn" data-detail-action="open-split">${t("Split Across Locations")}</button>`
                        : ""
                    }`
                  : `<span class="boMuted">${t("System-local organization")}</span>`
              }
            </div>
            <textarea class="boOrgNote" data-org-field="note" placeholder="${t("Organization dossier notes")}">${escapeHtml(curOrg.note ?? "")}</textarea>
            <div class="boMuted" style="text-align:right">${t("Create Cost")}: ${formatCostStr(organizationCreateCost(curOrg, orgScale), s)}</div>
          </div>

          <div class="boCard">
            <div class="boIncomeTitle">${t("Teams ({{scale}}× Personnel)", { scale: orgScale })} ${breakdown.hasBuilding ? "" : `<span class="boBadge warn">${t("No linked facility — output halved")}</span>`}</div>
            <table class="boTable">
              <thead><tr><th>${t("Team")}</th><th>${t("Headcount")}</th><th>${t("Output")}</th><th>${t("Earnings")}</th><th>${t("Upgrade")}</th><th></th></tr></thead>
              <tbody>${teamRowsHtml || `<tr><td colspan="6" class="boMuted">${t("No teams")}</td></tr>`}</tbody>
            </table>
            <div class="boQuickInline">
              <select data-add-team-select>${TEAMS.map(tm => `<option value="${tm.id}">${escapeHtml(teamName(tm.id, tm.name, s))} (+${tm.earningsBonus})</option>`).join("")}</select>
              <button type="button" data-detail-action="add-team">${t("+ Add Team")}</button>
            </div>
          </div>

          <div class="boManagersCard">
            <div class="boIncomeTitle">${t("Managers & Character Leads")}</div>
            <table class="boTable boManagersTable">
              <thead><tr><th>${t("Role")}</th><th>${t("Assigned Character")}</th><th>${t("Alias")}</th><th>${t("Status")}</th><th></th></tr></thead>
              <tbody>${managerRowsHtml || `<tr><td colspan="5" class="boMuted">${t("No managers")}</td></tr>`}</tbody>
            </table>
            <div class="boManagerAdd">
              <select data-add-mgr-select>${MANAGERS.map(m => `<option value="${m.id}">${escapeHtml(managerName(m.id, m.name, s))} (${moneyStr(m.wageGp * orgScale)}/${t("d")})</option>`).join("")}</select>
              <button type="button" data-detail-action="add-mgr">${t("+ Add Manager")}</button>
            </div>
          </div>

          <div class="boTreasuryRow"><strong>${t("Treasury")}:</strong>${treasuryHtml}</div>
          <div class="boIncomeCard">
            <div class="boIncomeTitle">${t("Take 10 Output")}: ${moneyStr(breakdown.take10GpPerDay)}/${t("d")} − ${moneyStr(breakdown.dailyManagerWageGp)}/${t("d")} ${t("wages")} = <strong>${moneyStr(breakdown.netTake10GpPerDay)}/${t("d")}</strong></div>
          </div>
        </div>

        <div style="${activeTab === "facilities" ? "" : "display:none"}">
          <div class="boQuick">
            <select data-new-bld-template>
              <option value="">${t("Custom")} ${escapeHtml(facilityWord)}</option>
              <optgroup label="${t("Structures")}">${bldOpt(bldStructures)}</optgroup>
              ${bldShips.length ? `<optgroup label="${escapeHtml(vehicleKindLabel("ships", t("Ships"), s))}">${bldOpt(bldShips)}</optgroup>` : ""}
              ${bldCaravans.length ? `<optgroup label="${escapeHtml(vehicleKindLabel("caravans", t("Caravans"), s))}">${bldOpt(bldCaravans)}</optgroup>` : ""}
            </select>
            <button type="button" class="astral-btn astral-btn--primary" data-detail-action="create-bld">${t("+ Construct {{item}}", { item: facilityWord })}</button>
            ${
              availableBuildings.length
                ? `<select data-link-bld-select><option value="">${t("Link existing...")}</option>${availableBuildings.map(b => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`).join("")}</select><button type="button" data-detail-action="link-bld">${t("Link")}</button>`
                : ""
            }
          </div>
          ${facilitiesHtml || `<div class="boEmpty">${t("No linked facilities. Teams earn half until linked to a facility.")}</div>`}
        </div>

        <div style="${activeTab === "diplomacy" ? "" : "display:none"}">
          <div class="boCard">
            <div class="boIncomeTitle">${t("Inter-Organization Relations")}</div>
            <table class="boTable">
              <thead><tr><th>${t("Organization")}</th><th>${t("Anchor")}</th><th>${t("Relation")}</th></tr></thead>
              <tbody>${
                rivals.length
                  ? rivals
                      .map(r => {
                        const rel = curOrg.relations?.[r.id] ?? "Neutral";
                        return `<tr>
                          <td>${escapeHtml(r.name)}</td>
                          <td>${escapeHtml(describeSystemAnchor(r.anchor, curModel))}</td>
                          <td><select data-rel-org="${escapeHtml(r.id)}">${RELATIONS.map(rv => `<option value="${rv}" ${rel === rv ? "selected" : ""}>${rv}</option>`).join("")}</select></td>
                        </tr>`;
                      })
                      .join("")
                  : `<tr><td colspan="3" class="boMuted">${t("No other root organizations in system")}</td></tr>`
              }</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  };

  root.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const tabBtn = target.closest<HTMLElement>("[data-detail-tab]");
    if (tabBtn?.dataset.detailTab) {
      activeTab = tabBtn.dataset.detailTab as typeof activeTab;
      render();
      return;
    }
    const act = target.closest<HTMLElement>("[data-detail-action]");
    if (!act?.dataset.detailAction) return;
    const action = act.dataset.detailAction;
    const bldId = act.dataset.bldId;
    const roomId = act.dataset.roomId;
    const teamId = act.dataset.teamId;
    const mgrId = act.dataset.mgrId;

    if (action === "open-split") {
      const fid = controller.getState().system?.organizations?.organizations.find(x => x.id === orgId)?.sectorFactionId;
      if (fid !== undefined) openSplitSectorOrgDialog(controller, fid);
    } else if (action === "toggle-org-private") {
      mutate(draft => {
        const o = draft.organizations.find(x => x.id === orgId);
        if (o) o.private = !o.private;
      });
    } else if (action === "add-team") {
      const sel = root.querySelector<HTMLSelectElement>("[data-add-team-select]")?.value;
      if (sel) {
        mutate(draft => {
          const o = draft.organizations.find(x => x.id === orgId);
          if (o) o.teams.push(createTeamInstance(o.teams, sel));
        });
      }
    } else if (action === "remove-team" && teamId) {
      mutate(draft => {
        const o = draft.organizations.find(x => x.id === orgId);
        if (o) o.teams = o.teams.filter(tm => tm.id !== teamId);
      });
    } else if (action === "add-mgr") {
      const sel = root.querySelector<HTMLSelectElement>("[data-add-mgr-select]")?.value;
      if (sel) {
        mutate(draft => {
          const o = draft.organizations.find(x => x.id === orgId);
          if (!o) return;
          o.managers ??= [];
          o.managers.push({ id: nextDowntimeId("m", o.managers), managerId: sel, active: true });
        });
      }
    } else if (action === "toggle-mgr" && mgrId) {
      mutate(draft => {
        const m = draft.organizations.find(x => x.id === orgId)?.managers?.find(x => x.id === mgrId);
        if (m) m.active = !m.active;
      });
    } else if (action === "remove-mgr" && mgrId) {
      mutate(draft => {
        const o = draft.organizations.find(x => x.id === orgId);
        if (o?.managers) o.managers = o.managers.filter(x => x.id !== mgrId);
      });
    } else if (action === "create-bld") {
      const tmplId = root.querySelector<HTMLSelectElement>("[data-new-bld-template]")?.value || undefined;
      mutate(draft => {
        const o = draft.organizations.find(x => x.id === orgId);
        if (!o) return;
        const tpl = tmplId ? getPfBuilding(tmplId) : undefined;
        const b: SystemBuilding = {
          id: nextDowntimeId("sys-bld-", draft.buildings),
          name: tpl ? buildingName(tpl.id, tpl.name, sId()) : scaleLabel("building_10", t("Facility"), sId()),
          ...(tpl ? { templateId: tpl.id } : {}),
          anchor: o.anchor,
          rooms: []
        };
        if (tpl?.vehicleKind) {
          b.vehicle = { kind: tpl.vehicleKind, status: "docked", currentNodeId: resolveAnchorNodeId(o.anchor) };
        }
        for (const r of tpl?.rooms ?? []) {
          for (let k = 0; k < r.count; k++) b.rooms.push(createRoomInstance(b.rooms, r.roomId, r));
        }
        draft.buildings.push(b);
        o.buildingIds.push(b.id);
      });
    } else if (action === "link-bld") {
      const id = root.querySelector<HTMLSelectElement>("[data-link-bld-select]")?.value;
      if (id) {
        mutate(draft => {
          const o = draft.organizations.find(x => x.id === orgId);
          if (o && !o.buildingIds.includes(id)) o.buildingIds.push(id);
        });
      }
    } else if (action === "unlink-bld" && bldId) {
      mutate(draft => {
        const o = draft.organizations.find(x => x.id === orgId);
        if (o) o.buildingIds = o.buildingIds.filter(id => id !== bldId);
      });
    } else if (action === "remove-bld" && bldId) {
      mutate(draft => {
        draft.buildings = draft.buildings.filter(b => b.id !== bldId);
        draft.organizations.forEach(o => {
          o.buildingIds = o.buildingIds.filter(id => id !== bldId);
        });
      });
    } else if (action === "toggle-bld-flag" && bldId) {
      const flag = act.dataset.flag as "private" | "broken" | undefined;
      if (flag) {
        mutate(draft => {
          const b = draft.buildings.find(x => x.id === bldId);
          if (b) b[flag] = !b[flag];
        });
      }
    } else if (action === "add-room" && bldId) {
      const rid = root.querySelector<HTMLSelectElement>(`[data-add-room-select="${bldId}"]`)?.value;
      if (rid) {
        mutate(draft => {
          const b = draft.buildings.find(x => x.id === bldId);
          if (b) b.rooms.push(createRoomInstance(b.rooms, rid));
        });
      }
    } else if (action === "remove-room" && bldId && roomId) {
      mutate(draft => {
        const b = draft.buildings.find(x => x.id === bldId);
        if (b) b.rooms = b.rooms.filter(r => r.id !== roomId);
      });
    } else if (action === "room-aug" && bldId && roomId) {
      const aug = act.dataset.aug as "furnished" | "fortified" | "broken" | undefined;
      if (aug) {
        mutate(draft => {
          const r = draft.buildings.find(x => x.id === bldId)?.rooms.find(x => x.id === roomId);
          if (r) r[aug] = !r[aug];
        });
      }
    }
  });

  root.addEventListener("change", event => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (target.dataset.orgField) {
      const f = target.dataset.orgField;
      mutate(draft => {
        const o = draft.organizations.find(x => x.id === orgId);
        if (!o) return;
        if (f === "name" && target.value.trim()) o.name = target.value.trim();
        else if (f === "color") o.color = target.value;
        else if (f === "icon") o.icon = target.value;
        else if (f === "allegiance") o.allegiance = target.value as FactionAllegiance;
        else if (f === "note") o.note = target.value.trim() || undefined;
        else if (f === "parentOrgId") o.parentOrgId = target.value || undefined;
        else if (f === "sectorFactionId") {
          const prevFid = o.sectorFactionId;
          const nextFid = target.value ? Number(target.value) : undefined;
          if (nextFid !== undefined && Number.isFinite(nextFid)) {
            o.sectorFactionId = nextFid;
          } else {
            delete o.sectorFactionId;
            delete o.sectorShare;
          }
          for (const gid of new Set([prevFid, o.sectorFactionId])) {
            if (gid === undefined) continue;
            const group = draft.organizations.filter(x => !x.removed && x.sectorFactionId === gid);
            if (!group.length) continue;
            const shares = computeSplitShares(
              group.map(x => {
                const xScale = x.scale ?? SCALE;
                const staff = x.teams.reduce((sum, tm) => {
                  const td = getPfTeam(tm.teamId);
                  return sum + (td ? td.sizePeople * xScale * (tm.count ?? 1) : 0);
                }, 0);
                return { staff, buildingCount: x.buildingIds.length };
              })
            );
            group.forEach((x, idx) => {
              x.sectorShare = shares[idx] ?? 100;
            });
          }
        } else if (f === "anchor") {
          const parsed = parseSystemAnchor(target.value);
          if (parsed) o.anchor = parsed;
        }
      });
    } else if (target.dataset.treasury) {
      const res = target.dataset.treasury as DowntimeCapitalType;
      const val = (target as HTMLInputElement).valueAsNumber;
      if (Number.isFinite(val)) {
        mutate(draft => {
          const o = draft.organizations.find(x => x.id === orgId);
          if (!o) return;
          o.treasury ??= zeroCapitalPool();
          o.treasury[res] = val;
        });
      }
    } else if (target.dataset.mgrId && target.dataset.mgrField) {
      const mgrId = target.dataset.mgrId;
      const field = target.dataset.mgrField;
      mutate(draft => {
        const m = draft.organizations.find(x => x.id === orgId)?.managers?.find(x => x.id === mgrId);
        if (!m) return;
        if (field === "managerId" && target.value) m.managerId = target.value;
        else if (field === "customName") m.customName = target.value.trim() || undefined;
        else if (field === "characterId") m.characterId = target.value || undefined;
      });
    } else if (target.dataset.teamId && target.dataset.teamField) {
      const teamId = target.dataset.teamId;
      const field = target.dataset.teamField;
      mutate(draft => {
        const tm = draft.organizations.find(x => x.id === orgId)?.teams.find(x => x.id === teamId);
        if (!tm) return;
        if (field === "output") {
          if (target.value === "private") tm.private = true;
          else {
            tm.private = false;
            tm.targetCapital = target.value as DowntimeCapitalType;
          }
        } else if (field === "upgrade" && target.value) {
          const u = getPfTeam(target.value);
          if (u) {
            tm.teamId = u.id;
            if (!u.earningsTypes.includes(tm.targetCapital)) tm.targetCapital = u.earningsTypes[0] ?? "gp";
          }
        }
      });
    } else if (target.dataset.bldId && target.dataset.roomId && target.dataset.roomField) {
      const { bldId, roomId, roomField } = target.dataset;
      mutate(draft => {
        const r = draft.buildings.find(x => x.id === bldId)?.rooms.find(x => x.id === roomId);
        if (!r) return;
        if (roomField === "output") {
          if (target.value === "private") r.private = true;
          else {
            r.private = false;
            if (target.value) r.targetCapital = target.value as DowntimeCapitalType;
          }
        } else if (roomField === "upgrade" && target.value) {
          const u = getPfRoom(target.value);
          if (u) {
            r.roomId = u.id;
            if (!u.earningsTypes.includes(r.targetCapital)) r.targetCapital = u.earningsTypes[0] ?? "gp";
          }
        }
      });
    } else if (target.dataset.bldId && target.dataset.bldField) {
      const { bldId, bldField } = target.dataset;
      mutate(draft => {
        const b = draft.buildings.find(x => x.id === bldId);
        if (!b) return;
        if (bldField === "name" && target.value.trim()) b.name = target.value.trim();
        else if (bldField === "vehicleStatus" && b.vehicle) b.vehicle.status = target.value as BurgVehicleStatus;
      });
    } else if (target.dataset.relOrg) {
      const rivalId = target.dataset.relOrg;
      mutate(draft => {
        const o = draft.organizations.find(x => x.id === orgId);
        if (!o) return;
        o.relations ??= {};
        o.relations[rivalId] = target.value as FactionRelation;
      });
    }
  });

  render();
  Dialog.open(detailsId, {
    title: org.name,
    width: "90vw",
    minWidth: 640,
    maxWidth: Math.round((window.innerWidth || 1200) * 0.95),
    height: "auto",
    maxHeight: Math.round((window.innerHeight || 800) * 0.9),
    resizable: true,
    position: DIALOG_POSITION,
    onClose: () => Dialog.destroy(detailsId)
  });
}

/** Open the validated manpower + building split dialog for a Sector Organization's HQ/outpost in this system. */
export function openSplitSectorOrgDialog(controller: AstralShellController, factionId: number): void {
  const model = controller.getState().system;
  const burgId = activeBurgIdOf(controller);
  const faction = factionLookup(sectorFactionsOf(controller), factionId);
  const site = faction && burgId ? sectorSiteForBurg(faction, burgId) : undefined;
  if (!model || !burgId || !faction || !site) return;

  const scale = normalizeFactionScale(faction.scale) ?? defaultFactionScale();
  const targets = sectorSiteTeamTargets(site.node, scale);
  const secBlds = nodeBuildings(site.node).map((b, idx) => ({
    id: `sec-bld-${faction.i}-${idx + 1}`,
    name: b.name
  }));
  const mainWorldAnchor = resolveMainWorldAnchor({ homeworldId: model.homeworldId, society: model.society });
  const patronPolityId = model.society?.bodies[resolveAnchorNodeId(mainWorldAnchor)]?.polities[0]?.id;

  const currentOrgs = (model.organizations?.organizations ?? []).filter(
    o => !o.removed && o.sectorFactionId === factionId
  );

  const rows: SectorOrgSplitRow[] = currentOrgs.length
    ? currentOrgs.map(slice => {
        const teamStaff: Record<string, number> = {};
        const usedTeamIndices = new Set<number>();
        for (const target of targets) {
          const matchIdx = slice.teams.findIndex(
            (tm, ti) =>
              !usedTeamIndices.has(ti) &&
              tm.teamId === target.teamId &&
              tm.targetCapital === target.targetCapital &&
              Boolean(tm.private) === Boolean(target.private)
          );
          if (matchIdx >= 0) {
            usedTeamIndices.add(matchIdx);
            teamStaff[target.key] = Math.round(target.unitSize * (slice.teams[matchIdx]!.count ?? 1));
          } else {
            teamStaff[target.key] = 0;
          }
        }
        const matchedBlds = slice.buildingIds.filter(bid => secBlds.some(sb => sb.id === bid));
        return {
          anchor: structuredClone(slice.anchor),
          teamStaff,
          buildingIds: matchedBlds
        };
      })
    : [
        {
          anchor: structuredClone(mainWorldAnchor),
          teamStaff: Object.fromEntries(targets.map(tg => [tg.key, tg.totalStaff])),
          buildingIds: secBlds.map(b => b.id)
        }
      ];

  // If existing slices had no matched sec-bld-* ids (e.g. manually relinked), seed all buildings onto row 0.
  if (secBlds.length > 0 && rows.every(r => r.buildingIds.length === 0) && currentOrgs.length === 1) {
    rows[0]!.buildingIds = secBlds.map(b => b.id);
  }

  Dialog.destroy(splitDialogId);
  (findEl("dialogs") ?? document.body).insertAdjacentHTML(
    "beforeend",
    `<div id="${splitDialogId}" class="dialog editorDialog"></div>`
  );
  const root = ensureEl(splitDialogId);

  const anchorOptions = () =>
    collectSystemAnchorOptions({
      society: model.society,
      bodies: model.bodies,
      belts: model.belts,
      structures: model.structures
    });

  const validateNow = () =>
    validateSectorOrgSplit(
      targets,
      secBlds.map(b => ({ id: b.id, name: b.name })),
      rows
    );

  const syncValidationDom = () => {
    const v = validateNow();
    rows.forEach((_, idx) => {
      const el = root.querySelector<HTMLElement>(`[data-split-share="${idx}"]`);
      if (el) el.textContent = `${v.computedShares[idx] ?? 0}%`;
    });
    const banner = root.querySelector<HTMLElement>("[data-split-validation]");
    if (banner) banner.innerHTML = renderValidationHtml(v);
    const applyBtn = root.querySelector<HTMLButtonElement>('[data-split-action="apply"]');
    if (applyBtn) applyBtn.disabled = !v.valid;
  };

  const renderValidationHtml = (v: ReturnType<typeof validateNow>) => {
    const chips = v.teamSummary
      .map(
        item =>
          `<span class="boBadge ${item.delta === 0 ? "good" : "warn"}">${escapeHtml(item.name)}: ${item.allocated}/${item.required}</span>`
      )
      .join(" ");
    const bldChip = `<span class="boBadge ${v.buildingSummary.duplicates.length === 0 && v.buildingSummary.missing.length === 0 ? "good" : "warn"}">${t("Buildings")}: ${v.buildingSummary.assignedCount}/${v.buildingSummary.requiredCount}</span>`;
    const msg = v.valid
      ? `<div class="boBadge good">✓ ${t("Balanced — ready to apply (computed shares sum to 100%)")}</div>`
      : `<div style="color:#fca5a5;font-size:0.9em;display:flex;flex-direction:column;gap:2px;">${v.errors
          .map(err => `<div>⚠ ${escapeHtml(err)}</div>`)
          .join("")}</div>`;
    return `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;">${chips} ${bldChip}</div>${msg}`;
  };

  const render = () => {
    const v = validateNow();
    const totalReqStaff = targets.reduce((s, tg) => s + tg.totalStaff, 0);
    const colHeaderTeams = targets
      .map(
        tg =>
          `<th>${escapeHtml(tg.name)}<div class="boMuted" style="font-weight:400;font-size:0.85em;">${t("Req")}: ${tg.totalStaff}</div></th>`
      )
      .join("");

    const rowsHtml = rows
      .map((row, idx) => {
        const anchorSelect = `<select data-split-row="${idx}" data-split-anchor>${renderAnchorSelectOptions(controller, serializeSystemAnchor(row.anchor))}</select>`;
        const teamCells = targets
          .map(
            tg =>
              `<td><input type="number" min="0" step="1" data-split-row="${idx}" data-split-team="${escapeHtml(tg.key)}" value="${row.teamStaff[tg.key] ?? 0}" style="width:5.5em;" /></td>`
          )
          .join("");
        const bldCell = secBlds.length
          ? `<div style="display:flex;flex-wrap:wrap;gap:4px;">${secBlds
              .map(b => {
                const checked = row.buildingIds.includes(b.id);
                return `<label class="boTogglePill ${checked ? "active" : ""}" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" class="native" data-split-row="${idx}" data-split-bld="${escapeHtml(b.id)}" ${checked ? "checked" : ""} />${escapeHtml(b.name)}</label>`;
              })
              .join("")}</div>`
          : `<span class="boMuted">—</span>`;
        return `<tr data-split-tr="${idx}">
          <td>${anchorSelect}</td>
          ${teamCells}
          <td>${bldCell}</td>
          <td><strong data-split-share="${idx}">${v.computedShares[idx] ?? 0}%</strong></td>
          <td><button type="button" class="icon-trash" data-split-action="remove-row" data-split-row="${idx}" ${rows.length <= 1 ? "disabled" : ""} title="${t("Remove location")}"></button></td>
        </tr>`;
      })
      .join("");

    root.innerHTML = /* html */ `
      <div class="boSummary">
        <strong>${escapeHtml(faction.name)}</strong>
        <div>${site.isHq ? t("HQ") : t("Outpost")} · ${t("{{scale}}× Scale", { scale })} · ${totalReqStaff} ${t("required staff")} · ${secBlds.length} ${t("buildings")}</div>
        <div class="boSummaryRight"><span class="boMuted">${t("Split % is computed from manpower & buildings")}</span></div>
      </div>
      <div class="boCard" style="max-height:58vh;overflow:auto;">
        <table class="boTable" style="width:100%;">
          <thead>
            <tr>
              <th>${t("Location")}</th>
              ${colHeaderTeams}
              <th>${t("Buildings")}</th>
              <th>${t("Split %")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
          <button type="button" data-split-action="add-row">${t("+ Add Location")}</button>
          <button type="button" data-split-action="balance-main">${t("Remainder → Main World")}</button>
          <button type="button" data-split-action="remerge">${t("Re-merge to Main World")}</button>
        </div>
      </div>
      <div class="boCard" data-split-validation>${renderValidationHtml(v)}</div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
        <button type="button" data-split-action="cancel">${t("Cancel")}</button>
        <button type="button" class="astral-btn astral-btn--primary" data-split-action="apply" ${v.valid ? "" : "disabled"}>${t("Apply Split")}</button>
      </div>
    `;
  };

  root.addEventListener("input", event => {
    const target = event.target as HTMLInputElement;
    if (target.dataset.splitTeam !== undefined && target.dataset.splitRow !== undefined) {
      const rowIdx = Number(target.dataset.splitRow);
      const key = target.dataset.splitTeam;
      if (rows[rowIdx]) {
        rows[rowIdx]!.teamStaff[key] = Math.max(0, Math.round(Number(target.value) || 0));
        syncValidationDom();
      }
    }
  });

  root.addEventListener("change", event => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    if (target.dataset.splitAnchor !== undefined && target.dataset.splitRow !== undefined) {
      const rowIdx = Number(target.dataset.splitRow);
      const parsed = parseSystemAnchor(target.value);
      if (rows[rowIdx] && parsed) rows[rowIdx]!.anchor = parsed;
      render();
    } else if (target.dataset.splitBld !== undefined && target.dataset.splitRow !== undefined) {
      const rowIdx = Number(target.dataset.splitRow);
      const bid = target.dataset.splitBld;
      const row = rows[rowIdx];
      if (!row) return;
      const checked = (target as HTMLInputElement).checked;
      if (checked) {
        if (!row.buildingIds.includes(bid)) row.buildingIds.push(bid);
      } else {
        row.buildingIds = row.buildingIds.filter(id => id !== bid);
      }
      render();
    }
  });

  root.addEventListener("click", event => {
    const target = event.target as HTMLElement;
    const act = target.closest<HTMLElement>("[data-split-action]");
    if (!act?.dataset.splitAction) return;
    const action = act.dataset.splitAction;

    if (action === "cancel") {
      Dialog.close(splitDialogId);
    } else if (action === "add-row") {
      const opts = anchorOptions();
      const used = new Set(rows.map(r => serializeSystemAnchor(r.anchor)));
      const nextOpt = opts.find(o => !used.has(o.value));
      rows.push({
        anchor: nextOpt ? nextOpt.anchor : structuredClone(mainWorldAnchor),
        teamStaff: Object.fromEntries(targets.map(tg => [tg.key, 0])),
        buildingIds: []
      });
      render();
    } else if (action === "remove-row") {
      const rowIdx = Number(act.dataset.splitRow);
      if (rows.length > 1 && rowIdx >= 0 && rowIdx < rows.length) {
        rows.splice(rowIdx, 1);
        render();
      }
    } else if (action === "balance-main") {
      if (!rows.length) return;
      for (const tg of targets) {
        const otherSum = rows.slice(1).reduce((s, r) => s + (r.teamStaff[tg.key] ?? 0), 0);
        rows[0]!.teamStaff[tg.key] = Math.max(0, tg.totalStaff - otherSum);
      }
      const otherBlds = new Set(rows.slice(1).flatMap(r => r.buildingIds));
      rows[0]!.buildingIds = secBlds.map(b => b.id).filter(id => !otherBlds.has(id));
      render();
    } else if (action === "remerge") {
      const curState = controller.getState().system?.organizations ?? { organizations: [], buildings: [] };
      const nextState = remergeSectorOrgSplit(curState, {
        faction,
        node: site.node,
        mainWorldAnchor,
        patronPolityId,
        settingId: model.society?.settingId
      });
      controller.setSystemOrganizations(nextState);
      Dialog.close(splitDialogId);
      findEl(dialogId)?.dispatchEvent(new CustomEvent("system:orgs-refresh"));
      if (Dialog.isOpen(detailsId)) Dialog.close(detailsId);
    } else if (action === "apply") {
      const v = validateNow();
      if (!v.valid) return;
      const curState = controller.getState().system?.organizations ?? { organizations: [], buildings: [] };
      const nextState = applySectorOrgSplit(curState, {
        faction,
        node: site.node,
        scale,
        rows,
        patronPolityId,
        settingId: model.society?.settingId
      });
      controller.setSystemOrganizations(nextState);
      Dialog.close(splitDialogId);
      findEl(dialogId)?.dispatchEvent(new CustomEvent("system:orgs-refresh"));
      if (Dialog.isOpen(detailsId)) Dialog.close(detailsId);
    }
  });

  render();
  Dialog.open(splitDialogId, {
    title: t("Split {{name}} Across Locations", { name: faction.name }),
    width: 820,
    minWidth: 540,
    height: "auto",
    position: DIALOG_POSITION,
    onClose: () => Dialog.destroy(splitDialogId)
  });
}

// Re-export under legacy Factions names so callers stay succinct during migration.
export const openSystemFactionsEditor = openSystemOrganizationsEditor;
export const mountSystemFactionsEditorPanel = mountSystemOrganizationsEditorPanel;
export const openSystemFactionDetails = openSystemOrganizationDetails;
