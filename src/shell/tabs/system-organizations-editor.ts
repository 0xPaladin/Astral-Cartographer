import {
  getPfBuilding,
  getPfManager,
  getPfOrganization,
  getPfRoom,
  getPfTeam,
  PF_BUILDINGS_CATALOG,
  PF_MANAGERS_CATALOG,
  PF_ORGANIZATIONS_CATALOG,
  PF_ROOMS_CATALOG,
  PF_TEAMS_CATALOG
} from "@/data/pathfinder-downtime";
import {
  buildingName,
  capitalLabel,
  capitalShortLabel,
  managerName,
  organizationName,
  roomName,
  scaleLabel,
  teamName,
  vehicleKindLabel
} from "@/data/settings/terms";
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
import {
  collectSystemAnchorOptions,
  descendantOrgIds,
  describeSystemAnchor,
  parseSystemAnchor,
  resolveAnchorNodeId,
  serializeSystemAnchor,
  systemOrganizationMetrics
} from "@/model/system/system-organizations";
import { getMoneySymbol } from "@/model/units";
import { Csv } from "@/services/io/csv";
import type { AstralShellController } from "@/shell/shell-state";
import type { FactionAllegiance, FactionRelation } from "@/types/factions";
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
const DIALOG_POSITION = { my: "right top", at: "right-10 top+10", of: window } as const;

const ALLEGIANCES: readonly FactionAllegiance[] = ["state_arm", "chartered", "autonomous", "clandestine", "hostile"];
const RELATIONS: readonly FactionRelation[] = ["Ally", "Friendly", "Neutral", "Suspicion", "Rival", "Enemy"];
const ORGANIZATIONS = Object.values(PF_ORGANIZATIONS_CATALOG);
const TEAMS = Object.values(PF_TEAMS_CATALOG).filter(team => !team.hidden);
const BUILDINGS = Object.values(PF_BUILDINGS_CATALOG);
const ROOMS = Object.values(PF_ROOMS_CATALOG).filter(room => !room.augmentation);
const MANAGERS = Object.values(PF_MANAGERS_CATALOG);
const SCALE = 10 as const;

type AnchorFilter = "all" | "region" | "node";

const columns: EditorColumn<SystemOrganization>[] = [
  { key: "name", label: "Organization", width: "12em", permanent: true, sortBy: o => o.name, sortType: "alpha" },
  {
    key: "template",
    label: "Type",
    width: "9em",
    sortBy: o => o.templateId ?? "custom",
    sortType: "alpha"
  },
  {
    key: "anchor",
    label: "Anchor",
    width: "11em",
    sortBy: o => serializeSystemAnchor(o.anchor),
    sortType: "alpha"
  },
  {
    key: "hierarchy",
    label: "Tier",
    width: "6.5em",
    sortBy: o => (o.parentOrgId ? "Branch" : "HQ"),
    sortType: "alpha"
  },
  { key: "headcount", label: "Staff (10×)", width: "6em" },
  { key: "facilities", label: "Facilities", width: "5em" },
  { key: "income", label: "Net / d", width: "6em" },
  { key: "lock", label: "Lock", width: "3em" },
  { key: "actions", label: "", width: "4em", permanent: true }
];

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
    if (focusId) openSystemOrganizationDetails(controller, focusId);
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
    width: 780,
    minWidth: 520,
    height: "auto",
    position: DIALOG_POSITION,
    onClose: () => {
      panel.destroy();
      Dialog.destroy(dialogId);
    }
  });
  if (focusId) openSystemOrganizationDetails(controller, focusId);
}

