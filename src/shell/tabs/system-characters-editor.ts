import { listSystemNodes } from "@/bridge/system/system-nodes";
import { heroStartingPackage, rollHeroAttributes } from "@/data/character-actions";
import { powerTierLabel, powerTierReadsAs, rollPowerTier } from "@/data/character-powers";
import { ALIGNMENTS, type Alignment, rollAlignment, rollFigureTraits, traitsRng } from "@/data/culture-traits";
import { defaultHeroCondition, figureLevel } from "@/data/hero-vitals";
import { roleName } from "@/data/settings/terms";
import { FateSheets } from "@/model/political/fate-sheets";
import {
  buildSystemHeroSheet,
  type SystemCharacterRecord,
  type SystemCharacterRole,
  type SystemRoleTargetKind,
  systemCharacterStatus
} from "@/model/system/system-characters";
import { Csv } from "@/services/io/csv";
import type { AstralShellController } from "@/shell/shell-state";
import type { CharacterStatus, HeroSheet } from "@/types/character";
import type { FactionRelation } from "@/types/factions";
import type { HistoricalRoleType } from "@/types/history";
import type { HeroArchetypeId } from "@/types/living";
import {
  bindCharacterSheetChrome,
  type CharacterSheetIds,
  type CharacterSheetTab,
  readHeroFromSheet,
  readTraitDataset,
  renderCharacterSheetHtml,
  renderTraitPillsHtml
} from "@/ui/character-sheet-view";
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
import { bindFateSheetEvents, renderFateSheetBody } from "@/ui/fate-sheet-view";
import { bindRuleSystemPill } from "@/ui/rule-system-pill";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { createRng } from "@/utils/rng";
import { capitalize, escapeHtml } from "@/utils/string-utils";
import type { EditorPanelMount } from "./system-organizations-editor";

const dialogId = "systemCharactersEditor" as const;
const detailsId = "systemCharacterDetailsDialog" as const;
const DIALOG_POSITION = { my: "right top", at: "right-10 top+10", of: window } as const;

const STATUS_FILTERS: readonly (CharacterStatus | "removed")[] = ["active", "dead", "retired", "removed"];
const ROLE_TYPES: readonly HistoricalRoleType[] = [
  "ruler",
  "general",
  "prophet",
  "rebel",
  "adventurer",
  "specialist",
  "agent"
];
const TARGET_KINDS: readonly SystemRoleTargetKind[] = ["polity", "body", "belt", "structure", "faction", "culture"];
const RELATIONS: readonly FactionRelation[] = ["Ally", "Friendly", "Neutral", "Suspicion", "Rival", "Enemy"];
const CSV_COLUMNS = [
  "Id",
  "Name",
  "Culture",
  "Birth",
  "Death",
  "Gender",
  "Alignment",
  "Status",
  "Role",
  "Faction",
  "Hero",
  "Tags",
  "Note"
];

function ensureDialogsHost(): HTMLElement {
  let host = document.getElementById("dialogs");
  if (!host) {
    host = document.createElement("div");
    host.id = "dialogs";
    document.body.append(host);
  }
  return host;
}

function currentYear(): number {
  return typeof options !== "undefined" ? (options?.map?.lore?.calendar?.year ?? 1000) : 1000;
}

function settingOf(controller: AstralShellController): string | undefined {
  return controller.getState().system?.society?.settingId;
}

function cultureName(controller: AstralShellController, cultureId?: string): string {
  if (!cultureId) return "—";
  return controller.getState().system?.society?.cultures.find(c => c.id === cultureId)?.name ?? cultureId;
}

function roleTargetName(controller: AstralShellController, kind: SystemRoleTargetKind, id: string): string {
  const model = controller.getState().system;
  if (!model) return id;
  if (kind === "culture") return model.society?.cultures.find(c => c.id === id)?.name ?? id;
  if (kind === "faction") return model.organizations?.organizations.find(o => o.id === id)?.name ?? id;
  if (kind === "polity") {
    for (const b of Object.values(model.society?.bodies ?? {})) {
      const p = b.polities.find(entry => entry.id === id);
      if (p) return p.name;
    }
    return id;
  }
  return listSystemNodes(model).find(n => n.id === id)?.name ?? id;
}

function roleSummary(controller: AstralShellController, character: SystemCharacterRecord): string {
  const role = character.roles.find(r => r.to === undefined) ?? character.roles.at(-1);
  if (!role) return "";
  return `${roleName(role.type, capitalize(role.type), settingOf(controller))} ${roleTargetName(controller, role.targetKind, role.targetId)}`;
}

function factionSummary(controller: AstralShellController, character: SystemCharacterRecord): string {
  const orgs = controller.getState().system?.organizations?.organizations ?? [];
  return character.factionIds.map(id => orgs.find(o => o.id === id)?.name ?? id).join(", ");
}

function traitSummary(character: SystemCharacterRecord): string {
  return [...(character.virtues ?? []), ...(character.vices ?? [])].join(", ");
}

