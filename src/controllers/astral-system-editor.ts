// The System Editor: a burg read as a star system, edited in the astral vocabulary. Every write goes
// through the Burgs model, so the world stays one world; the spectral class stays a readout derived
// from population. The generated star/planet readout is a pure calculation opened with the dialog —
// see docs/plans/astral-system-dialog.md and docs/plans/astral-system-details.md
import { select } from "d3";
import { Controllers } from "@/controllers";
import { CULTURE_SETS } from "@/data/culture-sets";
import { SYSTEM_HOOK_IDS, type SystemHook, type SystemHookGroup, systemHook } from "@/data/system-hooks";
import { conflictsOf, WORLD_TAG_IDS, type WorldTag, type WorldTagGroup, worldTag } from "@/data/world-tags";
import { hookBodyHtml, systemHookFor } from "@/model/astral/system-hooks";
import { effectiveEconomyMode } from "@/model/economy/economy-mode";
import { Prosperity } from "@/model/economy/prosperity";
import { SystemEconomy } from "@/model/economy/system-economy";
import { isCoreOrCapital, peopleOf, starClassFor } from "@/model/physical/astral-naming";
import { spaceportTierFor, spaceportTierLabel } from "@/model/physical/astral-spaceports";
import { type SystemDetails, systemDetailsFor } from "@/model/physical/astral-system";
import { starTypeData } from "@/model/physical/astral-system/astrophysics";
import { Burgs } from "@/model/political/burgs-generator";
import { Names } from "@/model/society/names-generator";
import { worldTagBodyHtml, worldTagsFor } from "@/model/story/world-tags";
import { extractSystemOriginContext } from "@/model/system/planetary-polity";
import { SolarSystem } from "@/model/system/solar-system";
import { resolveInstallationSummary } from "@/model/system/system-developments";
import type { SystemCultureRegime } from "@/model/system/system-society";
import { forSystemBurg } from "@/model/system/system-stats";
import { formatCapacity, getMoneySymbol } from "@/model/units";
import { type StarClassId, starShape, writeAttrs } from "@/renderers/astral/system-markers";
import { removeEmblem } from "@/renderers/draw-emblems";
import { Layers } from "@/renderers/layers";
import { enterAstralSystemView, isAstralView } from "@/renderers/view-mode";
import { astralShell } from "@/shell/shell-state";
import { openSystemDevelopmentsEditor } from "@/shell/tabs/system-developments-editor";
import {
  openSystemBeltsEditor,
  openSystemCharactersEditor,
  openSystemCulturesEditor,
  openSystemFactionsEditor,
  openSystemGoodsEditor,
  openSystemMoonsEditor,
  openSystemPlanetsEditor,
  openSystemPolitiesEditor,
  openSystemPortalsEditor,
  openSystemRegionsEditor,
  openSystemRoutesEditor,
  openSystemStructuresEditor
} from "@/shell/tabs/system-editors";
import type { StylesData } from "@/types/styles";
import { Dialog } from "@/ui/dialog/dialog";
import { noteButton } from "@/ui/dialog/dialog-helpers";
import { renderProsperityPercent } from "@/ui/economy-view";
import { applyDefaultViewboxEvents } from "@/ui/map/viewbox-events";
import { zoomTo } from "@/ui/map/zoom";
import { clearMainTip, tip } from "@/ui/tooltips";
import { ensureEl, escapeHtml, findEl, getPointer, rand, rn, speak } from "@/utils";
import { errorText } from "@/utils/string-utils";

type ClassStyle = StylesData["systems"]["groups"][StarClassId];
type Feature = "capital" | "port" | "citadel" | "walls" | "plaza" | "temple" | "shanty";
const FEATURES: Feature[] = ["capital", "port", "citadel", "walls", "plaza", "temple", "shanty"];
const FEATURE_LABELS: Record<Feature, string> = {
  capital: "State capital",
  port: "Spaceport",
  citadel: "Bastion",
  walls: "Shielding",
  plaza: "Civic core",
  temple: "Shrine",
  shanty: "Drift"
};
const REGIME_OPTIONS: { id: SystemCultureRegime; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "nearFuture", label: "Near Future" },
  { id: "swordAndPlanet", label: "Sword and Planet" },
  { id: "shattered", label: "Remnant" }
];

let selectedId: number | null = null;
let isCellsLayerForced = false; // the cells layer is turned on for the relocation mode
let unsubscribeModel: (() => void) | null = null;
let lastReadoutModel: unknown = null;

function open(id: number | string): void {
  if (options.app.mode) return;
  const burg = pack.burgs[+id];
  if (!burg || burg.removed) return;
  Dialog.closeAll(".stable");
  Layers.show("systems", "labels");

  selectedId = +id;
  unsubscribeModel?.();
  unsubscribeModel = null;
  renderDialog();
  ensureEl("astralSystemEditor").dataset.entity = `burg:${selectedId}`;
  updateSystemValues();

  Dialog.open("astralSystemEditor", {
    title: "Edit System",
    resizable: true,
    onClose: closeSystemEditor,
    position: { my: "left top", at: "left+10 top+10", of: "svg" }
  });

  // once the shell hydrates or mutates the system model, refresh installations and planet readouts
  const initialShell = astralShell.getState();
  lastReadoutModel = initialShell.activeSystemBurgId === selectedId ? initialShell.system : null;
  unsubscribeModel = astralShell.subscribe(state => {
    if (selectedId === null || state.activeSystemBurgId !== selectedId || !findEl("astralSystemEditor")) return;
    if (state.system === lastReadoutModel) return;
    lastReadoutModel = state.system;
    const activeBurg = pack.burgs[selectedId];
    if (!activeBurg) return;
    renderInstallations(activeBurg, state);
    renderSystemDetails(systemDetailsFor(activeBurg));
  });
}

