import { Controllers } from "@/controllers";
import { EXPENSES } from "@/data/expenses";
import { EXPENSE_LABELS } from "@/data/id-labels";
import { Accounts, type GroupLiving, type ProvinceAccounts, type StateAccounts } from "@/model/economy/accounts";
import { capacityOfProvince, commandLedgerOf } from "@/model/economy/command-ledger";
import { Corruption } from "@/model/economy/corruption";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { FactionEffects } from "@/model/economy/faction-effects";
import { Goods } from "@/model/economy/goods-generator";
import { PolityEconomy, type PolityEconomyLedger } from "@/model/economy/polity-economy";
import { PROSPERITY_LEVELS } from "@/model/economy/prosperity";
import { StateOrders } from "@/model/economy/state-orders";
import { SystemEconomy, type SystemEconomyLedger } from "@/model/economy/system-economy";
import { Living as LivingWorld } from "@/model/physical/living-generator";
import { stateStashSummary } from "@/model/physical/living-stash";
import { Burgs } from "@/model/political/burgs-generator";
import { Military } from "@/model/political/military-generator";
import { statePopulationSummary } from "@/model/political/population-summary";
import { Provinces } from "@/model/political/provinces-generator";
import { Stability } from "@/model/political/stability";
import type { State, StateCommandLedger } from "@/model/political/states-generator";
import { States } from "@/model/political/states-generator";
import { forState } from "@/model/system/system-stats";
import { formatCapacity, formatPrice } from "@/model/units";
import { goodBadge } from "@/renderers/draw-goods";
import { Csv } from "@/services/io/csv";
import type { EconomyMode } from "@/types/economy";
import { developmentEffectParts } from "@/ui/development-effects-view";
import { Dialog } from "@/ui/dialog/dialog";
import {
  bindEconomyWiki,
  budgetBackground,
  ECONOMY_COLORS,
  EconomyTerms,
  economyStyle,
  economyType,
  economyWikiButton,
  getProvinceFigures,
  getStateFigures,
  getStateProvinceFigures,
  gini,
  knownFor,
  leaningSector,
  mountAdjustments,
  PROVINCE_FIGURES,
  type ProvinceFigures,
  people,
  prosperityColor,
  prosperityLevel,
  prosperityTip,
  renderProsperity,
  renderProsperityParts,
  renderProsperityPercent,
  renderSimAdjustments,
  SECTORS,
  type Sector,
  type Sectors,
  STATE_FIGURES,
  sectorShare,
  taxesOf,
  tone
} from "@/ui/economy-view";
import { tip } from "@/ui/tooltips";
import { sentences, t } from "@/utils/i18n";
import { ensureEl, findEl } from "@/utils/node-utils";
import { rn, si } from "@/utils/number-utils";
import { escapeHtml } from "@/utils/string-utils";
import { type GoodsKind, StateEconomyTables } from "./state-economy-tables";

const DIALOG_CLASS = "economyOverviewDialog";
const TOP_ROWS = 6;

const SECTOR_COLORS: Record<Sector, string> = { rural: "#6a9a3a", manufacturing: "#d98a32", trade: "#4a7ac0" };

type Kind = "state" | "province";
type Living = Pick<StateAccounts, "living" | "levels">;
const dialogId = (kind: Kind, id: number) => `${kind}Economy${id}`;

/** Opens one dialog per state or province, so they can be compared side by side */
function open(kind: Kind, id: number): void {
  const title = getTitle(kind, id);
  if (!title) return;
  if (!(kind === "state" ? Accounts.ofState(id) : Accounts.ofProvince(id))) {
    tip(EconomyTerms.noData(), true, "error", 5000);
    return;
  }

  const dialog = dialogId(kind, id);
  Dialog.destroy(dialog);
  ensureEl("dialogs").insertAdjacentHTML("beforeend", renderDialog(dialog));
  ensureEl(dialog).addEventListener("click", event => onClick(kind, id, event.target as HTMLElement));
  bindEconomyWiki(`${dialog}Wiki`);
  refresh(kind, id);

  const offset = 10 + 660 * (document.querySelectorAll(`.${DIALOG_CLASS}`).length - 1); // each next one to the left
  Dialog.open(dialog, {
    title,
    width: "min(46em, calc(100vw - 20px))",
    maxHeight: window.innerHeight - 20,
    resizable: true,
    onClose: () => Dialog.destroy(dialog),
    position: { my: "right top", at: `right-${offset} top+10`, of: "svg" }
  });
}

/** Null when there is nothing to show; state 0 is the neutral lands, often empty */
function getTitle(kind: Kind, id: number): string | null {
  if (kind === "province") {
    const province = pack.provinces[id];
    if (!province || province.removed) return null;
    return t("Economy of {{- province}}", { province: province.fullName || province.name });
  }
  const state = pack.states[id];
  if (!state || state.removed || (!state.cells && !state.burgs)) return null;
  return id ? t("Economy of {{- state}}", { state: state.fullName || state.name }) : t("Economy of the neutral lands");
}

const renderDialog = (id: string) => /* html */ `<div id="${id}" class="dialog stable ${DIALOG_CLASS}">
  ${economyStyle(DIALOG_CLASS)}
  <div id="${id}Body"></div>
  <div style="margin-top: 3px">
    <button id="${id}Refresh" type="button" data-tip="${t("Refresh")}" class="icon-cw"></button>
    <button id="${id}Export" type="button" data-tip="${t("Save data as a CSV file")}" class="icon-download"></button>
    ${economyWikiButton(`${id}Wiki`)}
  </div>
</div>`;

function onClick(kind: Kind, id: number, target: HTMLElement): void {
  const goodsTable = target.closest<HTMLElement>(".goodsTable");
  if (target.closest(`#${dialogId(kind, id)}Refresh`)) refresh(kind, id);
  else if (target.closest(`#${dialogId(kind, id)}Export`)) downloadCsv(kind, id);
  else if (goodsTable) StateEconomyTables.openGoods(id, goodsTable.dataset.kind as GoodsKind);
  else if (target.closest(".partnersTable")) StateEconomyTables.openPartners(id);
  else if (target.closest(".prosperityTable")) StateEconomyTables.openProsperity(id);
  else if (target.closest(".stashSellBtn")) {
    Dialog.confirm({
      title: t("Sell treasures"),
      message: t("Sell a quarter of the stash for half its value? The proceeds go to the treasury."),
      confirm: t("Sell"),
      onConfirm: () => {
        LivingWorld.sellStateTreasure(id);
        refresh(kind, id);
      }
    });
  } else if (target.closest(".taxes")) void Controllers.StateBudgetEditor.open(id, () => refresh(kind, id));
}

function refresh(kind: Kind, id: number): void {
  const body = findEl(`${dialogId(kind, id)}Body`); // closed while the budget stayed open
  if (!body) return;
  body.innerHTML = kind === "state" ? renderState(id) : renderProvince(id);
  if (kind === "state") mountStateAdjustments(id);
  else mountProvinceAdjustments(id);
}

/** The state's revenue or cost lines, editable in place like the budget dialog's */
function mountStateAdjustments(stateId: number): void {
  const state = pack.states[stateId];
  const container = findEl(`stateRevenueAdjustments${stateId}`);
  if (!state?.i || !container) return;

  const initial = state.economy.adjustments ?? [];
  const sumOf = (lines: { value: number }[]) => lines.reduce((total, line) => total + line.value, 0);
  const taxes = state.economy.collected - sumOf(initial); // collected last run, adjustments aside
  mountAdjustments(container, initial, EconomyTerms.adjustments(), lines => {
    States.setAdjustments(stateId, lines);
    const collected = taxes + sumOf(lines);
    const collectedEl = findEl(`stateRevenueCollected${stateId}`);
    if (collectedEl) collectedEl.textContent = formatPrice(collected);
    const accounts = Accounts.ofState(stateId);
    const shareEl = findEl(`stateRevenueShare${stateId}`);
    if (shareEl && accounts?.product)
      shareEl.textContent = t("{{share}}% of the product", { share: rn((collected / accounts.product) * 100, 1) });
  });
}

/** The province's own revenue or cost lines; they count toward its taxes collected */
function mountProvinceAdjustments(provinceId: number): void {
  const province = pack.provinces[provinceId];
  const container = findEl(`provinceRevenueAdjustments${provinceId}`);
  if (!province || province.removed || !container) return;

  const accounts = Accounts.ofProvince(provinceId);
  const taxes = accounts ? taxesOf(accounts) : 0;
  const { markers } = Accounts.getProvinceAdjustments(provinceId);
  const sumOf = (lines: { value: number }[]) => lines.reduce((total, line) => total + line.value, 0);
  const markerTotal = sumOf(markers);

  mountAdjustments(container, province.adjustments ?? [], EconomyTerms.adjustments(), lines => {
    Provinces.setAdjustments(provinceId, lines);
    const total = taxes + sumOf(lines) + markerTotal;
    const collectedEl = findEl(`provinceTaxesCollected${provinceId}`);
    if (collectedEl) collectedEl.textContent = formatPrice(-total);
    const cardEl = findEl(`provinceTaxesCard${provinceId}`);
    if (cardEl) cardEl.textContent = formatPrice(total);
    const burdenEl = findEl(`provinceTaxBurden${provinceId}`);
    if (burdenEl && accounts) {
      const burden = accounts.product ? rn((total / accounts.product) * 100, 1) : 0;
      burdenEl.textContent = t("Tax burden: {{burden}}%", { burden });
    }
  });

  const markerContainer = findEl(`provinceMarkerAdjustments${provinceId}`);
  if (markerContainer) {
    renderSimAdjustments(
      markerContainer,
      markers,
      t("Daily revenue or costs from markers in this province"),
      formatPrice,
      t("Of which markers")
    );
  }
}

