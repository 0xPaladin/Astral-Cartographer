// The Star Systems overview: every burg on the map read as a star system — its class, its
// world type, the installations that make it what it is. Read-only, styled like the Burgs
// overview editor (full-width table, bottom filters and buttons, column sorting).

import { Controllers } from "@/controllers";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { Markets } from "@/model/economy/markets-generator";
import { Prosperity } from "@/model/economy/prosperity";
import { SystemEconomy } from "@/model/economy/system-economy";
import { type StarSystem, systemsOf, toSystem } from "@/model/physical/astral-naming";
import { spaceportTierLabel } from "@/model/physical/astral-spaceports";
import { Burgs } from "@/model/political/burgs-generator";
import type { SystemCultureRegime } from "@/model/system/system-society";
import { forSystemBurg } from "@/model/system/system-stats";
import { Tags } from "@/model/tags";
import { formatCapacity, getMoneySymbol } from "@/model/units";
import { removeEmblem } from "@/renderers/draw-emblems";
import { Layers } from "@/renderers/layers";
import { Csv } from "@/services/io/csv";
import { astralShell } from "@/shell/shell-state";
import { developmentEffectSummary } from "@/ui/development-effects-view";
import { developmentTip } from "@/ui/development-view";
import { Dialog } from "@/ui/dialog/dialog";
import { closeEntityDialogs } from "@/ui/dialog/dialog-helpers";
import { applyLineHighlighting } from "@/ui/dialog/highlighting";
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
import { EconomyTerms, prosperityTip, renderProsperityPercent } from "@/ui/economy-view";
import { zoomTo } from "@/ui/map/zoom";
import { tip } from "@/ui/tooltips";
import { ensureEl, escapeHtml } from "@/utils";
import { sentences, t } from "@/utils/i18n";
import { rn, si } from "@/utils/number-utils";

const dialogId = "astralSystems" as const;
const position = { my: "right top", at: "right-10 top+10", of: "svg", collision: "fit" };
const CSV_COLUMNS = [
  "Id",
  "System",
  "Class",
  "Province",
  "State",
  "Culture",
  "Group",
  "Regime",
  "Culture Set",
  "Population",
  "Product",
  "Prosperity",
  "Development",
  "Development Effects",
  "Wealth",
  "Balance",
  "Net",
  "Upkeep",
  "Unrest",
  "Capital",
  "Spaceport",
  "Market",
  "Traits",
  "Reason",
  "Tags"
];

const REGIME_OPTIONS: { id: string; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "nearFuture", label: "Near Future" },
  { id: "swordAndPlanet", label: "Sword and Planet" },
  { id: "shattered", label: "Remnant" }
];
const regimeLabel = (id: string): string => REGIME_OPTIONS.find(option => option.id === id)?.label ?? id;
const CLASS_RANK: Record<string, number> = { O: 0, B: 1, A: 2, F: 3, G: 4, K: 5, M: 6 };

function getCenteredMarket(burgId: number) {
  return pack.markets?.find(market => market.centerBurgId === burgId);
}

const isNonMarket = (system: StarSystem): boolean =>
  Boolean(system.state && effectiveEconomyMode(pack.states[system.state]) !== "market");

const SOURCE_LABELS: Record<string, string> = {
  sector: "sector policy",
  system: "system",
  world: "world run",
  estimate: "estimate"
};

function sourceNote(authority: string | undefined): string {
  return authority ? ` · ${SOURCE_LABELS[authority] ?? authority}` : "";
}

type FilterState = { search: string; stateId: number; cultureId: number };
let filterState: FilterState;
let cachedSystems: StarSystem[] | null = null;
let searchTimer: ReturnType<typeof setTimeout> | undefined;

const getSystems = (): StarSystem[] => (cachedSystems ??= systemsOf());