function renderDialog(): void {
  Dialog.destroy("astralSystemEditor");
  const editorHtml = /* html */ `<div id="astralSystemEditor" class="dialog">
      <style>
        #astralSystemEditor {
          width: 50em;
          max-width: 800px;
          box-sizing: border-box;
        }
        #astralSystemEditor .label {
          display: inline;
          margin-right: 0.25em;
          opacity: 0.85;
        }
        #astralSystemEditor table {
          width: 100%;
          border-collapse: collapse;
        }
        #astralSystemEditor tbody tr:nth-child(even) td {
          background: rgba(0, 0, 0, 0.045);
        }
        #astralSystemEditor .systemPlanetView {
          background: none;
          border: 0;
          cursor: pointer;
          padding: 0 0.25em;
          color: #333;
        }
        #astralSystemEditor .systemPlanetView:hover {
          color: #000;
        }
        #astralSystemSplit {
          display: flex;
          gap: 0.9em;
          align-items: stretch;
          width: 100%;
          box-sizing: border-box;
          margin: 0.45em 0 0.55em;
          padding-top: 0.45em;
          border-top: 1px solid rgba(148, 163, 184, 0.2);
        }
        #astralSystemOverviewCol,
        #astralSystemEditorsCol {
          flex: 1 1 0;
          min-width: 0;
        }
        #astralSystemOverviewCol {
          display: flex;
          flex-direction: column;
          gap: 0.5em;
          font-size: 0.9em;
        }
        .systemOverviewHeading {
          font-weight: bold;
          margin-bottom: 0.2em;
        }
        .systemOverviewRow {
          display: flex;
          align-items: center;
          gap: 0.25em;
          line-height: 1.35;
        }
        #systemEditorButtons {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 0.35em;
        }
        #systemEditorButtons button {
          padding: 0.35em 0.4em;
          cursor: pointer;
          white-space: nowrap;
        }
      </style>
      <div id="astralSystemBody" style="padding-bottom: 0.3em">
        <div style="display: flex; align-items: center; gap: 0.8em">
          <svg
            id="systemStar"
            data-tip="The system's star, drawn as the chart draws it"
            viewBox="0 0 140 140"
            style="width: 4.8em; height: 4.8em; flex-shrink: 0"
          >
            <g id="systemStarShape" font-size="36" transform="translate(70 70)"></g>
          </svg>
          <div style="display: flex; flex-direction: column; gap: 0.35em; flex: 1; min-width: 0">
            <div id="systemSectorAndEmpire" style="font-weight: bold; font-size: 1.05em"></div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.8em">
              <span data-tip="The star's class, from how many people live in the system" style="display: inline-flex; align-items: center; gap: 0.2em">
                <span class="label">Class:</span>
                <span id="systemClass" style="font-weight: 500"></span>
              </span>
              <span style="display: inline-flex; align-items: center; gap: 0.2em">
                <span class="label">Name:</span>
                <input id="systemName" data-tip="Type to rename the system" autocorrect="off" spellcheck="false" style="width: 7.5em" />
                <span id="systemNameSpeak" data-tip="Speak the name. You can change voice and language in options" class="speaker pointer">🔊</span>
                <span id="systemNameReRandom" data-tip="Generate random name for the system" class="icon-globe pointer"></span>
                <span id="systemNameReCulture" data-tip="Generate people-specific name for the system" class="icon-book pointer"></span>
              </span>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.8em">
              <span data-tip="Culture regime for this system. Auto follows the sector" style="display: inline-flex; align-items: center; gap: 0.2em">
                <span class="label">Regime:</span>
                <select id="systemRegime" style="width: 7.5em">${REGIME_OPTIONS.map(
                  option => `<option value="${option.id}">${option.label}</option>`
                ).join("")}</select>
              </span>
              <span data-tip="Culture set used to generate the system's cultures" style="display: inline-flex; align-items: center; gap: 0.2em">
                <span class="label">Culture Set:</span>
                <select id="systemCultureSet" style="width: 9em">${Object.entries(CULTURE_SETS)
                  .map(([id, set]) => `<option value="${id}">${escapeHtml(set.name)}</option>`)
                  .join("")}</select>
              </span>
              <span data-tip="The culture that holds the system" style="display: inline-flex; align-items: center; gap: 0.2em">
                <span class="label">Culture:</span>
                <select id="systemPeople" style="width: 7.5em"></select>
              </span>
              <span data-tip="Set system population. The star's class follows it" style="display: inline-flex; align-items: center; gap: 0.2em">
                <span class="label">Population:</span>
                <input id="systemPopulation" type="number" min="0" step="1" style="width: 7.5em" />
              </span>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.8em">
              <span data-tip="The installations that make the system what it is. Click one to toggle" style="display: inline-flex; align-items: center; gap: 0.25em">
                <span class="label">Installations:</span>
                <span id="systemCapital" data-tip="State capital. Click to toggle" data-feature="capital" class="burgFeature icon-star"></span>
                <span id="systemPort" data-tip="Spaceport. Click to open developments" data-feature="port" class="burgFeature icon-anchor"></span>
                <span id="systemCitadel" data-tip="Bastion. Click to toggle" data-feature="citadel" class="burgFeature icon-chess-rook" style="font-size: 1.1em"></span>
                <span id="systemWalls" data-tip="Shielding. Click to toggle" data-feature="walls" class="burgFeature icon-fort-awesome"></span>
                <span id="systemPlaza" data-tip="Civic core. Click to toggle" data-feature="plaza" class="burgFeature icon-store"></span>
                <span id="systemTemple" data-tip="Shrine. Click to toggle" data-feature="temple" class="burgFeature icon-chess-bishop" style="font-size: 1.1em; margin-left: 3px"></span>
                <span id="systemShanty" data-tip="Drift. Click to toggle" data-feature="shanty" class="burgFeature icon-campground"></span>
              </span>
              <span id="systemPrecursorLine" data-tip="Precursor infrastructure in this star system" style="display: none; align-items: center; gap: 0.25em">
                <span class="label">Precursor:</span>
                <span id="systemSpaceGate" data-tip="Great Space Gate: instantaneous Precursor planar conduit connecting major galactic domains" class="burgFeature pointer" style="font-size: 1.1em">🌌</span>
                <span id="systemWaystationActive" data-tip="Active Precursor Waystation: lattice node powering regional hyperlane conduit network" class="burgFeature pointer" style="font-size: 1.1em">🛰️</span>
                <span id="systemWaystationDerelict" data-tip="Derelict Precursor Waystation: inactive relic / planar hazard anomaly" class="burgFeature pointer" style="font-size: 1.1em">⚠️</span>
              </span>
            </div>
            <div id="systemEconomyLine" class="pointer" data-tip="Open Burg Economy" style="display: flex; align-items: center; gap: 0.3em"></div>
          </div>
        </div>
      </div>
      <div id="astralSystemSplit">
        <div id="astralSystemOverviewCol" class="astral-card">
          <div class="systemOverviewSection">
            <div class="systemOverviewHeading">Stars</div>
            <div id="systemStarsList"></div>
          </div>
          <div class="systemOverviewSection">
            <div class="systemOverviewHeading">Planets</div>
            <div id="systemPlanetsList" style="max-height: 11em; overflow-y: auto"></div>
          </div>
          <div id="astralSystemHook">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5em; margin-bottom: 0.35em">
              <span class="systemOverviewHeading" style="margin-bottom: 0">Reason</span>
              <span style="display: inline-flex; gap: 0.35em">
                <button id="systemHookRoll" data-tip="Roll a new reason for this system">Roll</button>
              </span>
            </div>
            <div id="systemHookEmpty" style="opacity: 0.7" hidden>No reason: this system is removed or the chart is empty.</div>
            <div id="systemHookCard" class="astral-hook-card">
              <select id="systemHookSelect" class="astral-hook-card__select" data-tip="Why this system is on the chart. Pick one or roll"></select>
              <div id="systemHookBody" class="astral-hook astral-hook-card__body"></div>
            </div>
          </div>
          <div id="astralSystemTags">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5em; margin-bottom: 0.35em">
              <span class="systemOverviewHeading" style="margin-bottom: 0">Tags</span>
              <span style="display: inline-flex; gap: 0.35em">
                <button id="systemTagsRoll" data-tip="Roll a new pair of world tags for this system">Roll</button>
              </span>
            </div>
            <div id="systemTagsEmpty" style="opacity: 0.7" hidden>No tags: this system is removed or the chart is empty.</div>
            <details id="systemTagFirstCard" class="astral-tag-accordion">
              <summary class="astral-tag-accordion__summary">
                <select id="systemTagFirst" class="astral-tag-accordion__select" data-tip="The system's first world tag. Pick one or roll the pair"></select>
              </summary>
              <div id="systemTagFirstBody" class="astral-tag astral-tag-accordion__body"></div>
            </details>
            <details id="systemTagSecondCard" class="astral-tag-accordion">
              <summary class="astral-tag-accordion__summary">
                <select id="systemTagSecond" class="astral-tag-accordion__select" data-tip="The system's second world tag. Pick one or roll the pair"></select>
              </summary>
              <div id="systemTagSecondBody" class="astral-tag astral-tag-accordion__body"></div>
            </details>
          </div>
        </div>
        <div id="astralSystemEditorsCol" class="astral-card">
          <div class="systemOverviewHeading">System Level Editors</div>
          <div id="systemEditorButtons">
            <button type="button" data-sys-editor="planets">Planets</button>
            <button type="button" data-sys-editor="moons">Moons</button>
            <button type="button" data-sys-editor="belts">Belts</button>
            <button type="button" data-sys-editor="structures">Structures</button>
            <button type="button" data-sys-editor="developments">Developments</button>
            <button type="button" data-sys-editor="cultures">Cultures</button>
            <button type="button" data-sys-editor="polities">States</button>
            <button type="button" data-sys-editor="factions">Organizations</button>
            <button type="button" data-sys-editor="characters">Characters</button>
            <button type="button" data-sys-editor="goods">Goods</button>
            <button type="button" data-sys-editor="regions">Regions</button>
            <button type="button" data-sys-editor="routes">Routes</button>
            <button type="button" data-sys-editor="portals">Portals</button>
            <button type="button" data-sys-editor="chart2d">2D Chart</button>
          </div>
        </div>
      </div>
      <div id="astralSystemBottom">
        <button id="systemStyleShow" data-tip="Show style edit section" class="icon-brush"></button>
        <div id="systemStyleSection" style="display: none">
          <button id="systemStyleHide" data-tip="Hide style edit section" class="icon-brush"></button>
          <button id="systemEditLabelStyle" data-tip="Edit label style for the system's group in Style Editor" class="icon-font"></button>
          <button id="systemEditClassStyle" data-tip="Edit the star style for this class in Style Editor" class="icon-star"></button>
        </div>
        <button id="systemEditLabel" data-tip="Edit this system label" class="icon-font"></button>
        <button id="systemEditEmblem" data-tip="Edit emblem" class="icon-shield-alt"></button>
        <button id="systemLocate" data-tip="Zoom map and center view in the system" class="icon-target"></button>
        <button id="systemProductionOverview" data-tip="Show production overview for this system" class="icon-chart-bar"></button>
        <button id="systemView3d" data-tip="Enter this system (2D chart view)">Enter System</button>
        <button id="systemRelocate" data-tip="Relocate system. Click on map to move the system" class="icon-map-pin"></button>
        ${noteButton("systemLegend", "this system")}
        <button id="systemLock" class="icon-lock-open"></button>
        <button id="systemRemove" data-tip="Remove non-capital system" data-shortcut="Delete" class="icon-trash fastDelete"></button>
      </div>
    </div>`;
  ensureEl("dialogs").insertAdjacentHTML("beforeend", editorHtml);

  const editorActions: Record<string, () => void> = {
    planets: () => openSystemPlanetsEditor(astralShell),
    moons: () => openSystemMoonsEditor(astralShell),
    belts: () => openSystemBeltsEditor(astralShell),
    structures: () => openSystemStructuresEditor(astralShell),
    developments: () => openSystemDevelopmentsEditor(astralShell, { burgId: selectedId ?? undefined }),
    cultures: () => openSystemCulturesEditor(astralShell),
    polities: () => openSystemPolitiesEditor(astralShell),
    factions: () => openSystemFactionsEditor(astralShell),
    characters: () => openSystemCharactersEditor(astralShell),
    goods: () => openSystemGoodsEditor(astralShell),
    regions: () => openSystemRegionsEditor(astralShell),
    routes: () => openSystemRoutesEditor(astralShell),
    portals: () => openSystemPortalsEditor(astralShell),
    chart2d: () => {
      const burgId = getSelectedId();
      Dialog.close("astralSystemEditor");
      void astralShell.enterSystemFromSector(burgId, { mode: "chart2d" });
    }
  };
  for (const btn of document.querySelectorAll<HTMLButtonElement>("#systemEditorButtons [data-sys-editor]")) {
    btn.addEventListener("click", () => {
      const key = btn.dataset.sysEditor ?? "";
      if (key !== "chart2d" && selectedId !== null) astralShell.ensureSystemModel(selectedId);
      editorActions[key]?.();
    });
  }

  ensureEl("systemName").addEventListener("input", changeName);
  ensureEl("systemNameSpeak").addEventListener("click", () => speak(ensureEl<HTMLInputElement>("systemName").value));
  ensureEl("systemNameReRandom").addEventListener("click", generateNameRandom);
  ensureEl("systemNameReCulture").addEventListener("click", generateNameCulture);
  ensureEl("systemPeople").addEventListener("change", changePeople);
  ensureEl("systemRegime").addEventListener("change", changeRegime);
  ensureEl("systemCultureSet").addEventListener("change", changeCultureSet);
  ensureEl("systemPopulation").addEventListener("change", changePopulation);
  ensureEl("astralSystemBody")
    .querySelectorAll<HTMLElement>(".burgFeature")
    .forEach(el => void el.addEventListener("click", openInstallationDevelopments));
  ensureEl("systemHookRoll").addEventListener("click", rollHook);
  ensureEl("systemHookSelect").addEventListener("change", onHookChange);
  ensureEl("systemTagsRoll").addEventListener("click", rollTags);
  for (const id of ["systemTagFirst", "systemTagSecond"] as const) {
    const select = ensureEl(id);
    select.addEventListener("click", event => event.stopPropagation());
    select.addEventListener("change", onTagChange);
  }
  ensureEl("systemSpaceGate").addEventListener("click", openPrecursorNote);
  ensureEl("systemWaystationActive").addEventListener("click", openPrecursorNote);
  ensureEl("systemWaystationDerelict").addEventListener("click", openPrecursorNote);
  ensureEl("systemStyleShow").addEventListener("click", showStyleSection);
  ensureEl("systemStyleHide").addEventListener("click", hideStyleSection);
  ensureEl("systemEditLabelStyle").addEventListener("click", editLabelStyle);
  ensureEl("systemEditClassStyle").addEventListener("click", editClassStyle);
  ensureEl("systemEditLabel").addEventListener("click", editLabel);
  ensureEl("systemEditEmblem").addEventListener("click", editEmblem);
  ensureEl("systemLocate").addEventListener("click", zoomIntoSystem);
  ensureEl("systemEconomyLine").addEventListener("click", showProductionOverview);
  ensureEl("systemProductionOverview").addEventListener("click", showProductionOverview);
  ensureEl("systemView3d").addEventListener("click", openSystemOrrery);
  ensureEl("systemRelocate").addEventListener("click", toggleRelocateSystem);
  ensureEl("systemLegend").addEventListener("click", editNotes);
  ensureEl("systemLock").addEventListener("click", toggleLock);
  ensureEl("systemRemove").addEventListener("click", removeSelectedSystem);
}