/** Mount the 10x System Organizations editor panel cleanly inside any host container. */
export function mountSystemOrganizationsEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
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

  const templateOptions = () =>
    ORGANIZATIONS.map(
      o =>
        `<option value="${o.id}">${escapeHtml(organizationName(o.id, o.name, settingId()))} · ${moneyStr(o.createCost.gp * SCALE)}</option>`
    ).join("");

  container.innerHTML = /* html */ `
    <div class="astral-editor-panel">
      <div class="editorToolbar boQuick" style="gap: 6px; padding-bottom: 6px; border-bottom: 1px solid var(--ac-border, #334155);">
        <input type="text" data-sys-org-new-name placeholder="${t("Organization name")}" style="flex: 1 1 11em;" />
        <select data-sys-org-new-template style="flex: 1.5 1 13em;">
          <option value="">${t("Custom organization")}</option>
          ${templateOptions()}
        </select>
        <select data-sys-org-new-anchor style="flex: 1.5 1 14em;"></select>
        <button type="button" class="astral-btn astral-btn--primary" data-sys-org-add>${t("+ Create (10×)")}</button>
        <div style="margin-left: auto; display: flex; gap: 4px; align-items: center;">
          <button type="button" class="boTogglePill active" data-sys-org-filter="all">${t("All")}</button>
          <button type="button" class="boTogglePill" data-sys-org-filter="region">${t("Regions")}</button>
          <button type="button" class="boTogglePill" data-sys-org-filter="node">${t("Non-Planetoids / Nodes")}</button>
          <button type="button" data-sys-org-reset title="${t("Regenerate unlocked organizations")}">${t("Reset")}</button>
          <button type="button" data-sys-org-export class="icon-download" title="${t("Export CSV")}"></button>
        </div>
      </div>
      <div class="table" data-sys-org-table>
        <div class="editorColumnsHost" data-sys-org-columns></div>
        <div data-sys-org-header></div>
        <div data-sys-org-rows></div>
      </div>
      <div class="editorPagination" data-sys-org-pagination></div>
    </div>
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
    const sId = model?.society?.settingId;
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

    rowsHost.innerHTML = items
      .map(org => {
        const { breakdown, rollup } = systemOrganizationMetrics(state, org.id);
        const template = org.templateId ? getPfOrganization(org.templateId) : undefined;
        const typeLabel = template ? organizationName(template.id, template.name, sId) : t("Custom");
        const anchorText = describeSystemAnchor(org.anchor, model);
        const parentOrg = org.parentOrgId
          ? state.organizations.find(item => item.id === org.parentOrgId && !item.removed)
          : undefined;
        const tierHtml = parentOrg
          ? `<span class="boBadge" title="${escapeHtml(t("Branch of {{name}}", { name: parentOrg.name }))}">↳ ${escapeHtml(t("Branch"))}</span>`
          : `<span class="boBadge good">HQ${rollup.branchCount ? ` (+${rollup.branchCount})` : ""}</span>`;
        const swatch = org.color ?? "#38bdf8";
        return /* html */ `<div class="states boOrgRow" data-org-id="${escapeHtml(org.id)}">
          <span class="stateName" data-col="name" style="display:flex;align-items:center;gap:6px;">
            <span style="display:inline-block;width:9px;height:9px;border-radius:999px;background:${escapeHtml(swatch)};flex:0 0 auto;"></span>
            <button type="button" class="characterSchemeBtn" data-sys-org-open="${escapeHtml(org.id)}" style="background:none;border:0;padding:0;text-align:left;cursor:pointer;font-weight:600;color:var(--ac-accent, #38bdf8);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(org.name)}</button>
          </span>
          <span data-col="template">${escapeHtml(typeLabel)}</span>
          <span data-col="anchor" title="${escapeHtml(anchorText)}">${escapeHtml(anchorText)}</span>
          <span data-col="hierarchy">${tierHtml}</span>
          <span data-col="headcount" title="${rollup.branchCount ? t("Includes {{n}} branch orgs", { n: rollup.branchCount }) : ""}">${rollup.headcount || breakdown.headcount}</span>
          <span data-col="facilities">${org.buildingIds.length}</span>
          <span data-col="income">${moneyStr(breakdown.netTake10GpPerDay)}</span>
          <span data-col="lock"><input type="checkbox" class="native" data-sys-org-lock="${escapeHtml(org.id)}" ${org.lock ? "checked" : ""} /></span>
          <span data-col="actions" style="display:flex;gap:4px;">
            <button type="button" class="icon-pencil" data-sys-org-open="${escapeHtml(org.id)}" title="${t("Edit organization & facilities")}"></button>
            <button type="button" class="icon-trash" data-sys-org-remove="${escapeHtml(org.id)}" title="${t("Remove")}"></button>
          </span>
        </div>`;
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
      const templateSelect = container.querySelector<HTMLSelectElement>("[data-sys-org-new-template]")!;
      const anchor = parseSystemAnchor(anchorSelect.value) ?? { kind: "node" as const, nodeId: model.homeworldId };
      const template = templateSelect.value ? getPfOrganization(templateSelect.value) : undefined;
      const state = currentSystemState();
      const sId = settingId();
      const defaultName = template ? organizationName(template.id, template.name, sId) : t("New Organization");
      const teams = (template?.teams ?? []).flatMap(r => {
        const list = [];
        for (let k = 0; k < r.count; k++) list.push(createTeamInstance([], r.teamId));
        return list;
      });
      // Give each team unique ids in the org
      teams.forEach((team, idx) => {
        team.id = `t${idx + 1}`;
      });
      const created: SystemOrganization = {
        id: nextDowntimeId("sys-org-", state.organizations),
        name: nameInput.value.trim() || defaultName,
        ...(template ? { templateId: template.id } : {}),
        scale: SCALE,
        anchor,
        color: "#38bdf8",
        icon: "★",
        allegiance: "autonomous",
        teams,
        buildingIds: [],
        lock: true
      };
      commitState({ ...state, organizations: [...state.organizations, created] });
      nameInput.value = "";
      table.refresh();
      openSystemOrganizationDetails(controller, created.id);
      return;
    }

    if (target.closest("[data-sys-org-reset]")) {
      Dialog.confirm({
        title: t("Reset Organizations"),
        message: t("Regenerate all unlocked 10× system organizations from current system polities and anchors?"),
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
      const rows = getRows().map(o => {
        const m = systemOrganizationMetrics(state, o.id);
        return [
          o.id,
          o.name,
          o.templateId ?? "custom",
          model ? describeSystemAnchor(o.anchor, model) : serializeSystemAnchor(o.anchor),
          o.parentOrgId ?? "",
          m.breakdown.headcount,
          o.buildingIds.length,
          rn(m.breakdown.netTake10GpPerDay, 2)
        ].join(",");
      });
      Csv.download(
        "system-organizations.csv",
        ["Id", "Name", "Template", "Anchor", "Parent", "Headcount", "Facilities", "NetPerDay"],
        rows.map(row => row.split(","))
      );
      return;
    }

    const openBtn = target.closest<HTMLElement>("[data-sys-org-open]");
    if (openBtn?.dataset.sysOrgOpen) {
      openSystemOrganizationDetails(controller, openBtn.dataset.sysOrgOpen);
      return;
    }

    const delBtn = target.closest<HTMLElement>("[data-sys-org-remove]");
    if (delBtn?.dataset.sysOrgRemove) {
      const orgId = delBtn.dataset.sysOrgRemove;
      const state = currentSystemState();
      commitState({
        ...state,
        organizations: state.organizations.map(o =>
          o.id === orgId
            ? { ...o, removed: true, lock: true }
            : o.parentOrgId === orgId
              ? { ...o, parentOrgId: undefined }
              : o
        )
      });
      if (Dialog.isOpen(detailsId)) Dialog.close(detailsId);
      table.refresh();
    }
  };

  const onChange = (event: Event) => {
    const target = event.target as HTMLInputElement;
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
    fn(draft);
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
    const { breakdown, rollup } = systemOrganizationMetrics(curState, orgId);
    const activeOrgs = curState.organizations.filter(o => !o.removed);
    const descendants = descendantOrgIds(activeOrgs, orgId);
    const parentChoices = activeOrgs.filter(o => o.id !== orgId && !descendants.has(o.id));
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
            `<option value="${m.id}" ${m.id === mgr.managerId ? "selected" : ""}>${escapeHtml(managerName(m.id, m.name, s))} (${moneyStr(m.wageGp * SCALE)}/${t("d")})</option>`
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
            const delta = computeUpgradeDelta(def.createCost, u.createCost, def.timeDays, u.timeDays, SCALE);
            return `<option value="${u.id}">${escapeHtml(teamName(u.id, u.name, s))} (${formatCostStr(delta.createCost, s)})</option>`;
          })
          .join("");
        return `<tr>
        <td>${escapeHtml(team.customName?.trim() || teamName(def.id, def.name, s))}</td>
        <td>${def.sizePeople * SCALE} (${def.sizePeople}×10)</td>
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
        const bCost = buildingCreateCost(b, SCALE);
        const bBreak = computeBuildingBreakdown(activeOrgs, curState.buildings, b.id, SCALE);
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
                const d = computeUpgradeDelta(rd.createCost, u.createCost, rd.timeDays, u.timeDays, SCALE);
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
            `<option value="${b.id}">${escapeHtml(buildingName(b.id, b.name, s))} · ${moneyStr(b.referenceCost.gp * SCALE)}</option>`
        )
        .join("");

    const rivals = activeOrgs.filter(o => o.id !== orgId && !o.parentOrgId);

    root.innerHTML = /* html */ `
      <div class="boSummary">
        <strong>${escapeHtml(curOrg.name)}</strong>
        <div>${t("10× Scale")} · ${breakdown.headcount} ${t("staff")}${rollup.branchCount ? ` · <strong>${rollup.headcount}</strong> ${t("total across {{n}} branches", { n: rollup.branchCount })}` : ""}</div>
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
            <textarea class="boOrgNote" data-org-field="note" placeholder="${t("Organization dossier notes")}">${escapeHtml(curOrg.note ?? "")}</textarea>
            <div class="boMuted" style="text-align:right">${t("Create Cost")}: ${formatCostStr(organizationCreateCost(curOrg, SCALE), s)}</div>
          </div>

          <div class="boCard">
            <div class="boIncomeTitle">${t("Teams (10× Personnel)")} ${breakdown.hasBuilding ? "" : `<span class="boBadge warn">${t("No linked facility — output halved")}</span>`}</div>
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
              <select data-add-mgr-select>${MANAGERS.map(m => `<option value="${m.id}">${escapeHtml(managerName(m.id, m.name, s))} (${moneyStr(m.wageGp * SCALE)}/${t("d")})</option>`).join("")}</select>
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

    if (action === "toggle-org-private") {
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
        else if (f === "anchor") {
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
    width: 720,
    minWidth: 460,
    height: "auto",
    position: DIALOG_POSITION,
    onClose: () => Dialog.destroy(detailsId)
  });
}

// Re-export under legacy Factions names so callers stay succinct during migration.
export const openSystemFactionsEditor = openSystemOrganizationsEditor;
export const mountSystemFactionsEditorPanel = mountSystemOrganizationsEditorPanel;
export const openSystemFactionDetails = openSystemOrganizationDetails;
