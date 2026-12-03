import { Controllers } from "@/controllers";
import type { AstralShellController, ShellState } from "../shell-state";
import type { TabPanelHandle } from "./create-tab";

interface EditorAction {
  id: string;
  label: string;
  requires2d?: boolean;
  open: () => unknown;
}

const EDITOR_GROUPS: Array<{ title: string; items: EditorAction[] }> = [
  {
    title: "Political & World",
    items: [
      { id: "states", label: "States", open: () => Controllers.StatesEditor.open() },
      { id: "provinces", label: "Provinces", open: () => Controllers.ProvincesEditor.open() },
      { id: "burgs", label: "Burgs", open: () => Controllers.BurgsOverview.open() },
      { id: "diplomacy", label: "Diplomacy", open: () => Controllers.DiplomacyOverview.open() },
      { id: "military", label: "Military", open: () => Controllers.MilitaryOverview.open() },
      { id: "wrap", label: "Wrap Tool", requires2d: true, open: () => Controllers.WrapTool.open() },
      { id: "world", label: "World Config", open: () => Controllers.WorldConfigurator.open() },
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
      { id: "namesbase", label: "Namesbase", open: () => Controllers.NamesbaseEditor.open() }
    ]
  },
  {
    title: "RPG & Story",
    items: [
      { id: "markers", label: "Markers", open: () => Controllers.MarkersOverview.open() },
      { id: "characters", label: "Characters", open: () => Controllers.CharactersEditor.open() },
      { id: "factions", label: "Factions", open: () => Controllers.FactionsEditor.open() },
      { id: "living", label: "Living World", open: () => Controllers.LivingPlanEditor.open() },
      { id: "schemes", label: "Villain Schemes", open: () => Controllers.SchemesOverview.open() },
      { id: "journeys", label: "Journeys", open: () => Controllers.JourneysOverview.open() },
      { id: "notes", label: "Notes", open: () => Controllers.NotesEditor.open() },
      { id: "legends", label: "Legends", open: () => Controllers.LegendsOverview.open() }
    ]
  },
  {
    title: "Style & Annotations",
    items: [
      { id: "style", label: "Style Editor", open: () => Controllers.StyleEditor.open() },
      { id: "labels", label: "Labels", open: () => Controllers.LabelsOverview.open() },
      { id: "emblems", label: "Emblems", open: () => Controllers.EmblemsEditor.openDefault() },
      { id: "measurers", label: "Rulers", requires2d: true, open: () => Controllers.MeasurersEditor.open() },
      { id: "charts", label: "Data Charts", open: () => Controllers.ChartsOverview.open() },
      { id: "zones", label: "Zones", open: () => Controllers.ZonesEditor.open() }
    ]
  }
];

export function createEditorsTab(controller: AstralShellController): TabPanelHandle {
  const root = document.createElement("div");
  root.className = "astral-tabs__panel";
  root.dataset.panel = "editors";

  root.innerHTML = /* html */ `
    <div class="astral-section" data-role="mode-hint">
      <div class="astral-row">
        <button type="button" class="astral-btn" data-action="to-2d">Switch to 2D Map</button>
        <button type="button" class="astral-btn" data-action="sync-3d">Sync 2D → 3D</button>
      </div>
    </div>
    ${EDITOR_GROUPS.map(
      group => /* html */ `
      <div class="astral-section">
        <div class="astral-caption">${group.title}</div>
        <div class="astral-chip-grid">
          ${group.items
            .map(
              item =>
                `<button type="button" class="astral-btn astral-chip" data-editor="${item.id}">${item.label}${
                  item.requires2d ? " (2D)" : ""
                }</button>`
            )
            .join("")}
        </div>
      </div>
    `
    ).join("")}
  `;

  const actionById = new Map<string, EditorAction>();
  for (const group of EDITOR_GROUPS) {
    for (const item of group.items) {
      actionById.set(item.id, item);
    }
  }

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

  const to2dBtn = root.querySelector<HTMLButtonElement>('[data-action="to-2d"]')!;
  const sync3dBtn = root.querySelector<HTMLButtonElement>('[data-action="sync-3d"]')!;

  to2dBtn.addEventListener("click", () => {
    const next = controller.getState().mode === "globe3d" ? "map2d" : "globe3d";
    void controller.setMode(next);
  });
  sync3dBtn.addEventListener("click", () => {
    void controller.sync2dToGlobe();
  });

  const sync = (state: ShellState) => {
    const disabled = !state.world || state.generating;
    root.querySelectorAll<HTMLButtonElement>("[data-editor]").forEach(btn => {
      btn.disabled = disabled;
    });
    to2dBtn.textContent = state.mode === "globe3d" ? "Edit in 2D Map" : "Return to 3D Globe";
    sync3dBtn.hidden = state.mode !== "globe3d";
  };

  return { element: root, sync };
}