function getSelectedId(): number {
  return selectedId as number;
}

function featureId(feature: Feature): string {
  return `system${feature[0].toUpperCase()}${feature.slice(1)}`;
}

function updateSystemValues(): void {
  const burg = pack.burgs[getSelectedId()];

  const province = pack.cells.province[burg.cell];
  const provinceName = province ? `${pack.provinces[province].fullName}, ` : "";
  const state = pack.states[burg.state ?? 0];
  ensureEl("systemSectorAndEmpire").innerHTML =
    `${escapeHtml(provinceName)}${escapeHtml(state.fullName || state.name)}`;

  ensureEl<HTMLInputElement>("systemName").value = burg.name ?? "";

  const peopleSelect = ensureEl<HTMLSelectElement>("systemPeople");
  peopleSelect.options.length = 0;
  const cultures = pack.cultures.filter(c => !c.removed);
  cultures.forEach(c => void peopleSelect.options.add(new Option(c.name, String(c.i), false, c.i === burg.culture)));

  const shell = astralShell.getState();
  const activeSystem = shell.activeSystemBurgId === getSelectedId() ? shell.system : undefined;
  const meta = astralShell.getSystemSocietyMeta(getSelectedId());
  const requestedRegime = meta?.requestedRegime ?? activeSystem?.society?.requestedRegime ?? "auto";
  const selectedRegime = (requestedRegime === "sectorColony" ? "auto" : requestedRegime) as SystemCultureRegime;
  ensureEl<HTMLSelectElement>("systemRegime").value = selectedRegime;
  const cultureSetSelect = ensureEl<HTMLSelectElement>("systemCultureSet");
  const cultureSetValue = meta?.cultureSet ?? activeSystem?.society?.cultureSet ?? activeSystem?.cultureSet;
  if (cultureSetValue && cultureSetValue in CULTURE_SETS) cultureSetSelect.value = cultureSetValue;
  cultureSetSelect.disabled = selectedRegime === "auto";
  peopleSelect.disabled = selectedRegime !== "auto";

  const systemPeople = activeSystem?.society?.systemPopulation;
  const populationInput = ensureEl<HTMLInputElement>("systemPopulation");
  populationInput.value = String(systemPeople ?? peopleOf(burg));
  const topDown = astralShell.isSystemPopulationTopDown(getSelectedId());
  populationInput.disabled = !topDown;
  populationInput.title = topDown
    ? "Set system population. The star's class follows it"
    : "Calculated from region, belt and structure populations";

  renderInstallations(burg, astralShell.getState());

  const isGate = Boolean(burg.spaceGate);
  const isWsActive = burg.waystation === 1;
  const isWsDerelict = burg.waystation === 2;
  ensureEl("systemSpaceGate").classList.toggle("inactive", !isGate);
  ensureEl("systemWaystationActive").classList.toggle("inactive", !isWsActive);
  ensureEl("systemWaystationDerelict").classList.toggle("inactive", !isWsDerelict);
  ensureEl("systemPrecursorLine").style.display = isGate || isWsActive || isWsDerelict ? "inline-flex" : "none";

  const profile = forSystemBurg(burg.i)?.profile;
  const nonMarket = Boolean(state?.i && effectiveEconomyMode(state) !== "market");
  const local = nonMarket ? SystemEconomy.get(burg.i) : undefined;
  const prosperity = nonMarket
    ? (local?.access ?? profile?.prosperity ?? Prosperity.getBurg(burg.i)?.prosperity ?? null)
    : (profile?.prosperity ?? (profile ? null : Prosperity.getBurg(burg.i)?.prosperity) ?? null);
  const prosperityText = prosperity == null ? "—" : renderProsperityPercent(prosperity);
  const economyEl = ensureEl("systemEconomyLine");
  if (nonMarket) {
    economyEl.dataset.tip = "Open System Capacity";
    const capacityText = local
      ? `Gross ${formatCapacity(local.gross)} / Net ${formatCapacity(local.net)}`
      : "Gross — / Net —";
    economyEl.innerHTML = `<span class="label">Prosperity:</span> <span>${prosperityText}</span> • <span>${capacityText}</span>`;
  } else {
    economyEl.dataset.tip = "Open Burg Economy";
    const product = profile ? rn(profile.product, 2) : rn(burg.product || 0, 2);
    economyEl.innerHTML = `<span class="label">Prosperity:</span> <span>${prosperityText}</span> • <span>${getMoneySymbol()}${product}/day</span>`;
  }

  updateStar();
  updateLockIcon();
  renderSystemDetails(systemDetailsFor(burg));
  renderHook();
  renderTags();
}