function renderState(stateId: number): string {
  const state = pack.states[stateId];
  const mode = state?.i ? effectiveEconomyMode(state) : "market";
  if (mode !== "market") return renderCommandState(stateId, mode);

  const accounts = Accounts.ofState(stateId);
  const world = Accounts.getWorld();
  if (!accounts || !world) return "";
  const trade = Accounts.getTrade(stateId);
  const prosperityButton = `<button type="button" class="icon-list-bullet prosperityTable" data-tip="${t("Show prosperity statistics")}"></button>`;
  return [
    renderSocietyBanner(stateId),
    renderStateCards(stateId, accounts, world, trade.exports, trade.imports),
    renderSectors(accounts, world, t("World")),
    renderLiving(accounts, prosperityButton),
    stateId ? `<div class="columns">${renderRevenue(stateId, accounts)}${renderExpenses(stateId)}</div>` : "",
    `<div class="columns">${renderGoods(t("Main exports"), trade.exported, tableButton("exports"))}${renderGoods(t("Main imports"), trade.imported, tableButton("imports"))}</div>`,
    `<div class="columns">${renderGoods(t("Most valuable goods made"), Accounts.getOutput(stateId), tableButton("made"))}${renderPartners(trade.partners)}</div>`
  ].join("");
}

const PROFILE_SOURCE: Record<string, string> = {
  sector: "sector target",
  system: "system aggregate",
  world: "world run",
  estimate: "estimate"
};

function renderCommandState(stateId: number, mode: EconomyMode): string {
  const state = pack.states[stateId];
  if (!state?.i) return "";
  SystemEconomy.refresh();
  const accounts = Accounts.ofState(stateId);
  const ledger = commandLedgerOf(state);
  const polity = PolityEconomy.ofState(state);
  return [
    renderSocietyBanner(stateId),
    renderCommandCards(ledger, accounts, state, mode, polity),
    `<div class="columns">${renderPolityPool(ledger, polity)}${renderPolityBudget(state, ledger, mode, polity)}</div>`,
    `<div class="columns">${renderPolityForces(polity)}${renderPolityEmpire(polity)}</div>`
  ].join("");
}

function renderFactionEffects(burgId: number): string {
  const effects = FactionEffects.forBurg(burgId);
  if (!effects.length) return "";
  const rows = effects
    .flatMap(effect =>
      effect.lines.map(line => {
        const value =
          line.kind === "capacity"
            ? formatCapacity(line.value)
            : `${line.value > 0 ? "+" : ""}${rn(line.value * (line.kind === "stability" ? 1 : 100), 1)}%`;
        return `<div class="row plain"><span class="name">${escapeHtml(effect.factionName)} · ${escapeHtml(line.label)}</span><span class="right ${tone(line.value)}">${value}</span></div>`;
      })
    )
    .join("");
  return `<div style="margin-top: 8px;"><h4>${t("Factions")}</h4>${rows}</div>`;
}

function renderDevelopmentEffects(local: SystemEconomyLedger): string {
  const lines = local.development?.lines ?? [];
  if (!lines.length) return "";
  const rows = lines
    .flatMap(line =>
      developmentEffectParts(line.effects).map(
        part =>
          `<div class="row plain"><span class="name">${escapeHtml(line.name)} · ${escapeHtml(
            part.label
          )}</span><span class="right ${part.tone}">${escapeHtml(part.text)}</span></div>`
      )
    )
    .join("");
  if (!rows) return "";
  return `<div style="margin-top: 8px;"><h4 data-tip="${t("Economy effects of active system developments")}">${t("Developments")}</h4>${rows}</div>`;
}

const systemCapacityId = (burgId: number) => `systemCapacity${burgId}`;

function signedCapacity(value: number): string {
  const rounded = rn(value, 2);
  return rounded > 0 ? `+${formatCapacity(rounded)}` : rounded < 0 ? `−${formatCapacity(-rounded)}` : formatCapacity(0);
}

/** A command or post-scarcity system: local capacity waterfall, friction/upkeep breakdown, adjustments, and prosperity. */
function renderSystemCapacity(burgId: number): string {
  const burg = pack.burgs[burgId];
  const state = pack.states[burg?.state ?? 0];
  if (!burg?.i || !state?.i) return "";
  const mode = effectiveEconomyMode(state);
  if (mode === "market") return "";

  const local = SystemEconomy.get(burgId);
  if (!local) return `<div class="muted">${t("No system ledger yet. Regenerate production first")}</div>`;

  return [
    `<div class="cards">
      ${card(t("Economy"), EconomyTerms.modeLabel(mode), [t("No credits are tracked")], EconomyTerms.economyMode())}
      ${card(t("People"), si(local.people), [t("{{points}} population points", { points: rn(burg.population ?? 0, 2) })], t("System people and the population points behind them"))}
      ${card(t("Productivity"), `×${rn(local.productivity, 2)}`, [t("Development and specialization")], t("Productivity: development and specialization multiplier"))}
      ${card(t("Gross"), formatCapacity(local.gross), [t("Before local friction and upkeep")], t("Gross system production"))}
      ${card(t("Friction"), formatCapacity(-local.friction), [`${rn(local.frictionRate * 100, 1)}%`], EconomyTerms.leakage())}
      <div class="card" data-tip="${t("Capacity available to the system and its state")}"><div class="label">${t("Distributable")}</div><div class="value" id="systemCapacityDistributableCard${burgId}">${formatCapacity(local.distributable)}</div><div class="note">${t("After local friction and adjustments")}</div></div>
      ${card(t("Local upkeep"), formatCapacity(local.upkeep.total), [t("Population {{population}} · infrastructure {{infrastructure}}", { population: formatCapacity(local.upkeep.population), infrastructure: formatCapacity(local.upkeep.infrastructure) })], t("Local upkeep paid before net reaches the state"))}
      <div class="card" data-tip="${t("Net system contribution")}"><div class="label">${t("Net")}</div><div class="value" id="systemCapacityNetCard${burgId}">${formatCapacity(local.net)}</div><div class="note">${t("Sent to the state pool")}</div></div>
      <div class="card" data-tip="${t("A local shortage; it lowers prosperity and stability")}"><div class="label">${t("Shortage")}</div><div class="value" id="systemCapacityShortageCard${burgId}">${formatCapacity(local.shortage)}</div><div class="note">${t("Local unmet need")}</div></div>
      ${card(t("Stockpile"), formatCapacity(local.stockpile), [t("Local output buffer")], sentences(EconomyTerms.stockpile(), t("Stockpile cap: {{days}} days", { days: rn(local.stockpileDays ?? 0, 0) })))}
      <div class="card" data-tip="${prosperityTip(local.access)}"><div class="label">${t("Prosperity")}</div><div class="value" id="systemCapacityAccessCard${burgId}">${prosperityPercent(local.access)}</div><div class="note">${t("From local goods")}</div></div>
      <div class="card" data-tip="${t("Local unrest")}"><div class="label">${t("Unrest")}</div><div class="value" id="systemCapacityUnrestCard${burgId}">${rn(local.unrest * 100, 1)}%</div><div class="note">${t("Shortage and size pressure")}</div></div>
    </div>`,
    renderFactionEffects(burgId),
    `<div class="columns">
      ${renderSystemFrictionAndUpkeep(burgId, local)}
      <div id="systemCapacityProsperity${burgId}">${renderSystemProsperity(local)}</div>
    </div>`,
    renderDevelopmentEffects(local)
  ].join("");
}

