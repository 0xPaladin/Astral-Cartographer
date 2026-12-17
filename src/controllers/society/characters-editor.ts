// Characters editor: the table and the sheet dialog. See docs/plans/characters.md.

import { ACTION_DEFS, DICE, heroStartingPackage, rollHeroAttributes } from "@/data/character-actions";
import { powerTierLabel, powerTierReadsAs } from "@/data/character-powers";
import { ALIGNMENTS, type Alignment, rollAlignment, rollFigureTraits, traitsRng } from "@/data/culture-traits";
import { defaultHeroCondition, figureLevel } from "@/data/hero-vitals";
import { roleName } from "@/data/settings/terms";
import { Living } from "@/model/physical/living-generator";
import { ensureHeroGuildState } from "@/model/physical/living-heroes";
import { FateSheets } from "@/model/political/fate-sheets";
import { Characters } from "@/model/society/characters";
import { Schemes } from "@/model/story/schemes-generator";
import { Layers } from "@/renderers/layers";
import { isAstralView } from "@/renderers/view-mode";
import { Csv } from "@/services/io/csv";
import type { CharacterStatus, HeroSheet } from "@/types/character";
import type { FactionRelation } from "@/types/factions";
import type { Character, HistoricalFigure, HistoricalRole, HistRefKind } from "@/types/history";
import type { HeroArchetypeId } from "@/types/living";
import type { Scheme } from "@/types/schemes";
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
import { zoomTo } from "@/ui/map/zoom";
import { bindRuleSystemPill } from "@/ui/rule-system-pill";
import { renderSchemeCard } from "@/ui/schemes-card";
import { t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { createRng } from "@/utils/rng";
import { capitalize, escapeHtml } from "@/utils/string-utils";

const dialogId = "charactersEditor";
const detailsId = "characterDetailsDialog";
const position = { my: "right top", at: "right-10 top+10", of: window } as const;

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
] as const;

const STATUS_FILTERS: readonly (CharacterStatus | "removed")[] = ["active", "dead", "captive", "retired", "removed"];
const ROLE_TYPES: HistoricalRole["type"][] = [
  "ruler",
  "general",
  "prophet",
  "rebel",
  "adventurer",
  "specialist",
  "agent"
];
const REF_KINDS: HistRefKind[] = ["state", "realm", "burg", "culture", "religion", "figure", "polity", "faction"];
const RELATIONS: FactionRelation[] = ["Ally", "Friendly", "Neutral", "Suspicion", "Rival", "Enemy"];
const RELATION_KINDS = ["factions", "states", "characters"] as const;
type RelationKind = (typeof RELATION_KINDS)[number];

let filterState: { search: string; status: string; kind: string };

const columns: EditorColumn<HistoricalFigure>[] = [
  { key: "locate", width: "1.2em", permanent: true, sortBy: c => c.i, sortType: "number" },
  { key: "name", label: t("Name"), width: "12em", permanent: true, sortBy: c => c.name, sortType: "alpha" },
  { key: "status", label: t("Status"), width: "6em", sortBy: statusOf, sortType: "alpha" },
  { key: "age", label: t("Age"), width: "4em", sortBy: ageOf, sortType: "number" },
  { key: "culture", label: t("Culture"), width: "8em", sortBy: cultureName, sortType: "alpha" },
  { key: "alignment", label: t("Alignment"), width: "6em", sortBy: c => c.alignment ?? "", sortType: "alpha" },
  {
    key: "traits",
    label: t("Virtues/Vices"),
    width: "18em",
    sortBy: c => traitSummary(c),
    sortType: "alpha"
  },
  { key: "role", label: t("Role"), width: "16em", sortBy: roleSummary, sortType: "alpha" },
  { key: "faction", label: t("Faction"), width: "11em", sortBy: factionSummary, sortType: "alpha" },
  { key: "tier", label: t("Tier"), width: "7em", sortBy: c => c.powerTier ?? 0, sortType: "number" },
  { key: "hero", label: t("Hero"), width: "4em", sortBy: c => (c.hero ? 1 : 0), sortType: "number" },
  { key: "villain", label: t("Villain"), width: "5em", sortBy: c => (villainScheme(c) ? 1 : 0), sortType: "number" },
  { key: "details", width: "1.2em", sortBy: c => c.i, sortType: "number" },
  { key: "remove", width: "1.2em", permanent: true, sortBy: c => c.i, sortType: "number" }
];

const charactersTable = initEditorTable<HistoricalFigure>({
  dialogId,
  getData: getCharactersData,
  onUpdate: renderCharactersPage
});

function currentYear(): number {
  return options?.map?.lore?.calendar?.year ?? 1000;
}

function cultureName(character: HistoricalFigure): string {
  return pack.cultures?.[character.culture]?.name ?? `Culture ${character.culture}`;
}

/** All schemes led by this character, active first. */
function villainSchemesOf(characterId: number): Scheme[] {
  return Schemes.ensureSchemes()
    .filter(scheme => scheme.villainFigure === characterId)
    .sort((a, b) => Number(b.status === "active") - Number(a.status === "active"));
}

/** The character's living scheme, preferring an active one. */
function villainScheme(character: HistoricalFigure): Scheme | undefined {
  return villainSchemesOf(character.i)[0];
}

function statusOf(character: HistoricalFigure): string {
  return character.removed ? "removed" : Characters.status(character);
}

function ageOf(character: HistoricalFigure): number {
  return (character.death ?? currentYear()) - character.birth;
}

function openRole(character: HistoricalFigure): HistoricalRole | undefined {
  return character.roles.find(role => role.to === undefined) ?? character.roles.at(-1);
}

function roleSummary(character: HistoricalFigure): string {
  const role = openRole(character);
  if (!role) return "";
  return `${roleName(role.type, capitalize(role.type))} ${targetName(role.target)}`;
}

function traitSummary(character: HistoricalFigure): string {
  return [...(character.virtues ?? []), ...(character.vices ?? [])].join(", ");
}