/** The star preview: the marker exactly as the systems layer draws it, from the same shape code */
function updateStar(): void {
  const burg = pack.burgs[getSelectedId()];
  const population = peopleOf(burg);
  const { class: cls, name: className } = starClassFor(burg);
  ensureEl("systemClass").innerHTML = `${cls}-class ${escapeHtml(className)}`;
  ensureEl("systemStar").dataset.tip = `${cls}-class ${className}. The star, drawn as the chart draws it`;

  const style = styles.systems.groups[cls as StarClassId] as ClassStyle | undefined;
  const glow = Boolean(styles.systems.options.glow && style?.options.glow);
  const spaceportTier = spaceportTierFor(burg);
  const shape = starShape(population, !!burg.capital, Boolean(spaceportTier), glow, spaceportTier);
  const attrs = writeAttrs(style?.attrs);
  ensureEl("systemStarShape").outerHTML =
    `<g id="systemStarShape" font-size="36" transform="translate(70 70)"${attrs}>${shape}</g>`;
}

const DOT_STYLE =
  "display: inline-block; flex: 0 0 auto; width: 0.65em; height: 0.65em; margin-right: 0.3em; border-radius: 50%; background:";

function hiDotColor(hi: number): string {
  return hi === 1 ? "#22c55e" : hi === 2 ? "#eab308" : hi === 3 ? "#f97316" : "#ef4444";
}