function renderSystemFrictionAndUpkeep(burgId: number, local: SystemEconomyLedger): string {
  const fb = local.frictionBreakdown;
  const adj = local.adjustments;
  const netBalance = local.net > 0 ? local.net : -local.shortage;
  return `<div>
    <h4 data-tip="${t("Gross capacity less local friction, local upkeep and adjustments")}"><span>${t("Friction & Upkeep")}</span></h4>
    ${capacityLine(t("Gross production"), formatCapacity(local.gross), "positive", t("Gross system production"))}
    ${
      fb
        ? [
            capacityLine(
              t("Reach friction ({{rate}}%)", { rate: rn(fb.reachRate * 100, 1) }),
              formatCapacity(-fb.reach),
              fb.reach > 0 ? "negative" : "",
              t("Distance and remoteness friction")
            ),
            capacityLine(
              t("Corruption ({{rate}}%)", { rate: rn(fb.corruptionRate * 100, 1) }),
              formatCapacity(-fb.corruption),
              fb.corruption > 0 ? "negative" : "",
              t("Local corruption tendency")
            ),
            capacityLine(
              t("Admin friction ({{rate}}%){{cap}}", {
                rate: rn(fb.adminRate * 100, 1),
                cap: fb.capped ? ` · ${t("capped")}` : ""
              }),
              formatCapacity(-fb.admin),
              fb.admin > 0 ? "negative" : "",
              t("State governance administrative friction")
            ),
            (fb.development ?? 0) !== 0
              ? capacityLine(
                  t("Development friction ({{rate}}%)", { rate: rn((fb.developmentRate ?? 0) * 100, 1) }),
                  formatCapacity(-(fb.development ?? 0)),
                  (fb.development ?? 0) > 0 ? "negative" : "positive",
                  t("General friction modifier from local developments")
                )
              : ""
          ].join("")
        : capacityLine(
            t("Friction ({{rate}}%)", { rate: rn(local.frictionRate * 100, 1) }),
            formatCapacity(-local.friction),
            local.friction > 0 ? "negative" : "",
            EconomyTerms.leakage()
          )
    }
    ${capacityLine(t("Population upkeep"), formatCapacity(-local.upkeep.population), local.upkeep.population > 0 ? "negative" : "", t("Local population needs cost"))}
    ${capacityLine(t("Infrastructure upkeep"), formatCapacity(-local.upkeep.infrastructure), local.upkeep.infrastructure > 0 ? "negative" : "", t("Local infrastructure maintenance"))}
    ${local.upkeep.garrison > 0 ? capacityLine(t("Garrison upkeep"), formatCapacity(-local.upkeep.garrison), "negative", t("Local garrison upkeep")) : ""}
    ${local.upkeep.station > 0 ? capacityLine(t("Station upkeep"), formatCapacity(-local.upkeep.station), "negative", t("Local station upkeep")) : ""}
    ${(local.upkeep.general ?? 0) > 0 ? capacityLine(t("General upkeep"), formatCapacity(-(local.upkeep.general ?? 0)), "negative", t("Other local upkeep from developments")) : ""}
    ${adj?.faction ? capacityLine(t("Faction effects"), signedCapacity(adj.faction), tone(adj.faction), t("Capacity modifiers from local factions")) : ""}
    <div id="systemCapacityAdjustments${burgId}"></div>
    <div id="systemCapacitySimAdjustments${burgId}"></div>
    <div class="total" id="systemCapacityNet${burgId}">
      ${capacityLine(local.shortage > 0 ? t("Shortage") : t("Net capacity"), signedCapacity(netBalance), tone(netBalance), t("Net sent to the state pool (negative is local shortage)"))}
    </div>
  </div>`;
}

function renderSystemProsperity(local: SystemEconomyLedger): string {
  const pb = local.prosperityBreakdown;
  const pct = (value: number) => `${rn(value * 100, 1)}%`;
  const bullet = (label: string, display: string, rowTone = "", tip = "") =>
    `<div data-tip="${tip}" class="row plain"><span class="name" style="padding-left: 1em">• ${label}</span><span class="right ${rowTone}">${display}</span></div>`;
  const comfortTone = pb && (pb.comfort < 1 || pb.needsMet < 1) ? "negative" : "positive";
  return `<div>
    <h4 data-tip="${prosperityTip(local.access)}"><span>${t("Prosperity")}</span></h4>
    <div class="row plain" data-tip="${prosperityTip(local.access)}">
      <span class="name">${t("Prosperity")}</span>
      <span class="right">${renderProsperity(local.access)}</span>
    </div>
    ${
      pb
        ? [
            capacityLine(t("Comfort"), `${rn(pb.comfort, 2)}×`, comfortTone, t("Surplus capacity per bare need")),
            capacityLine(t("Variety"), rn(pb.variety, 2).toString(), "", t("Breadth of goods and surplus variety")),
            pb.factionAccess
              ? capacityLine(
                  t("Faction prosperity"),
                  `${pb.factionAccess > 0 ? "+" : "−"}${rn(Math.abs(pb.factionAccess) * 100, 1)}%`,
                  tone(pb.factionAccess),
                  t("Prosperity modifier from local factions")
                )
              : "",
            pb.developmentAccess
              ? capacityLine(
                  t("Development prosperity"),
                  `${pb.developmentAccess > 0 ? "+" : "−"}${rn(Math.abs(pb.developmentAccess) * 100, 1)}%`,
                  tone(pb.developmentAccess),
                  t("Prosperity modifier from local developments")
                )
              : ""
          ].join("")
        : ""
    }
    ${capacityLine(t("Unrest"), pct(local.unrest), local.unrest > 0 ? "negative" : "", t("Total local unrest"))}
    ${
      pb
        ? [
            bullet(
              t("Shortage"),
              `+${pct(pb.shortageUnrest)}`,
              pb.shortageUnrest > 0 ? "negative" : "",
              t("Unrest from unmet local upkeep")
            ),
            bullet(
              t("Size"),
              `+${pct(pb.sizeUnrest)}`,
              pb.sizeUnrest > 0 ? "negative" : "",
              t("Unrest pressure from population size")
            ),
            bullet(t("Profile"), `×${rn(pb.unrestMultiplier, 2)}`, "", t("State profile multiplier on local unrest")),
            pb.factionUnrest
              ? bullet(
                  t("Faction"),
                  `${pb.factionUnrest > 0 ? "+" : "−"}${rn(Math.abs(pb.factionUnrest) * 100, 1)}%`,
                  tone(-pb.factionUnrest),
                  t("Unrest modifier from local factions")
                )
              : "",
            pb.developmentUnrest
              ? bullet(
                  t("Development"),
                  `${pb.developmentUnrest > 0 ? "+" : "−"}${rn(Math.abs(pb.developmentUnrest) * 100, 1)}%`,
                  tone(-pb.developmentUnrest),
                  t("Unrest modifier from local developments")
                )
              : ""
          ].join("")
        : ""
    }
  </div>`;
}

function mountSystemCapacityAdjustments(burgId: number): void {
  const burg = pack.burgs[burgId];
  const container = findEl(`systemCapacityAdjustments${burgId}`);
  if (!burg?.i || !container) return;

  mountAdjustments(
    container,
    burg.adjustments ?? [],
    sentences(EconomyTerms.burgAdjustments(), t("Adjustments to local distributable capacity")),
    lines => {
      Burgs.setAdjustments(burgId, lines);
      SystemEconomy.refresh();
      const updated = SystemEconomy.get(burgId);
      if (!updated) return;
      const netBalance = updated.net > 0 ? updated.net : -updated.shortage;
      const netEl = findEl(`systemCapacityNet${burgId}`);
      if (netEl) {
        netEl.innerHTML = capacityLine(
          updated.shortage > 0 ? t("Shortage") : t("Net capacity"),
          signedCapacity(netBalance),
          tone(netBalance),
          t("Net sent to the state pool (negative is local shortage)")
        );
      }
      const distCard = findEl(`systemCapacityDistributableCard${burgId}`);
      if (distCard) distCard.textContent = formatCapacity(updated.distributable);
      const netCard = findEl(`systemCapacityNetCard${burgId}`);
      if (netCard) netCard.textContent = formatCapacity(updated.net);
      const shortCard = findEl(`systemCapacityShortageCard${burgId}`);
      if (shortCard) shortCard.textContent = formatCapacity(updated.shortage);
      const accessCard = findEl(`systemCapacityAccessCard${burgId}`);
      if (accessCard) accessCard.innerHTML = prosperityPercent(updated.access);
      const unrestCard = findEl(`systemCapacityUnrestCard${burgId}`);
      if (unrestCard) unrestCard.textContent = `${rn(updated.unrest * 100, 1)}%`;
      const prosEl = findEl(`systemCapacityProsperity${burgId}`);
      if (prosEl) prosEl.innerHTML = renderSystemProsperity(updated);
    },
    signedCapacity
  );

  const simContainer = findEl(`systemCapacitySimAdjustments${burgId}`);
  if (simContainer) {
    renderSimAdjustments(
      simContainer,
      burg.simAdjustments ?? [],
      t("Lines written by the Living World and downtime"),
      signedCapacity
    );
  }
}

function openSystemCapacity(burgId: number): void {
  const burg = pack.burgs[burgId];
  const state = pack.states[burg?.state ?? 0];
  if (!burg?.i || !state?.i || effectiveEconomyMode(state) === "market") return;

  const dialog = systemCapacityId(burgId);
  Dialog.destroy(dialog);
  ensureEl("dialogs").insertAdjacentHTML("beforeend", renderDialog(dialog));
  ensureEl(dialog).addEventListener("click", event => onClickSystemCapacity(burgId, event.target as HTMLElement));
  bindEconomyWiki(`${dialog}Wiki`);
  refreshSystemCapacity(burgId);

  const offset = 10 + 660 * (document.querySelectorAll(`.${DIALOG_CLASS}`).length - 1);
  Dialog.open(dialog, {
    title: t("Capacity of {{- system}}", { system: burg.name || burgId }),
    width: "min(46em, calc(100vw - 20px))",
    maxHeight: window.innerHeight - 20,
    resizable: true,
    onClose: () => Dialog.destroy(dialog),
    position: { my: "right top", at: `right-${offset} top+10`, of: "svg" }
  });
}