const columns: EditorColumn<StarSystem>[] = [
  { key: "locate", width: "0.8em", permanent: true, sortBy: system => system.id },
  {
    key: "name",
    label: t("System"),
    width: "8em",
    permanent: true,
    sortBy: system => system.name || "",
    sortType: "alpha"
  },
  {
    key: "class",
    label: t("Class"),
    width: "4.5em",
    sortBy: system => CLASS_RANK[system.class] ?? 99,
    tip: t("Spectral class of the primary star")
  },
  {
    key: "province",
    label: t("Province"),
    width: "8em",
    hidden: true,
    mobileHidden: true,
    sortType: "alpha",
    sortBy: system => {
      const b = pack.burgs[system.id];
      const p = b ? pack.cells.province[b.cell] : 0;
      return p ? pack.provinces[p]?.name || "" : "";
    }
  },
  {
    key: "state",
    label: t("State"),
    width: "7em",
    sortBy: system => pack.states[system.state]?.name || "",
    sortType: "alpha"
  },
  {
    key: "culture",
    label: t("Culture"),
    width: "7em",
    mobileHidden: true,
    sortBy: system => pack.cultures[system.culture]?.name || "",
    sortType: "alpha"
  },
  {
    key: "group",
    label: t("Group"),
    width: "7em",
    hidden: true,
    mobileHidden: true,
    sortBy: system => pack.burgs[system.id]?.group || "",
    sortType: "alpha"
  },
  {
    key: "cultureRegime",
    label: t("Regime"),
    width: "10em",
    mobileHidden: true,
    sortBy: system => system.cultureRegime || "",
    sortType: "alpha"
  },
  {
    key: "cultureSet",
    label: t("Culture Set"),
    width: "8em",
    mobileHidden: true,
    sortBy: system => system.cultureSet || "",
    sortType: "alpha"
  },
  {
    key: "population",
    label: t("Population"),
    width: "7em",
    defaultSort: "desc",
    sortBy: system => system.population
  },
  {
    key: "grossproduct",
    label: t("Product"),
    width: "6.5em",
    hidden: true,
    mobileHidden: true,
    sortBy: system =>
      isNonMarket(system)
        ? rn(SystemEconomy.get(system.id)?.gross ?? 0, 2)
        : (forSystemBurg(system.id)?.profile.product ?? rn(pack.burgs[system.id]?.product || 0, 2))
  },
  {
    key: "prosperity",
    label: t("Prosperity"),
    width: "6.5em",
    hidden: true,
    mobileHidden: true,
    tip: sentences(EconomyTerms.prosperity(), EconomyTerms.openValue()),
    sortBy: system =>
      (isNonMarket(system) ? SystemEconomy.get(system.id)?.access : undefined) ??
      forSystemBurg(system.id)?.profile.prosperity ??
      Prosperity.getBurg(system.id)?.prosperity ??
      -1
  },
  {
    key: "development",
    label: t("Development"),
    width: "7.5em",
    hidden: true,
    mobileHidden: true,
    tip: t("Development of the system's land, 0–100, and its era"),
    sortBy: system => {
      const profile = forSystemBurg(system.id)?.profile;
      if (profile) return profile.development;
      const b = pack.burgs[system.id];
      return b ? (pack.cells.development?.[b.cell] ?? -1) : -1;
    }
  },
  {
    key: "productpercapita",
    label: t("Wealth"),
    width: "6.5em",
    hidden: true,
    mobileHidden: true,
    tip: sentences(EconomyTerms.wealth(), EconomyTerms.openValue()),
    sortBy: system => {
      if (isNonMarket(system)) return SystemEconomy.get(system.id)?.prosperityBreakdown?.comfort ?? -1;
      const profile = forSystemBurg(system.id)?.profile;
      if (profile) return profile.productPerPerson;
      const b = pack.burgs[system.id];
      return b && b.population! > 0 ? rn((b.product || 0) / b.population!, 2) : 0;
    }
  },
  {
    key: "treasury",
    label: t("Balance"),
    width: "6.5em",
    hidden: true,
    mobileHidden: true,
    sortBy: system =>
      isNonMarket(system)
        ? rn(SystemEconomy.get(system.id)?.stockpile ?? 0, 2)
        : rn(pack.burgs[system.id]?.treasury || 0, 2)
  },
  {
    key: "net",
    label: t("Net"),
    width: "6em",
    hidden: true,
    mobileHidden: true,
    tip: t("System net production sent to the state after local upkeep"),
    sortBy: system => SystemEconomy.get(system.id)?.net ?? -1
  },
  {
    key: "upkeep",
    label: t("Upkeep"),
    width: "6em",
    hidden: true,
    mobileHidden: true,
    tip: t("Local system upkeep paid before net"),
    sortBy: system => SystemEconomy.get(system.id)?.upkeep.total ?? -1
  },
  {
    key: "unrest",
    label: t("Unrest"),
    width: "5.5em",
    hidden: true,
    mobileHidden: true,
    tip: t("Local unrest from shortage and size"),
    sortBy: system => SystemEconomy.get(system.id)?.unrest ?? -1
  },
  {
    key: "traits",
    label: t("Traits"),
    width: "12em",
    sortBy: system => system.traits.join(", "),
    sortType: "alpha"
  },
  {
    key: "reason",
    label: t("Reason"),
    width: "10em",
    mobileHidden: true,
    sortBy: system => system.hook?.name ?? "",
    sortType: "alpha"
  },
  {
    key: "tags",
    label: t("Tags"),
    width: "12em",
    mobileHidden: true,
    sortBy: system => system.tags.join(", "),
    sortType: "alpha"
  },
  {
    key: "capital",
    label: t("Capital"),
    icon: "icon-star-empty",
    width: "2.2em",
    mobileHidden: true,
    sortBy: system => (system.capital ? 1 : 0)
  },
  {
    key: "port",
    label: t("Spaceport"),
    icon: "icon-anchor",
    width: "2.2em",
    mobileHidden: true,
    sortBy: system => {
      const rank = system.spaceportTier;
      return system.port ? (rank === "major" ? 3 : rank === "station" ? 2 : 1) : 0;
    }
  },
  {
    key: "market",
    label: t("Market"),
    icon: "icon-store",
    width: "2.2em",
    mobileHidden: true,
    sortBy: system => (getCenteredMarket(system.id) ? 1 : 0)
  },
  { key: "edit", width: "1.1em", sortBy: system => system.id },
  { key: "lock", width: "1.1em", sortBy: system => (pack.burgs[system.id]?.lock ? 1 : 0) },
  { key: "remove", width: "1.4em", permanent: true, sortBy: system => system.id }
];