interface ReadoutPlanet {
  name: string;
  type: string;
  orbitAU: number;
  habitability: string;
  hi: number;
}

/** The live model's planets for the selected system, once the shell has hydrated them. */
function livePlanets(): ReadoutPlanet[] | null {
  const state = astralShell.getState();
  if (state.activeSystemBurgId !== getSelectedId() || !state.system) return null;
  return state.system.bodies
    .filter(body => body.kind === "planet")
    .sort((a, b) => a.orbit.semiMajorAxisAU - b.orbit.semiMajorAxisAU)
    .map(body => ({
      name: body.name,
      type: body.archetype,
      orbitAU: body.orbit.semiMajorAxisAU,
      habitability: body.astro.description,
      hi: body.astro.HI
    }));
}

/** The star/planet readout: generated details, with the planets switching to the live model when present. */
function renderInstallations(
  burg: (typeof pack.burgs)[number],
  shellState: ReturnType<typeof astralShell.getState>
): void {
  const spaceportTier = spaceportTierFor(burg);
  const installationSummary = resolveInstallationSummary(
    shellState.activeSystemBurgId === burg.i ? shellState.system : null,
    { ...burg, spaceport: Boolean(spaceportTier) }
  );
  for (const feature of FEATURES) {
    const el = ensureEl(featureId(feature));
    const entry = installationSummary[feature];
    el.hidden = !entry.active;
    if (entry.count > 1) el.dataset.count = String(entry.count);
    else delete el.dataset.count;
    const detail = entry.names.length ? entry.names.join(", ") : entry.legacy ? "legacy flag" : "";
    const tier = entry.tier ?? (feature === "port" ? spaceportTier : undefined);
    const tierNote = tier ? ` · ${spaceportTierLabel(tier)} tier` : "";
    el.dataset.tip = `${FEATURE_LABELS[feature]}${detail ? ` · ${detail}` : ""}${tierNote}. Click to open developments`;
  }
}