function refreshSystemCapacity(burgId: number): void {
  SystemEconomy.refresh();
  const body = findEl(`${systemCapacityId(burgId)}Body`);
  if (!body) return;
  body.innerHTML = renderSystemCapacity(burgId);
  mountSystemCapacityAdjustments(burgId);
}

function onClickSystemCapacity(burgId: number, target: HTMLElement): void {
  const id = systemCapacityId(burgId);
  const stateId = pack.burgs[burgId]?.state ?? 0;
  if (target.closest(`#${id}Refresh`)) refreshSystemCapacity(burgId);
  else if (target.closest(`#${id}Export`)) downloadSystemCapacityCsv(burgId);
  else if (target.closest(".prosperityTable")) StateEconomyTables.openProsperity(stateId);
  else if (target.closest(".taxes")) {
    void Controllers.StateBudgetEditor.open(stateId, () => refreshSystemCapacity(burgId));
  }
}

function downloadSystemCapacityCsv(burgId: number): void {
  const burg = pack.burgs[burgId];
  const state = pack.states[burg?.state ?? 0];
  if (!burg?.i || !state?.i) return;
  const local = SystemEconomy.get(burgId);
  const mode = effectiveEconomyMode(state);
  const fb = local?.frictionBreakdown;
  const pb = local?.prosperityBreakdown;
  const rows: [string, string, string | number][] = [
    ["Summary", "System", burg.name || burgId],
    ["Summary", "State", state.name || state.i],
    ["Summary", "Economy Mode", mode],
    ["System", "People", rn(local?.people ?? 0, 2)],
    ["System", "Productivity", rn(local?.productivity ?? 0, 2)],
    ["System", "Gross", rn(local?.gross ?? 0, 2)],
    ["Friction", "Reach", rn(fb?.reach ?? 0, 2)],
    ["Friction", "Corruption", rn(fb?.corruption ?? 0, 2)],
    ["Friction", "Admin", rn(fb?.admin ?? 0, 2)],
    ["Friction", "Total", rn(local?.friction ?? 0, 2)],
    ["Friction", "Rate %", rn((local?.frictionRate ?? 0) * 100, 1)],
    ["System", "Distributable", rn(local?.distributable ?? 0, 2)],
    ["Upkeep", "Population", rn(local?.upkeep.population ?? 0, 2)],
    ["Upkeep", "Infrastructure", rn(local?.upkeep.infrastructure ?? 0, 2)],
    ["Upkeep", "Garrison", rn(local?.upkeep.garrison ?? 0, 2)],
    ["Upkeep", "Station", rn(local?.upkeep.station ?? 0, 2)],
    ["Upkeep", "General", rn(local?.upkeep.general ?? 0, 2)],
    ["Upkeep", "Total", rn(local?.upkeep.total ?? 0, 2)],
    ["System", "Net", rn(local?.net ?? 0, 2)],
    ["System", "Shortage", rn(local?.shortage ?? 0, 2)],
    ["System", "Stockpile Days", rn(local?.stockpileDays ?? 0, 0)],
    ["Prosperity", "Access %", rn((local?.access ?? 0) * 100, 1)],
    ["Prosperity", "Access Floor %", rn((pb?.accessFloor ?? 0) * 100, 1)],
    ["Prosperity", "Needs Met %", rn((pb?.needsMet ?? 0) * 100, 1)],
    ["Prosperity", "Comfort", rn(pb?.comfort ?? 0, 2)],
    ["Prosperity", "Variety", rn(pb?.variety ?? 0, 2)],
    ["Prosperity", "Infrastructure %", rn((pb?.infrastructure ?? 0) * 100, 1)],
    ["Prosperity", "Unrest %", rn((local?.unrest ?? 0) * 100, 1)],
    ...(burg.adjustments ?? []).map(line => ["Adjustment", line.name, rn(line.value, 2)] as [string, string, number]),
    ...(burg.simAdjustments ?? []).map(
      line => ["Living World", line.name, rn(line.value, 2)] as [string, string, number]
    ),
    ...developmentEffectParts(local?.development).map(
      part => ["Development", part.label, part.text] as [string, string, string]
    ),
    ...(local?.development?.lines ?? []).flatMap(line =>
      developmentEffectParts(line.effects).map(
        part => ["Development contribution", `${line.name} · ${part.label}`, part.text] as [string, string, string]
      )
    ),
    ...FactionEffects.forBurg(burgId).flatMap(effect =>
      effect.lines.map(
        line =>
          [
            "Faction",
            `${effect.factionName} · ${line.label}`,
            line.kind === "capacity" ? rn(line.value, 2) : rn(line.value * (line.kind === "stability" ? 1 : 100), 1)
          ] as [string, string, number]
      )
    )
  ];
  Csv.download(`System_Capacity_${burg.name || burgId}`, ["Section", "Item", "Value"], rows);
}

function renderCommandCards(
  ledger: StateCommandLedger,
  accounts: StateAccounts | null,
  state: State,
  mode: EconomyMode,
  polity: PolityEconomyLedger | null
): string {
  const stateSystems = SystemEconomy.all().filter(system => system.stateId === state.i);
  const popSummary = statePopulationSummary(state);
  const populationTotal = stateSystems.length
    ? stateSystems.reduce((sum, system) => sum + system.people, 0)
    : popSummary.bySystems
      ? popSummary.total
      : accounts
        ? people(accounts).total
        : popSummary.total;
  const populationNote = stateSystems.length
    ? [t("Across {{count}} systems", { count: stateSystems.length })]
    : popSummary.bySystems
      ? [t("Across {{count}} systems", { count: popSummary.systems })]
      : [
          t("Rural: {{rural}}, urban: {{urban}}", {
            rural: si(accounts ? people(accounts).rural : popSummary.rural),
            urban: si(accounts ? people(accounts).urban : popSummary.urban)
          })
        ];
  const net = polity?.pool ?? ledger.extraction;
  const upkeep = polity?.spent ?? EXPENSES.reduce((total, expense) => total + ledger.effective[expense], 0);
  const prosperity = stateSystems.length
    ? stateSystems.reduce((sum, system) => sum + system.access, 0) / stateSystems.length
    : (accounts?.prosperity ?? null);
  const unrest = polity?.unrest ?? 0;
  return `<div class="cards">
    ${card(t("Economy"), EconomyTerms.modeLabel(mode), [t("No credits are tracked")], EconomyTerms.economyMode())}
    ${card(
      t("State size"),
      polity ? rn(polity.empire.size, 1).toString() : "—",
      polity ? [t("{{overhead}}% overhead", { overhead: rn(polity.empire.overhead * 100, 1) })] : [],
      t("State size and its administrative overhead")
    )}
    ${card(t("Population"), si(populationTotal), populationNote, t("Sum of total system population"))}
    ${card(t("Net pool"), formatCapacity(net), [t("After local upkeep and friction")], t("Net production available to the state"))}
    ${card(t("Upkeep"), formatCapacity(upkeep), [t("Allocated across budget priorities")], EconomyTerms.allocation())}
    ${card(t("Supply security"), `${rn(ledger.supplySecurity * 100)}%`, [t("Own production and imports")], EconomyTerms.supply())}
    ${card(
      t("Prosperity"),
      prosperityPercent(prosperity),
      [
        stateSystems.length
          ? t("Average across {{count}} systems", { count: stateSystems.length })
          : t("Average of all systems")
      ],
      EconomyTerms.prosperity()
    )}
    ${card(t("Unrest"), `${rn(unrest * 100)}%`, [t("People-weighted local unrest")], t("Unrest from shortage and state size"))}
    ${card(
      t("Hard currency"),
      formatPrice(state.economy.hardCurrency ?? 0),
      [
        t("{{flow}}/day external trade", { flow: formatPrice(ledger.hardCurrencyFlow) }),
        ledger.hardCurrencyShortfall > 0.001
          ? t("Deficit: {{value}}", { value: formatPrice(ledger.hardCurrencyShortfall) })
          : t("External trade reserve")
      ],
      EconomyTerms.hardCurrency()
    )}
  </div>`;
}

