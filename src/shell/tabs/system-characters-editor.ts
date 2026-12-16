import { listSystemNodes } from "@/bridge/system/system-nodes";
import { ACTION_DEFS, ACTIONS, DICE, heroStartingPackage, rollHeroAttributes } from "@/data/character-actions";
import { ALIGNMENTS, type Alignment, rollAlignment, rollFigureTraits, traitsRng } from "@/data/culture-traits";
import { HERO_ARCHETYPE_IDS, HERO_ARCHETYPES } from "@/data/hero-archetypes";
import { defaultHeroCondition, figureLevel } from "@/data/hero-vitals";
import { heroArchetypeLabel, roleName } from "@/data/settings/terms";
import {
  buildSystemHeroSheet,
  type SystemCharacterRecord,
  type SystemCharacterRole,
  type SystemRoleTargetKind,
  systemCharacterStatus
} from "@/model/system/system-characters";
import { Csv } from "@/services/io/csv";
import type { AstralShellController } from "@/shell/shell-state";
import type { CharacterStatus, HeroCondition, HeroSheet } from "@/types/character";
import type { ActionId, Die } from "@/types/character-actions";
import type { FactionRelation } from "@/types/factions";
import type { HistoricalRoleType } from "@/types/history";
import type { HeroArchetypeId } from "@/types/living";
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
  const html = /* html */ `<div id="${dialogId}" class="dialog stable editorDialog" style="width: fit-content"><div class="editorMount"></div></div>`;
  ensureDialogsHost().insertAdjacentHTML("beforeend", html);
  const mountEl = ensureEl(dialogId).querySelector<HTMLElement>(".editorMount")!;
  const panel = mountSystemCharactersEditorPanel(controller, mountEl);
  Dialog.open(dialogId, {
    title: t("System Characters"),
    width: "fit-content",
    resizable: true,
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
    { key: "locate", width: "1.2em", permanent: true },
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
    { key: "hero", label: t("Hero"), width: "4em", sortBy: c => (c.hero ? 1 : 0), sortType: "number" },
    { key: "lock", width: "1.2em" },
    { key: "details", width: "1.2em" },
    { key: "remove", width: "1.2em", permanent: true }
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

  container.innerHTML = /* html */ `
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
      <button id="sysCharactersAdd" data-tip="${t("Add character")}" class="icon-plus"></button>
      <button id="sysCharactersReset" data-tip="${t("Regenerate unlocked characters")}" class="icon-retweet"></button>
      <button id="sysCharactersExport" data-tip="${t("Export CSV")}" class="icon-download"></button>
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

/** Open the sheet dialog for a single system character. */
export function openSystemCharacterDetails(controller: AstralShellController, characterId: string): void {
  const model = controller.getState().system;
  const character = model?.characters?.find(c => c.id === characterId);
  if (!model || !character) return;

  const settingId = settingOf(controller);
  const cultures = model.society?.cultures ?? [];
  const nodes = listSystemNodes(model);
  const factions = (model.organizations?.organizations ?? []).filter(f => !f.removed);

  const roleRowHtml = (role: SystemCharacterRole): string => /* html */ `
    <tr data-sys-role-row>
      <td><select data-role="type">${ROLE_TYPES.map(type => `<option value="${type}"${role.type === type ? " selected" : ""}>${escapeHtml(roleName(type, capitalize(type), settingId))}</option>`).join("")}</select></td>
      <td><select data-role="targetKind">${TARGET_KINDS.map(kind => `<option value="${kind}"${role.targetKind === kind ? " selected" : ""}>${kind === "polity" ? "State" : capitalize(kind)}</option>`).join("")}</select></td>
      <td><input data-role="targetId" value="${escapeHtml(role.targetId)}" /></td>
      <td><input data-role="from" type="number" value="${role.from}" style="width: 4.5em;" /></td>
      <td><input data-role="to" type="number" value="${role.to ?? ""}" style="width: 4.5em;" /></td>
      <td><input data-role="specialty" value="${escapeHtml(role.specialty ?? "")}" /></td>
      <td><button type="button" class="btn icon-trash" data-remove-role></button></td>
    </tr>`;

  const relationRowHtml = (targetId: string, tier: FactionRelation): string => /* html */ `
    <tr data-sys-relation-row data-target="${escapeHtml(targetId)}">
      <td>${escapeHtml(factions.find(f => f.id === targetId)?.name ?? targetId)}</td>
      <td><select data-relation-tier>${RELATIONS.map(rel => `<option value="${rel}"${tier === rel ? " selected" : ""}>${rel}</option>`).join("")}</select></td>
      <td><button type="button" class="btn icon-trash" data-remove-relation></button></td>
    </tr>`;

  const renderHero = (hero: HeroSheet): string => {
    const archetypes = HERO_ARCHETYPE_IDS.map(
      id =>
        `<option value="${id}"${hero.archetype === id ? " selected" : ""}>${escapeHtml(heroArchetypeLabel(id, HERO_ARCHETYPES[id].name, settingId))}</option>`
    ).join("");
    const attributes = (["might", "agility", "wits", "presence"] as const)
      .map(
        attr =>
          `<label style="flex: 1; display: flex; flex-direction: column;">${capitalize(attr)}<input data-attr="${attr}" type="number" min="-1" max="2" step="1" value="${hero.attributes[attr]}" style="width: 100%;" /></label>`
      )
      .join("");
    const actionField = (action: ActionId) =>
      `<label style="display: flex; flex-direction: column;">${escapeHtml(ACTION_DEFS[action].label)}<select data-action="${action}" style="width: 100%;">
        ${DICE.map(die => `<option value="${die}"${hero.actions[action] === die ? " selected" : ""}>${die}</option>`).join("")}
      </select></label>`;
    const cond = hero.condition;
    return /* html */ `
      <div style="display: flex; gap: 4px; align-items: end; margin-bottom: 4px;">
        <label style="flex: 1; display: flex; flex-direction: column;">${t("Archetype")}<select id="sysCharArchetype" style="width: 100%;">${archetypes}</select></label>
        <button id="sysRerollHeroBtn" type="button" class="btn icon-cw" data-tip="${t("Reroll archetype stats")}"></button>
      </div>
      <div style="display: flex; gap: 4px; margin-bottom: 4px;">
        <label style="flex: 1; display: flex; flex-direction: column;">${t("XP")}<input id="sysHeroXp" type="number" min="0" value="${hero.xp ?? 0}" /></label>
        <label style="flex: 1; display: flex; flex-direction: column;">${t("Resolve")}<input id="sysHeroResolve" type="number" value="${cond?.resolve ?? 0}" /></label>
        <label style="flex: 1; display: flex; flex-direction: column;">${t("Stamina")}<input id="sysHeroStamina" type="number" value="${cond?.stamina ?? 0}" /></label>
        <label style="flex: 1; display: flex; flex-direction: column;">${t("Max Resolve")}<input id="sysHeroMaxResolve" type="number" value="${cond?.maxResolve ?? 0}" /></label>
        <label style="flex: 1; display: flex; flex-direction: column;">${t("Max Stamina")}<input id="sysHeroMaxStamina" type="number" value="${cond?.maxStamina ?? 0}" /></label>
      </div>
      <div style="display: flex; gap: 4px; margin-bottom: 4px;">${attributes}</div>
      <div style="display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; margin-bottom: 4px;">${ACTIONS.slice(0, 6).map(actionField).join("")}</div>
      <div style="display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; margin-bottom: 4px;">${ACTIONS.slice(6).map(actionField).join("")}</div>
      <label style="display: flex; flex-direction: column;">${t("Abilities")}<textarea id="sysHeroAbilities" style="width: 100%; height: 2.5em;">${escapeHtml((hero.abilities ?? []).join("\n"))}</textarea></label>
      <label style="display: flex; flex-direction: column;">${t("Inventory")}<textarea id="sysHeroInventory" style="width: 100%; height: 2em;">${escapeHtml((hero.inventory ?? []).join("\n"))}</textarea></label>`;
  };

  Dialog.destroy(detailsId);
  ensureDialogsHost().insertAdjacentHTML(
    "beforeend",
    /* html */ `
    <div id="${detailsId}" class="dialog stable" style="padding: 8px; font-size: 0.85em;">
      <style>
        #${detailsId} .characterTable { width: 100%; border-collapse: collapse; margin-bottom: 4px; }
        #${detailsId} .characterTable th { text-align: left; border-bottom: 1px solid var(--ac-border, var(--dark-solid)); padding: 2px 4px; }
        #${detailsId} .characterTable td { padding: 2px 4px; border-bottom: 1px solid var(--ac-border-soft, #e5e5e5); }
        #${detailsId} .characterTable td input, #${detailsId} .characterTable td select { width: 100%; margin: 0; }
        #${detailsId} .characterTable th:last-child, #${detailsId} .characterTable td:last-child { width: 1.6em; text-align: right; }
      </style>
      <section class="editorSection">
        <h4>${t("Identity")}</h4>
        <div style="display: flex; gap: 6px; margin-bottom: 4px;">
          <label style="flex: 2; display: flex; flex-direction: column;">${t("Name")}<input id="sysCharName" value="${escapeHtml(character.name)}" /></label>
          <label style="flex: 2; display: flex; flex-direction: column;">${t("Culture")}<select id="sysCharCulture">
            <option value="">${t("None")}</option>
            ${cultures.map(c => `<option value="${escapeHtml(c.id)}"${c.id === character.cultureId ? " selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
          </select></label>
        </div>
        <div style="display: flex; gap: 6px; margin-bottom: 4px;">
          <label style="flex: 1; display: flex; flex-direction: column;">${t("Birth")}<input id="sysCharBirth" type="number" value="${character.birth}" /></label>
          <label style="flex: 1; display: flex; flex-direction: column;">${t("Death")}<input id="sysCharDeath" type="number" value="${character.death ?? ""}" /></label>
          <label style="flex: 1; display: flex; flex-direction: column;">${t("Gender")}<input id="sysCharGender" value="${escapeHtml(character.gender ?? "")}" /></label>
        </div>
        <div style="display: flex; gap: 6px; margin-bottom: 4px;">
          <label style="flex: 1; display: flex; flex-direction: column;">${t("Location")}<select id="sysCharLocation">
            <option value="">${t("None")}</option>
            ${nodes.map(n => `<option value="${escapeHtml(n.id)}"${n.id === character.locationNodeId ? " selected" : ""}>${escapeHtml(n.name)}</option>`).join("")}
          </select></label>
        </div>
        <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 4px;">
          <label><input id="sysCharManual" class="native" type="checkbox" ${character.manual ? "checked" : ""}/> ${t("Manual")}</label>
          <label><input id="sysCharLock" class="native" type="checkbox" ${character.lock ? "checked" : ""}/> ${t("Locked")}</label>
        </div>
        <label style="display: flex; flex-direction: column;">${t("Tags")}<input id="sysCharTags" value="${escapeHtml((character.tags ?? []).join(", "))}" /></label>
        <label style="display: flex; flex-direction: column;">${t("Notes")}<textarea id="sysCharNote" style="width: 100%; height: 2.5em;">${escapeHtml(character.note ?? "")}</textarea></label>
      </section>

      <section class="editorSection">
        <h4>${t("Roles")}</h4>
        <table class="characterTable">
          <thead><tr><th>${t("Type")}</th><th>${t("Kind")}</th><th>${t("Target")}</th><th>${t("From")}</th><th>${t("To")}</th><th>${t("Specialty")}</th><th></th></tr></thead>
          <tbody id="sysCharRolesRows">${character.roles.map(roleRowHtml).join("")}</tbody>
        </table>
        <button type="button" id="sysAddRoleBtn" class="btn">${t("+ Role")}</button>
      </section>

      <section class="editorSection">
        <h4>${t("Factions & Relations")}</h4>
        <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 6px;">
          ${factions.map(f => `<label><input type="checkbox" class="native sysCharFactionCheck" value="${escapeHtml(f.id)}" ${character.factionIds.includes(f.id) ? "checked" : ""}/> ${escapeHtml(f.name)}</label>`).join("")}
        </div>
        <table class="characterTable">
          <thead><tr><th>${t("Faction")}</th><th>${t("Relation")}</th><th></th></tr></thead>
          <tbody id="sysCharRelationsRows">${Object.entries(character.relations ?? {})
            .map(([tid, tier]) => relationRowHtml(tid, tier))
            .join("")}</tbody>
        </table>
        <div style="display: flex; gap: 4px;">
          <select id="sysNewRelTarget" style="flex: 1;">${factions.map(f => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}</option>`).join("")}</select>
          <select id="sysNewRelTier" style="flex: 1;">${RELATIONS.map(r => `<option value="${r}">${r}</option>`).join("")}</select>
          <button type="button" id="sysAddRelBtn" class="btn" ${factions.length ? "" : "disabled"}>${t("+ Relation")}</button>
        </div>
      </section>

      ${character.hero ? `<section class="editorSection"><h4>${t("Hero")}</h4>${renderHero(character.hero)}</section>` : ""}

      <div style="display: flex; gap: 6px; align-items: center; margin-top: 8px;">
        <button type="button" id="sysDeleteCharBtn" class="btn icon-trash" data-tip="${t("Remove character")}"></button>
        <span style="flex: 1;"></span>
        <button type="button" id="sysCancelCharBtn" class="btn">${t("Cancel")}</button>
        ${character.hero ? "" : `<button type="button" id="sysPromoteCharBtn" class="btn">${t("Promote to hero")}</button>`}
        <button type="button" id="sysSaveCharBtn" class="btn">${t("Save")}</button>
      </div>
    </div>`
  );

  Dialog.open(detailsId, {
    title: `${character.name} — ${t("Character Sheet")}`,
    width: 560,
    height: "auto",
    maxHeight: window.innerHeight - 50,
    resizable: true
  });

  ensureEl("sysAddRoleBtn").addEventListener("click", () => {
    const defaultTarget = model.society?.cultures[0]?.id ?? model.homeworldId;
    ensureEl("sysCharRolesRows").insertAdjacentHTML(
      "beforeend",
      roleRowHtml({
        type: "specialist",
        targetKind: "body",
        targetId: model.homeworldId || defaultTarget,
        from: currentYear()
      })
    );
  });
  ensureEl("sysCharRolesRows").addEventListener("click", event => {
    (event.target as HTMLElement)?.closest("[data-remove-role]")?.closest("tr")?.remove();
  });
  ensureEl("sysAddRelBtn").addEventListener("click", () => {
    const targetId = findEl<HTMLSelectElement>("sysNewRelTarget")?.value;
    const tier = findEl<HTMLSelectElement>("sysNewRelTier")?.value as FactionRelation;
    if (!targetId || !tier) return;
    ensureEl("sysCharRelationsRows").insertAdjacentHTML("beforeend", relationRowHtml(targetId, tier));
  });
  ensureEl("sysCharRelationsRows").addEventListener("click", event => {
    (event.target as HTMLElement)?.closest("[data-remove-relation]")?.closest("tr")?.remove();
  });

  findEl("sysPromoteCharBtn")?.addEventListener("click", () => {
    const list = controller.getState().system?.characters ?? [];
    controller.setSystemCharacters(
      list.map(c =>
        c.id === characterId
          ? { ...c, hero: buildSystemHeroSheet(`${model.systemSeed}:${characterId}`), lock: true }
          : c
      )
    );
    openSystemCharacterDetails(controller, characterId);
  });

  findEl("sysRerollHeroBtn")?.addEventListener("click", () => {
    const hero = character.hero;
    if (!hero) return;
    const archetype = (findEl<HTMLSelectElement>("sysCharArchetype")?.value ??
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
    openSystemCharacterDetails(controller, characterId);
  });

  ensureEl("sysCancelCharBtn").addEventListener("click", () => Dialog.close(detailsId));
  ensureEl("sysDeleteCharBtn").addEventListener("click", () => {
    Dialog.confirm({
      message: `${t("Remove")} ${escapeHtml(character.name)}?`,
      onConfirm: () => {
        const list = controller.getState().system?.characters ?? [];
        controller.setSystemCharacters(list.map(c => (c.id === characterId ? { ...c, removed: true, lock: true } : c)));
        Dialog.close(detailsId);
      }
    });
  });

  ensureEl("sysSaveCharBtn").addEventListener("click", () => {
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

    let hero = character.hero;
    if (hero) {
      const archetype = (findEl<HTMLSelectElement>("sysCharArchetype")?.value ??
        hero.archetype ??
        "freeblade") as HeroArchetypeId;
      const attributes = { ...hero.attributes };
      for (const inp of Array.from(dlg.querySelectorAll<HTMLInputElement>("[data-attr]"))) {
        const k = inp.dataset.attr as keyof typeof attributes;
        const v = Number(inp.value);
        if (k in attributes && Number.isFinite(v)) attributes[k] = Math.max(-1, Math.min(2, v));
      }
      const actions = { ...hero.actions };
      for (const sel of Array.from(dlg.querySelectorAll<HTMLSelectElement>("[data-action]"))) {
        const k = sel.dataset.action as ActionId;
        if (k in actions && DICE.includes(sel.value as Die)) actions[k] = sel.value as Die;
      }
      const numOr = (id: string, fb: number) => {
        const v = Number(findEl<HTMLInputElement>(id)?.value);
        return Number.isFinite(v) ? v : fb;
      };
      const condition: HeroCondition = {
        ...(hero.condition ?? { resolve: 0, stamina: 0, maxResolve: 0, maxStamina: 0, injuries: [] }),
        resolve: numOr("sysHeroResolve", hero.condition?.resolve ?? 0),
        stamina: numOr("sysHeroStamina", hero.condition?.stamina ?? 0),
        maxResolve: numOr("sysHeroMaxResolve", hero.condition?.maxResolve ?? 0),
        maxStamina: numOr("sysHeroMaxStamina", hero.condition?.maxStamina ?? 0)
      };
      hero = {
        ...hero,
        archetype,
        attributes,
        actions,
        xp: numOr("sysHeroXp", hero.xp ?? 0),
        condition,
        abilities: (findEl<HTMLTextAreaElement>("sysHeroAbilities")?.value ?? "")
          .split(/\r?\n/)
          .map(s => s.trim())
          .filter(Boolean),
        inventory: (findEl<HTMLTextAreaElement>("sysHeroInventory")?.value ?? "")
          .split(/\r?\n/)
          .map(s => s.trim())
          .filter(Boolean)
      };
    }

    const birthRaw = Number(findEl<HTMLInputElement>("sysCharBirth")?.value);
    const deathRaw = findEl<HTMLInputElement>("sysCharDeath")?.value.trim();
    const tags = (findEl<HTMLInputElement>("sysCharTags")?.value ?? "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);

    const updated: SystemCharacterRecord = {
      ...character,
      name: findEl<HTMLInputElement>("sysCharName")?.value.trim() || character.name,
      cultureId: findEl<HTMLSelectElement>("sysCharCulture")?.value || undefined,
      birth: Number.isFinite(birthRaw) ? birthRaw : character.birth,
      death: deathRaw ? Number(deathRaw) : undefined,
      gender: findEl<HTMLInputElement>("sysCharGender")?.value.trim() || undefined,
      locationNodeId: findEl<HTMLSelectElement>("sysCharLocation")?.value || undefined,
      manual: Boolean(findEl<HTMLInputElement>("sysCharManual")?.checked),
      lock: Boolean(findEl<HTMLInputElement>("sysCharLock")?.checked),
      tags,
      note: findEl<HTMLTextAreaElement>("sysCharNote")?.value.trim() || undefined,
      roles,
      factionIds,
      relations,
      ...(hero ? { hero } : {})
    };

    const list = controller.getState().system?.characters ?? [];
    controller.setSystemCharacters(list.map(c => (c.id === characterId ? updated : c)));
    Dialog.close(detailsId);
  });
}