function renderSystemDetails(details: SystemDetails): void {
  const stars = details.stars
    .map(star => {
      const cls = `${star.spectral} ${star.luminosityClass ?? ""}`.trim();
      const sep = star.separationAU == null ? "" : ` <span style="opacity: 0.75">${rn(star.separationAU, 2)} AU</span>`;
      return `<div class="systemOverviewRow"><span style="${DOT_STYLE}${escapeHtml(star.color)}"></span><span>${escapeHtml(cls)}</span>${sep}</div>`;
    })
    .join("");
  ensureEl("systemStarsList").innerHTML = stars;

  const planets = (livePlanets() ?? details.planets)
    .map(
      planet =>
        `<div class="systemOverviewRow"><span style="${DOT_STYLE}${hiDotColor(planet.hi)}"></span><span>${escapeHtml(
          planet.name
        )} • ${escapeHtml(planet.type)} • ${rn(planet.orbitAU, 2)} AU • ${escapeHtml(planet.habitability)}</span></div>`
    )
    .join("");
  ensureEl("systemPlanetsList").innerHTML = planets || `<div style="opacity: 0.7">No planets detected</div>`;
}

const HOOK_GROUPS: Record<SystemHookGroup, string> = {
  production: "Production",
  trade: "Trade",
  military: "Military",
  governance: "Governance",
  faith: "Faith",
  knowledge: "Knowledge",
  heritage: "Heritage",
  society: "Society",
  environment: "Environment",
  shadow: "Shadow"
};

function renderHook(): void {
  const read = systemHookFor(getSelectedId());
  const emptyEl = ensureEl("systemHookEmpty");
  const card = ensureEl("systemHookCard");
  emptyEl.hidden = Boolean(read);
  card.hidden = !read;
  if (!read) return;
  ensureEl("systemHookBody").innerHTML = hookBodyHtml(read.hook);
  fillHookSelect(ensureEl("systemHookSelect"), read.id);
}

function fillHookSelect(select: HTMLSelectElement, selectedHookId: string): void {
  const byGroup = new Map<SystemHookGroup, Array<[string, SystemHook]>>();
  for (const id of SYSTEM_HOOK_IDS) {
    const hook = systemHook(id)!;
    const list = byGroup.get(hook.group);
    if (list) list.push([id, hook]);
    else byGroup.set(hook.group, [[id, hook]]);
  }
  select.replaceChildren();
  for (const group of [...byGroup.keys()].sort((a, b) => HOOK_GROUPS[a].localeCompare(HOOK_GROUPS[b]))) {
    const optgroup = document.createElement("optgroup");
    optgroup.label = HOOK_GROUPS[group];
    const hooks = byGroup.get(group)!.sort((a, b) => a[1].name.localeCompare(b[1].name));
    for (const [id, hook] of hooks)
      optgroup.appendChild(new Option(`${hook.icon} ${hook.name}`, id, false, id === selectedHookId));
    select.appendChild(optgroup);
  }
}

function onHookChange(): void {
  const id = ensureEl<HTMLSelectElement>("systemHookSelect").value;
  tryEdit(() => Burgs.setSystemHook(getSelectedId(), id));
  renderHook();
}

function rollHook(): void {
  if (!tryEdit(() => Burgs.rollSystemHook(getSelectedId()))) return;
  renderHook();
}

const TAG_GROUPS: Record<WorldTagGroup, string> = {
  danger: "Danger",
  economy: "Economy",
  environment: "Environment",
  mystery: "Mystery",
  politics: "Politics",
  society: "Society"
};