function renderPolityPool(ledger: StateCommandLedger, polity: PolityEconomyLedger | null): string {
  const pool = polity?.pool ?? ledger.extraction;
  const available = polity?.available ?? pool;
  const upkeep = polity?.spent ?? EXPENSES.reduce((total, expense) => total + ledger.effective[expense], 0);
  const reserve = polity?.reserve ?? ledger.surplus;
  return `<div><h4 data-tip="${t("State pool: system net less starbase upkeep and budget priorities")}"><span>${t("Pool")}</span>${budgetButton()}</h4>
    ${capacityLine(t("Net pool"), formatCapacity(pool), "positive", t("Net production available to the state"))}
    ${polity && polity.forces.starbaseUpkeep > 0.001 ? capacityLine(t("Starbase upkeep"), formatCapacity(-polity.forces.starbaseUpkeep), "negative", t("Starbase maintenance and over-cap penalty")) : ""}
    ${capacityLine(t("Available"), formatCapacity(available), "positive", t("Pool left for budget priorities"))}
    ${capacityLine(t("Upkeep"), formatCapacity(-upkeep), "negative", t("Allocated across budget priorities"))}
    ${capacityLine(t("Reserve"), formatCapacity(reserve), tone(reserve), EconomyTerms.surplus())}
    <div class="muted">${t("No central allocation back down: systems pay their own upkeep")}</div>
  </div>`;
}

function renderPolityBudget(
  state: { economy: { budget: Record<string, number> } },
  ledger: StateCommandLedger,
  mode: EconomyMode,
  polity: PolityEconomyLedger | null
): string {
  const { budget } = state.economy;
  const allocated = polity?.effective ?? ledger.effective;
  const reserve = polity?.reserve ?? ledger.surplus;
  const access = polity?.access ?? ledger.access;
  const accessPercent = Math.max(0, Math.min(100, access * 100));
  const row = (name: string, share: number, bar: string, value: number, tip: string) =>
    `<div data-tip="${tip}" class="row budget"><span class="name">${name}</span><span class="right">${share}%</span>${bar}<span class="right negative">${formatCapacity(-value)}</span></div>`;
  const corruption = ledger.capacity > 0 ? (ledger.leaked / ledger.capacity) * 100 : 0;
  return `<div><h4 data-tip="${t("Budget priorities: shares of the state pool")}"><span>${t("Budget priorities")}</span>${budgetButton()}</h4>
    ${EXPENSES.map(expense =>
      row(
        EXPENSE_LABELS[expense],
        budget[expense],
        `<div class="bar" style="background: ${budgetBackground(budget[expense], corruption)}"></div>`,
        allocated[expense],
        EconomyTerms.expenseTip(expense)
      )
    ).join("")}
    <div class="total row budget"><span class="name">${t("Reserve")}</span><span class="right"></span><span></span><span class="right ${tone(reserve)}">${formatCapacity(reserve)}</span></div>
    <div data-tip="${EconomyTerms.access()}" class="row budget" style="margin-top: 0.25em"><span class="name">${t("Access")}</span><span class="right">${rn(access * 100)}%</span><div class="bar"><div style="width: ${accessPercent}%; background: ${prosperityColor(access)}"></div></div><span class="right"></span></div>
    <div class="muted">${t("Shares allocate the pool; they are not sent back down to systems")}${mode === "post-scarcity" ? ` · ${t("Drag")}: ${rn(corruption)}%` : ""}</div>
  </div>`;
}

function renderPolityForces(polity: PolityEconomyLedger | null): string {
  if (!polity) return `<div><h4>${t("Forces")}</h4><div class="muted">${t("No system ledger yet")}</div></div>`;
  const forces = polity.forces;
  const ships = Math.round(Military.getFleetShips(polity.stateId));
  return `<div><h4 data-tip="${t("Standard hulls the polity's systems base and its military priority keeps")}"><span>${t("Forces")}</span></h4>
    ${capacityLine(t("Fleet"), `${rn(forces.fielded, 1)} / ${rn(forces.establishment, 1)}`, "", t("Standard hulls fielded against what the systems base"))}
    ${capacityLine(t("Ships"), `${ships}`, "", t("Ships across the polity's fleets"))}
    ${capacityLine(t("Footing"), `×${rn(forces.footing, 2)}`, "", t("War alert footing of the establishment"))}
    ${capacityLine(t("Affordable"), `${rn(forces.affordable, 1)}`, "", t("Standard hulls the military priority pays for"))}
    ${forces.fleetUpkeepMultiplier > 1 ? capacityLine(t("Fleet surge"), `×${rn(forces.fleetUpkeepMultiplier, 2)}`, "negative", t("Fielded above the establishment: the surge premium multiplies fleet upkeep")) : ""}
    ${capacityLine(t("Starbase capacity"), `${rn(forces.starbaseUsed, 1)} / ${rn(forces.starbaseCap, 1)}`, forces.starbaseOver > 0 ? "negative" : "", t("Starbase usage against capacity"))}
    ${forces.starbaseOver > 0 ? capacityLine(t("Starbase over-cap"), `×${rn(forces.starbaseUpkeepMultiplier, 2)}`, "negative", t("Starbase over-cap upkeep multiplier")) : ""}
    <div class="muted">${t("A fleet is hulls of force; surging above the establishment pays a premium")}</div>
  </div>`;
}

function renderPolityEmpire(polity: PolityEconomyLedger | null): string {
  if (!polity) return `<div><h4>${t("State size")}</h4><div class="muted">${t("No system ledger yet")}</div></div>`;
  const empire = polity.empire;
  return `<div><h4 data-tip="${t("State size raises project and policy costs and lowers cohesion")}"><span>${t("State size")}</span></h4>
    ${capacityLine(t("Size"), rn(empire.size, 1).toString(), "", t("Systems, colonies, districts and population"))}
    ${capacityLine(t("Threshold"), rn(empire.threshold, 1).toString(), "", t("State size at which overhead starts"))}
    ${capacityLine(t("Overhead"), `${rn(empire.overhead * 100, 1)}%`, empire.overhead > 0 ? "negative" : "", t("Administrative overhead above the threshold"))}
    ${capacityLine(t("Cost multiplier"), `×${rn(empire.costMultiplier, 3)}`, "", t("Applied to projects and policy costs"))}
    ${capacityLine(t("Stability pressure"), `${rn(empire.stabilityPenalty * 100, 1)}%`, empire.stabilityPenalty > 0 ? "negative" : "", t("Cohesion cost of a large state"))}
  </div>`;
}

function capacityLine(name: string, display: string, tone = "", tip = ""): string {
  return `<div data-tip="${tip}" class="row plain"><span class="name">${name}</span><span class="right ${tone}">${display}</span></div>`;
}

function renderSocietyBanner(stateId: number): string {
  const stat = stateId ? forState(stateId) : undefined;
  if (!stat) return "";
  const profile = stat.profile;
  const pct = (value: number | null | undefined) => (value == null ? "—" : `${rn(value * 100)}%`);
  const source = PROFILE_SOURCE[profile.authority] ?? profile.authority;
  if (!stat.target || !stat.local) {
    return `<div class="muted" style="margin-bottom: 4px">${t("Society")}: ${escapeHtml(source)} · ${t("prosperity")} ${pct(
      profile.prosperity
    )} · ${t("stability")} ${pct(profile.stability)}</div>`;
  }
  const delta = (target: number | null, local: number | null) =>
    target == null || local == null ? "—" : `${local - target >= 0 ? "+" : "−"}${rn(Math.abs(local - target) * 100)}%`;
  return `<div class="muted" style="margin-bottom: 4px">${t("Sector target")}: ${t("prosperity")} ${pct(
    stat.target.prosperity
  )} · ${t("local")} ${pct(stat.local.prosperity)} (${delta(stat.target.prosperity, stat.local.prosperity)}) · ${t(
    "stability"
  )} ${pct(stat.target.stability)} → ${pct(stat.local.stability)} (${delta(stat.target.stability, stat.local.stability)})</div>`;
}

function stateRuler(stateId: number) {
  const rulerId = pack.history?.living?.states?.[stateId]?.rulerId;
  return rulerId === undefined
    ? undefined
    : pack.history?.figures?.find(figure => figure.i === rulerId && !figure.removed && figure.death === undefined);
}

function cultureValues(stateId: number): readonly string[] {
  return pack.cultures?.[pack.states[stateId]?.culture ?? 0]?.values ?? [];
}