/** The name behind a role's target reference, with its kind and id only when the target is gone */
function targetName(target: HistoricalRole["target"]): string {
  const { kind, id } = target;
  const fallback = `${capitalize(kind)} ${id}`;
  switch (kind) {
    case "state":
      return pack.states?.[id]?.name ?? fallback;
    case "burg":
      return pack.burgs?.[id]?.name ?? fallback;
    case "culture":
      return pack.cultures?.[id]?.name ?? fallback;
    case "religion":
      return pack.religions?.[id]?.name ?? fallback;
    case "faction":
      return pack.factions?.find(faction => faction.i === id)?.name ?? fallback;
    case "figure":
      return Characters.get(id)?.name ?? fallback;
    case "realm":
      return pack.history?.realms?.[id]?.name ?? fallback;
    case "polity":
      return pack.history?.polities?.find(polity => polity.id === id)?.name ?? fallback;
  }
}

function factionSummary(character: HistoricalFigure): string {
  return Characters.factionsOf(character.i)
    .map(faction => faction.name)
    .join(", ");
}

function heroSummary(character: HistoricalFigure): string {
  if (!character.hero) return "";
  const actions = Object.values(ACTION_DEFS)
    .map(def => ({ label: def.label, die: character.hero!.actions[def.id] }))
    .sort((a, b) => DICE.indexOf(b.die) - DICE.indexOf(a.die))
    .slice(0, 3)
    .map(entry => `${entry.label} ${entry.die}`)
    .join(" · ");
  return actions;
}

