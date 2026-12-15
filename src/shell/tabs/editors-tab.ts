import { Controllers } from "@/controllers";
import type { AstralShellController, ShellState } from "../shell-state";
import type { TabPanelHandle } from "./create-tab";
import { openEmpireSizeProfilesEditor } from "./empire-size-profiles-editor";
import { openSystemDevelopmentsEditor } from "./system-developments-editor";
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
} from "./system-editors";

interface EditorAction {
  id: string;
  label: string;
  requires2d?: boolean;
  open: () => unknown;
}

const SECTOR_EDITOR_GROUPS: Array<{ title: string; items: EditorAction[] }> = [
  {
    title: "Sector & Polities",
    items: [
      { id: "sector-systems", label: "Star Systems", open: () => Controllers.AstralSystems.open() },
      { id: "sector-states", label: "Empires", open: () => Controllers.StatesEditor.open() },
      { id: "sector-economy-profiles", label: "Empire Size Profiles", open: () => openEmpireSizeProfilesEditor() },
      { id: "sector-provinces", label: "Galactic Sectors", open: () => Controllers.ProvincesEditor.open() },
      { id: "sector-diplomacy", label: "Diplomacy", open: () => Controllers.DiplomacyOverview.open() },
      { id: "sector-military", label: "Fleets & Armies", open: () => Controllers.AstralForcesOverview.open() },
      { id: "sector-units", label: "Units & Scale (ly)", open: () => Controllers.UnitsEditor.open() }
    ]
  },
  {
    title: "Infrastructure & Anomalies",
    items: [
      { id: "sector-routes", label: "Hyperlanes", open: () => Controllers.RoutesOverview.open() },
      { id: "sector-networks", label: "FTL Networks", open: () => Controllers.AstralNetworks.open() },
      { id: "sector-megastructures", label: "Megastructures", open: () => Controllers.AstralMegastructures.open() },
      { id: "sector-markets", label: "Markets", open: () => Controllers.MarketsOverview.open() },
      { id: "sector-goods", label: "Cargo & Goods", open: () => Controllers.GoodsEditor.open() },
      { id: "sector-production", label: "Production Chains", open: () => Controllers.ProductionChains.open() },
      { id: "sector-markers", label: "Anomalies", open: () => Controllers.MarkersOverview.open() }
    ]
  },
  {
    title: "Peoples & Presentation",
    items: [
      { id: "sector-cultures", label: "Species & Cultures", open: () => Controllers.CulturesEditor.open() },
      { id: "sector-namesbase", label: "Namebase Editor", open: () => Controllers.NamesbasesOverview.open() },
      { id: "sector-religions", label: "Creeds", open: () => Controllers.ReligionsEditor.open() },
      { id: "sector-factions", label: "Organizations", open: () => Controllers.FactionsEditor.open() },
      { id: "sector-characters", label: "Characters", open: () => Controllers.CharactersEditor.open() },
      { id: "sector-labels", label: "Labels", open: () => Controllers.LabelsOverview.open() },
      { id: "sector-emblems", label: "Emblems", open: () => Controllers.EmblemsEditor.openDefault() },
      { id: "sector-measurers", label: "Rulers", open: () => Controllers.MeasurersEditor.open() },
      { id: "sector-zones", label: "Zones", open: () => Controllers.ZonesEditor.open() },
      { id: "sector-charts", label: "Data Charts", open: () => Controllers.ChartsOverview.open() }
    ]
  }
];