const systemsTable = initEditorTable<StarSystem>({
  dialogId,
  getData: () => {
    SystemEconomy.refresh();
    return sortDataByColumns(dialogId, getFilteredSystems(), columns);
  },
  onUpdate: renderSystemRows
});

function open(): void {
  if (options.app.mode) return;
  filterState = dialogState.get(dialogId, "filters", () => ({ search: "", stateId: -1, cultureId: -1 }));
  Dialog.closeAll(`#${dialogId}, .stable`);

  renderDialog();
  updateFilter();
  systemsTable.reset();

  Dialog.open(dialogId, {
    title: t("Star Systems"),
    width: 1000,
    resizable: false,
    onClose: closeStarSystems,
    position
  });
}

function renderDialog(): void {
  Dialog.destroy(dialogId);

  const html = /* html */ `<div id="${dialogId}" class="dialog stable editorDialog tableEditorDialog">
    <div id="astralBody" class="table">${renderEditorHeader({ dialogId, columns })}</div>
    <div id="astralFilters" data-tip="${t("Apply a filter")}" class="editorFilters">
      <label for="astralSearch" data-tip="${t("Filter by name, class, world type, trait, reason, tag, state or culture")}"
        >${t("Search")}: <input id="astralSearch" type="search"
      /></label>
      <label for="astralFilterState">${t("State")}: <select id="astralFilterState"></select></label>
      <label for="astralFilterCulture">${t("Culture")}: <select id="astralFilterCulture"></select></label>
    </div>

    <div id="astralFooter" class="totalLine">
      <div data-tip="${t("Systems shown")}" style="margin-left: 5px">
        ${t("Systems")}:&nbsp;<span id="astralCount">0</span>
      </div>
      <div data-tip="${t("Average population")}" style="margin-left: 12px" data-col="population">
        ${t("Avg population")}:&nbsp;<span id="astralAvgPopulation">0</span>
      </div>
    </div>

    <div id="astralBottom" class="editorToolbar">
      <button id="astralRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="astralExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
    </div>
  </div>`;
  ensureEl("dialogs").insertAdjacentHTML("beforeend", html);

  ensureEl<HTMLInputElement>("astralSearch").value = filterState.search;
  bindColumnSorting(dialogId, systemsTable.reset);
  applyLineHighlighting(dialogId, ({ cellId }) => pack.cells.burg[cellId]);

  initColumnVisibility({
    dialogId,
    columns,
    onUpdate: () => Dialog.update(dialogId, { position })
  });

  ensureEl("astralRefresh").addEventListener("click", refreshSystems);
  ensureEl("astralExport").addEventListener("click", downloadSystemsData);
  ensureEl("astralFilterState").addEventListener("change", onFilterChange);
  ensureEl("astralFilterCulture").addEventListener("change", onFilterChange);
  ensureEl("astralSearch").addEventListener("input", onSearchInput);
}

