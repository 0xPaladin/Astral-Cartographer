// Region economy sheets: goods, markets and the region-first economy ledger.
// They read the same region map the World Regions dialog shows and never touch a surface pack.
import type { SystemModel } from "@/bridge/system/system-model";
import { Icons } from "@/model/icons";
import { regionGood } from "@/model/system/region-goods";
import { usesSystemEconomy } from "@/model/system/system-economy";
import type { BodySociety } from "@/model/system/system-society";
import type { RegionGood, WorldRegion, WorldRegionMap } from "@/model/system/world-regions";
import { goodBadge } from "@/renderers/draw-goods";
import { Csv } from "@/services/io/csv";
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
import { ensureEl } from "@/utils/node-utils";
import { si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";
import type { AstralShellController } from "../shell-state";

const GOODS_ID = "regionGoodsSheet" as const;
const MARKETS_ID = "regionMarketsSheet" as const;
const ECONOMY_ID = "regionEconomySheet" as const;
const POSITION = { my: "center center", at: "center center", of: "svg" } as const;

interface EconomyContext {
  model: SystemModel;
  body: BodySociety;
  map: WorldRegionMap;
  polityNames: Map<string, string>;
}

function contextFor(controller: AstralShellController, bodyId: string): EconomyContext | undefined {
  const model = controller.getState().system;
  if (model?.society && usesSystemEconomy(model.society.regime)) return undefined;
  const body = model?.society?.bodies[bodyId];
  const map = body?.regionMap;
  if (!model?.society || !body || !map) return undefined;
  return {
    model,
    body,
    map,
    polityNames: new Map(body.polities.map(polity => [polity.id, polity.name]))
  };
}

function regionName(region: WorldRegion): string {
  return region.name ?? region.id;
}

function burgName(map: WorldRegionMap, region: WorldRegion): string {
  return map.burgs.find(burg => burg.id === region.burgId)?.name ?? "—";
}

function ownerName(ctx: EconomyContext, region: WorldRegion): string {
  return region.stateId ? (ctx.polityNames.get(region.stateId) ?? region.stateId) : "Frontier";
}

function isQualitativeWildland(map: WorldRegionMap): boolean {
  return (
    map.economy?.source === "wildland" ||
    map.regions.some(region => region.produces !== undefined || region.needs !== undefined)
  );
}

function goodNames(ids: readonly string[] | undefined): string {
  if (!ids?.length) return "—";
  return ids.map(id => regionGood(id)?.name ?? id).join(", ");
}

function openSheet(
  id: string,
  title: string,
  mount: (container: HTMLElement) => { refresh(): void; destroy(): void }
): void {
  Dialog.close(id);
  Dialog.destroy(id);
  ensureEl("dialogs").insertAdjacentHTML(
    "beforeend",
    `<div id="${id}" class="dialog stable editorDialog tableEditorDialog"><div class="editorMount"></div></div>`
  );
  const mountEl = ensureEl(id).querySelector<HTMLElement>(".editorMount")!;
  const panel = mount(mountEl);
  Dialog.open(id, {
    title,
    width: 1000,
    resizable: false,
    position: POSITION,
    onClose: () => panel.destroy()
  });
}

// ---------------------------------------------------------------------------
// Goods sheet
// ---------------------------------------------------------------------------

interface GoodsRow {
  good: RegionGood;
  produced: number;
  stock: number;
  importers: number;
  producers: number;
  neededBy: number;
  scope: "Offworld" | "Local";
  cleared: "Cleared" | "Blocked" | "Unmet" | "Surplus";
  coverage: number;
  tags: string;
}

const goodsColumns: EditorColumn<GoodsRow>[] = [
  { key: "icon", width: "2.2em", permanent: true, sortBy: row => row.good.name, sortType: "alpha" },
  {
    key: "name",
    label: t("Good"),
    width: "12em",
    permanent: true,
    sortBy: row => row.good.name,
    sortType: "alpha"
  },
  { key: "kind", label: t("Type"), width: "7em", sortBy: row => row.good.kind, sortType: "alpha" },
  { key: "unit", label: t("Unit"), width: "6em", mobileHidden: true, sortBy: row => row.good.unit },
  { key: "produced", label: t("Produced"), width: "7em", defaultSort: "desc", sortBy: row => row.produced },
  { key: "stock", label: t("Stock"), width: "6em", sortBy: row => row.stock },
  { key: "price", label: t("Price"), width: "5em", sortBy: row => row.good.value },
  { key: "coverage", label: t("Coverage"), width: "6em", hidden: true, sortBy: row => row.coverage },
  { key: "producers", label: t("Regions"), width: "5.5em", sortBy: row => row.producers },
  { key: "importers", label: t("Importers"), width: "6em", hidden: true, sortBy: row => row.importers },
  {
    key: "tags",
    label: t("Tags"),
    width: "12em",
    hidden: true,
    mobileHidden: true,
    sortBy: row => row.tags,
    sortType: "alpha"
  }
];

const wildlandGoodsColumns: EditorColumn<GoodsRow>[] = [
  { key: "icon", width: "2.2em", permanent: true, sortBy: row => row.good.name, sortType: "alpha" },
  {
    key: "name",
    label: t("Good"),
    width: "13em",
    permanent: true,
    sortBy: row => row.good.name,
    sortType: "alpha"
  },
  { key: "kind", label: t("Type"), width: "7em", sortBy: row => row.good.kind, sortType: "alpha" },
  { key: "scope", label: t("Scope"), width: "6em", sortBy: row => row.scope, sortType: "alpha" },
  { key: "producers", label: t("Produced By"), width: "6.5em", defaultSort: "desc", sortBy: row => row.producers },
  { key: "neededBy", label: t("Needed By"), width: "6.5em", sortBy: row => row.neededBy },
  { key: "cleared", label: t("Status"), width: "6em", sortBy: row => row.cleared, sortType: "alpha" },
  {
    key: "tags",
    label: t("Tags"),
    width: "12em",
    hidden: true,
    mobileHidden: true,
    sortBy: row => row.tags,
    sortType: "alpha"
  }
];

function goodsRows(ctx: EconomyContext): GoodsRow[] {
  const ids = ctx.map.economy?.goods ?? [];
  const offworld = ctx.model.society?.offworld;
  const gateway = offworld?.gateways[ctx.body.bodyId];
  const offworldImports = new Set(
    (offworld?.routes ?? []).filter(route => route.toId === ctx.body.bodyId).map(route => route.goodId)
  );
  const localTrade = new Set((ctx.map.economy?.trade ?? []).map(flow => flow.goodId));

  return ids
    .map(id => regionGood(id))
    .filter((good): good is RegionGood => Boolean(good))
    .map(good => {
      const regions = ctx.map.regions;
      const produced = regions.reduce((sum, region) => sum + (region.production?.[good.id] ?? 0), 0);
      const stock = regions.reduce((sum, region) => sum + (region.stock?.[good.id] ?? 0), 0);
      const producers = regions.filter(
        region => (region.production?.[good.id] ?? 0) > 0 || (region.produces ?? []).includes(good.id)
      ).length;
      const importers = regions.filter(region => (region.importGoods ?? []).includes(good.id)).length;
      const neededBy = regions.filter(region => (region.needs ?? region.importGoods ?? []).includes(good.id)).length;
      const scope: GoodsRow["scope"] = good.offworld ? "Offworld" : "Local";
      const cleared: GoodsRow["cleared"] =
        neededBy === 0
          ? "Surplus"
          : producers > 0 || localTrade.has(good.id) || offworldImports.has(good.id)
            ? "Cleared"
            : good.offworld && gateway && !gateway.offworldCapable
              ? "Blocked"
              : "Unmet";
      return {
        good,
        produced,
        stock,
        producers,
        importers,
        neededBy,
        scope,
        cleared,
        coverage: Object.keys(good.demand).length,
        tags: good.tags.join(", ")
      };
    });
}

function clearRows(body: HTMLElement): void {
  body.querySelectorAll(":scope > .states, :scope > .astral-caption").forEach(row => {
    row.remove();
  });
}

function regionGoodIcon(good: RegionGood): string {
  try {
    return `<svg width="1.5em" height="1.5em">${goodBadge(good)}</svg>`;
  } catch {
    return "";
  }
}

function goodsRowHtml(row: GoodsRow, wildland: boolean): string {
  if (wildland) {
    return /* html */ `<div class="states" data-id="${escapeHtml(row.good.id)}">
      <div data-col="icon">${regionGoodIcon(row.good)}</div>
      <div data-col="name">${escapeHtml(row.good.name)}</div>
      <div data-col="kind">${escapeHtml(row.good.kind)}</div>
      <div data-col="scope">${escapeHtml(row.scope)}</div>
      <div data-col="producers">${row.producers}</div>
      <div data-col="neededBy">${row.neededBy}</div>
      <div data-col="cleared">${escapeHtml(row.cleared)}</div>
      <div data-col="tags">${escapeHtml(row.tags)}</div>
    </div>`;
  }
  return /* html */ `<div class="states" data-id="${escapeHtml(row.good.id)}">
    <div data-col="icon">${regionGoodIcon(row.good)}</div>
    <div data-col="name">${escapeHtml(row.good.name)}</div>
    <div data-col="kind">${escapeHtml(row.good.kind)}</div>
    <div data-col="unit">${escapeHtml(row.good.unit)}</div>
    <div data-col="produced">${row.produced}</div>
    <div data-col="stock">${row.stock}</div>
    <div data-col="price">${row.good.value}</div>
    <div data-col="coverage">${row.coverage}</div>
    <div data-col="producers">${row.producers}</div>
    <div data-col="importers">${row.importers}</div>
    <div data-col="tags">${escapeHtml(row.tags)}</div>
  </div>`;
}

export function openRegionGoods(controller: AstralShellController, bodyId: string): void {
  if (!contextFor(controller, bodyId)) return;
  void Icons.retry("goods");
  openSheet(GOODS_ID, t("Region Goods"), container => mountRegionGoodsPanel(controller, bodyId, container));
}

export function mountRegionGoodsPanel(
  controller: AstralShellController,
  bodyId: string,
  container: HTMLElement
): { refresh(): void; destroy(): void } {
  const ctx = contextFor(controller, bodyId);
  if (!ctx) return { refresh() {}, destroy() {} };
  const wildland = isQualitativeWildland(ctx.map);
  const columns = wildland ? wildlandGoodsColumns : goodsColumns;
  const filter = dialogState.get(GOODS_ID, "filters", () => ({ search: "", kind: "all" }));
  const getData = () => {
    const live = contextFor(controller, bodyId) ?? ctx;
    const query = filter.search.trim().toLowerCase();
    const rows = goodsRows(live).filter(row => {
      if (filter.kind !== "all" && row.good.kind !== filter.kind) return false;
      if (!query) return true;
      return `${row.good.name} ${row.tags} ${row.good.unit} ${row.scope} ${row.cleared}`.toLowerCase().includes(query);
    });
    return sortDataByColumns(GOODS_ID, rows, columns);
  };
  const table = initEditorTable<GoodsRow>({ dialogId: GOODS_ID, getData, onUpdate: view => render(view) });
  const render = (view: TableView<GoodsRow>) => {
    const body = ensureEl("regionGoodsBody");
    clearRows(body);
    body.insertAdjacentHTML("beforeend", view.rows.map(row => goodsRowHtml(row, wildland)).join(""));
    if (!view.rows.length) {
      body.insertAdjacentHTML(
        "beforeend",
        `<div class="astral-caption">${escapeHtml(t("No region goods data"))}</div>`
      );
    }
    ensureEl("regionGoodsCount").textContent = String(view.all.length);
    ensureEl("regionGoodsProduced").textContent = wildland
      ? String(view.all.filter(row => row.scope === "Offworld").length)
      : String(view.all.reduce((sum, row) => sum + row.produced, 0));
    ensureEl("regionGoodsStock").textContent = wildland
      ? String(view.all.filter(row => row.scope === "Local").length)
      : String(view.all.reduce((sum, row) => sum + row.stock, 0));
    renderEditorPagination(ensureEl("regionGoodsFooter"), view, table.goto);
  };

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="regionGoodsBody" class="table">${renderEditorHeader({ dialogId: GOODS_ID, columns })}</div>
    <div class="editorFilters">
      <label for="regionGoodsSearch">${t("Search")}: <input id="regionGoodsSearch" type="search" autocomplete="off" /></label>
      <label for="regionGoodsKind">${t("Type")}: <select id="regionGoodsKind">
        <option value="all">${t("All")}</option>
        <option value="raw">${t("Raw")}</option>
        <option value="manufactured">${t("Manufactured")}</option>
      </select></label>
    </div>
    <div id="regionGoodsFooter" class="totalLine">
      <div style="margin-left:5px">${t("Goods")}: <span id="regionGoodsCount">0</span></div>
      <div style="margin-left:12px">${wildland ? t("Offworld") : t("Produced")}: <span id="regionGoodsProduced">0</span></div>
      <div style="margin-left:12px">${wildland ? t("Local") : t("Stock")}: <span id="regionGoodsStock">0</span></div>
    </div>
    <div class="editorToolbar">
      <button id="regionGoodsRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="regionGoodsExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
    </div>`;

  ensureEl<HTMLInputElement>("regionGoodsSearch").value = filter.search;
  ensureEl<HTMLSelectElement>("regionGoodsKind").value = filter.kind;
  bindColumnSorting(GOODS_ID, table.reset);
  initColumnVisibility({ dialogId: GOODS_ID, columns });
  ensureEl("regionGoodsSearch").addEventListener("input", event => {
    filter.search = (event.target as HTMLInputElement).value;
    dialogState.set(GOODS_ID, "filters", filter);
    table.reset();
  });
  ensureEl("regionGoodsKind").addEventListener("change", event => {
    filter.kind = (event.target as HTMLSelectElement).value;
    dialogState.set(GOODS_ID, "filters", filter);
    table.reset();
  });
  ensureEl("regionGoodsRefresh").addEventListener("click", () => table.refresh());
  ensureEl("regionGoodsExport").addEventListener("click", () => {
    if (wildland) {
      Csv.download(
        "Region_Goods",
        ["Good", "Type", "Scope", "Produced By", "Needed By", "Status", "Tags"],
        getData().map(row => [
          row.good.name,
          row.good.kind,
          row.scope,
          row.producers,
          row.neededBy,
          row.cleared,
          row.tags
        ])
      );
      return;
    }
    Csv.download(
      "Region_Goods",
      ["Good", "Type", "Unit", "Produced", "Stock", "Price", "Coverage", "Regions", "Importers", "Tags"],
      getData().map(row => [
        row.good.name,
        row.good.kind,
        row.good.unit,
        row.produced,
        row.stock,
        row.good.value,
        row.coverage,
        row.producers,
        row.importers,
        row.tags
      ])
    );
  });

  table.reset();
  const unsub = controller.subscribe(state => {
    if (state.system) table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

// ---------------------------------------------------------------------------
// Markets sheet
// ---------------------------------------------------------------------------

interface MarketRow {
  region: WorldRegion;
  burg: string;
  owner: string;
  role: string;
  servedRegions: number;
  servedBurgs: number;
  produces: string;
  needs: string;
  unmetCount: number;
  production: number;
  demand: number;
  stock: number;
  net: number;
  prosperity: number;
  corruption: number;
  offworldCount: number;
  flows: number;
}

const marketColumns: EditorColumn<MarketRow>[] = [
  {
    key: "region",
    label: t("Market"),
    width: "12em",
    permanent: true,
    sortBy: row => regionName(row.region),
    sortType: "alpha"
  },
  { key: "burg", label: t("Burg"), width: "10em", sortBy: row => row.burg, sortType: "alpha" },
  { key: "owner", label: t("Owner"), width: "10em", sortBy: row => row.owner, sortType: "alpha" },
  { key: "servedRegions", label: t("Regions"), width: "5.5em", sortBy: row => row.servedRegions },
  { key: "servedBurgs", label: t("Burgs"), width: "5em", mobileHidden: true, sortBy: row => row.servedBurgs },
  { key: "production", label: t("Produced"), width: "7em", sortBy: row => row.production },
  { key: "demand", label: t("Demand"), width: "6.5em", sortBy: row => row.demand },
  { key: "stock", label: t("Stock"), width: "6em", sortBy: row => row.stock },
  { key: "net", label: t("Surplus"), width: "6em", defaultSort: "desc", sortBy: row => row.net },
  { key: "prosperity", label: t("Prosperity"), width: "7em", sortBy: row => row.prosperity },
  { key: "flows", label: t("Trade links"), width: "7em", hidden: true, mobileHidden: true, sortBy: row => row.flows }
];

const wildlandMarketColumns: EditorColumn<MarketRow>[] = [
  {
    key: "region",
    label: t("Market"),
    width: "11em",
    permanent: true,
    sortBy: row => regionName(row.region),
    sortType: "alpha"
  },
  { key: "burg", label: t("Burg"), width: "9em", sortBy: row => row.burg, sortType: "alpha" },
  { key: "owner", label: t("Owner"), width: "9em", sortBy: row => row.owner, sortType: "alpha" },
  { key: "role", label: t("Gateway"), width: "6em", sortBy: row => row.role, sortType: "alpha" },
  { key: "produces", label: t("Produces"), width: "12em", sortBy: row => row.produces, sortType: "alpha" },
  { key: "needs", label: t("Needs"), width: "12em", sortBy: row => row.needs, sortType: "alpha" },
  { key: "unmetCount", label: t("Unmet"), width: "5em", sortBy: row => row.unmetCount },
  { key: "prosperity", label: t("Prosperity"), width: "6.5em", defaultSort: "desc", sortBy: row => row.prosperity },
  { key: "corruption", label: t("Corruption"), width: "6.5em", sortBy: row => row.corruption },
  { key: "offworldCount", label: t("Offworld"), width: "5.5em", hidden: true, sortBy: row => row.offworldCount }
];

function marketRows(ctx: EconomyContext): MarketRow[] {
  const markets = ctx.map.economy?.markets ?? [];
  const trade = ctx.map.economy?.trade ?? [];
  const offworld = ctx.model.society?.offworld;
  const offworldImports = new Set(
    (offworld?.routes ?? []).filter(route => route.toId === ctx.body.bodyId).map(route => route.goodId)
  );
  const gatewayCapable = offworld?.gateways[ctx.body.bodyId]?.offworldCapable ?? false;

  return markets
    .map(id => ctx.map.regions.find(region => region.id === id))
    .filter((region): region is WorldRegion => Boolean(region))
    .map(region => {
      const served = ctx.map.regions.filter(entry => entry.marketId === region.id);
      const production = served.reduce(
        (sum, entry) => sum + Object.values(entry.production ?? {}).reduce((total, units) => total + units, 0),
        0
      );
      const demand = served.reduce(
        (sum, entry) => sum + Object.values(entry.demand ?? {}).reduce((total, units) => total + units, 0),
        0
      );
      const stock = served.reduce(
        (sum, entry) => sum + Object.values(entry.stock ?? {}).reduce((total, units) => total + units, 0),
        0
      );
      const producesSet = new Set<string>();
      const needsSet = new Set<string>();
      for (const entry of served) {
        for (const id of entry.produces ?? entry.exportGoods ?? []) producesSet.add(id);
        for (const id of entry.needs ?? entry.importGoods ?? []) needsSet.add(id);
      }
      const incomingLocal = new Set(trade.filter(flow => flow.toRegionId === region.id).map(flow => flow.goodId));
      const isPort = region.economyRole === "port";
      const unmetCount = [...needsSet].filter(
        id => !producesSet.has(id) && !incomingLocal.has(id) && !(isPort && gatewayCapable && offworldImports.has(id))
      ).length;
      const servedBurgs = ctx.map.burgs.filter(burg => burg.marketId === region.id).length;
      const flows = trade.filter(flow => flow.fromRegionId === region.id || flow.toRegionId === region.id).length;
      return {
        region,
        burg: burgName(ctx.map, region),
        owner: ownerName(ctx, region),
        role: isPort ? "Port" : "Market",
        servedRegions: served.length,
        servedBurgs,
        produces: goodNames([...producesSet]),
        needs: goodNames([...needsSet]),
        unmetCount,
        production,
        demand,
        stock,
        net: production - demand,
        prosperity: region.prosperity ?? 0,
        corruption: region.corruption ?? 0,
        offworldCount: region.offworldLinks?.length ?? 0,
        flows
      };
    });
}

function marketRowHtml(row: MarketRow, wildland: boolean): string {
  if (wildland) {
    return /* html */ `<div class="states" data-id="${escapeHtml(row.region.id)}">
      <div data-col="region">${escapeHtml(regionName(row.region))}</div>
      <div data-col="burg">${escapeHtml(row.burg)}</div>
      <div data-col="owner">${escapeHtml(row.owner)}</div>
      <div data-col="role">${escapeHtml(row.role)}</div>
      <div data-col="produces">${escapeHtml(row.produces)}</div>
      <div data-col="needs">${escapeHtml(row.needs)}</div>
      <div data-col="unmetCount">${row.unmetCount}</div>
      <div data-col="prosperity">${Math.round(row.prosperity * 100)}%</div>
      <div data-col="corruption">${Math.round(row.corruption * 100)}%</div>
      <div data-col="offworldCount">${row.offworldCount}</div>
    </div>`;
  }
  return /* html */ `<div class="states" data-id="${escapeHtml(row.region.id)}">
    <div data-col="region">${escapeHtml(regionName(row.region))}</div>
    <div data-col="burg">${escapeHtml(row.burg)}</div>
    <div data-col="owner">${escapeHtml(row.owner)}</div>
    <div data-col="servedRegions">${row.servedRegions}</div>
    <div data-col="servedBurgs">${row.servedBurgs}</div>
    <div data-col="production">${row.production}</div>
    <div data-col="demand">${row.demand}</div>
    <div data-col="stock">${row.stock}</div>
    <div data-col="net">${row.net > 0 ? "+" : ""}${row.net}</div>
    <div data-col="prosperity">${Math.round(row.prosperity * 100)}%</div>
    <div data-col="flows">${row.flows}</div>
  </div>`;
}

export function openRegionMarkets(controller: AstralShellController, bodyId: string): void {
  if (!contextFor(controller, bodyId)) return;
  openSheet(MARKETS_ID, t("Region Markets"), container => mountRegionMarketsPanel(controller, bodyId, container));
}

export function mountRegionMarketsPanel(
  controller: AstralShellController,
  bodyId: string,
  container: HTMLElement
): { refresh(): void; destroy(): void } {
  const ctx = contextFor(controller, bodyId);
  if (!ctx) return { refresh() {}, destroy() {} };
  const wildland = isQualitativeWildland(ctx.map);
  const columns = wildland ? wildlandMarketColumns : marketColumns;
  const filter = dialogState.get(MARKETS_ID, "filters", () => ({ search: "", owner: "all" }));
  const getData = () => {
    const live = contextFor(controller, bodyId) ?? ctx;
    const query = filter.search.trim().toLowerCase();
    const rows = marketRows(live).filter(row => {
      if (filter.owner !== "all" && row.region.stateId !== filter.owner) return false;
      if (!query) return true;
      return `${regionName(row.region)} ${row.burg} ${row.owner} ${row.produces} ${row.needs}`
        .toLowerCase()
        .includes(query);
    });
    return sortDataByColumns(MARKETS_ID, rows, columns);
  };
  const table = initEditorTable<MarketRow>({ dialogId: MARKETS_ID, getData, onUpdate: view => render(view) });
  const render = (view: TableView<MarketRow>) => {
    const body = ensureEl("regionMarketsBody");
    clearRows(body);
    body.insertAdjacentHTML("beforeend", view.rows.map(row => marketRowHtml(row, wildland)).join(""));
    if (!view.rows.length) {
      body.insertAdjacentHTML(
        "beforeend",
        `<div class="astral-caption">${escapeHtml(t("No region market data"))}</div>`
      );
    }
    ensureEl("regionMarketsCount").textContent = String(view.all.length);
    ensureEl("regionMarketsProduction").textContent = wildland
      ? String(view.all.filter(row => row.role === "Port").length)
      : String(view.all.reduce((sum, row) => sum + row.production, 0));
    ensureEl("regionMarketsDemand").textContent = wildland
      ? String(view.all.reduce((sum, row) => sum + row.unmetCount, 0))
      : String(view.all.reduce((sum, row) => sum + row.demand, 0));
    ensureEl("regionMarketsStock").textContent = wildland
      ? String(view.all.reduce((sum, row) => sum + row.offworldCount, 0))
      : String(view.all.reduce((sum, row) => sum + row.stock, 0));
    renderEditorPagination(ensureEl("regionMarketsFooter"), view, table.goto);
  };

  const ownerOptions = [
    `<option value="all">${t("All")}</option>`,
    ...ctx.body.polities.map(
      polity =>
        `<option value="${escapeHtml(polity.id)}"${polity.id === filter.owner ? " selected" : ""}>${escapeHtml(polity.name)}</option>`
    )
  ].join("");

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="regionMarketsBody" class="table">${renderEditorHeader({ dialogId: MARKETS_ID, columns })}</div>
    <div class="editorFilters">
      <label for="regionMarketsSearch">${t("Search")}: <input id="regionMarketsSearch" type="search" autocomplete="off" /></label>
      <label for="regionMarketsOwner">${t("Owner")}: <select id="regionMarketsOwner">${ownerOptions}</select></label>
    </div>
    <div id="regionMarketsFooter" class="totalLine">
      <div style="margin-left:5px">${t("Markets")}: <span id="regionMarketsCount">0</span></div>
      <div style="margin-left:12px">${wildland ? t("Ports") : t("Produced")}: <span id="regionMarketsProduction">0</span></div>
      <div style="margin-left:12px">${wildland ? t("Unmet") : t("Demand")}: <span id="regionMarketsDemand">0</span></div>
      <div style="margin-left:12px">${wildland ? t("Offworld") : t("Stock")}: <span id="regionMarketsStock">0</span></div>
    </div>
    <div class="editorToolbar">
      <button id="regionMarketsRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="regionMarketsExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
    </div>`;

  ensureEl<HTMLInputElement>("regionMarketsSearch").value = filter.search;
  bindColumnSorting(MARKETS_ID, table.reset);
  initColumnVisibility({ dialogId: MARKETS_ID, columns });
  ensureEl("regionMarketsSearch").addEventListener("input", event => {
    filter.search = (event.target as HTMLInputElement).value;
    dialogState.set(MARKETS_ID, "filters", filter);
    table.reset();
  });
  ensureEl("regionMarketsOwner").addEventListener("change", event => {
    filter.owner = (event.target as HTMLSelectElement).value;
    dialogState.set(MARKETS_ID, "filters", filter);
    table.reset();
  });
  ensureEl("regionMarketsRefresh").addEventListener("click", () => table.refresh());
  ensureEl("regionMarketsExport").addEventListener("click", () => {
    if (wildland) {
      Csv.download(
        "Region_Markets",
        ["Market", "Burg", "Owner", "Gateway", "Produces", "Needs", "Unmet", "Prosperity", "Corruption", "Offworld"],
        getData().map(row => [
          regionName(row.region),
          row.burg,
          row.owner,
          row.role,
          row.produces,
          row.needs,
          row.unmetCount,
          Math.round(row.prosperity * 100),
          Math.round(row.corruption * 100),
          row.offworldCount
        ])
      );
      return;
    }
    Csv.download(
      "Region_Markets",
      [
        "Market",
        "Burg",
        "Owner",
        "Regions",
        "Burgs",
        "Produced",
        "Demand",
        "Stock",
        "Surplus",
        "Prosperity",
        "Trade links"
      ],
      getData().map(row => [
        regionName(row.region),
        row.burg,
        row.owner,
        row.servedRegions,
        row.servedBurgs,
        row.production,
        row.demand,
        row.stock,
        row.net,
        Math.round(row.prosperity * 100),
        row.flows
      ])
    );
  });

  table.reset();
  const unsub = controller.subscribe(state => {
    if (state.system) table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}

// ---------------------------------------------------------------------------
// Economy sheet
// ---------------------------------------------------------------------------

interface EconomyRow {
  region: WorldRegion;
  burg: string;
  owner: string;
  population: number;
  produces: string;
  needs: string;
  gate: string;
  production: number;
  demand: number;
  surplus: number;
  stock: number;
  prosperity: number;
  corruption: number;
  product: number;
}

const economyColumns: EditorColumn<EconomyRow>[] = [
  {
    key: "region",
    label: t("Region"),
    width: "12em",
    permanent: true,
    sortBy: row => regionName(row.region),
    sortType: "alpha"
  },
  { key: "burg", label: t("Burg"), width: "10em", mobileHidden: true, sortBy: row => row.burg, sortType: "alpha" },
  { key: "owner", label: t("Owner"), width: "10em", mobileHidden: true, sortBy: row => row.owner, sortType: "alpha" },
  { key: "population", label: t("Population"), width: "8em", sortBy: row => row.population },
  { key: "production", label: t("Produced"), width: "7em", sortBy: row => row.production },
  { key: "demand", label: t("Demand"), width: "6.5em", sortBy: row => row.demand },
  { key: "surplus", label: t("Surplus"), width: "6.5em", mobileHidden: true, sortBy: row => row.surplus },
  { key: "stock", label: t("Stock"), width: "6em", hidden: true, sortBy: row => row.stock },
  { key: "prosperity", label: t("Prosperity"), width: "7em", sortBy: row => row.prosperity },
  { key: "product", label: t("Product"), width: "7em", defaultSort: "desc", sortBy: row => row.product }
];

const wildlandEconomyColumns: EditorColumn<EconomyRow>[] = [
  {
    key: "region",
    label: t("Region"),
    width: "11em",
    permanent: true,
    sortBy: row => regionName(row.region),
    sortType: "alpha"
  },
  { key: "burg", label: t("Burg"), width: "9em", mobileHidden: true, sortBy: row => row.burg, sortType: "alpha" },
  { key: "owner", label: t("Owner"), width: "9em", mobileHidden: true, sortBy: row => row.owner, sortType: "alpha" },
  { key: "population", label: t("Population"), width: "7em", sortBy: row => row.population },
  { key: "produces", label: t("Produces / Exports"), width: "12em", sortBy: row => row.produces, sortType: "alpha" },
  { key: "needs", label: t("Needs / Imports"), width: "12em", sortBy: row => row.needs, sortType: "alpha" },
  { key: "gate", label: t("Offworld Gate"), width: "8em", sortBy: row => row.gate, sortType: "alpha" },
  { key: "prosperity", label: t("Prosperity"), width: "6.5em", sortBy: row => row.prosperity },
  { key: "corruption", label: t("Corruption"), width: "6.5em", sortBy: row => row.corruption },
  { key: "product", label: t("Product"), width: "6.5em", defaultSort: "desc", sortBy: row => row.product }
];

function economyRows(ctx: EconomyContext): EconomyRow[] {
  const gateway = ctx.model.society?.offworld?.gateways[ctx.body.bodyId];
  return ctx.map.regions.map(region => {
    const production = Object.values(region.production ?? {}).reduce((sum, units) => sum + units, 0);
    const demand = Object.values(region.demand ?? {}).reduce((sum, units) => sum + units, 0);
    const stock = Object.values(region.stock ?? {}).reduce((sum, units) => sum + units, 0);
    const gate =
      region.economyRole !== "port"
        ? "Local"
        : !gateway
          ? "Port"
          : gateway.offworldCapable
            ? `Open (${region.offworldLinks?.length ?? 0})`
            : `Gated`;
    return {
      region,
      burg: burgName(ctx.map, region),
      owner: ownerName(ctx, region),
      population: region.population,
      produces: goodNames(region.produces ?? region.exportGoods),
      needs: goodNames(region.importGoods ?? region.needs),
      gate,
      production,
      demand,
      surplus: production - demand,
      stock,
      prosperity: region.prosperity ?? 0,
      corruption: region.corruption ?? 0,
      product: region.product ?? 0
    };
  });
}

function economyRowHtml(row: EconomyRow, wildland: boolean): string {
  if (wildland) {
    return /* html */ `<div class="states" data-id="${escapeHtml(row.region.id)}">
      <div data-col="region">${escapeHtml(regionName(row.region))}</div>
      <div data-col="burg">${escapeHtml(row.burg)}</div>
      <div data-col="owner">${escapeHtml(row.owner)}</div>
      <div data-col="population">${si(row.population)}</div>
      <div data-col="produces">${escapeHtml(row.produces)}</div>
      <div data-col="needs">${escapeHtml(row.needs)}</div>
      <div data-col="gate">${escapeHtml(row.gate)}</div>
      <div data-col="prosperity">${Math.round(row.prosperity * 100)}%</div>
      <div data-col="corruption">${Math.round(row.corruption * 100)}%</div>
      <div data-col="product">${si(row.product)}</div>
    </div>`;
  }
  return /* html */ `<div class="states" data-id="${escapeHtml(row.region.id)}">
    <div data-col="region">${escapeHtml(regionName(row.region))}</div>
    <div data-col="burg">${escapeHtml(row.burg)}</div>
    <div data-col="owner">${escapeHtml(row.owner)}</div>
    <div data-col="population">${si(row.population)}</div>
    <div data-col="production">${row.production}</div>
    <div data-col="demand">${row.demand}</div>
    <div data-col="surplus">${row.surplus > 0 ? "+" : ""}${row.surplus}</div>
    <div data-col="stock">${row.stock}</div>
    <div data-col="prosperity">${Math.round(row.prosperity * 100)}%</div>
    <div data-col="product">${si(row.product)}</div>
  </div>`;
}

export function openRegionEconomy(controller: AstralShellController, bodyId: string): void {
  if (!contextFor(controller, bodyId)) return;
  openSheet(ECONOMY_ID, t("Region Economy"), container => mountRegionEconomyPanel(controller, bodyId, container));
}

export function mountRegionEconomyPanel(
  controller: AstralShellController,
  bodyId: string,
  container: HTMLElement
): { refresh(): void; destroy(): void } {
  const ctx = contextFor(controller, bodyId);
  if (!ctx) return { refresh() {}, destroy() {} };
  const wildland = isQualitativeWildland(ctx.map);
  const columns = wildland ? wildlandEconomyColumns : economyColumns;
  const filter = dialogState.get(ECONOMY_ID, "filters", () => ({ search: "", polity: "all" }));
  const getData = () => {
    const live = contextFor(controller, bodyId) ?? ctx;
    const query = filter.search.trim().toLowerCase();
    const rows = economyRows(live).filter(row => {
      if (filter.polity !== "all" && row.region.stateId !== filter.polity) return false;
      if (!query) return true;
      return `${regionName(row.region)} ${row.burg} ${row.owner} ${row.produces} ${row.needs}`
        .toLowerCase()
        .includes(query);
    });
    return sortDataByColumns(ECONOMY_ID, rows, columns);
  };
  const table = initEditorTable<EconomyRow>({ dialogId: ECONOMY_ID, getData, onUpdate: view => render(view) });
  const render = (view: TableView<EconomyRow>) => {
    const live = contextFor(controller, bodyId) ?? ctx;
    const body = ensureEl("regionEconomyBody");
    clearRows(body);
    body.insertAdjacentHTML("beforeend", view.rows.map(row => economyRowHtml(row, wildland)).join(""));
    if (!view.rows.length) {
      body.insertAdjacentHTML(
        "beforeend",
        `<div class="astral-caption">${escapeHtml(t("No region economy data"))}</div>`
      );
    }
    const people = view.all.reduce((sum, row) => sum + row.population, 0);
    const product = view.all.reduce((sum, row) => sum + row.product, 0);
    const prosperity =
      people > 0 ? view.all.reduce((sum, row) => sum + row.prosperity * row.population, 0) / people : 0;
    const regionCorruption =
      people > 0 ? view.all.reduce((sum, row) => sum + row.corruption * 100 * row.population, 0) / people : 0;
    const profile =
      filter.polity === "all"
        ? live.body.profile
        : live.body.polities.find(polity => polity.id === filter.polity)?.profile;
    ensureEl("regionEconomyCount").textContent = String(view.all.length);
    ensureEl("regionEconomyPeople").textContent = si(people);
    ensureEl("regionEconomyProduct").textContent = si(product);
    ensureEl("regionEconomyProsperity").textContent = `${Math.round(prosperity * 100)}%`;
    ensureEl("regionEconomyTax").textContent = `${Math.round((profile?.taxBurden ?? 0) * 100)}%`;
    ensureEl("regionEconomyCorruption").textContent = `${Math.round(profile?.corruption ?? regionCorruption)}%`;
    ensureEl("regionEconomyTreasury").textContent = si(profile?.treasury ?? 0);
    renderEditorPagination(ensureEl("regionEconomyFooter"), view, table.goto);
  };

  const polityOptions = [
    `<option value="all">${t("All")}</option>`,
    ...ctx.body.polities.map(
      polity =>
        `<option value="${escapeHtml(polity.id)}"${polity.id === filter.polity ? " selected" : ""}>${escapeHtml(polity.name)}</option>`
    )
  ].join("");

  container.classList.add("tableEditorDialog");
  container.innerHTML = /* html */ `
    <div id="regionEconomyBody" class="table">${renderEditorHeader({ dialogId: ECONOMY_ID, columns })}</div>
    <div class="editorFilters">
      <label for="regionEconomySearch">${t("Search")}: <input id="regionEconomySearch" type="search" autocomplete="off" /></label>
      <label for="regionEconomyPolity">${t("State")}: <select id="regionEconomyPolity">${polityOptions}</select></label>
    </div>
    <div id="regionEconomyFooter" class="totalLine">
      <div style="margin-left:5px">${t("Regions")}: <span id="regionEconomyCount">0</span></div>
      <div style="margin-left:12px">${t("People")}: <span id="regionEconomyPeople">0</span></div>
      <div style="margin-left:12px">${t("Product")}: <span id="regionEconomyProduct">0</span></div>
      <div style="margin-left:12px">${t("Prosperity")}: <span id="regionEconomyProsperity">0%</span></div>
      <div style="margin-left:12px">${t("Tax")}: <span id="regionEconomyTax">0%</span></div>
      <div style="margin-left:12px">${t("Corruption")}: <span id="regionEconomyCorruption">0%</span></div>
      <div style="margin-left:12px">${t("Treasury")}: <span id="regionEconomyTreasury">0</span></div>
    </div>
    <div class="editorToolbar">
      <button id="regionEconomyRefresh" data-tip="${t("Refresh")}" class="icon-cw"></button>
      <button id="regionEconomyExport" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
    </div>`;

  ensureEl<HTMLInputElement>("regionEconomySearch").value = filter.search;
  bindColumnSorting(ECONOMY_ID, table.reset);
  initColumnVisibility({ dialogId: ECONOMY_ID, columns });
  ensureEl("regionEconomySearch").addEventListener("input", event => {
    filter.search = (event.target as HTMLInputElement).value;
    dialogState.set(ECONOMY_ID, "filters", filter);
    table.reset();
  });
  ensureEl("regionEconomyPolity").addEventListener("change", event => {
    filter.polity = (event.target as HTMLSelectElement).value;
    dialogState.set(ECONOMY_ID, "filters", filter);
    table.reset();
  });
  ensureEl("regionEconomyRefresh").addEventListener("click", () => table.refresh());
  ensureEl("regionEconomyExport").addEventListener("click", () => {
    if (wildland) {
      Csv.download(
        "Region_Economy",
        ["Region", "Burg", "Owner", "Population", "Produces", "Needs", "Gate", "Prosperity", "Corruption", "Product"],
        getData().map(row => [
          regionName(row.region),
          row.burg,
          row.owner,
          row.population,
          row.produces,
          row.needs,
          row.gate,
          Math.round(row.prosperity * 100),
          Math.round(row.corruption * 100),
          row.product
        ])
      );
      return;
    }
    Csv.download(
      "Region_Economy",
      ["Region", "Burg", "Owner", "Population", "Produced", "Demand", "Surplus", "Stock", "Prosperity", "Product"],
      getData().map(row => [
        regionName(row.region),
        row.burg,
        row.owner,
        row.population,
        row.production,
        row.demand,
        row.surplus,
        row.stock,
        Math.round(row.prosperity * 100),
        row.product
      ])
    );
  });

  table.reset();
  const unsub = controller.subscribe(state => {
    if (state.system) table.refresh();
  });
  return {
    refresh: () => table.refresh(),
    destroy: () => {
      unsub();
    }
  };
}