const PLANET_EDITOR_GROUPS: Array<{ title: string; items: EditorAction[] }> = [
  {
    title: "Political & World",
    items: [
      { id: "states", label: "States", open: () => Controllers.StatesEditor.open() },
      { id: "provinces", label: "Provinces", open: () => Controllers.ProvincesEditor.open() },
      { id: "burgs", label: "Burgs", open: () => Controllers.BurgsOverview.open() },
      { id: "diplomacy", label: "Diplomacy", open: () => Controllers.DiplomacyOverview.open() },
      { id: "military", label: "Military", open: () => Controllers.MilitaryOverview.open() },
      { id: "units", label: "Units & Scale", open: () => Controllers.UnitsEditor.open() }
    ]
  },
  {
    title: "Society & Economy",
    items: [
      { id: "cultures", label: "Cultures", open: () => Controllers.CulturesEditor.open() },
      { id: "religions", label: "Religions", open: () => Controllers.ReligionsEditor.open() },
      { id: "routes", label: "Routes", open: () => Controllers.RoutesOverview.open() },
      { id: "markets", label: "Markets", open: () => Controllers.MarketsOverview.open() },
      { id: "goods", label: "Goods & Resources", open: () => Controllers.GoodsEditor.open() },
      { id: "production", label: "Production Chains", open: () => Controllers.ProductionChains.open() },
      { id: "development", label: "Development", open: () => Controllers.DevelopmentEditor.open() },
      { id: "namesbase", label: "Namesbase", open: () => Controllers.NamesbasesOverview.open() }
    ]
  },
  {
    title: "RPG & Story",
    items: [
      { id: "markers", label: "Markers", open: () => Controllers.MarkersOverview.open() },
      { id: "characters", label: "Characters", open: () => Controllers.CharactersEditor.open() },
      { id: "factions", label: "Organizations", open: () => Controllers.FactionsEditor.open() },
      { id: "living", label: "Living World", open: () => Controllers.LivingPlanEditor.open() },
      { id: "journeys", label: "Journeys", open: () => Controllers.JourneysOverview.open() },
      { id: "notes", label: "Notes", open: () => Controllers.NotesEditor.open() },
      { id: "legends", label: "Legends", open: () => Controllers.LegendsOverview.open() }
    ]
  },
  {
    title: "Style & Annotations",
    items: [
      { id: "labels", label: "Labels", open: () => Controllers.LabelsOverview.open() },
      { id: "emblems", label: "Emblems", open: () => Controllers.EmblemsEditor.openDefault() },
      { id: "measurers", label: "Rulers", requires2d: true, open: () => Controllers.MeasurersEditor.open() },
      { id: "charts", label: "Data Charts", open: () => Controllers.ChartsOverview.open() },
      { id: "zones", label: "Zones", open: () => Controllers.ZonesEditor.open() }
    ]
  }
];

function renderEditorGroups(groups: Array<{ title: string; items: EditorAction[] }>, attr: string): string {
  return groups
    .map(
      group => /* html */ `
      <div class="astral-section">
        <div class="astral-caption">${group.title}</div>
        <div class="astral-chip-grid">
          ${group.items
            .map(
              item =>
                `<button type="button" class="astral-btn astral-chip" ${attr}="${item.id}">${item.label}${
                  item.requires2d ? " (2D)" : ""
                }</button>`
            )
            .join("")}
        </div>
      </div>
    `
    )
    .join("");
}