function closeStarSystems(): void {
  clearTimeout(searchTimer);
  searchTimer = undefined;
  cachedSystems = null;
  Dialog.destroy(dialogId);
}

function refreshSystems(): void {
  cachedSystems = null;
  updateFilter();
  systemsTable.reset();
}

function updateFilter(): void {
  const stateFilter = ensureEl<HTMLSelectElement>("astralFilterState");
  const validStateIds = new Set(pack.states.filter(state => !state.removed).map(state => state.i));
  if (!validStateIds.has(filterState.stateId)) filterState.stateId = -1;
  stateFilter.options.length = 0;
  stateFilter.options.add(new Option(t("All"), "-1", false, filterState.stateId === -1));
  stateFilter.options.add(new Option(pack.states[0].name, "0", false, filterState.stateId === 0));
  const statesSorted = pack.states.filter(s => s.i && !s.removed).sort((a, b) => (a.name > b.name ? 1 : -1));
  statesSorted.forEach(
    s => void stateFilter.options.add(new Option(s.name, String(s.i), false, s.i === filterState.stateId))
  );

  const cultureFilter = ensureEl<HTMLSelectElement>("astralFilterCulture");
  const validCultureIds = new Set(pack.cultures.filter(culture => !culture.removed).map(culture => culture.i));
  if (!validCultureIds.has(filterState.cultureId)) filterState.cultureId = -1;
  cultureFilter.options.length = 0;
  cultureFilter.options.add(new Option(t("All"), "-1", false, filterState.cultureId === -1));
  cultureFilter.options.add(new Option(pack.cultures[0].name, "0", false, filterState.cultureId === 0));
  const culturesSorted = pack.cultures.filter(c => c.i && !c.removed).sort((a, b) => (a.name > b.name ? 1 : -1));
  culturesSorted.forEach(
    c => void cultureFilter.options.add(new Option(c.name, String(c.i), false, c.i === filterState.cultureId))
  );
  dialogState.set(dialogId, "filters", filterState);
}

function onSearchInput(): void {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(onFilterChange, 120);
}

function onFilterChange(): void {
  clearTimeout(searchTimer);
  searchTimer = undefined;
  filterState.search = ensureEl<HTMLInputElement>("astralSearch").value;
  filterState.stateId = +ensureEl<HTMLSelectElement>("astralFilterState").value;
  filterState.cultureId = +ensureEl<HTMLSelectElement>("astralFilterCulture").value;
  dialogState.set(dialogId, "filters", filterState);
  systemsTable.reset();
}

function getFilteredSystems(): StarSystem[] {
  const searchText = filterState.search.toLowerCase().trim();
  let filtered = getSystems();

  if (searchText) {
    filtered = filtered.filter(system => {
      const state = pack.states[system.state]?.name || "";
      const culture = pack.cultures[system.culture]?.name || "";
      return Tags.matches(
        searchText,
        system.name,
        [...system.traits, ...system.tags],
        [state, culture, system.class, system.className, system.hook?.name]
      );
    });
  }
  if (filterState.stateId !== -1) filtered = filtered.filter(system => system.state === filterState.stateId);
  if (filterState.cultureId !== -1) filtered = filtered.filter(system => system.culture === filterState.cultureId);
  return filtered;
}