function renderStateCards(
  stateId: number,
  accounts: StateAccounts,
  world: StateAccounts,
  exports: number,
  imports: number
): string {
  const treasury = pack.states[stateId].economy.treasury || 0;
  const stat = stateId ? forState(stateId) : undefined;
  const profile = stat?.profile;
  const prosperity = profile?.prosperity ?? accounts.prosperity;
  const product = profile?.product ?? accounts.product;
  const wealth = profile?.productPerPerson ?? accounts.wealth;
  const burden = accounts.product ? rn((accounts.taxes / accounts.product) * 100, 1) : 0;
  const balance = exports - imports;
  const population = people(accounts);
  const share = world.product ? rn((product / world.product) * 100, 1) : 0;
  const accountsOf = (id: number) => Accounts.ofState(id);

  const treasuryCard = stateId
    ? card(
        t("Day Balance"),
        `<span class="${tone(treasury)}">${formatPrice(treasury)}</span>`,
        [stateRank(stateId, id => pack.states[id].economy.treasury || 0), t("Tax burden: {{burden}}%", { burden })],
        sentences(EconomyTerms.stateTreasury(), t("Tax burden: the taxes' share of the product"))
      )
    : card(t("Day Balance"), "—", [t("Neutrals collect no taxes")], EconomyTerms.stateTreasury());
  const stash = stateId ? stateStashSummary(pack.states[stateId], stateRuler(stateId), cultureValues(stateId)) : null;
  const stashTooltip = stash
    ? stash.hasStash
      ? sentences(
          EconomyTerms.stash(),
          t("Nature: {{nature}}, about {{months}} months of surplus", {
            nature: t(stash.nature),
            months: rn(stash.targetMonths, 1)
          }),
          t("Splendor: {{splendor}} years of surplus", { splendor: rn(stash.splendor, 1) }),
          EconomyTerms.stashComposition(stash.mix)
        )
      : sentences(EconomyTerms.stash(), t("This map has not run the Living World yet"))
    : "";
  const stashCard = stash
    ? card(
        t("Stash"),
        stash.hasStash
          ? `${formatPrice(stash.value)} <button type="button" class="btn icon-bank stashSellBtn" data-tip="${t(
              "Sell a quarter of the stash for half its value"
            )}"></button>`
          : "-",
        stash.hasStash
          ? [
              stash.months > 0 ? EconomyTerms.stashMonths(stash.months) : t("Empty"),
              t(stash.nature),
              EconomyTerms.stashComposition(stash.mix)
            ]
          : [t("No stash yet"), t("Seeded on the first Living World tick")],
        stashTooltip
      )
    : "";
  const populationRank = stateRank(stateId, id => {
    const other = accountsOf(id);
    return other ? people(other).total : 0;
  });
  const rural = si(population.rural);
  const urban = si(population.urban);

  return `<div class="cards">
    ${card(t("Economy"), economyType(accounts, world), economyNotes(stateId, accounts, world), t("Economy type: the sector the state leans on"))}
    ${card(t("Population"), si(population.total), [populationRank, t("Rural: {{rural}}, urban: {{urban}}", { rural, urban })], t("Population: rural and urban people"))}
    ${card(t("Inequality"), String(rn(gini(accounts.burgWealth), 2)), [stateRank(stateId, id => gini(accountsOf(id)?.burgWealth ?? []), true), `${t("World")}: ${rn(gini(world.burgWealth), 2)}`], t("Inequality: Gini of burg wealth, 0 is equal"))}
    ${card(t("Trade balance"), `<span class="${tone(balance)}">${formatPrice(balance)}</span>`, [`${t("Exports")}: ${formatPrice(exports)}`, `${t("Imports")}: ${formatPrice(imports)}`], t("Trade balance: exports less imports, at market prices"))}
    ${treasuryCard}
    ${stashCard}
    ${card(t("Prosperity"), prosperityPercent(prosperity), [stateRank(stateId, id => accountsOf(id)?.prosperity ?? 0), `${t("World")}: ${prosperityText(world.prosperity)}`], EconomyTerms.prosperity())}
    ${card(t("Product"), formatPrice(product), [stateRank(stateId, id => accountsOf(id)?.product ?? 0), t("{{share}}% of the world", { share })], EconomyTerms.stateProduct())}
    ${card(t("Wealth"), formatPrice(wealth), [stateRank(stateId, id => accountsOf(id)?.wealth ?? 0), `${t("World")}: ${formatPrice(world.wealth)}`], EconomyTerms.wealth())}
  </div>`;
}

/** What the state collected today, by tax */
function renderRevenue(stateId: number, accounts: StateAccounts): string {
  const { salesTax, tariffs, pollTax, pollTaxOwed, marketFees } = Accounts.getBudget(stateId);
  const { economy } = pack.states[stateId];
  const share = accounts.product ? rn((accounts.taxes / accounts.product) * 100, 1) : 0;
  return `<div><h4 data-tip="${t("What the state collected today")}"><span>${t("Revenue")}</span>${budgetButton()}</h4>
    ${line(t("Sales tax: {{rate}}%", { rate: rn((economy.salesTax || 0) * 100, 1) }), salesTax, "", "positive")}
    ${line(t("Import tariffs"), tariffs, "", "positive")}
    ${line(t("Poll tax: {{rate}} a head", { rate: economy.pollTax || 0 }), pollTax, pollTax ? EconomyTerms.collected(pollTax, pollTaxOwed) : "", "positive")}
    ${line(t("Market licenses: {{fee}} each", { fee: economy.marketFee || 0 }), marketFees, "", "positive")}
    <div id="stateRevenueAdjustments${stateId}"></div>
    <div class="total">${line(t("Collected"), economy.collected, t("Total collected taxes and fees"), tone(economy.collected), `stateRevenueCollected${stateId}`)}</div>
    <div class="muted" id="stateRevenueShare${stateId}">${t("{{share}}% of the product", { share })}</div>
  </div>`;
}

/** Each expense's share with officials' part grayed, then the treasury's */
function renderExpenses(stateId: number): string {
  const { economy } = pack.states[stateId];
  const { budget } = economy;
  const balance = 100 - EXPENSES.reduce((total, expense) => total + budget[expense], 0); // below 0 when the state spends beyond its taxes
  const row = (name: string, share: number, bar: string, value: number, tip: string, tone: string) =>
    `<div data-tip="${tip}" class="row budget"><span class="name">${name}</span><span class="right">${share}%</span>${bar}<span class="right ${tone}">${formatPrice(value)}</span></div>`;
  const corruption = Corruption.ofState(pack.states[stateId], economy.collected);
  return `<div><h4 data-tip="${EconomyTerms.budget()}"><span>${t("Expenses")}</span>${budgetButton()}</h4>
    ${EXPENSES.map(expense => row(EXPENSE_LABELS[expense], budget[expense], `<div class="bar" style="background: ${budgetBackground(budget[expense], corruption)}"></div>`, -economy.spent[expense], EconomyTerms.expenseTip(expense), "negative")).join("")}
    <div class="total">${row(t("Day Balance"), balance, "<span></span>", economy.treasury, EconomyTerms.stateTreasury(), tone(economy.treasury))}</div>
    ${pocketedLine(corruption, economy.pocketed, EconomyTerms.corruption())}
  </div>`;
}

function renderPartners(partners: Map<number, { exports: number; imports: number }>): string {
  const rows = [...partners]
    .map(([stateId, row]) => ({ stateId, ...row, volume: row.exports + row.imports }))
    .sort((a, b) => b.volume - a.volume)
    .slice(0, TOP_ROWS);
  const most = Math.max(1, ...rows.map(row => row.volume));
  const html = rows
    .map(({ stateId, exports, imports }) => {
      const partner = pack.states[stateId];
      const balance = exports - imports;
      const name = `<span class="swatch" style="background: ${partner?.color || "#ccc"}"></span>${escapeHtml(partner?.name || t("Neutrals"))}`;
      const part = (value: number, color: string) =>
        `<div style="width: ${(value / most) * 100}%; background: ${color}"></div>`;
      const bar = `<div class="bar stack">${part(exports, ECONOMY_COLORS.positive)}${part(imports, ECONOMY_COLORS.negative)}</div>`;
      const tip = `${t("Exports")}: ${formatPrice(exports)}. ${t("Imports")}: ${formatPrice(imports)}`;
      return `<div data-tip="${tip}" class="row"><span class="name">${name}</span>${bar}<span class="right ${tone(balance)}">${formatPrice(balance)}</span></div>`;
    })
    .join("");
  const tipText = t("Exports to and imports from each partner state, at market prices, and the balance");
  const button = rows.length
    ? `<button type="button" class="icon-list-bullet partnersTable" data-tip="${EconomyTerms.table()}"></button>`
    : "";
  return `<div><h4 data-tip="${tipText}"><span>${t("Foreign trade")}</span>${button}</h4>${html ? html : `<i>${t("None")}</i>`}</div>`;
}

function renderCommandProvince(provinceId: number, mode: EconomyMode): string {
  const province = pack.provinces[provinceId];
  const state = pack.states[province.state];
  const accounts = Accounts.ofProvince(provinceId);
  if (!province || !state?.i || !accounts) return "";
  const ledger = commandLedgerOf(state);
  const capacity = capacityOfProvince(provinceId);
  const share = ledger.capacity > 0 ? (capacity / ledger.capacity) * 100 : 0;
  return [
    renderCommandProvinceCards(provinceId, accounts, ledger, capacity, share, mode),
    renderLiving(accounts),
    `<div class="columns">${renderCommandProvinceShare(ledger, capacity, share)}${renderCommandProvinceAccess(accounts, ledger)}</div>`
  ].join("");
}