function statusOf(character: SystemCharacterRecord): string {
  return character.removed ? "removed" : systemCharacterStatus(character);
}

/** Open the System Characters table dialog. */
export function openSystemCharactersEditor(controller: AstralShellController, focusId?: string): void {
  if (!controller.getState().system?.society) return;
  Dialog.close(dialogId);
  Dialog.destroy(dialogId);
  const html = /* html */ `<div id="${dialogId}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(dialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemCharactersEditorPanel(controller, mountEl);
  Dialog.open(dialogId, {
    title: t("System Characters"),
    width: 1000,
    resizable: false,
    position: DIALOG_POSITION,
    onClose: () => panel.destroy()
  });
  if (focusId) openSystemCharacterDetails(controller, focusId);
}

/** Embed the System Characters editor table in `container`. */
export function mountSystemCharactersEditorPanel(
  controller: AstralShellController,
  container: HTMLElement
): EditorPanelMount {
  if (!controller.getState().system?.society) return { refresh() {}, destroy() {} };
  const filterState = dialogState.get(dialogId, "filters", () => ({ search: "", status: "active", kind: "all" }));
  const suppressRef = { active: false };

  const columns: EditorColumn<SystemCharacterRecord>[] = [
    { key: "locate", width: "1.2em", permanent: true, sortBy: c => c.id, sortType: "alpha" },
    { key: "name", label: t("Name"), width: "11em", permanent: true, sortBy: c => c.name, sortType: "alpha" },
    { key: "status", label: t("Status"), width: "5.5em", sortBy: statusOf, sortType: "alpha" },
    {
      key: "age",
      label: t("Age"),
      width: "4em",
      sortBy: c => (c.death ?? currentYear()) - c.birth,
      sortType: "number"
    },
    {
      key: "culture",
      label: t("Culture"),
      width: "8em",
      sortBy: c => cultureName(controller, c.cultureId),
      sortType: "alpha"
    },
    { key: "alignment", label: t("Alignment"), width: "6em", sortBy: c => c.alignment ?? "", sortType: "alpha" },
    { key: "traits", label: t("Virtues/Vices"), width: "15em", sortBy: traitSummary, sortType: "alpha" },
    {
      key: "role",
      label: t("Role"),
      width: "14em",
      sortBy: c => roleSummary(controller, c),
      sortType: "alpha"
    },
    {
      key: "faction",
      label: t("Faction"),
      width: "10em",
      sortBy: c => factionSummary(controller, c),
      sortType: "alpha"
    },
    { key: "tier", label: t("Tier"), width: "7em", sortBy: c => c.powerTier ?? 0, sortType: "number" },
    { key: "hero", label: t("Hero"), width: "4em", sortBy: c => (c.hero ? 1 : 0), sortType: "number" },
    { key: "lock", width: "1.2em", sortBy: c => (c.lock ? 1 : 0) },
    { key: "details", width: "1.2em", sortBy: c => c.id, sortType: "alpha" },
    { key: "remove", width: "1.2em", permanent: true, sortBy: c => (c.removed ? 1 : 0) }
  ];

  const getRows = (): SystemCharacterRecord[] => {
    const list = controller.getState().system?.characters ?? [];
    const search = filterState.search.trim().toLowerCase();
    return list.filter(c => {
      if (filterState.status === "removed" && !c.removed) return false;
      if (filterState.status !== "all" && filterState.status !== "removed") {
        if (c.removed || systemCharacterStatus(c) !== filterState.status) return false;
      }
      if (filterState.kind === "hero" && !c.hero) return false;
      if (filterState.kind === "background" && c.hero) return false;
      if (!search) return true;
      const haystack = [
        c.name,
        cultureName(controller, c.cultureId),
        roleSummary(controller, c),
        factionSummary(controller, c),
        c.alignment ?? "",
        c.note ?? "",
        ...(c.tags ?? [])
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(search);
    });
  };

  const renderRows = (view: TableView<SystemCharacterRecord>) => {
    const rowsEl = findEl("sysCharactersRows");
    if (!rowsEl) return;
    ensureEl("sysCharactersCount").textContent = String(view.all.length);
    ensureEl("sysCharactersHeroes").textContent = String(view.all.filter(c => Boolean(c.hero)).length);
    renderEditorPagination(ensureEl("sysCharactersFooter"), view, page => table.goto(page));

    rowsEl.innerHTML = view.rows
      .map(c => {
        const status = statusOf(c);
        const age = (c.death ?? currentYear()) - c.birth;
        const traits = traitSummary(c) || "—";
        const role = roleSummary(controller, c) || "—";
        const faction = factionSummary(controller, c) || "—";
        const tierLevel = c.powerTier ?? 0;
        const tierBadge =
          tierLevel > 0
            ? `<span class="badge" data-tip="${escapeHtml(`${t("Power tier")} ${tierLevel}: ${powerTierLabel(tierLevel, settingOf(controller))} — ${powerTierReadsAs(tierLevel)}`)}">${escapeHtml(powerTierLabel(tierLevel, settingOf(controller)))}</span>`
            : "—";
        const removeAction = c.removed ? "restore" : "remove";
        const removeIcon = c.removed ? "icon-ccw" : "icon-trash";
        return /* html */ `
          <div id="sysCharacterRow-${escapeHtml(c.id)}" class="states${c.removed ? " removed" : ""}" data-id="${escapeHtml(c.id)}">
            <div data-col="locate" class="pointer ${c.locationNodeId ? "icon-dot-circled" : ""}" data-action="locate" data-tip="${t("Locate in system")}"></div>
            <span data-col="name" class="pointer" data-action="details" style="text-decoration: underline;">${escapeHtml(c.name)}</span>
            <span data-col="status" class="badge">${capitalize(status)}</span>
            <span data-col="age" style="text-align: center;">${age}</span>
            <span data-col="culture">${escapeHtml(cultureName(controller, c.cultureId))}</span>
            <span data-col="alignment">
              <select data-action="alignment">
                <option value="">${t("None")}</option>
                ${ALIGNMENTS.map(a => `<option value="${a}"${c.alignment === a ? " selected" : ""}>${capitalize(a)}</option>`).join("")}
              </select>
            </span>
            <span data-col="traits" data-tip="${escapeHtml(traits)}">
              <span class="pointer icon-cw" data-action="reroll-traits" data-tip="${t("Reroll traits")}"></span>
              ${escapeHtml(traits)}
            </span>
            <span data-col="role">${escapeHtml(role)}</span>
            <span data-col="faction">${escapeHtml(faction)}</span>
            <span data-col="tier" style="text-align: center;">${tierBadge}</span>
            <span data-col="hero" style="text-align: center;">${c.hero ? `<span class="badge">${t("Hero")}</span>` : "—"}</span>
            <span data-col="lock" data-action="lock" class="pointer ${c.lock ? "icon-lock" : "icon-lock-open"}" data-tip="${t("Lock across regeneration")}"></span>
            <div data-col="details" class="pointer icon-pencil" data-action="details" data-tip="${t("Open character sheet")}"></div>
            <div data-col="remove" class="pointer ${removeIcon}" data-action="${removeAction}"></div>
          </div>`;
      })
      .join("");
  };

  const table = initEditorTable<SystemCharacterRecord>({
    dialogId,
    getData: () => sortDataByColumns(dialogId, getRows(), columns),
    onUpdate: renderRows
  });

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="sysCharactersTopBar" class="editorTopBar">
      <button id="sysCharactersAdd" data-tip="${t("Add character")}" class="icon-plus"></button>
    </div>
    <div id="sysCharactersBody" class="table">
      ${renderEditorHeader({ dialogId, columns })}
      <div id="sysCharactersRows"></div>
    </div>
    <div id="sysCharactersFilters" class="editorFilters">
      <label for="sysCharactersSearch">${t("Search")}: <input id="sysCharactersSearch" type="search" autocomplete="off" /></label>
      <label for="sysCharactersStatusFilter">${t("Status")}:
        <select id="sysCharactersStatusFilter">
          <option value="all">${t("All")}</option>
          ${STATUS_FILTERS.map(s => `<option value="${s}">${capitalize(s)}</option>`).join("")}
        </select>
      </label>
      <label for="sysCharactersKindFilter">${t("Tier")}:
        <select id="sysCharactersKindFilter">
          <option value="all">${t("All")}</option>
          <option value="hero">${t("Heroes")}</option>
          <option value="background">${t("Background")}</option>
        </select>
      </label>
    </div>
    <div id="sysCharactersFooter" class="totalLine">
      <div style="margin-left: 5px">${t("Characters")}:&nbsp;<span id="sysCharactersCount">0</span> | ${t("Heroes")}:&nbsp;<span id="sysCharactersHeroes">0</span></div>
    </div>
    <div id="sysCharactersBottom" class="editorToolbar">
      <button id="sysCharactersRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="sysCharactersReset" data-tip="${t("Regenerate unlocked characters")}" class="icon-retweet"></button>
      <button id="sysCharactersExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
    </div>`;

  ensureEl<HTMLInputElement>("sysCharactersSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("sysCharactersStatusFilter").value = filterState.status;
  ensureEl<HTMLSelectElement>("sysCharactersKindFilter").value = filterState.kind;

  bindColumnSorting(dialogId, table.reset);
  initColumnVisibility({
    dialogId,
    columns,
    onUpdate: () => {
      if (document.getElementById(dialogId)) Dialog.update(dialogId, { position: DIALOG_POSITION });
    }
  });

  const patchChar = (id: string, fn: (c: SystemCharacterRecord) => SystemCharacterRecord) => {
    const list = controller.getState().system?.characters;
    if (!list) return;
    controller.setSystemCharacters(list.map(c => (c.id === id ? { ...fn(c), lock: true } : c)));
  };

  const rowsEl = ensureEl("sysCharactersRows");
  rowsEl.addEventListener("change", event => {
    const select = (event.target as HTMLElement)?.closest<HTMLSelectElement>('[data-action="alignment"]');
    const id = select?.closest<HTMLElement>("[data-id]")?.dataset.id;
    if (!select || !id) return;
    patchChar(id, c => ({ ...c, alignment: (select.value as Alignment) || undefined }));
  });

  rowsEl.addEventListener("click", event => {
    const target = (event.target as HTMLElement)?.closest<HTMLElement>("[data-action]");
    const id = target?.closest<HTMLElement>("[data-id]")?.dataset.id;
    const character = id ? controller.getState().system?.characters?.find(c => c.id === id) : undefined;
    if (!target || !id || !character) return;
    const action = target.dataset.action;
    if (action === "locate" && character.locationNodeId) {
      controller.focusNode(character.locationNodeId);
    } else if (action === "details") {
      openSystemCharacterDetails(controller, id);
    } else if (action === "reroll-traits") {
      const rng = traitsRng(`${controller.getState().system?.systemSeed ?? ""}:${Math.random()}`, "figure", id);
      const cultureAlign = controller
        .getState()
        .system?.society?.cultures.find(c => c.id === character.cultureId)?.alignment;
      const alignment = character.alignment ?? rollAlignment(rng, cultureAlign);
      const { virtues, vices } = rollFigureTraits(rng, alignment);
      patchChar(id, c => ({ ...c, alignment, virtues, vices }));
    } else if (action === "lock") {
      const next = (controller.getState().system?.characters ?? []).map(c =>
        c.id === id ? { ...c, lock: !c.lock } : c
      );
      controller.setSystemCharacters(next);
    } else if (action === "remove") {
      Dialog.confirm({
        message: `${t("Remove")} ${escapeHtml(character.name)}?`,
        onConfirm: () => patchChar(id, c => ({ ...c, removed: true }))
      });
    } else if (action === "restore") {
      patchChar(id, c => ({ ...c, removed: false }));
    }
  });

  ensureEl("sysCharactersSearch").addEventListener("input", event => {
    filterState.search = (event.target as HTMLInputElement).value;
    dialogState.set(dialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysCharactersStatusFilter").addEventListener("change", event => {
    filterState.status = (event.target as HTMLSelectElement).value;
    dialogState.set(dialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysCharactersKindFilter").addEventListener("change", event => {
    filterState.kind = (event.target as HTMLSelectElement).value;
    dialogState.set(dialogId, "filters", filterState);
    table.reset();
  });
  ensureEl("sysCharactersRefresh").addEventListener("click", () => table.refresh());
  ensureEl("sysCharactersAdd").addEventListener("click", () => {
    const model = controller.getState().system;
    if (!model) return;
    const existing = model.characters ?? [];
    let index = existing.length + 1;
    while (existing.some(c => c.id === `sys-char-${index}`)) index += 1;
    const created: SystemCharacterRecord = {
      id: `sys-char-${index}`,
      name: t("New Character"),
      cultureId: model.society?.cultures[0]?.id,
      birth: currentYear() - 25,
      locationNodeId: model.homeworldId,
      roles: [],
      factionIds: [],
      manual: true,
      lock: true
    };
    controller.setSystemCharacters([...existing, created]);
    openSystemCharacterDetails(controller, created.id);
  });
  ensureEl("sysCharactersReset").addEventListener("click", () => {
    Dialog.confirm({
      message: t("Regenerate unlocked system characters?"),
      onConfirm: () => controller.setSystemCharacters(null)
    });
  });
  ensureEl("sysCharactersExport").addEventListener("click", () => {
    const rows = getRows().map(c => [
      c.id,
      c.name,
      cultureName(controller, c.cultureId),
      c.birth,
      c.death ?? "",
      c.gender ?? "",
      c.alignment ?? "",
      statusOf(c),
      roleSummary(controller, c),
      factionSummary(controller, c),
      c.hero ? "Hero" : "",
      (c.tags ?? []).join(", "),
      c.note ?? ""
    ]);
    Csv.download("System-Characters", CSV_COLUMNS, rows);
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

const SYSTEM_SHEET_IDS: CharacterSheetIds = {
  name: "sysCharName",
  culture: "sysCharCulture",
  birth: "sysCharBirth",
  death: "sysCharDeath",
  gender: "sysCharGender",
  powerTier: "sysCharPowerTier",
  powerReadsAs: "sysCharPowerReadsAs",
  alignment: "sysCharAlignment",
  rerollTraits: "sysRerollTraitsBtn",
  traitsBox: "sysCharTraitsBox",
  manual: "sysCharManual",
  lock: "sysCharLock",
  locate: "sysLocateCharBtn",
  tags: "sysCharTags",
  note: "sysCharNote",
  rolesRows: "sysCharRolesRows",
  addRole: "sysAddRoleBtn",
  relationsRows: "sysCharRelationsRows",
  addRelation: "sysAddRelBtn",
  archetype: "sysCharArchetype",
  rerollHero: "sysRerollHeroBtn",
  xp: "sysHeroXp",
  resolve: "sysHeroResolve",
  stamina: "sysHeroStamina",
  maxResolve: "sysHeroMaxResolve",
  maxStamina: "sysHeroMaxStamina",
  abilities: "sysHeroAbilities",
  inventory: "sysHeroInventory",
  remove: "sysDeleteCharBtn",
  cancel: "sysCancelCharBtn",
  promote: "sysPromoteCharBtn",
  save: "sysSaveCharBtn"
};

let cleanupSystemRulePill: (() => void) | undefined;

/** Open the sheet dialog for a single system character. */
export function openSystemCharacterDetails(controller: AstralShellController, characterId: string): void {
  const model = controller.getState().system;
  const character = model?.characters?.find(c => c.id === characterId);
  if (!model || !character) return;

  const settingId = settingOf(controller);
  const cultures = model.society?.cultures ?? [];
  const nodes = listSystemNodes(model);
  const factions = (model.organizations?.organizations ?? []).filter(f => !f.removed);

  const roleRowHtml = (role: SystemCharacterRole): string => {
    const resolved = roleTargetName(controller, role.targetKind, role.targetId);
    return /* html */ `
      <tr data-sys-role-row>
        <td><select class="astral-control" data-role="type">${ROLE_TYPES.map(type => `<option value="${type}"${role.type === type ? " selected" : ""}>${escapeHtml(roleName(type, capitalize(type), settingId))}</option>`).join("")}</select></td>
        <td><select class="astral-control" data-role="targetKind">${TARGET_KINDS.map(kind => `<option value="${kind}"${role.targetKind === kind ? " selected" : ""}>${kind === "polity" ? "State" : capitalize(kind)}</option>`).join("")}</select></td>
        <td>
          <div class="astral-char-sheet__target-cell">
            <input class="astral-control" data-role="targetId" value="${escapeHtml(role.targetId)}" />
            <span class="astral-char-sheet__target-hint" data-role-target-name title="${escapeHtml(resolved)}">${escapeHtml(resolved)}</span>
          </div>
        </td>
        <td><input class="astral-control astral-number" data-role="from" type="number" value="${role.from}" /></td>
        <td><input class="astral-control astral-number" data-role="to" type="number" value="${role.to ?? ""}" /></td>
        <td><input class="astral-control" data-role="specialty" value="${escapeHtml(role.specialty ?? "")}" /></td>
        <td><button type="button" class="astral-btn astral-btn--ghost astral-btn--icon icon-trash" data-remove-role data-tip="${t("Remove role")}"></button></td>
      </tr>`;
  };

  const relationRowHtml = (targetId: string, tier: FactionRelation): string => /* html */ `
    <tr data-sys-relation-row data-target="${escapeHtml(targetId)}">
      <td>${escapeHtml(factions.find(f => f.id === targetId)?.name ?? targetId)}</td>
      <td><select class="astral-control" data-relation-tier data-tier="${tier}">${RELATIONS.map(rel => `<option value="${rel}"${tier === rel ? " selected" : ""}>${rel}</option>`).join("")}</select></td>
      <td><button type="button" class="astral-btn astral-btn--ghost astral-btn--icon icon-trash" data-remove-relation data-tip="${t("Remove relation")}"></button></td>
    </tr>`;

  const snapshotSystemForm = (base: SystemCharacterRecord): SystemCharacterRecord => {
    const dlg = ensureEl(detailsId);
    const roles: SystemCharacterRole[] = [];
    for (const row of Array.from(dlg.querySelectorAll<HTMLElement>("[data-sys-role-row]"))) {
      const type = row.querySelector<HTMLSelectElement>("[data-role='type']")?.value as HistoricalRoleType;
      const targetKind = row.querySelector<HTMLSelectElement>("[data-role='targetKind']")
        ?.value as SystemRoleTargetKind;
      const targetId = row.querySelector<HTMLInputElement>("[data-role='targetId']")?.value.trim();
      const from = Number(row.querySelector<HTMLInputElement>("[data-role='from']")?.value);
      const toRaw = row.querySelector<HTMLInputElement>("[data-role='to']")?.value.trim();
      const specialty = row.querySelector<HTMLInputElement>("[data-role='specialty']")?.value.trim();
      if (!type || !targetKind || !targetId || !Number.isFinite(from)) continue;
      roles.push({
        type,
        targetKind,
        targetId,
        from,
        ...(toRaw ? { to: Number(toRaw) } : {}),
        ...(specialty ? { specialty } : {})
      });
    }
    const relations: Record<string, FactionRelation> = {};
    for (const row of Array.from(dlg.querySelectorAll<HTMLElement>("[data-sys-relation-row]"))) {
      const tid = row.dataset.target;
      const tier = row.querySelector<HTMLSelectElement>("[data-relation-tier]")?.value as FactionRelation;
      if (tid && tier) relations[tid] = tier;
    }
    const factionIds = Array.from(dlg.querySelectorAll<HTMLInputElement>(".sysCharFactionCheck:checked")).map(
      el => el.value
    );
    const birthRaw = Number(findEl<HTMLInputElement>(SYSTEM_SHEET_IDS.birth)?.value);
    const deathRaw = findEl<HTMLInputElement>(SYSTEM_SHEET_IDS.death)?.value.trim();
    const tags = (findEl<HTMLInputElement>(SYSTEM_SHEET_IDS.tags)?.value ?? "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);
    const traitsBox = findEl(SYSTEM_SHEET_IDS.traitsBox);
    const alignment = (findEl<HTMLSelectElement>(SYSTEM_SHEET_IDS.alignment)?.value as Alignment) || undefined;
    const tierSelect = findEl<HTMLSelectElement>(SYSTEM_SHEET_IDS.powerTier);
    const powerTier = tierSelect ? Number(tierSelect.value) || undefined : base.powerTier;
    const hero = readHeroFromSheet(dlg, base.hero, SYSTEM_SHEET_IDS);

    return {
      ...base,
      name: findEl<HTMLInputElement>(SYSTEM_SHEET_IDS.name)?.value.trim() || base.name,
      cultureId: findEl<HTMLSelectElement>(SYSTEM_SHEET_IDS.culture)?.value || undefined,
      birth: Number.isFinite(birthRaw) ? birthRaw : base.birth,
      death: deathRaw ? Number(deathRaw) : undefined,
      gender: findEl<HTMLInputElement>(SYSTEM_SHEET_IDS.gender)?.value.trim() || undefined,
      locationNodeId: findEl<HTMLSelectElement>("sysCharLocation")?.value || undefined,
      manual: Boolean(findEl<HTMLInputElement>(SYSTEM_SHEET_IDS.manual)?.checked),
      lock: Boolean(findEl<HTMLInputElement>(SYSTEM_SHEET_IDS.lock)?.checked),
      alignment,
      virtues: readTraitDataset(traitsBox, "virtues"),
      vices: readTraitDataset(traitsBox, "vices"),
      tags,
      note: findEl<HTMLTextAreaElement>(SYSTEM_SHEET_IDS.note)?.value.trim() || undefined,
      roles,
      factionIds,
      relations,
      ...(powerTier !== undefined ? { powerTier } : { powerTier: undefined }),
      ...(hero ? { hero } : {}),
      ...(base.fateHero ? { fateHero: base.fateHero } : {})
    };
  };

  let activeTab: CharacterSheetTab = "profile";
  let draft: SystemCharacterRecord = structuredClone(character);
  cleanupSystemRulePill?.();
  cleanupSystemRulePill = undefined;
  Dialog.destroy(detailsId);
  ensureDialogsHost().insertAdjacentHTML(
    "beforeend",
    `<div id="${detailsId}" class="dialog stable astral-char-sheet"></div>`
  );
  const root = ensureEl(detailsId);

  const mountSheet = (nextDraft: SystemCharacterRecord, tab: CharacterSheetTab) => {
    draft = nextDraft;
    activeTab = tab;
    const cultureOptionsHtml = `<option value="">${t("None")}</option>${cultures
      .map(
        c =>
          `<option value="${escapeHtml(c.id)}"${c.id === draft.cultureId ? " selected" : ""}>${escapeHtml(c.name)}</option>`
      )
      .join("")}`;
    const locationHtml = `<label class="astral-char-sheet__field" style="grid-column: 1 / -1;">${t("Location")}<select id="sysCharLocation" class="astral-control">
      <option value="">${t("None")}</option>
      ${nodes.map(n => `<option value="${escapeHtml(n.id)}"${n.id === draft.locationNodeId ? " selected" : ""}>${escapeHtml(n.name)}</option>`).join("")}
    </select></label>`;
    const factionsHtml = factions.length
      ? `<div class="astral-char-sheet__faction-pills">${factions
          .map(
            f =>
              `<label class="astral-char-sheet__faction-pill"><input type="checkbox" class="native astral-check__input sysCharFactionCheck" value="${escapeHtml(f.id)}"${draft.factionIds.includes(f.id) ? " checked" : ""} /> ${escapeHtml(f.name)}</label>`
          )
          .join("")}</div>`
      : "";
    const relationEntries = Object.entries(draft.relations ?? {});

    root.innerHTML = renderCharacterSheetHtml({
      ids: SYSTEM_SHEET_IDS,
      activeTab,
      name: draft.name,
      status: systemCharacterStatus(draft),
      age: (draft.death ?? currentYear()) - draft.birth,
      birth: draft.birth,
      death: draft.death,
      gender: draft.gender,
      powerTier: draft.powerTier,
      alignment: draft.alignment,
      virtues: draft.virtues,
      vices: draft.vices,
      manual: draft.manual,
      lock: draft.lock,
      canLocate: Boolean(draft.locationNodeId),
      cultureOptionsHtml,
      locationHtml,
      tags: draft.tags,
      note: draft.note,
      rolesHeaderHtml: `<th style="width: 7.5em;">${t("Type")}</th><th style="width: 6.5em;">${t("Kind")}</th><th>${t("Target")}</th><th style="width: 4.5em;">${t("From")}</th><th style="width: 4.5em;">${t("To")}</th><th style="width: 7em;">${t("Specialty")}</th><th></th>`,
      rolesRowsHtml: draft.roles.map(roleRowHtml).join(""),
      rolesCount: draft.roles.length,
      factionsHtml,
      relationsHeaderHtml: `<th>${t("Faction")}</th><th style="width: 8.5em;">${t("Relation")}</th><th></th>`,
      relationsRowsHtml: relationEntries.map(([tid, tier]) => relationRowHtml(tid, tier)).join(""),
      relationsCount: relationEntries.length,
      relationsTitle: t("Factions & Relations"),
      relationAddHtml: /* html */ `
        <div class="astral-char-sheet__add-row astral-char-sheet__add-row--system">
          <select id="sysNewRelTarget" class="astral-control" ${factions.length ? "" : "disabled"}>${factions.map(f => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`).join("")}</select>
          <select id="sysNewRelTier" class="astral-control">${RELATIONS.map(r => `<option value="${r}">${r}</option>`).join("")}</select>
          <button type="button" id="sysAddRelBtn" class="astral-btn" ${factions.length ? "" : "disabled"}>${t("+ Relation")}</button>
        </div>`,
      hero: draft.hero,
      fateHero: draft.fateHero,
      ruleSystem: FateSheets.getRuleSystem(),
      fateScopeKey: "sys-hero",
      settingId
    });

    bindCharacterSheetChrome(root, SYSTEM_SHEET_IDS, {
      currentYear: currentYear(),
      settingId,
      onTabChange: next => {
        activeTab = next;
      }
    });

    ensureEl(SYSTEM_SHEET_IDS.addRole).addEventListener("click", () => {
      const defaultTarget = model.society?.cultures[0]?.id ?? model.homeworldId;
      ensureEl(SYSTEM_SHEET_IDS.rolesRows).insertAdjacentHTML(
        "beforeend",
        roleRowHtml({
          type: "specialist",
          targetKind: "body",
          targetId: model.homeworldId || defaultTarget,
          from: currentYear()
        })
      );
    });
    const rolesBody = ensureEl(SYSTEM_SHEET_IDS.rolesRows);
    rolesBody.addEventListener("click", event => {
      (event.target as HTMLElement)?.closest("[data-remove-role]")?.closest("tr")?.remove();
    });
    const syncRoleHint = (event: Event) => {
      const row = (event.target as HTMLElement)?.closest<HTMLElement>("[data-sys-role-row]");
      if (!row) return;
      const kind = row.querySelector<HTMLSelectElement>("[data-role='targetKind']")?.value as SystemRoleTargetKind;
      const id = row.querySelector<HTMLInputElement>("[data-role='targetId']")?.value.trim() ?? "";
      const hint = row.querySelector<HTMLElement>("[data-role-target-name]");
      if (hint && kind && id) hint.textContent = roleTargetName(controller, kind, id);
    };
    rolesBody.addEventListener("input", syncRoleHint);
    rolesBody.addEventListener("change", syncRoleHint);

    ensureEl(SYSTEM_SHEET_IDS.addRelation).addEventListener("click", () => {
      const targetId = findEl<HTMLSelectElement>("sysNewRelTarget")?.value;
      const tier = findEl<HTMLSelectElement>("sysNewRelTier")?.value as FactionRelation;
      if (!targetId || !tier) return;
      const tbody = ensureEl(SYSTEM_SHEET_IDS.relationsRows);
      const existing = Array.from(tbody.querySelectorAll<HTMLElement>("[data-sys-relation-row]")).find(
        row => row.dataset.target === targetId
      );
      if (existing) {
        const select = existing.querySelector<HTMLSelectElement>("[data-relation-tier]");
        if (select) {
          select.value = tier;
          select.dataset.tier = tier;
        }
        return;
      }
      tbody.insertAdjacentHTML("beforeend", relationRowHtml(targetId, tier));
    });
    ensureEl(SYSTEM_SHEET_IDS.relationsRows).addEventListener("click", event => {
      (event.target as HTMLElement)?.closest("[data-remove-relation]")?.closest("tr")?.remove();
    });

    findEl(SYSTEM_SHEET_IDS.locate)?.addEventListener("click", () => {
      const nodeId = findEl<HTMLSelectElement>("sysCharLocation")?.value;
      if (nodeId) controller.focusNode(nodeId);
    });

    findEl(SYSTEM_SHEET_IDS.rerollTraits)?.addEventListener("click", () => {
      const alignSelect = ensureEl<HTMLSelectElement>(SYSTEM_SHEET_IDS.alignment);
      const traitsBox = ensureEl(SYSTEM_SHEET_IDS.traitsBox);
      const cultureId = findEl<HTMLSelectElement>(SYSTEM_SHEET_IDS.culture)?.value;
      const cultureAlign = cultures.find(c => c.id === cultureId)?.alignment;
      const rng = traitsRng(`${model.systemSeed}:${Math.random()}`, "figure", characterId);
      const alignment = (alignSelect.value as Alignment) || rollAlignment(rng, cultureAlign);
      alignSelect.value = alignment;
      const { virtues, vices } = rollFigureTraits(rng, alignment);
      traitsBox.dataset.virtues = JSON.stringify(virtues);
      traitsBox.dataset.vices = JSON.stringify(vices);
      traitsBox.innerHTML = renderTraitPillsHtml(virtues, vices);
    });

    findEl(SYSTEM_SHEET_IDS.promote)?.addEventListener("click", () => {
      const current = controller.getState().system?.characters?.find(c => c.id === characterId);
      if (!current) return;
      const unsaved = snapshotSystemForm(draft);
      const hero = buildSystemHeroSheet(`${model.systemSeed}:${characterId}`);
      const powerTier = unsaved.powerTier ?? rollPowerTier(`${model.systemSeed}:${characterId}`, settingId);
      const fateHero =
        unsaved.fateHero ??
        (FateSheets.getRuleSystem() === "fate" ? FateSheets.createDefaultSheet(unsaved.name) : undefined);
      const list = controller.getState().system?.characters ?? [];
      controller.setSystemCharacters(
        list.map(c =>
          c.id === characterId ? { ...c, hero, ...(powerTier !== undefined ? { powerTier } : {}), lock: true } : c
        )
      );
      mountSheet({ ...unsaved, hero, fateHero, powerTier, lock: true }, "hero");
    });

    findEl(SYSTEM_SHEET_IDS.rerollHero)?.addEventListener("click", () => {
      const current = controller.getState().system?.characters?.find(c => c.id === characterId);
      if (!current?.hero) return;
      const unsaved = snapshotSystemForm(draft);
      const hero = unsaved.hero ?? current.hero;
      const archetype = (findEl<HTMLSelectElement>(SYSTEM_SHEET_IDS.archetype)?.value ??
        hero.archetype ??
        "freeblade") as HeroArchetypeId;
      const start = heroStartingPackage(archetype);
      const level = figureLevel(hero.xp ?? 0);
      const nextHero: HeroSheet = {
        ...hero,
        archetype,
        attributes: rollHeroAttributes(createRng(`sys-hero-reroll:${characterId}:${Date.now()}`)),
        actions: { ...start.actions },
        abilities: [start.ability],
        condition: defaultHeroCondition(archetype, level, hero.progression?.picks)
      };
      const list = controller.getState().system?.characters ?? [];
      controller.setSystemCharacters(list.map(c => (c.id === characterId ? { ...c, hero: nextHero, lock: true } : c)));
      mountSheet({ ...unsaved, hero: nextHero, lock: true }, "hero");
    });

    ensureEl(SYSTEM_SHEET_IDS.cancel).addEventListener("click", () => Dialog.close(detailsId));
    ensureEl(SYSTEM_SHEET_IDS.remove).addEventListener("click", () => {
      Dialog.confirm({
        message: `${t("Remove")} ${escapeHtml(draft.name)}?`,
        onConfirm: () => {
          const list = controller.getState().system?.characters ?? [];
          controller.setSystemCharacters(
            list.map(c => (c.id === characterId ? { ...c, removed: true, lock: true } : c))
          );
          Dialog.close(detailsId);
        }
      });
    });

    ensureEl(SYSTEM_SHEET_IDS.save).addEventListener("click", () => {
      const current = controller.getState().system?.characters?.find(c => c.id === characterId);
      if (!current) return;
      const updated = snapshotSystemForm(draft);
      if (updated.fateHero) updated.fateHero = { ...updated.fateHero, name: updated.name };
      const list = controller.getState().system?.characters ?? [];
      controller.setSystemCharacters(list.map(c => (c.id === characterId ? updated : c)));
      Dialog.close(detailsId);
    });
  };

  cleanupSystemRulePill = bindRuleSystemPill(root, next => {
    const unsaved = snapshotSystemForm(draft);
    if (next === "fate" && !unsaved.fateHero) {
      unsaved.fateHero = FateSheets.createDefaultSheet(unsaved.name);
    }
    mountSheet(unsaved, "hero");
  });

  bindFateSheetEvents(root, (_scope, apply) => {
    const name = findEl<HTMLInputElement>(SYSTEM_SHEET_IDS.name)?.value.trim() || draft.name;
    draft.fateHero ??= FateSheets.createDefaultSheet(name);
    apply(draft.fateHero);
    const host = root.querySelector<HTMLElement>("[data-fate-host]");
    if (host) host.innerHTML = renderFateSheetBody("sys-hero", draft.fateHero);
  });

  mountSheet(draft, activeTab);
  Dialog.open(detailsId, {
    title: `${character.name} — ${t("Character Sheet")}`,
    width: 600,
    height: "auto",
    maxHeight: window.innerHeight - 50,
    resizable: true,
    onClose: () => {
      cleanupSystemRulePill?.();
      cleanupSystemRulePill = undefined;
    }
  });
}