// totals and footer span the full filtered set, not just the current page
function renderSystemRows(view: TableView<StarSystem>): void {
  const body = ensureEl("astralBody");
  body.querySelectorAll(":scope > .states").forEach(row => {
    row.remove();
  });

  let lines = "";
  let totalPopulation = 0;

  for (const system of view.all) totalPopulation += system.population;

  const openTip = EconomyTerms.open();
  const capacityTip = t("Click to open the system capacity ledger");
  const treasuryTip = EconomyTerms.treasury();
  for (const system of view.rows) {
    const b = pack.burgs[system.id];
    const provId = b ? pack.cells.province[b.cell] : 0;
    const province = provId ? pack.provinces[provId]?.name || "" : "";
    const state = pack.states[system.state]?.name || "";
    const culture = pack.cultures[system.culture]?.name || "";
    const group = b?.group || "";
    const population = si(system.population);
    const stat = forSystemBurg(system.id);
    const profile = stat?.profile;
    const source = sourceNote(profile?.authority);
    const nonMarket = isNonMarket(system);
    const local = nonMarket ? SystemEconomy.get(system.id) : undefined;
    const grossProduct = nonMarket
      ? rn(local?.gross ?? 0, 2)
      : profile
        ? rn(profile.product, 2)
        : rn(b?.product || 0, 2);
    const productPerCapita = profile
      ? rn(profile.productPerPerson, 2)
      : b && b.population! > 0
        ? rn((b.product || 0) / b.population!, 2)
        : 0;
    const comfort = local?.prosperityBreakdown?.comfort ?? null;
    const treasury = nonMarket ? rn(local?.stockpile ?? 0, 2) : rn(b?.treasury || 0, 2);
    const living = profile ? null : Prosperity.getBurg(system.id);
    const prosperity = nonMarket
      ? (local?.access ?? profile?.prosperity ?? living?.prosperity ?? null)
      : (profile?.prosperity ?? living?.prosperity ?? null);
    const development = profile?.development ?? (b ? pack.cells.development?.[b.cell] : undefined);
    const developmentEffects = nonMarket ? local?.development : undefined;
    const developmentEffectsText = developmentEffectSummary(developmentEffects);
    const market = getCenteredMarket(system.id);
    const rowOpenTip = nonMarket ? capacityTip : openTip;

    lines += /* html */ `<div
        class="states"
        data-id="${system.id}"
        data-name="${escapeHtml(system.name)}"
        data-class="${escapeHtml(system.class)}"
        data-province="${escapeHtml(province)}"
        data-state="${escapeHtml(state)}"
        data-culture="${escapeHtml(culture)}"
        data-group="${escapeHtml(group)}"
        data-cultureregime="${escapeHtml(system.cultureRegime)}"
        data-cultureset="${escapeHtml(system.cultureSet)}"
        data-population="${system.population}"
        data-grossproduct="${grossProduct}"
        data-prosperity="${prosperity == null ? "" : rn(prosperity * 100)}"
        data-productpercapita="${nonMarket ? (comfort == null ? "" : rn(comfort, 2)) : productPerCapita}"
        data-treasury="${treasury}"
        data-net="${nonMarket ? rn(local?.net ?? 0, 2) : ""}"
        data-upkeep="${nonMarket ? rn(local?.upkeep.total ?? 0, 2) : ""}"
        data-unrest="${nonMarket ? rn((local?.unrest ?? 0) * 100) : ""}"
        data-traits="${escapeHtml(system.traits.join(", "))}"
        data-reason="${escapeHtml(system.hook?.name ?? "")}"
        data-tags="${escapeHtml(system.tags.join(", "))}"
      >
        <span data-tip="${t("Click to zoom")}" class="icon-dot-circled pointer" data-col="locate"></span>
        <input data-tip="${t("Name")}" class="astralName" value="${escapeHtml(system.name)}" data-col="name" disabled />
        <input data-tip="${t("Spectral class")}" value="${escapeHtml(system.class)}" data-col="class" disabled />
        <input data-tip="${t("Province")}" value="${escapeHtml(province)}" data-col="province" disabled />
        <input data-tip="${t("State")}" value="${escapeHtml(state)}" data-col="state" disabled />
        <input data-tip="${t("Dominant culture")}" value="${escapeHtml(culture)}" data-col="culture" disabled />
        <input data-tip="${t("Group")}" value="${escapeHtml(group)}" data-col="group" disabled />
        <select data-tip="${t("Regime")}" data-col="cultureRegime"${system.cultureRegime === "auto" ? ' class="autoRegime"' : ""}>${REGIME_OPTIONS.map(
          option =>
            `<option value="${option.id}"${option.id === system.cultureRegime ? " selected" : ""}>${option.label}</option>`
        ).join("")}</select>
        <input data-tip="${t("Culture Set")}" value="${escapeHtml(system.cultureSet)}" data-col="cultureSet" disabled />
        <input data-tip="${t("Population")}" value="${population}" data-col="population" disabled />
        <div data-col="grossproduct" class="burgEconomy pointer" data-tip="${sentences(
          nonMarket ? t("Gross system capacity") : EconomyTerms.product(),
          rowOpenTip,
          ...(developmentEffectsText
            ? [t("Development effects: {{effects}}", { effects: developmentEffectsText })]
            : [])
        )}${escapeHtml(nonMarket ? "" : source)}">
          ${
            nonMarket
              ? formatCapacity(local?.gross ?? 0)
              : `<span>${getMoneySymbol()}</span>
          <input class="pointer" value="${grossProduct}" readonly />`
          }
        </div>
        <div data-col="prosperity" class="burgEconomy pointer" data-tip="${prosperity == null ? EconomyTerms.noData() : `${sentences(prosperityTip(prosperity), rowOpenTip)}${escapeHtml(nonMarket ? "" : source)}`}">
          ${prosperity == null ? "—" : renderProsperityPercent(prosperity)}
        </div>
        ${
          development !== undefined
            ? `<div data-tip="${developmentTip(development)}${escapeHtml(source)}" data-col="development">${development}</div>`
            : `<div class="placeholder" data-col="development"></div>`
        }
        <div data-col="productpercapita" class="burgEconomy pointer" data-tip="${
          nonMarket
            ? sentences(t("Comfort: surplus capacity per bare need"), rowOpenTip)
            : `${sentences(EconomyTerms.wealth(), rowOpenTip)}${escapeHtml(source)}`
        }">
          ${
            nonMarket
              ? comfort == null
                ? "—"
                : `${rn(comfort, 2)}×`
              : `<span>${getMoneySymbol()}</span>
          <input class="pointer" value="${productPerCapita}" readonly />`
          }
        </div>
        <div data-col="treasury" class="burgEconomy pointer" data-tip="${sentences(nonMarket ? t("Local capacity stockpile") : treasuryTip, rowOpenTip)}">
          ${
            nonMarket
              ? formatCapacity(local?.stockpile ?? 0)
              : `<span>${getMoneySymbol()}</span>
          <input class="pointer" value="${treasury}" readonly />`
          }
        </div>
        <div data-col="net" class="pointer" data-tip="${nonMarket ? t("System net production after local upkeep") : t("Market systems use credits")}">
          ${nonMarket ? formatCapacity(local?.net ?? 0) : "—"}
        </div>
        <div data-col="upkeep" class="pointer" data-tip="${nonMarket ? t("Local upkeep paid before net") : t("Market systems use credits")}">
          ${nonMarket ? formatCapacity(local?.upkeep.total ?? 0) : "—"}
        </div>
        <div data-col="unrest" class="pointer" data-tip="${nonMarket ? t("Local unrest from shortage and size") : t("Market systems use credits")}">
          ${nonMarket ? `${rn((local?.unrest ?? 0) * 100)}%` : "—"}
        </div>
        <input data-tip="${t("Traits")}" value="${escapeHtml(system.traits.join(", "))}" data-col="traits" disabled />
        <input data-tip="${t("Reason")}" value="${escapeHtml(system.hook ? `${system.hook.icon} ${system.hook.name}` : "")}" data-col="reason" disabled />
        <input data-tip="${t("World tags")}" value="${escapeHtml(system.tags.join(", "))}" data-col="tags" disabled />
        <span data-col="capital"
          data-tip="${system.capital ? t("Capital") : t("Not a capital")}"
          class="icon-star-empty${system.capital ? "" : " inactive"}"></span>
        <span data-col="port"
          data-tip="${system.spaceportTier ? `${spaceportTierLabel(system.spaceportTier)} ${t("spaceport")}` : t("No spaceport")}"
          class="icon-anchor${system.port ? "" : " inactive"}"></span>
        <span data-col="market"
          data-tip="${market ? t("Center of the {{market}} market. Click to open", { market: Markets.getName(market) }) : t("This system is NOT a market center")}"
          class="icon-store${market ? " pointer" : " inactive"}" data-market="${market?.i ?? ""}"></span>
        <span data-col="edit" data-tip="${t("Open the System Editor")}" class="icon-pencil"></span>
        <span data-col="lock" class="locks pointer ${b?.lock ? "icon-lock" : "icon-lock-open inactive"}" data-lock-tip></span>
        <span data-col="remove" data-tip="${t("Remove")}" class="icon-trash-empty"></span>
      </div>`;
  }
  body.insertAdjacentHTML("beforeend", lines);

  ensureEl("astralCount").textContent = `${view.all.length} of ${getSystems().length}`;
  ensureEl("astralAvgPopulation").textContent = view.all.length
    ? si(Math.round(totalPopulation / view.all.length))
    : "0";

  renderEditorPagination(ensureEl("astralFooter"), view, systemsTable.goto);

  body.querySelectorAll("div.states").forEach(el => void el.addEventListener("mouseenter", onSystemHighlightOn));
  body
    .querySelectorAll("div.states")
    .forEach(el => void el.addEventListener("mouseleave", () => onSystemHighlightOff()));
  body.querySelectorAll("div > span.icon-dot-circled").forEach(el => void el.addEventListener("click", zoomIntoSystem));
  body.querySelectorAll("div > span.locks").forEach(el => void el.addEventListener("click", toggleSystemLockStatus));
  body.querySelectorAll("div > span.icon-pencil").forEach(el => void el.addEventListener("click", openSystemEditor));
  body.querySelectorAll<HTMLElement>(".burgEconomy").forEach(el => {
    el.addEventListener("click", () => {
      const id = +(el.closest(".states") as HTMLElement).dataset.id!;
      const burg = pack.burgs[id];
      const state = pack.states[burg?.state ?? 0];
      if (state?.i && effectiveEconomyMode(state) !== "market") Controllers.EconomyOverview.openSystemCapacity(id);
      else Controllers.BurgEconomyOverview.open(id);
    });
  });
  body.querySelectorAll<HTMLElement>("span.icon-store[data-market]").forEach(el => {
    if (el.dataset.market) el.addEventListener("click", () => Controllers.MarketOverview.open(+el.dataset.market!));
  });
  body
    .querySelectorAll("div > span.icon-trash-empty")
    .forEach(el => void el.addEventListener("click", triggerSystemRemove));
  body
    .querySelectorAll<HTMLSelectElement>('select[data-col="cultureRegime"]')
    .forEach(el => void el.addEventListener("change", onRegimeChange));
}