function renderCommandProvinceCards(
  provinceId: number,
  accounts: ProvinceAccounts,
  ledger: StateCommandLedger,
  capacity: number,
  share: number,
  mode: EconomyMode
): string {
  const population = people(accounts);
  const corruption = ledger.capacity > 0 ? (ledger.leaked / ledger.capacity) * 100 : 0;
  const stability = Stability.getProvince(provinceId)?.stability;
  return `<div class="cards">
    ${card(t("Economy"), EconomyTerms.modeLabel(mode), [t("No credits are tracked")], EconomyTerms.economyMode())}
    ${card(t("Capacity"), formatCapacity(capacity), [t("{{share}}% of the state", { share: rn(share, 1) })], EconomyTerms.capacity())}
    ${card(t("Access"), prosperityPercent(accounts.prosperity), [t("From allocated goods")], EconomyTerms.access())}
    ${card(t("Population"), si(population.total), [t("Rural: {{rural}}, urban: {{urban}}", { rural: si(population.rural), urban: si(population.urban) })], t("Population: rural and urban people"))}
    ${card(t("Leakage"), `${rn(corruption)}%`, [t("Province share of the state's allocation")], EconomyTerms.leakage())}
    ${card(t("Stability"), stability == null ? "—" : `${rn(stability * 100)}%`, [t("From access, supply and legitimacy")], EconomyTerms.stability())}
  </div>`;
}

function renderCommandProvinceShare(ledger: StateCommandLedger, capacity: number, share: number): string {
  return `<div><h4 data-tip="${EconomyTerms.capacity()}"><span>${t("Province share")}</span></h4>
    ${capacityLine(t("Capacity"), formatCapacity(capacity), "", EconomyTerms.capacity())}
    ${capacityLine(t("Share of the state"), `${rn(share, 1)}%`, "positive", EconomyTerms.capacity())}
    ${capacityLine(t("Extraction rate"), `${rn(ledger.extractionRate * 100, 1)}%`, "", EconomyTerms.extraction())}
    <div class="muted">${t("No taxes: the state allocates capacity, it does not spend credits")}</div>
  </div>`;
}

function renderCommandProvinceAccess(accounts: ProvinceAccounts, ledger: StateCommandLedger): string {
  return `<div><h4 data-tip="${EconomyTerms.access()}"><span>${t("Access and supply")}</span></h4>
    ${capacityLine(t("Access"), prosperityPercent(accounts.prosperity), "positive", EconomyTerms.access())}
    ${capacityLine(t("Supply security"), `${rn(ledger.supplySecurity * 100)}%`, "positive", EconomyTerms.supply())}
    <div class="muted">${t("Prosperity and supply are read from the physical economy run")}</div>
  </div>`;
}

function renderProvince(provinceId: number): string {
  const province = pack.provinces[provinceId];
  if (!province) return "";
  const provinceState = pack.states[province.state];
  const mode = provinceState?.i ? effectiveEconomyMode(provinceState) : "market";
  if (mode !== "market") return renderCommandProvince(provinceId, mode);

  const accounts = Accounts.ofProvince(provinceId);
  const state = Accounts.ofState(province.state);
  if (!accounts || !state) return "";
  return [
    renderProvinceCards(provinceId, accounts, state),
    renderSectors(accounts, state, t("State")),
    renderLiving(accounts),
    `<div class="columns">${renderProvinceTaxes(provinceId, accounts)}${renderGoods(t("Most valuable goods made"), accounts.output)}</div>`
  ].join("");
}

/** Its figures, each ranked among its state's provinces and set against the state's */
function renderProvinceCards(provinceId: number, accounts: ProvinceAccounts, stateAccounts: StateAccounts): string {
  const stateId = pack.provinces[provinceId].state;
  const state = pack.states[stateId];
  const ids = pack.provinces
    .filter(p => p.i && !p.removed && p.state === stateId && Accounts.ofProvince(p.i))
    .map(p => p.i);
  const of = (id: number) => Accounts.ofProvince(id)!;
  const ranked = (measure: (accounts: ProvinceAccounts) => number) => rank(ids, provinceId, id => measure(of(id)));

  const population = people(accounts);
  const productShare = stateAccounts.product ? rn((accounts.product / stateAccounts.product) * 100, 1) : 0;
  const provinceTaxes = (id: number) => taxesOf(of(id)) + Accounts.getProvinceAdjustments(id).total;
  const taxes = provinceTaxes(provinceId);
  const burden = accounts.product ? rn((taxes / accounts.product) * 100, 1) : 0;

  const figures = getStateProvinceFigures(stateId);
  const own = figures.get(provinceId);
  const governed = (
    label: string,
    measure: (figures: ProvinceFigures) => number | null,
    format: (value: number) => string,
    stateValue: string,
    tipText: string,
    lowestFirst = false
  ) => {
    const value = own ? measure(own) : null;
    if (!own || value === null) return card(label, "—", [EconomyTerms.noData()], tipText);
    const others = ids.filter(id => figures.has(id));
    const place = rank(others, provinceId, id => measure(figures.get(id)!) ?? 0, lowestFirst);
    return card(label, format(value), [place, `${t("State")}: ${stateValue}`], tipText);
  };
  const percent = (value: number) => `${rn(value * 100)}%`;
  const stateStability = Stability.get(stateId)?.stability;
  const rural = si(population.rural);
  const urban = si(population.urban);

  return `<div class="cards">
    ${card(t("Population"), si(population.total), [ranked(a => people(a).total), t("Rural: {{rural}}, urban: {{urban}}", { rural, urban })], t("Population: rural and urban people"))}
    ${card(t("Product"), formatPrice(accounts.product), [ranked(a => a.product), t("{{share}}% of the state", { share: productShare })], EconomyTerms.stateProduct())}
    ${card(t("Wealth"), formatPrice(accounts.wealth), [ranked(a => a.wealth), `${t("State")}: ${formatPrice(stateAccounts.wealth)}`], EconomyTerms.wealth())}
    ${card(t("Prosperity"), prosperityPercent(accounts.prosperity), [ranked(a => a.prosperity ?? 0), `${t("State")}: ${prosperityText(stateAccounts.prosperity)}`], EconomyTerms.prosperity())}
    ${card(t("Taxes collected"), `<span id="provinceTaxesCard${provinceId}">${formatPrice(taxes)}</span>`, [rank(ids, provinceId, provinceTaxes), `<span id="provinceTaxBurden${provinceId}">${t("Tax burden: {{burden}}%", { burden })}</span>`], t("Taxes paid to the state"))}
    ${governed(
      t("Corruption"),
      g => g.corruption,
      value => `${rn(value)}%`,
      `${rn(Corruption.ofState(state, state.economy.collected))}%`,
      EconomyTerms.corruption(),
      true
    )}
    ${governed(t("Infrastructure"), g => g.infrastructure, percent, percent(StateOrders.getProvision(state, "infrastructure")), t("Infrastructure: how well the state's public works serve the people"))}
    ${governed(t("Stability"), g => g.stability, percent, stateStability === undefined ? "—" : percent(stateStability), EconomyTerms.stability())}
  </div>`;
}

/** Taxes paid by its people and by foreigners at its markets, and the state orders its burgs got */
function renderProvinceTaxes(provinceId: number, accounts: ProvinceAccounts): string {
  const { taxes, spent, pocketed } = accounts;
  const total = taxesOf(accounts);
  const { total: adjustments } = Accounts.getProvinceAdjustments(provinceId);
  const stability = Stability.getProvince(provinceId);
  const state = pack.states[pack.provinces[provinceId].state];
  const corruption = stability ? Corruption.ofProvince(state, stability.province, state.economy.collected) : 0;
  return `<div><h4 data-tip="${t("Taxes paid to the state and its spending in the province")}"><span>${t("Taxes and state spending")}</span></h4>
    ${line(t("Sales tax"), -taxes.salesTax, "", "negative")}
    ${line(t("Import tariffs"), -taxes.tariffs, "", "negative")}
    ${line(t("Poll tax"), -taxes.pollTax, "", "negative")}
    ${line(t("Market licenses"), -taxes.marketFees, "", "negative")}
    <div id="provinceRevenueAdjustments${provinceId}"></div>
    <div id="provinceMarkerAdjustments${provinceId}"></div>
    <div class="total">${line(t("Taxes collected"), -(total + adjustments), t("Taxes paid to the state, adjustments included"), "negative", `provinceTaxesCollected${provinceId}`)}</div>
    <div class="total">${line(t("State orders"), spent, t("Goods the state bought at the province's burgs"), "positive")}</div>
    ${pocketedLine(corruption, pocketed, t("State spending pocketed by officials"))}
  </div>`;
}

function card(label: string, value: string, notes: string[], tipText: string): string {
  const lines = notes.map(note => `<div class="note">${note}</div>`).join("");
  return `<div class="card" data-tip="${tipText}"><div class="label">${label}</div><div class="value">${value}</div>${lines}</div>`;
}

const line = (name: string, value: number, tip = "", tone = "", id = "") =>
  `<div data-tip="${tip}" class="row plain"><span class="name">${name}</span><span class="right ${tone}"${id ? ` id="${id}"` : ""}>${formatPrice(value)}</span></div>`;

const pocketedLine = (corruption: number, pocketed: number, tip: string) =>
  `<div data-tip="${tip}" class="row plain muted"><span class="name"><span class="swatch" style="background: ${ECONOMY_COLORS.pocketed}"></span>${t("Corruption: {{rate}}%", { rate: rn(corruption) })}</span><span class="right negative">${formatPrice(-pocketed)}</span></div>`;