/** The system's two tags: each slot is an accordion whose select is its title. Nothing extra is stored */
function renderTags(): void {
  const read = worldTagsFor(getSelectedId());
  const emptyEl = ensureEl("systemTagsEmpty");
  const firstCard = ensureEl("systemTagFirstCard");
  const secondCard = ensureEl("systemTagSecondCard");
  emptyEl.hidden = Boolean(read);
  firstCard.hidden = !read;
  secondCard.hidden = !read;
  if (!read) return;
  ensureEl("systemTagFirstBody").innerHTML = worldTagBodyHtml(read.tags[0]);
  ensureEl("systemTagSecondBody").innerHTML = worldTagBodyHtml(read.tags[1]);
  fillTagSelect(ensureEl("systemTagFirst"), read.ids[1], read.ids[0]);
  fillTagSelect(ensureEl("systemTagSecond"), read.ids[0], read.ids[1]);
}

/** Fill one picker: the catalog by group, minus the other slot's tag and its conflicts */
function fillTagSelect(select: HTMLSelectElement, otherId: string, selectedId: string): void {
  const excluded = conflictsOf(otherId);
  excluded.add(otherId);
  const byGroup = new Map<WorldTagGroup, Array<[string, WorldTag]>>();
  for (const id of WORLD_TAG_IDS) {
    if (excluded.has(id)) continue;
    const tag = worldTag(id)!;
    const list = byGroup.get(tag.group);
    if (list) list.push([id, tag]);
    else byGroup.set(tag.group, [[id, tag]]);
  }
  select.replaceChildren();
  for (const group of [...byGroup.keys()].sort()) {
    const optgroup = document.createElement("optgroup");
    optgroup.label = TAG_GROUPS[group];
    const tags = byGroup.get(group)!.sort((a, b) => a[1].name.localeCompare(b[1].name));
    for (const [id, tag] of tags) optgroup.appendChild(new Option(tag.name, id, false, id === selectedId));
    select.appendChild(optgroup);
  }
}

function onTagChange(): void {
  const first = ensureEl<HTMLSelectElement>("systemTagFirst").value;
  const second = ensureEl<HTMLSelectElement>("systemTagSecond").value;
  tryEdit(() => Burgs.setWorldTags(getSelectedId(), first, second));
  renderHook();
  renderTags(); // a refused pick reverts; an accepted one refreshes the other picker's options
}

function rollTags(): void {
  if (!tryEdit(() => Burgs.rollWorldTags(getSelectedId()))) return;
  renderHook();
  renderTags();
}

function changeName(): void {
  const value = ensureEl<HTMLInputElement>("systemName").value;
  if (!value.trim()) return;
  Burgs.rename(getSelectedId(), value);
  Layers.draw("labels");
  // the seed does not move: only the planet names follow the rename
  renderSystemDetails(systemDetailsFor(pack.burgs[getSelectedId()]));
}

function generateNameRandom(): void {
  const base = Names.nameBases[rand(Names.nameBases.length - 1)].id;
  ensureEl<HTMLInputElement>("systemName").value = Names.getBase(base);
  changeName();
}

function generateNameCulture(): void {
  const culture = pack.burgs[getSelectedId()].culture!;
  ensureEl<HTMLInputElement>("systemName").value = Names.getCulture(culture);
  changeName();
}

function changePeople(this: HTMLSelectElement): void {
  if (tryEdit(() => Burgs.setCulture(getSelectedId(), +this.value))) updateSystemValues();
}

function changeRegime(this: HTMLSelectElement): void {
  const id = getSelectedId();
  if (
    !tryEdit(() => astralShell.setSectorSystemSocietyOptions(id, { cultureRegime: this.value as SystemCultureRegime }))
  )
    return;
  updateSystemValues();
  Layers.draw("systems");
}

function changeCultureSet(this: HTMLSelectElement): void {
  const id = getSelectedId();
  if (!tryEdit(() => astralShell.setSectorSystemSocietyOptions(id, { cultureSet: this.value }))) return;
  updateSystemValues();
  Layers.draw("systems");
}

function changePopulation(): void {
  const people = ensureEl<HTMLInputElement>("systemPopulation").valueAsNumber;
  const id = getSelectedId();
  if (Number.isFinite(people) && people >= 0) astralShell.setSystemPopulationTotal(id, people);
  updateSystemValues(); // the class readout and the star follow the people
  Layers.draw("systems");
}

function openPrecursorNote(): void {
  const burgId = getSelectedId();
  const burg = pack.burgs[burgId];
  if (!burg) return;
  const marker = pack.markers?.find(
    m => m.cell === burg.cell || (Math.abs(m.x - burg.x) < 2 && Math.abs(m.y - burg.y) < 2)
  );
  if (marker) {
    void Controllers.NotesEditor.open({ type: "marker", id: marker.i });
  } else {
    void Controllers.NotesEditor.open({ type: "burg", id: burgId });
  }
}

function openInstallationDevelopments(this: HTMLElement): void {
  if (!this.dataset.feature) return;
  const burgId = getSelectedId();
  astralShell.ensureSystemModel(burgId);
  openSystemDevelopmentsEditor(astralShell, { burgId });
}

/** Run a model edit, showing its validation error as a tip; returns whether it succeeded */
function tryEdit(edit: () => void): boolean {
  try {
    edit();
    return true;
  } catch (error) {
    tip(errorText(error), false, "error");
    return false;
  }
}

function toggleLock(): void {
  const id = getSelectedId();
  Burgs.setLocked(id, !pack.burgs[id].lock);
  updateLockIcon();
}