function onRegimeChange(this: HTMLSelectElement): void {
  const burgId = Number((this.closest(".states") as HTMLElement).dataset.id);
  if (!burgId) return;
  astralShell.setSectorSystemRegime(burgId, this.value as SystemCultureRegime);
  this.classList.toggle("autoRegime", this.value === "auto");
  if (cachedSystems && pack.burgs[burgId]) {
    const idx = cachedSystems.findIndex(s => s.id === burgId);
    if (idx !== -1) cachedSystems[idx] = toSystem(pack.burgs[burgId]);
  }
}

function onSystemHighlightOn(event: Event): void {
  const burg = Number((event.currentTarget as HTMLElement).dataset.id);
  const label = document.querySelector(`#labels [data-label-type='burg'][data-id='${burg}']`);
  if (label) label.classList.add("drag");
}

function onSystemHighlightOff(): void {
  document.querySelectorAll("text[data-label-type='burg'].drag").forEach(label => {
    label.classList.remove("drag");
  });
}

function zoomIntoSystem(this: HTMLElement): void {
  const line = this.closest<HTMLElement>(".states")!;
  const burg = Number(line.dataset.id);
  const burgObject = pack.burgs[burg];
  if (!burgObject) return;
  zoomTo(burgObject.x, burgObject.y, 8, 2000);
}