function getCharactersData(): HistoricalFigure[] {
  let list = Characters.all();
  const search = filterState.search.toLowerCase().trim();

  if (filterState.status === "removed") {
    list = list.filter(character => character.removed);
  } else if (filterState.status !== "all") {
    list = list.filter(character => !character.removed && Characters.status(character) === filterState.status);
  }
  if (filterState.kind === "hero") list = list.filter(character => Boolean(character.hero));
  if (filterState.kind === "background") list = list.filter(character => !character.hero);

  if (search) {
    list = list.filter(character => {
      const haystack = [
        character.name,
        cultureName(character),
        roleSummary(character),
        factionSummary(character),
        heroSummary(character),
        character.alignment ?? "",
        character.note ?? "",
        ...(character.tags ?? [])
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(search);
    });
  }

  return findEl(`${dialogId}Header`) ? sortDataByColumns(dialogId, list, columns) : list;
}

function open(focusId?: number): void {
  Dialog.closeAll(`#${dialogId}, .stable`);
  if (Layers.has("characters")) Layers.show("characters");

  filterState = dialogState.get(dialogId, "filters", () => ({ search: "", status: "active", kind: "all" }));
  filterState.search ??= "";
  filterState.status ??= "active";
  filterState.kind ??= "all";

  renderDialog();
  updateFilters();
  charactersTable.reset();

  Dialog.open(dialogId, { title: t("Characters"), width: 1000, resizable: false, onClose: close, position });
  if (focusId !== undefined) focusRow(focusId);
}

function close(): void {
  const view = charactersTable.view();
  view.rows = [];
  view.all = [];
  Dialog.close(detailsId);
}

function focusRow(id: number): void {
  setTimeout(() => {
    const row = findEl(`characterRow-${id}`);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    row.style.outline = "2px solid #38bdf8";
    setTimeout(() => {
      row.style.outline = "";
    }, 1500);
  }, 100);
}

function renderDialog(): void {
  Dialog.destroy(dialogId);
  document.body.insertAdjacentHTML(
    "beforeend",
    /* html */ `
    <div id="${dialogId}" class="dialog stable editorDialog tableEditorDialog">
      <div id="charactersBodySection" class="table" data-type="absolute">
        ${renderEditorHeader({ dialogId, columns })}
        <div id="charactersRows"></div>
      </div>
      <div id="charactersFilters" class="editorFilters" data-tip="${t("Apply a filter")}">
        <label for="charactersSearch">${t("Search")}: <input id="charactersSearch" type="search" /></label>
        <label for="charactersStatusFilter">${t("Status")}:
          <select id="charactersStatusFilter">
            <option value="all">${t("All")}</option>
            ${STATUS_FILTERS.map(status => `<option value="${status}">${capitalize(status)}</option>`).join("")}
          </select>
        </label>
        <label for="charactersKindFilter">${t("Tier")}:
          <select id="charactersKindFilter">
            <option value="all">${t("All")}</option>
            <option value="hero">${t("Heroes")}</option>
            <option value="background">${t("Background")}</option>
          </select>
        </label>
      </div>
      <div id="charactersFooter" class="totalLine">
        <div style="margin-left: 5px">${t("Characters")}:&nbsp;<span id="charactersFooterCount">0</span> | ${t("Heroes")}:&nbsp;<span id="charactersFooterHeroes">0</span></div>
      </div>
      <div id="charactersBottom" class="editorToolbar">
        <button id="charactersRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
        <button id="addCharacterButton" data-tip="${t("Add a background character")}">${t("+ Character")}</button>
        <button id="importCharactersCsv" data-tip="${t("Import characters from CSV")}">${t("Import")}</button>
        <button id="exportCharactersCsv" class="icon-download" data-tip="${t("Download CSV data")}"></button>
      </div>
    </div>`
  );

  initColumnVisibility({ dialogId, columns, onUpdate: () => charactersTable.refresh() });
  bindColumnSorting(dialogId, charactersTable.reset);
  ensureEl("charactersRefresh").addEventListener("click", () => charactersTable.refresh());

  ensureEl<HTMLInputElement>("charactersSearch").addEventListener("input", function () {
    filterState.search = this.value;
    charactersTable.refresh();
  });
  ensureEl<HTMLSelectElement>("charactersStatusFilter").addEventListener("change", function () {
    filterState.status = this.value;
    charactersTable.reset();
  });
  ensureEl<HTMLSelectElement>("charactersKindFilter").addEventListener("change", function () {
    filterState.kind = this.value;
    charactersTable.reset();
  });
  ensureEl("addCharacterButton").addEventListener("click", addCharacter);
  ensureEl("importCharactersCsv").addEventListener("click", importCsv);
  ensureEl("exportCharactersCsv").addEventListener("click", exportCsv);

  const body = ensureEl("charactersRows");
  body.addEventListener("click", handleTableClick);
  body.addEventListener("change", handleTableChange);
  renderEditorPagination(ensureEl("charactersFooter"), charactersTable.view(), page => charactersTable.goto(page));
}

function updateFilters(): void {
  ensureEl<HTMLInputElement>("charactersSearch").value = filterState.search;
  ensureEl<HTMLSelectElement>("charactersStatusFilter").value = filterState.status;
  ensureEl<HTMLSelectElement>("charactersKindFilter").value = filterState.kind;
}

function renderCharactersPage(view: TableView<HistoricalFigure>): void {
  const container = findEl("charactersRows");
  if (!container) return;

  ensureEl("charactersFooterCount").textContent = String(view.all.length);
  ensureEl("charactersFooterHeroes").textContent = String(view.all.filter(character => character.hero).length);
  renderEditorPagination(ensureEl("charactersFooter"), view, page => charactersTable.goto(page));

  container.innerHTML = view.rows.map(renderRow).join("");
}

function renderRow(character: HistoricalFigure): string {
  const status = statusOf(character);
  const culture = cultureName(character);
  const faction = factionSummary(character) || "—";
  const role = roleSummary(character) || "—";
  const hero = character.hero
    ? `<span class="badge" data-tip="${escapeHtml(heroSummary(character))}">${t("Hero")}</span>`
    : "—";
  const scheme = villainScheme(character);
  const villain = scheme
    ? `<button type="button" class="characterSchemeBtn" data-action="villain" data-tip="${t("Open villain schemes on the Character Sheet")}" style="border:none;background:none;padding:0;color:var(--ac-accent, #3d5a99);text-decoration:underline;cursor:pointer;font-size:inherit;">${t("Yes")}</button>`
    : `<span class="characterMuted" style="color:var(--ac-muted, #888);">${t("No")}</span>`;
  const traits = traitSummary(character) || "—";
  const tierLevel = character.powerTier ?? 0;
  const tier =
    tierLevel > 0
      ? `<span class="badge" data-tip="${escapeHtml(`${t("Power tier")} ${tierLevel}: ${powerTierLabel(tierLevel)} — ${powerTierReadsAs(tierLevel)}`)}">${escapeHtml(powerTierLabel(tierLevel))}</span>`
      : `<span class="characterMuted" style="color:var(--ac-muted, #888);">—</span>`;
  const locate = character.cell !== undefined ? "icon-dot-circled" : "";
  const removedClass = character.removed ? " removed" : "";
  const removeAction = character.removed ? "restore" : "remove";
  const removeIcon = character.removed ? "icon-ccw" : "icon-trash";
  const removeTip = character.removed ? t("Restore character") : t("Remove character");

  return /* html */ `
    <div id="characterRow-${character.i}" class="states${removedClass}" data-id="${character.i}">
      <div data-col="locate" class="pointer ${locate}" data-action="locate" data-tip="${t("Locate on map")}"></div>
      <span data-col="name" class="pointer" data-action="details" style="text-decoration: underline;">${escapeHtml(character.name)}</span>
      <span data-col="status"><span class="badge">${capitalize(status)}</span></span>
      <span data-col="age">${ageOf(character)}</span>
      <span data-col="culture">${escapeHtml(culture)}</span>
      <span data-col="alignment">
        <select data-action="alignment" aria-label="${t("Alignment")}">
          <option value="">${t("None")}</option>
          ${ALIGNMENTS.map(option => `<option value="${option}" ${character.alignment === option ? "selected" : ""}>${capitalize(option)}</option>`).join("")}
        </select>
      </span>
      <span data-col="traits" data-tip="${escapeHtml(traits)}">
        <span class="pointer icon-cw" data-action="reroll-traits" data-tip="${t("Reroll virtues and vices")}"></span>
        ${escapeHtml(traits)}
      </span>
      <span data-col="role">${escapeHtml(role)}</span>
      <span data-col="faction">${escapeHtml(faction)}</span>
      <span data-col="tier">${tier}</span>
      <span data-col="hero">${hero}</span>
      <span data-col="villain">${villain}</span>
      <div data-col="details" class="pointer icon-pencil" data-action="details" data-tip="${t("Open character sheet")}"></div>
      <div data-col="remove" class="pointer ${removeIcon}" data-action="${removeAction}" data-tip="${removeTip}"></div>
    </div>`;
}

function handleTableClick(event: MouseEvent): void {
  const target = (event.target as HTMLElement)?.closest<HTMLElement>("[data-action]");
  if (!target) return;
  const row = target.closest<HTMLElement>("[data-id]");
  const id = Number(row?.dataset.id);
  const character = Number.isFinite(id) ? Characters.get(id) : undefined;
  if (!character) return;

  if (target.dataset.action === "details") {
    openCharacterDetails(character.i);
  } else if (target.dataset.action === "reroll-traits") {
    rerollTraits(character);
  } else if (target.dataset.action === "locate") {
    locate(character);
  } else if (target.dataset.action === "remove") {
    Dialog.confirm({
      message: `${t("Remove")} ${escapeHtml(character.name)}?`,
      onConfirm: () => {
        Characters.remove(character.i);
        refreshCharacters();
      }
    });
  } else if (target.dataset.action === "restore") {
    Characters.restore(character.i);
    refreshCharacters();
  } else if (target.dataset.action === "villain") {
    openCharacterDetails(character.i, "villain");
  }
}

function handleTableChange(event: Event): void {
  const select = (event.target as HTMLElement)?.closest<HTMLSelectElement>('[data-action="alignment"]');
  if (!select) return;
  const row = select.closest<HTMLElement>("[data-id]");
  const id = Number(row?.dataset.id);
  if (!Number.isFinite(id) || !Characters.get(id)) return;
  Characters.update(id, { alignment: (select.value as Alignment) || undefined });
  if (Layers.has("characters")) Layers.draw("characters");
}

function refreshCharacters(): void {
  charactersTable.refresh();
  if (Layers.has("characters")) Layers.draw("characters");
}

/** Roll new virtues and vices in the counts the character's alignment dictates */
function rerollTraits(character: HistoricalFigure): void {
  const rng = traitsRng(`${options.map?.seed ?? ""}:${Math.random()}`, "figure", character.i);
  const alignment = character.alignment ?? rollAlignment(rng, pack.cultures?.[character.culture]?.alignment);
  const { virtues, vices } = rollFigureTraits(rng, alignment);
  Characters.update(character.i, { alignment, virtues, vices });
  refreshCharacters();
}

const SECTOR_SHEET_IDS = {
  name: "characterName",
  culture: "characterCulture",
  birth: "characterBirth",
  death: "characterDeath",
  gender: "characterGender",
  powerTier: "characterPowerTier",
  powerReadsAs: "characterPowerReadsAs",
  alignment: "characterAlignment",
  rerollTraits: "rerollCharacterTraitsButton",
  traitsBox: "characterTraitsBox",
  manual: "characterManual",
  lock: "characterLock",
  locate: "locateCharacterButton",
  tags: "characterTags",
  note: "characterNote",
  rolesRows: "characterRolesRows",
  addRole: "addRoleButton",
  relationsRows: "characterRelationsRows",
  addRelation: "addRelationButton",
  archetype: "characterArchetype",
  rerollHero: "rerollHeroButton",
  xp: "heroXp",
  resolve: "heroResolve",
  stamina: "heroStamina",
  maxResolve: "heroMaxResolve",
  maxStamina: "heroMaxStamina",
  abilities: "heroAbilities",
  inventory: "heroInventory",
  remove: "deleteCharacterButton",
  cancel: "cancelCharacterButton",
  promote: "promoteCharacterButton",
  makeVillain: "makeVillainCharacterButton",
  save: "saveCharacterButton"
} satisfies CharacterSheetIds;

/** Reset the hero's attributes, actions, ability and vitals to a fresh archetype roll */
function buildRerolledHero(characterId: number, hero: HeroSheet): HeroSheet {
  const select = findEl<HTMLSelectElement>(SECTOR_SHEET_IDS.archetype);
  const archetype = (select?.value ?? hero.archetype ?? "freeblade") as HeroArchetypeId;
  const start = heroStartingPackage(archetype);
  const level = figureLevel(hero.xp ?? 0);
  return {
    ...hero,
    archetype,
    attributes: rollHeroAttributes(createRng(`hero-reroll:${characterId}:${Date.now()}`)),
    actions: { ...start.actions },
    abilities: [start.ability],
    condition: defaultHeroCondition(archetype, level, hero.progression?.picks)
  };
}

function locate(character: HistoricalFigure): void {
  if (character.cell === undefined) return;
  const point = pack.cells?.p?.[character.cell];
  if (point) zoomTo(point[0], point[1], 6, 1400);
}

function addCharacter(): void {
  const culture = pack.cultures?.find(entry => entry?.i && !entry.removed)?.i ?? (pack.cultures?.[0] ? 0 : -1);
  if (culture < 0) {
    Dialog.message({ title: t("Cannot add character"), message: t("No cultures exist on this map yet.") });
    return;
  }
  try {
    const character = Characters.add({
      name: t("New Character"),
      culture,
      birth: currentYear() - 25,
      manual: true
    });
    refreshCharacters();
    openCharacterDetails(character.i);
  } catch (error) {
    Dialog.message({ title: t("Cannot add character"), message: escapeHtml(String(error)) });
  }
}

let cleanupCharacterRulePill: (() => void) | undefined;

export function openCharacterDetails(characterId: number, initialTab: CharacterSheetTab = "profile"): void {
  const character = Characters.get(characterId);
  if (!character) return;
  if (character.hero) ensureHeroGuildState(character);

  let activeTab: CharacterSheetTab =
    (initialTab === "hero" && !character.hero) ||
    (initialTab === "villain" && villainSchemesOf(character.i).length === 0)
      ? "profile"
      : initialTab;
  let draft: HistoricalFigure = structuredClone(character);

  cleanupCharacterRulePill?.();
  cleanupCharacterRulePill = undefined;
  Dialog.destroy(detailsId);
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div id="${detailsId}" class="dialog stable astral-char-sheet"></div>`
  );
  const root = ensureEl(detailsId);

  const mountSheet = (nextDraft: HistoricalFigure, tab: CharacterSheetTab) => {
    draft = nextDraft;
    activeTab = tab;
    root.innerHTML = renderDetails(draft, activeTab);
    bindCharacterSheetChrome(root, SECTOR_SHEET_IDS, {
      currentYear: currentYear(),
      onTabChange: next => {
        activeTab = next;
      }
    });

    ensureEl(SECTOR_SHEET_IDS.save).addEventListener("click", () => {
      const current = Characters.get(characterId);
      if (!current) return;
      const finalDraft = snapshotForm(draft);
      if (finalDraft.fateHero) finalDraft.fateHero = { ...finalDraft.fateHero, name: finalDraft.name };
      Characters.update(characterId, {
        name: finalDraft.name,
        culture: finalDraft.culture,
        birth: finalDraft.birth,
        death: finalDraft.death,
        gender: finalDraft.gender,
        cell: finalDraft.cell,
        manual: finalDraft.manual,
        lock: finalDraft.lock,
        alignment: finalDraft.alignment,
        virtues: finalDraft.virtues,
        vices: finalDraft.vices,
        tags: finalDraft.tags,
        note: finalDraft.note,
        roles: finalDraft.roles,
        relations: finalDraft.relations,
        powerTier: finalDraft.powerTier,
        hero: finalDraft.hero,
        fateHero: finalDraft.fateHero
      });
      refreshCharacters();
      Dialog.close(detailsId);
    });
    ensureEl(SECTOR_SHEET_IDS.cancel).addEventListener("click", () => Dialog.close(detailsId));
    ensureEl(SECTOR_SHEET_IDS.remove).addEventListener("click", () => deleteCharacter(characterId));
    ensureEl(SECTOR_SHEET_IDS.addRole).addEventListener("click", () => appendRoleRow());
    ensureEl(SECTOR_SHEET_IDS.addRelation).addEventListener("click", () => appendRelationRow());

    ensureEl(SECTOR_SHEET_IDS.rolesRows).addEventListener("click", event => {
      (event.target as HTMLElement)?.closest("[data-remove-role]")?.closest("tr")?.remove();
    });
    ensureEl(SECTOR_SHEET_IDS.rolesRows).addEventListener("input", syncRoleRowTargetHint);
    ensureEl(SECTOR_SHEET_IDS.rolesRows).addEventListener("change", syncRoleRowTargetHint);

    ensureEl(SECTOR_SHEET_IDS.relationsRows).addEventListener("click", event => {
      (event.target as HTMLElement)?.closest("[data-remove-relation]")?.closest("tr")?.remove();
    });

    const relKind = findEl<HTMLSelectElement>("newRelationKind");
    relKind?.addEventListener("change", () => updateRelationTargets(relKind.value as RelationKind));

    findEl(SECTOR_SHEET_IDS.locate)?.addEventListener("click", () => {
      const current = Characters.get(characterId);
      if (current) locate(current);
    });

    findEl(SECTOR_SHEET_IDS.rerollTraits)?.addEventListener("click", () => {
      const alignSelect = ensureEl<HTMLSelectElement>(SECTOR_SHEET_IDS.alignment);
      const traitsBox = ensureEl(SECTOR_SHEET_IDS.traitsBox);
      const rng = traitsRng(`${options.map?.seed ?? ""}:${Math.random()}`, "figure", characterId);
      const cultureAlign = pack.cultures?.[readNumber(SECTOR_SHEET_IDS.culture, draft.culture)]?.alignment;
      const alignment = (alignSelect.value as Alignment) || rollAlignment(rng, cultureAlign);
      alignSelect.value = alignment;
      const { virtues, vices } = rollFigureTraits(rng, alignment);
      traitsBox.dataset.virtues = JSON.stringify(virtues);
      traitsBox.dataset.vices = JSON.stringify(vices);
      traitsBox.innerHTML = renderTraitPillsHtml(virtues, vices);
    });

    findEl(SECTOR_SHEET_IDS.rerollHero)?.addEventListener("click", () => {
      const current = Characters.get(characterId);
      if (!current?.hero) return;
      const unsaved = snapshotForm(draft);
      const nextHero = buildRerolledHero(characterId, unsaved.hero ?? current.hero);
      Characters.update(characterId, { hero: nextHero });
      refreshCharacters();
      mountSheet({ ...unsaved, hero: nextHero }, "hero");
    });

    const locationKind = findEl<HTMLSelectElement>("characterLocationKind");
    locationKind?.addEventListener("change", () => {
      const target = ensureEl<HTMLSelectElement>("characterLocationTarget");
      target.innerHTML = locationOptions(locationKind.value as CharacterLocationKind)
        .map(option => `<option value="${option.cell}">${escapeHtml(option.name)}</option>`)
        .join("");
      target.disabled = locationKind.value === "none";
    });

    findEl(SECTOR_SHEET_IDS.promote)?.addEventListener("click", () => {
      const current = Characters.get(characterId);
      if (!current) return;
      const unsaved = snapshotForm(draft);
      Characters.promoteToHero(characterId);
      const promoted = Characters.get(characterId);
      const fateHero =
        unsaved.fateHero ??
        (FateSheets.getRuleSystem() === "fate" ? FateSheets.createDefaultSheet(unsaved.name) : undefined);
      refreshCharacters();
      mountSheet({ ...unsaved, hero: promoted?.hero, fateHero }, "hero");
    });

    findEl(SECTOR_SHEET_IDS.makeVillain)?.addEventListener("click", () => {
      const current = Characters.get(characterId);
      if (!current) return;
      const unsaved = snapshotForm(draft);
      if (!Schemes.promoteToVillain(characterId)) return;
      const promoted = Characters.get(characterId);
      refreshCharacters();
      mountSheet({ ...unsaved, powerTier: promoted?.powerTier ?? unsaved.powerTier }, "villain");
    });
  };

  cleanupCharacterRulePill = bindRuleSystemPill(root, next => {
    const unsaved = snapshotForm(draft);
    if (next === "fate" && !unsaved.fateHero) {
      unsaved.fateHero = FateSheets.createDefaultSheet(unsaved.name);
    }
    mountSheet(unsaved, "hero");
  });

  bindFateSheetEvents(root, (_scope, apply) => {
    const name = readText(SECTOR_SHEET_IDS.name) || draft.name;
    draft.fateHero ??= FateSheets.createDefaultSheet(name);
    apply(draft.fateHero);
    const host = root.querySelector<HTMLElement>("[data-fate-host]");
    if (host) host.innerHTML = renderFateSheetBody("hero", draft.fateHero);
  });

  root.addEventListener("click", event => {
    const button = (event.target as HTMLElement)?.closest<HTMLElement>("[data-god]");
    const schemeId = Number(button?.dataset.scheme ?? 0);
    if (!button || !schemeId) return;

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

    const host = root.querySelector<HTMLElement>("[data-villain-host]");
    if (host) {
      host.innerHTML = villainSchemesOf(characterId)
        .map(scheme => renderSchemeCard(scheme, { showVillainLink: false }))
        .join("");
    }
    refreshCharacters();
  });

  mountSheet(draft, activeTab);
  Dialog.open(detailsId, {
    title: `${character.name} — ${t("Character Sheet")}`,
    width: 600,
    height: "auto",
    maxHeight: window.innerHeight - 50,
    resizable: true,
    onClose: () => {
      cleanupCharacterRulePill?.();
      cleanupCharacterRulePill = undefined;
    }
  });
}

type CharacterLocationKind = "none" | "burg" | "marker";

interface LocationOption {
  cell: number;
  name: string;
}

function locationOptions(kind: CharacterLocationKind): LocationOption[] {
  if (kind === "burg") {
    return (pack.burgs ?? [])
      .filter(burg => burg?.i && !burg.removed && Number.isFinite(burg.cell))
      .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""))
      .map(burg => ({ cell: burg.cell, name: burg.name ?? "" }));
  }
  if (kind === "marker") {
    return (pack.markers ?? [])
      .filter(marker => marker?.name && Number.isFinite(marker.cell))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(marker => ({ cell: marker.cell, name: marker.name }));
  }
  return [];
}

/** A legacy raw cell that belongs to no burg or marker reads as no location. */
function locationKindFor(cell?: number): CharacterLocationKind {
  if (cell === undefined) return "none";
  if (locationOptions("burg").some(option => option.cell === cell)) return "burg";
  if (locationOptions("marker").some(option => option.cell === cell)) return "marker";
  return "none";
}

function locationFields(cell?: number): string {
  const kind = locationKindFor(cell);
  const optionsHtml = locationOptions(kind)
    .map(
      option =>
        `<option value="${option.cell}" ${option.cell === cell ? "selected" : ""}>${escapeHtml(option.name)}</option>`
    )
    .join("");

  const astral = isAstralView();
  return `<label class="astral-char-sheet__field">${t("Location")}<select id="characterLocationKind" class="astral-control">
      <option value="none" ${kind === "none" ? "selected" : ""}>${t("None")}</option>
      <option value="burg" ${kind === "burg" ? "selected" : ""}>${astral ? t("System") : t("Burg")}</option>
      <option value="marker" ${kind === "marker" ? "selected" : ""}>${astral ? t("Anomaly") : t("Marker")}</option>
    </select></label>
    <label class="astral-char-sheet__field">${t("Place")}<select id="characterLocationTarget" class="astral-control" ${kind === "none" ? "disabled" : ""}>${optionsHtml}</select></label>`;
}

function relationTargetOptions(kind: RelationKind): { id: number; name: string }[] {
  if (kind === "factions") {
    return (pack.factions ?? [])
      .filter(faction => faction && !faction.removed)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(faction => ({ id: faction.i, name: faction.name }));
  }
  if (kind === "states") {
    return (pack.states ?? [])
      .filter(state => state?.i && !state.removed)
      .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""))
      .map(state => ({ id: state.i, name: state.name ?? `${t("State")} ${state.i}` }));
  }
  return Characters.all()
    .filter(entry => !entry.removed)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(entry => ({ id: entry.i, name: entry.name }));
}

function relationTargetOptionsHtml(kind: RelationKind): string {
  const entries = relationTargetOptions(kind);
  return entries.length
    ? entries.map(entry => `<option value="${entry.id}">${escapeHtml(entry.name)}</option>`).join("")
    : `<option value="">${t("None")}</option>`;
}

function updateRelationTargets(kind: RelationKind): void {
  const target = findEl<HTMLSelectElement>("newRelationTarget");
  if (!target) return;
  target.innerHTML = relationTargetOptionsHtml(kind);
  target.disabled = !relationTargetOptions(kind).length;
}

function syncRoleRowTargetHint(event: Event): void {
  const row = (event.target as HTMLElement)?.closest<HTMLElement>("[data-role-row]");
  if (!row) return;
  const kind = row.querySelector<HTMLSelectElement>("[data-role='targetKind']")?.value as HistRefKind;
  const id = Number(row.querySelector<HTMLInputElement>("[data-role='targetId']")?.value);
  const hint = row.querySelector<HTMLElement>("[data-role-target-name]");
  if (hint && kind && Number.isFinite(id)) hint.textContent = targetName({ kind, id });
}

function renderDetails(character: HistoricalFigure, activeTab: CharacterSheetTab): string {
  const cultures = (pack.cultures ?? [])
    .filter(culture => culture?.i)
    .map(
      culture =>
        `<option value="${culture.i}" ${culture.i === character.culture ? "selected" : ""}>${escapeHtml(culture.name ?? `Culture ${culture.i}`)}</option>`
    )
    .join("");
  const rolesRowsHtml = (character.roles ?? []).map(roleRow).join("");
  const relationsRowsHtml = relationRows(character);
  const relationsCount = RELATION_KINDS.reduce(
    (total, kind) => total + Object.keys(character.relations?.[kind] ?? {}).length,
    0
  );
  const initialTargets = relationTargetOptions("factions");
  const wielded = (pack.history?.relics ?? []).filter(
    relic => (relic.grantsTier ?? 0) > 0 && relic.holder?.kind === "figure" && relic.holder.id === character.i
  );
  const wieldsHtml = wielded.length
    ? `<div id="characterWieldedRelics" class="astral-char-sheet__relics">${escapeHtml(t("Wields"))}: ${wielded
        .map(relic => `${escapeHtml(relic.name)} (${escapeHtml(powerTierLabel(relic.grantsTier!))})`)
        .join(", ")}</div>`
    : "";

  return renderCharacterSheetHtml({
    ids: SECTOR_SHEET_IDS,
    activeTab,
    name: character.name,
    status: Characters.status(character),
    age: ageOf(character),
    birth: character.birth,
    death: character.death,
    gender: character.gender,
    powerTier: character.powerTier,
    wieldsHtml,
    alignment: character.alignment,
    virtues: character.virtues,
    vices: character.vices,
    manual: character.manual,
    lock: character.lock,
    canLocate: character.cell !== undefined,
    cultureOptionsHtml: cultures,
    locationHtml: locationFields(character.cell),
    tags: character.tags,
    note: character.note,
    rolesHeaderHtml: `<th style="width: 7.5em;">${t("Type")}</th><th style="width: 6.5em;">${t("Kind")}</th><th>${t("Target")}</th><th style="width: 4.5em;">${t("From")}</th><th style="width: 4.5em;">${t("To")}</th><th style="width: 7em;">${t("Specialty")}</th><th></th>`,
    rolesRowsHtml,
    rolesCount: character.roles?.length ?? 0,
    relationsHeaderHtml: `<th style="width: 7em;">${t("Kind")}</th><th>${t("Target")}</th><th style="width: 8.5em;">${t("Relation")}</th><th></th>`,
    relationsRowsHtml,
    relationsCount,
    relationsTitle: t("Relations"),
    relationAddHtml: /* html */ `
      <div class="astral-char-sheet__add-row">
        <select id="newRelationKind" class="astral-control" aria-label="${t("Kind")}">${RELATION_KINDS.map(kind => `<option value="${kind}">${capitalize(kind)}</option>`).join("")}</select>
        <select id="newRelationTarget" class="astral-control" aria-label="${t("Target")}" ${initialTargets.length ? "" : "disabled"}>${relationTargetOptionsHtml("factions")}</select>
        <select id="newRelationTier" class="astral-control" aria-label="${t("Relation")}">${RELATIONS.map(rel => `<option value="${rel}">${rel}</option>`).join("")}</select>
        <button id="addRelationButton" type="button" class="astral-btn">${t("+ Relation")}</button>
      </div>`,
    hero: character.hero,
    fateHero: character.fateHero,
    villainSchemes: villainSchemesOf(character.i),
    ruleSystem: FateSheets.getRuleSystem(),
    fateScopeKey: "hero"
  });
}

function roleRow(role: HistoricalRole): string {
  const resolved = targetName(role.target);
  return /* html */ `
    <tr class="characterRoleRow" data-role-row>
      <td><select class="astral-control" data-role="type">${ROLE_TYPES.map(type => `<option value="${type}" ${role.type === type ? "selected" : ""}>${escapeHtml(roleName(type, capitalize(type)))}</option>`).join("")}</select></td>
      <td><select class="astral-control" data-role="targetKind">${REF_KINDS.map(kind => `<option value="${kind}" ${role.target.kind === kind ? "selected" : ""}>${capitalize(kind)}</option>`).join("")}</select></td>
      <td>
        <div class="astral-char-sheet__target-cell">
          <input class="astral-control astral-number" data-role="targetId" type="number" min="0" value="${role.target.id}"/>
          <span class="astral-char-sheet__target-hint" data-role-target-name title="${escapeHtml(resolved)}">${escapeHtml(resolved)}</span>
        </div>
      </td>
      <td><input class="astral-control astral-number" data-role="from" type="number" value="${role.from}"/></td>
      <td><input class="astral-control astral-number" data-role="to" type="number" value="${role.to ?? ""}"/></td>
      <td><input class="astral-control" data-role="specialty" value="${escapeHtml(role.specialty ?? "")}"/></td>
      <td><button type="button" class="astral-btn astral-btn--ghost astral-btn--icon icon-trash" data-remove-role data-tip="${t("Remove role")}"></button></td>
    </tr>`;
}

function relationRows(character: HistoricalFigure): string {
  return RELATION_KINDS.flatMap(kind => {
    const relations = character.relations?.[kind] ?? {};
    return Object.entries(relations).map(([targetId, tier]) => relationRow(kind, Number(targetId), tier));
  }).join("");
}

function relationRow(kind: RelationKind, targetId: number, tier: FactionRelation): string {
  return /* html */ `
    <tr class="characterRelationRow" data-relation-row data-kind="${kind}" data-target="${targetId}">
      <td>${capitalize(kind)}</td>
      <td>${escapeHtml(relationTargetName(kind, targetId))}</td>
      <td><select class="astral-control" data-relation-tier data-tier="${tier}">${RELATIONS.map(rel => `<option value="${rel}" ${tier === rel ? "selected" : ""}>${rel}</option>`).join("")}</select></td>
      <td><button type="button" class="astral-btn astral-btn--ghost astral-btn--icon icon-trash" data-remove-relation data-tip="${t("Remove relation")}"></button></td>
    </tr>`;
}

/** The name behind a relation's target, with its kind and id only when the target is gone */
function relationTargetName(kind: RelationKind, targetId: number): string {
  if (kind === "factions")
    return pack.factions?.find(faction => faction.i === targetId)?.name ?? `${t("Faction")} ${targetId}`;
  if (kind === "states") return pack.states?.[targetId]?.name ?? `${t("State")} ${targetId}`;
  return Characters.get(targetId)?.name ?? `${t("Character")} ${targetId}`;
}

function appendRoleRow(): void {
  findEl(SECTOR_SHEET_IDS.rolesRows)?.insertAdjacentHTML(
    "beforeend",
    roleRow({ type: "ruler", target: { kind: "state", id: 1 }, from: currentYear() })
  );
}

function appendRelationRow(): void {
  const kind = ensureEl<HTMLSelectElement>("newRelationKind").value as RelationKind;
  const rawTarget = Number(ensureEl<HTMLSelectElement>("newRelationTarget").value);
  const tier = ensureEl<HTMLSelectElement>("newRelationTier").value as FactionRelation;
  if (!Number.isInteger(rawTarget) || rawTarget < 0) return;

  const tbody = ensureEl(SECTOR_SHEET_IDS.relationsRows);
  const existing = tbody.querySelector<HTMLElement>(
    `[data-relation-row][data-kind="${kind}"][data-target="${rawTarget}"]`
  );
  if (existing) {
    const select = existing.querySelector<HTMLSelectElement>("[data-relation-tier]");
    if (select) {
      select.value = tier;
      select.dataset.tier = tier;
    }
    return;
  }
  tbody.insertAdjacentHTML("beforeend", relationRow(kind, rawTarget, tier));
}

function readNumber(id: string, fallback: number): number {
  const input = findEl<HTMLInputElement>(id);
  if (!input || input.value.trim() === "") return fallback;
  const value = Number(input.value);
  return Number.isFinite(value) ? value : fallback;
}

function readOptionalNumber(id: string): number | undefined {
  const input = findEl<HTMLInputElement>(id);
  if (!input || input.value.trim() === "") return undefined;
  const value = Number(input.value);
  return Number.isFinite(value) ? value : undefined;
}

function readLocationCell(): number | undefined {
  const kind = findEl<HTMLSelectElement>("characterLocationKind")?.value as CharacterLocationKind | undefined;
  if (!kind || kind === "none") return undefined;
  const value = Number(findEl<HTMLSelectElement>("characterLocationTarget")?.value);
  return Number.isFinite(value) ? value : undefined;
}

function readText(id: string): string {
  return findEl<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(id)?.value.trim() ?? "";
}

function readList(id: string): string[] {
  const text = readText(id);
  return text
    ? text
        .split(",")
        .map(entry => entry.trim())
        .filter(Boolean)
    : [];
}

function readRoles(): HistoricalRole[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-role-row]"))
    .map(row => {
      const type = row.querySelector<HTMLSelectElement>("[data-role='type']")?.value as HistoricalRole["type"];
      const targetKind = row.querySelector<HTMLSelectElement>("[data-role='targetKind']")?.value as HistRefKind;
      const targetId = Number(row.querySelector<HTMLInputElement>("[data-role='targetId']")?.value);
      const from = Number(row.querySelector<HTMLInputElement>("[data-role='from']")?.value);
      const toRaw = row.querySelector<HTMLInputElement>("[data-role='to']")?.value.trim();
      const specialty = row.querySelector<HTMLInputElement>("[data-role='specialty']")?.value.trim();
      if (!type || !targetKind || !Number.isFinite(targetId) || !Number.isFinite(from)) return undefined;
      return {
        type,
        target: { kind: targetKind, id: targetId },
        from,
        ...(toRaw ? { to: Number(toRaw) } : {}),
        ...(specialty ? { specialty } : {})
      } satisfies HistoricalRole;
    })
    .filter((role): role is HistoricalRole => Boolean(role));
}

function readRelations(character: Character): Character["relations"] {
  const relations: NonNullable<Character["relations"]> = { ...(character.relations ?? {}) };
  for (const kind of RELATION_KINDS) relations[kind] = {};

  for (const row of Array.from(document.querySelectorAll<HTMLElement>("[data-relation-row]"))) {
    const kind = row.dataset.kind as RelationKind;
    const target = Number(row.dataset.target);
    const tier = row.querySelector<HTMLSelectElement>("[data-relation-tier]")?.value as FactionRelation;
    if (!kind || !Number.isFinite(target) || !tier) continue;
    relations[kind]![target] = tier;
  }
  return relations;
}

function snapshotForm(character: HistoricalFigure): HistoricalFigure {
  const root = ensureEl(detailsId);
  const culture = readNumber(SECTOR_SHEET_IDS.culture, character.culture);
  const traitsBox = findEl(SECTOR_SHEET_IDS.traitsBox);
  const alignment = (readText(SECTOR_SHEET_IDS.alignment) as Alignment) || undefined;
  const tierSelect = findEl<HTMLSelectElement>(SECTOR_SHEET_IDS.powerTier);
  const powerTier = tierSelect ? Number(tierSelect.value) || undefined : character.powerTier;
  return {
    ...character,
    name: readText(SECTOR_SHEET_IDS.name) || character.name,
    culture,
    birth: readNumber(SECTOR_SHEET_IDS.birth, character.birth),
    death: readOptionalNumber(SECTOR_SHEET_IDS.death),
    gender: readText(SECTOR_SHEET_IDS.gender) || undefined,
    cell: readLocationCell(),
    manual: Boolean(findEl<HTMLInputElement>(SECTOR_SHEET_IDS.manual)?.checked),
    lock: Boolean(findEl<HTMLInputElement>(SECTOR_SHEET_IDS.lock)?.checked),
    alignment,
    virtues: readTraitDataset(traitsBox, "virtues"),
    vices: readTraitDataset(traitsBox, "vices"),
    tags: readList(SECTOR_SHEET_IDS.tags),
    note: readText(SECTOR_SHEET_IDS.note) || undefined,
    roles: readRoles(),
    relations: readRelations(character),
    powerTier,
    hero: readHeroFromSheet(root, character.hero, SECTOR_SHEET_IDS),
    fateHero: character.fateHero
  };
}

function deleteCharacter(characterId: number): void {
  const character = Characters.get(characterId);
  if (!character) return;
  Dialog.confirm({
    message: `${t("Remove")} ${escapeHtml(character.name)}?`,
    onConfirm: () => {
      Characters.remove(characterId);
      refreshCharacters();
      Dialog.close(detailsId);
    }
  });
}

export const CHARACTER_CSV_COLUMNS = CSV_COLUMNS;

export function characterCsvRows(list: readonly HistoricalFigure[]): (string | number)[][] {
  return list.map(character => [
    character.i,
    character.name,
    character.culture,
    character.birth,
    character.death ?? "",
    character.gender ?? "",
    character.alignment ?? "",
    statusOf(character),
    roleSummary(character),
    factionSummary(character),
    character.hero ? "Hero" : "",
    (character.tags ?? []).join(", "),
    character.note ?? ""
  ]);
}

function exportCsv(): void {
  Csv.download("Characters", CSV_COLUMNS, characterCsvRows(Characters.all()));
}

export function importCharacterCsv(text: string): { updated: number; added: number; skipped: number } {
  const table = Csv.read(text, CSV_COLUMNS, { required: ["Name", "Culture"] });
  let updated = 0;
  let added = 0;
  let skipped = 0;

  for (const row of table.rows) {
    const name = row.Name?.trim();
    const culture = Number(row.Culture);
    if (!name || !Number.isInteger(culture) || !pack.cultures?.[culture]) {
      skipped += 1;
      continue;
    }
    const id = Number(row.Id);
    const patch = {
      name,
      culture,
      birth: row.Birth ? Number(row.Birth) : currentYear() - 25,
      death: row.Death ? Number(row.Death) : undefined,
      gender: row.Gender?.trim() || undefined,
      alignment: ALIGNMENTS.includes(row.Alignment as Alignment) ? (row.Alignment as Alignment) : undefined,
      note: row.Note?.trim() || undefined,
      tags: row.Tags
        ? row.Tags.split(",")
            .map(tag => tag.trim())
            .filter(Boolean)
        : []
    };

    if (Number.isInteger(id) && id >= 0 && Characters.get(id)) {
      Characters.update(id, patch);
      updated += 1;
    } else {
      Characters.add({ ...patch, manual: true });
      added += 1;
    }
  }

  return { updated, added, skipped };
}

function importCsv(): void {
  Csv.pick(text => {
    try {
      const result = importCharacterCsv(text);
      Dialog.message({
        title: t("Characters imported"),
        message: t("{{updated}} updated, {{added}} added, {{skipped}} skipped", {
          updated: result.updated,
          added: result.added,
          skipped: result.skipped
        })
      });
      refreshCharacters();
    } catch (error) {
      Dialog.message({ title: t("Import failed"), message: escapeHtml(String(error)) });
    }
  });
}

export const CharactersEditor = {
  open,
  close: () => Dialog.close(dialogId),
  openDetails: openCharacterDetails,
  importCsv: importCharacterCsv
};