/** "Rank: 2 of 20" among the ids, the highest value first unless the lowest is the best */
function rank(ids: number[], own: number, measure: (id: number) => number, lowestFirst = false): string {
  const value = measure(own);
  const place = ids.filter(id => (lowestFirst ? measure(id) < value : measure(id) > value)).length + 1;
  return t("Rank: {{rank}} of {{total}}", { rank: place, total: ids.length });
}

/** Rank among living states; the neutral lands are not ranked */
function stateRank(stateId: number, measure: (stateId: number) => number, lowestFirst = false): string {
  if (!stateId) return t("Neutral lands");
  const ids = pack.states.filter(state => state.i && !state.removed).map(state => state.i);
  return rank(ids, stateId, measure, lowestFirst);
}

/** The sectors' bar and legend, each against the share of what it is compared with */
function renderSectors(accounts: Sectors, compared: Sectors, comparedLabel: string): string {
  const labels: Record<Sector, string> = { rural: t("Rural"), manufacturing: t("Manufacturing"), trade: t("Trade") };
  const hints: Record<Sector, string> = {
    rural: t("Rural people's earnings from their produce"),
    manufacturing: t("The product of its burgs"),
    trade: t("Margins its market centers took")
  };
  const bar = SECTORS.map(sector => {
    const width = sectorShare(accounts, sector) * 100;
    return `<div data-tip="${hints[sector]}" style="width: ${width}%; background: ${SECTOR_COLORS[sector]}"></div>`;
  }).join("");
  const legend = SECTORS.map(sector => {
    const value = `${formatPrice(accounts[sector])} (${rn(sectorShare(accounts, sector) * 100, 1)}%)`;
    const share = `${comparedLabel}: ${rn(sectorShare(compared, sector) * 100, 1)}%`;
    return `<span data-tip="${hints[sector]}. ${share}"><span class="swatch" style="background: ${SECTOR_COLORS[sector]}"></span>${labels[sector]}: ${value}</span>`;
  }).join("");
  return `<h4>${t("Economic sectors")}</h4><div class="stack" style="margin: 0.3em 0">${bar}</div><div class="legend">${legend}</div>`;
}

/** How urban and rural people live, each with a bar of its people by prosperity level */
function renderLiving(accounts: Living, button = ""): string {
  const level = (index: number) => {
    const middle = index / 10 + 0.05; // a prosperity within the level, for its name and color
    return { name: prosperityLevel(middle), color: prosperityColor(middle) };
  };
  const stack = (counts: number[]) => {
    const total = counts.reduce((sum, count) => sum + count, 0) || 1;
    const parts = PROSPERITY_LEVELS.map((_, index) => {
      const share = (counts[index] / total) * 100;
      if (!share) return "";
      const { name, color } = level(index);
      return `<div data-tip="${name}: ${rn(share, 1)}%" style="width: ${share}%; background: ${color}"></div>`;
    }).join("");
    return `<div class="stack small">${parts}</div>`;
  };
  const group = (label: string, living: GroupLiving | null, counts: number[]) =>
    living
      ? `<div data-tip="${renderProsperityParts(living)}" class="group">${label}: ${renderProsperity(living.prosperity)}${stack(counts)}</div>`
      : "";

  const people = PROSPERITY_LEVELS.map((_, index) => accounts.levels.urban[index] + accounts.levels.rural[index]);
  return `<div><h4 data-tip="${t("Prosperity of urban and rural people")}"><span>${t("Prosperity")}</span>${button}</h4>
    ${group(t("Total population"), combine(accounts.living.urban, accounts.living.rural), people)}
    ${group(t("Urban population"), accounts.living.urban, accounts.levels.urban)}
    ${group(t("Rural population"), accounts.living.rural, accounts.levels.rural)}
    ${accounts.living.urban || accounts.living.rural ? "" : `<i>${t("None")}</i>`}
  </div>`;
}

/** The most valuable goods, by value; values by good id */
function renderGoods(title: string, values: number[], button = ""): string {
  const top = values
    .flatMap((value, goodId) => (value > 0 ? [[goodId, value] as [number, number]] : []))
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_ROWS);
  const most = top[0]?.[1] || 1;
  const html = top
    .map(([goodId, value]) => {
      const good = Goods.get(goodId);
      if (!good) return "";
      const name = `<svg width="1.4em" height="1.4em">${goodBadge(good)}</svg>${escapeHtml(good.name)}`;
      const bar = `<div class="bar"><div style="width: ${(value / most) * 100}%; background: var(--header)"></div></div>`;
      return `<div class="row"><span class="name">${name}</span>${bar}<span class="right">${formatPrice(value)}</span></div>`;
    })
    .join("");
  return `<div><h4><span>${title}</span>${top.length ? button : ""}</h4>${html || `<i>${t("None")}</i>`}</div>`;
}

const tableButton = (kind: GoodsKind) =>
  `<button type="button" class="icon-list-bullet goodsTable" data-kind="${kind}" data-tip="${EconomyTerms.table()}"></button>`;

const budgetButton = () =>
  `<button type="button" class="icon-bank taxes" data-tip="${t("Set the state's taxes, budget and tariffs")}"></button>`;

const prosperityPercent = (value: number | null) => (value === null ? "—" : renderProsperityPercent(value));
const prosperityText = (value: number | null) =>
  value === null ? "—" : `${rn(value * 100)}% ${prosperityLevel(value)}`;

/** Two groups' living averaged by their people */
function combine(...groups: (GroupLiving | null)[]): GroupLiving | null {
  const lived = groups.filter(group => group !== null);
  const people = lived.reduce((sum, group) => sum + group.people, 0);
  if (!people) return null;
  const average = (key: "needs" | "comfort" | "variety" | "infrastructure" | "prosperity") =>
    lived.reduce((sum, group) => sum + group[key] * group.people, 0) / people;
  return {
    people,
    needs: average("needs"),
    comfort: average("comfort"),
    variety: average("variety"),
    infrastructure: average("infrastructure"),
    prosperity: average("prosperity")
  };
}

/** Why the type, and the good the state is known for */
function economyNotes(stateId: number, accounts: StateAccounts, world: StateAccounts): string[] {
  const sector = leaningSector(accounts, world);
  const labels: Record<Sector, string> = { rural: t("Rural"), manufacturing: t("Manufacturing"), trade: t("Trade") };
  const lean = sector ? rn(sectorShare(accounts, sector) / (sectorShare(world, sector) || 1), 1) : 0;
  const notes = sector ? [t("{{sector}}: ×{{lean}}", { sector: labels[sector], lean })] : [];
  const known = knownFor(stateId);
  if (known) notes.push(t("Known for: {{good}}", { good: known }));
  return notes;
}

/** The opened state's or province's figures, then its goods and trade partners, as Section, Item, Value rows */
function downloadCsv(kind: Kind, id: number): void {
  const entity = kind === "state" ? pack.states[id] : pack.provinces[id];
  const accounts = kind === "state" ? Accounts.ofState(id) : Accounts.ofProvince(id);
  if (!entity || !accounts) return;
  const [labels, values] =
    kind === "state" ? [STATE_FIGURES, getStateFigures(id)] : [PROVINCE_FIGURES, getProvinceFigures(id)];
  const { total, rural, urban } = people(accounts);
  const summary: [string, string | number][] = [
    ["Total Population", Math.round(total)],
    ["Rural Population", Math.round(rural)],
    ["Urban Population", Math.round(urban)],
    ...labels.map((label, index): [string, string | number] => [label, values[index]])
  ];
  const goods = (section: string, byGood: number[]) =>
    byGood
      .flatMap((value, goodId) => (value > 0 ? [[goodId, value] as const] : []))
      .sort((a, b) => b[1] - a[1])
      .map(([goodId, value]) => [section, Goods.get(goodId)?.name ?? goodId, rn(value, 2)]);

  const rows = summary.map(([item, value]) => ["Summary", item, value]);
  if (kind === "province") rows.push(...goods("Goods Made", (accounts as ProvinceAccounts).output));
  else {
    const trade = Accounts.getTrade(id);
    const partners = [...trade.partners].sort((a, b) => b[1].exports + b[1].imports - a[1].exports - a[1].imports);
    const partnerName = (stateId: number) => pack.states[stateId]?.name || "Neutrals";
    rows.push(
      ...goods("Goods Made", Accounts.getOutput(id)),
      ...goods("Exports", trade.exported),
      ...goods("Imports", trade.imported),
      ...partners.map(([stateId, { exports }]) => ["Exports To", partnerName(stateId), rn(exports, 2)]),
      ...partners.map(([stateId, { imports }]) => ["Imports From", partnerName(stateId), rn(imports, 2)])
    );
  }
  Csv.download(`Economy_${entity.name || id}`, ["Section", "Item", "Value"], rows);
}

export const EconomyOverview = { open, openSystemCapacity };