function toggleSystemLockStatus(this: HTMLElement): void {
  const burgId = +(this.closest(".states") as HTMLElement).dataset.id!;
  Burgs.setLocked(burgId, !pack.burgs[burgId]?.lock);
  if (this.classList.contains("icon-lock")) {
    this.classList.remove("icon-lock");
    this.classList.add("icon-lock-open", "inactive");
  } else {
    this.classList.remove("icon-lock-open", "inactive");
    this.classList.add("icon-lock");
  }
}

function triggerSystemRemove(this: HTMLElement): void {
  const burgId = +(this.closest(".states") as HTMLElement).dataset.id!;
  if (pack.burgs[burgId]?.capital) {
    tip(sentences(t("You cannot remove the capital"), t("You must change the state capital first")), false, "error");
    return;
  }
  if (pack.markets?.some(m => m.centerBurgId === burgId)) {
    tip(t("You cannot remove a market center system. Please remove the market first"), false, "error");
    return;
  }
  Dialog.confirm({
    title: t("Remove"),
    message: `${t("Are you sure you want to remove the system?")}<br>${t("This action cannot be reverted")}`,
    confirm: t("Remove"),
    onConfirm: () => {
      Burgs.remove(burgId);
      cachedSystems = null;
      closeEntityDialogs();
      removeEmblem("burg", burgId);
      systemsTable.refresh();
      Layers.draw("systems", "burgIcons", "labels", "goods", "trade");
    }
  });
}