export function createEditorsTab(controller: AstralShellController): TabPanelHandle {
  const root = document.createElement("div");
  root.className = "astral-tabs__panel";
  root.dataset.panel = "editors";

  root.innerHTML = /* html */ `
    <div class="astral-tabs__panel" data-scale-panel="sector">
      ${renderEditorGroups(SECTOR_EDITOR_GROUPS, "data-sector-editor")}
    </div>

    <div class="astral-tabs__panel" data-scale-panel="system" hidden>
      <div class="astral-section">
        <button type="button" class="astral-btn astral-btn--primary astral-btn--block" data-action="edit-active-system">Open System Editor</button>
        <div class="astral-chip-grid">
          <button type="button" class="astral-btn astral-chip" data-system-editor="planets">Planets</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="moons">Moons</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="belts">Belts</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="structures">Structures</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="developments">Developments</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="cultures">Cultures</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="polities">Polities &amp; Claims</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="factions">Organizations</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="characters">Characters</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="goods">Goods</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="regions">Regions</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="routes">Routes</button>
          <button type="button" class="astral-btn astral-chip" data-system-editor="portals">Portals</button>
        </div>
      </div>
    </div>

    <div class="astral-tabs__panel" data-scale-panel="planet" hidden>
      <div class="astral-section" data-role="mode-hint">
        <div class="astral-row">
          <button type="button" class="astral-btn" data-action="to-2d">Switch to 2D Map</button>
          <button type="button" class="astral-btn" data-action="sync-3d">Sync 2D → 3D</button>
        </div>
      </div>
      ${renderEditorGroups(PLANET_EDITOR_GROUPS, "data-editor")}
    </div>
  `;

  const actionById = new Map<string, EditorAction>();
  for (const group of [...SECTOR_EDITOR_GROUPS, ...PLANET_EDITOR_GROUPS]) {
    for (const item of group.items) actionById.set(item.id, item);
  }

  root.querySelectorAll<HTMLButtonElement>("[data-sector-editor]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const action = actionById.get(btn.dataset.sectorEditor ?? "");
      if (action) await action.open();
    });
  });

  root.querySelectorAll<HTMLButtonElement>("[data-editor]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const action = actionById.get(btn.dataset.editor ?? "");
      if (!action) return;
      if (action.requires2d && controller.getState().mode !== "map2d") {
        await controller.setMode("map2d");
      }
      await action.open();
    });
  });

  const sectorPanel = root.querySelector<HTMLElement>('[data-scale-panel="sector"]')!;
  const systemPanel = root.querySelector<HTMLElement>('[data-scale-panel="system"]')!;
  const planetPanel = root.querySelector<HTMLElement>('[data-scale-panel="planet"]')!;
  const editSysBtn = root.querySelector<HTMLButtonElement>('[data-action="edit-active-system"]')!;
  const to2dBtn = root.querySelector<HTMLButtonElement>('[data-action="to-2d"]')!;
  const sync3dBtn = root.querySelector<HTMLButtonElement>('[data-action="sync-3d"]')!;

  editSysBtn.addEventListener("click", () => {
    const burgId = controller.getState().activeSystemBurgId;
    if (burgId !== null) void Controllers.AstralSystemEditor.open(burgId);
  });
  const systemEditorOpeners: Record<string, (c: AstralShellController) => void> = {
    planets: openSystemPlanetsEditor,
    moons: openSystemMoonsEditor,
    belts: openSystemBeltsEditor,
    structures: openSystemStructuresEditor,
    developments: controller =>
      openSystemDevelopmentsEditor(controller, { burgId: controller.getState().activeSystemBurgId ?? undefined }),
    cultures: openSystemCulturesEditor,
    polities: openSystemPolitiesEditor,
    factions: openSystemFactionsEditor,
    characters: openSystemCharactersEditor,
    goods: openSystemGoodsEditor,
    regions: openSystemRegionsEditor,
    routes: openSystemRoutesEditor,
    portals: openSystemPortalsEditor
  };
  root.querySelectorAll<HTMLButtonElement>("[data-system-editor]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.systemEditor ?? "";
      systemEditorOpeners[key]?.(controller);
    });
  });
  to2dBtn.addEventListener("click", () => {
    const next = controller.getState().mode === "globe3d" ? "map2d" : "globe3d";
    void controller.setMode(next);
  });
  sync3dBtn.addEventListener("click", () => {
    void controller.sync2dToGlobe();
  });

  const sync = (state: ShellState) => {
    const scale = state.viewLevel;
    sectorPanel.hidden = scale !== "sector";
    systemPanel.hidden = scale !== "system";
    planetPanel.hidden = scale !== "planet";

    const sectorDisabled = !state.hasSector || state.generating;
    root.querySelectorAll<HTMLButtonElement>("[data-sector-editor]").forEach(btn => {
      btn.disabled = sectorDisabled;
    });

    editSysBtn.disabled = state.activeSystemBurgId === null || state.generating;
    root.querySelectorAll<HTMLButtonElement>("[data-system-editor]").forEach(btn => {
      const needsSociety =
        btn.dataset.systemEditor === "cultures" ||
        btn.dataset.systemEditor === "polities" ||
        btn.dataset.systemEditor === "factions" ||
        btn.dataset.systemEditor === "characters" ||
        btn.dataset.systemEditor === "goods" ||
        btn.dataset.systemEditor === "regions";
      btn.disabled = !state.system || state.generating || (needsSociety && !state.system.society);
    });

    const planetDisabled = !state.world || state.generating;
    root.querySelectorAll<HTMLButtonElement>("[data-editor]").forEach(btn => {
      btn.disabled = planetDisabled;
    });
    to2dBtn.textContent = state.mode === "globe3d" ? "Edit in 2D Map" : "Return to 3D Globe";
    sync3dBtn.hidden = state.mode !== "globe3d";
  };

  return { element: root, sync };
}