function updateLockIcon(): void {
  const locked = pack.burgs[getSelectedId()].lock;
  const lock = ensureEl("systemLock");
  lock.classList.toggle("icon-lock-open", !locked);
  lock.classList.toggle("icon-lock", !!locked);
}

function showStyleSection(): void {
  document.querySelectorAll<HTMLElement>("#astralSystemBottom > button").forEach(el => {
    el.style.display = "none";
  });
  ensureEl("systemStyleSection").style.display = "inline-block";
}

function hideStyleSection(): void {
  document.querySelectorAll<HTMLElement>("#astralSystemBottom > button").forEach(el => {
    el.style.display = "inline-block";
  });
  ensureEl("systemStyleSection").style.display = "none";
}

function editLabelStyle(): void {
  const burg = pack.burgs[getSelectedId()];
  Dialog.closeAll(".stable");
  void Controllers.StyleEditor.open("labels", burg.label?.group || burg.group);
}

function editClassStyle(): void {
  const burg = pack.burgs[getSelectedId()];
  Dialog.closeAll(".stable");
  void Controllers.StyleEditor.open("systems", starClassFor(burg).class);
}

function editLabel(): void {
  const id = getSelectedId();
  Dialog.close("astralSystemEditor");
  Controllers.LabelsEditor.open("burg", id);
}

function editEmblem(): void {
  const id = getSelectedId();
  void Controllers.EmblemsEditor.open("burg", `burgCOA${id}`, pack.burgs[id]);
}

function zoomIntoSystem(): void {
  const burg = pack.burgs[getSelectedId()];
  zoomTo(burg.x, burg.y, 8, 2000);
}

/** Roll the registry for this burg's system: the same seed and primary the readout shows */
function ensureSolarSystem(): void {
  const burgId = getSelectedId();
  const seed = `${options.map.seed}/astral/system/${burgId}`;
  if (SolarSystem.seed === seed && SolarSystem.bodies.length) return; // keep materialized snapshots
  const burg = pack.burgs[burgId];
  const originContext = extractSystemOriginContext(pack, burgId);
  if (isCoreOrCapital(burg)) {
    SolarSystem.initFromSeed(seed, { forceHabitable: true, systemName: burg.name }, originContext);
  } else {
    const { class: spectral } = starClassFor(burg);
    SolarSystem.initFromSeed(
      seed,
      { primaryType: starTypeData[spectral] ? spectral : "G", forceHabitable: false, systemName: burg.name },
      originContext
    );
  }
}

async function openSystemOrrery(): Promise<void> {
  if (typeof document !== "undefined" && document.body.classList.contains("astral-shell-active")) {
    const burgId = getSelectedId();
    Dialog.close("astralSystemEditor");
    void astralShell.enterSystemFromSector(burgId, { mode: "chart2d" });
    return;
  }
  ensureSolarSystem();
  // the orrery sits on the restored FMG profile: the star chart layers do not follow us down
  if (isAstralView()) await Controllers.AstralMode.exit();
  enterAstralSystemView(String(getSelectedId()));
  Dialog.close("astralSystemEditor");
  void Controllers.View3d.open("viewSystem");
}

function toggleRelocateSystem(): void {
  ensureEl("systemRelocate").classList.toggle("pressed");
  if (ensureEl("systemRelocate").classList.contains("pressed")) {
    select<SVGGElement, unknown>("#viewbox").style("cursor", "crosshair").on("click", relocateOnClick);
    tip("Click on map to relocate the system. Hold Shift for continuous move", true);
    if (!Layers.isOn("cells")) {
      Layers.show("cells");
      isCellsLayerForced = true;
    }
  } else {
    clearMainTip();
    applyDefaultViewboxEvents();
    if (isCellsLayerForced) {
      Layers.hide("cells");
      isCellsLayerForced = false;
    }
  }
}

function relocateOnClick(this: SVGGElement, event: MouseEvent): void {
  const [x, y] = getPointer(event, this);
  if (!tryEdit(() => Burgs.move(getSelectedId(), x, y))) return;
  Layers.draw("systems", "labels", "burgIcons");
  if (event.shiftKey === false) toggleRelocateSystem();
}

function editNotes(): void {
  void Controllers.NotesEditor.open({ type: "burg", id: getSelectedId() });
}

function showProductionOverview(): void {
  Controllers.BurgEconomyOverview.open(getSelectedId());
}

function removeSelectedSystem(): void {
  const burgId = getSelectedId();
  const burg = pack.burgs[burgId];

  if (burg.capital) {
    Dialog.message({
      title: "Remove system",
      message: "You cannot remove the capital. You must change the state capital first"
    });
  } else if (pack.markets?.some(m => m.centerBurgId === burgId)) {
    Dialog.message({
      title: "Remove system",
      message: "You cannot remove a market center system. Please remove the market first"
    });
  } else {
    Dialog.confirm({
      title: "Remove system",
      message: "Are you sure you want to remove the system? <br>This action cannot be reverted",
      confirm: "Remove",
      onConfirm: () => {
        Burgs.remove(burgId);
        removeEmblem("burg", burgId);
        Layers.draw("burgIcons", "labels", "systems");
        Dialog.close("astralSystemEditor");
      }
    });
  }
}

function closeSystemEditor(): void {
  if (ensureEl("systemRelocate").classList.contains("pressed")) toggleRelocateSystem();
  unsubscribeModel?.();
  unsubscribeModel = null;
  selectedId = null;
  Dialog.destroy("astralSystemEditor");
  const editor = findEl("astralSystemEditor");
  if (editor) editor.remove();
}

export const AstralSystemEditor = { open };