function openSystemEditor(this: HTMLElement): void {
  const line = this.closest<HTMLElement>(".states")!;
  const burg = Number(line.dataset.id);
  if (!pack.burgs[burg] || pack.burgs[burg].removed) {
    tip(t("This system is not on the map anymore"), false, "error");
    return;
  }
  Controllers.AstralSystemEditor.open(burg);
}

function downloadSystemsData(): void {
  SystemEconomy.refresh();
  const rows = getSystems().map(system => {
    const b = pack.burgs[system.id];
    const provId = b ? pack.cells.province[b.cell] : 0;
    const province = provId ? pack.provinces[provId]?.name || "" : "";
    const state = pack.states[system.state]?.name || "";
    const culture = pack.cultures[system.culture]?.name || "";
    const living = Prosperity.getBurg(system.id);
    const profile = forSystemBurg(system.id)?.profile;
    const market = getCenteredMarket(system.id);
    const nonMarket = isNonMarket(system);
    const local = nonMarket ? SystemEconomy.get(system.id) : undefined;
    const prosperity = nonMarket
      ? (local?.access ?? profile?.prosperity ?? living?.prosperity)
      : (profile?.prosperity ?? living?.prosperity);
    const comfort = local?.prosperityBreakdown?.comfort;
    return [
      system.id,
      system.name,
      `${system.class} ${system.className}`,
      province,
      state,
      culture,
      b?.group || "",
      regimeLabel(system.cultureRegime),
      system.cultureSet,
      system.population,
      nonMarket ? rn(local?.gross ?? 0, 2) : profile ? rn(profile.product, 2) : rn(b?.product || 0, 2),
      prosperity == null ? "" : rn(prosperity * 100),
      profile?.development ?? (b && pack.cells.development ? pack.cells.development[b.cell] : ""),
      nonMarket ? developmentEffectSummary(local?.development) : "",
      nonMarket
        ? comfort != null
          ? rn(comfort, 2)
          : ""
        : profile
          ? rn(profile.productPerPerson, 2)
          : b && b.population! > 0
            ? rn((b.product || 0) / b.population!, 2)
            : 0,
      nonMarket ? rn(local?.stockpile ?? 0, 2) : rn(b?.treasury || 0, 2),
      nonMarket ? rn(local?.net ?? 0, 2) : "",
      nonMarket ? rn(local?.upkeep.total ?? 0, 2) : "",
      nonMarket ? rn((local?.unrest ?? 0) * 100) : "",
      system.capital ? "capital" : "",
      system.spaceportTier ?? "",
      market ? Markets.getName(market) : "",
      system.traits.join("; "),
      system.hook?.name ?? "",
      system.tags.join("; ")
    ];
  });
  Csv.download("Star Systems", CSV_COLUMNS, rows);
}

export const AstralSystems = { open };
