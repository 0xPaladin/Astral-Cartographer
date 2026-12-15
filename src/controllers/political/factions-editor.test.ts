// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/renderers/layers", () => ({ Layers: { show: vi.fn(), draw: vi.fn(), hide: vi.fn(), isOn: () => false } }));
vi.mock("@/ui/map/zoom", () => ({ zoomTo: vi.fn() }));
vi.mock("@/controllers", () => ({
  Controllers: {
    AstralSystemEditor: { open: vi.fn() },
    BurgEditor: { open: vi.fn() },
    ColorPicker: { open: vi.fn(), close: vi.fn() },
    IconPicker: { open: vi.fn() }
  }
}));

import { Controllers } from "@/controllers";
import { Living } from "@/model/physical/living-generator";
import { Factions, syncFactionState } from "@/model/political/factions-generator";
import { noFinance } from "@/model/political/states-generator";
import { setAstralView } from "@/renderers/view-mode";
import type { Faction } from "@/types/factions";
import { dialogState } from "@/ui/dialog/state";
import { FactionsEditor, openOutpostsDialog } from "./factions-editor";

describe("FactionsEditor", () => {
  beforeEach(() => {
    dialogState.remove("factionsEditor", "filters");
    dialogState.remove("factionsEditor", "sorting");
    dialogState.remove("factionsEditor", "columns");

    document.body.innerHTML = /* html */ `<div id="dialogs"></div><svg id="viewbox"></svg>`;

    vi.stubGlobal("options", {
      app: { mode: null },
      map: {
        lore: { calendar: { year: 1000 } }
      }
    });

    vi.stubGlobal("pack", {
      cells: {
        p: [
          [0, 0],
          [20, 20],
          [50, 50]
        ]
      },
      burgs: [
        { i: 0 },
        { i: 1, name: "Aelor", x: 20, y: 20, cell: 1, population: 15 },
        { i: 2, name: "Oakhaven", x: 50, y: 50, cell: 2, population: 8 }
      ],
      markers: [],
      states: [{ i: 0 }, { i: 1, name: "Aeloria" }],
      factions: [{ i: 0 } as Faction]
    });
  });

  it("opens the Factions Editor dialog and renders rows for active factions", () => {
    const faction = Factions.add({
      name: "Golden Merchants",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 },
      treasury: 200,
      influence: 50
    });
    faction.stash = 5000;

    FactionsEditor.open();

    const dialog = document.querySelector("#factionsEditor");
    expect(dialog).not.toBeNull();

    const bodySection = document.querySelector("#factionsBodySection")!;
    expect(bodySection.innerHTML).toContain("Golden Merchants");
    expect(bodySection.innerHTML).toContain("Commercial");
    expect(dialog?.innerHTML).not.toContain('data-col="treasury"');
    expect(dialog?.innerHTML).toContain("Avg daily income");
    expect(dialog?.innerHTML).toContain("Prosperity");
    expect(dialog?.innerHTML).toContain("Stability");
    expect(bodySection.querySelector('#factionsRows [data-col="prosperity"]')?.textContent).toContain("%");
    expect(bodySection.querySelector('#factionsRows [data-col="stability"]')?.textContent).toContain("%");
    expect(bodySection.querySelector('#factionsRows [data-col="stash"]')?.textContent).toContain("5");
  });

  it("shows capacity instead of credits for factions in a command polity", () => {
    pack.states[1].economy = { ...noFinance(), mode: "command" };
    pack.burgs[1].state = 1;
    const faction = Factions.add({
      name: "Command Guild",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 },
      treasury: 100,
      adjustments: [{ name: "Command grant", value: 12 }]
    });

    FactionsEditor.open();
    const income = document.querySelector('#factionsRows [data-col="income"]');
    expect(income?.textContent).toContain("⚙");
    expect(income?.textContent).not.toContain("🟡");
    expect(document.querySelector("#factionsFooterIncome")?.textContent).toContain("⚙");

    openOutpostsDialog(faction.i);
    const dialog = document.querySelector("#factionOutpostsDialog")!;
    const capacityLedger = dialog.querySelector("#factionCapacityLedger")!;
    expect(capacityLedger.textContent).toContain("Capacity");
    expect(capacityLedger.textContent).toContain("Friction (");
    expect(capacityLedger.textContent).toContain("Corruption (");
    expect(capacityLedger.textContent).toContain("Distributable");
    expect(capacityLedger.textContent).toContain("Upkeep");
    expect(capacityLedger.textContent).toContain("/");
    expect(capacityLedger.textContent).toContain("Net");
    expect(capacityLedger.textContent).toContain("Cohesion");
    expect(capacityLedger.textContent).toContain("Prosperity");
    expect(capacityLedger.textContent).toContain("Stability");
    expect(capacityLedger.textContent).toContain("Unrest");
    expect(capacityLedger.textContent).not.toContain("Reserve & Cohesion");
    expect(capacityLedger.textContent).not.toContain("Reserve after season");
  });

  it("shows a capacity charter tithe to the patron", () => {
    pack.states[1].economy = { ...noFinance(), mode: "command" };
    pack.states[1].capital = 1;
    pack.burgs[1].state = 1;
    const faction = Factions.add({
      name: "Tithe Guild",
      category: "commercial",
      type: "merchant_consortium",
      allegiance: "chartered",
      patronStateId: 1,
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    const ledger = Living.getFactionYieldBreakdown(faction).ledger!;
    expect(ledger.tithe).toBeGreaterThan(0);

    openOutpostsDialog(faction.i);
    const dialog = document.querySelector("#factionOutpostsDialog")!;
    expect(dialog.textContent).toContain("Charter tithe");
    expect(dialog.textContent).toContain("Patron");
  });

  it("filters factions by category and search", () => {
    Factions.add({
      name: "Golden Merchants",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    Factions.add({
      name: "Night Syndicate",
      category: "underworld",
      type: "thieves_guild",
      hq: { cell: 2, burgId: 2, fortified: false, secrecy: 50 }
    });

    FactionsEditor.open();

    // Category filter: underworld
    const catSelect = document.querySelector<HTMLSelectElement>("#factionsCategoryFilter")!;
    catSelect.value = "underworld";
    catSelect.dispatchEvent(new Event("change"));

    let bodySection = document.querySelector("#factionsBodySection")!;
    expect(bodySection.innerHTML).toContain("Night Syndicate");
    expect(bodySection.innerHTML).not.toContain("Golden Merchants");

    // Search filter
    catSelect.value = "all";
    catSelect.dispatchEvent(new Event("change"));

    const searchInput = document.querySelector<HTMLInputElement>("input#factionsSearch")!;
    searchInput.value = "gold";
    searchInput.dispatchEvent(new Event("input"));

    bodySection = document.querySelector("#factionsBodySection")!;
    expect(bodySection.innerHTML).toContain("Golden Merchants");
    expect(bodySection.innerHTML).not.toContain("Night Syndicate");
  });

  it("opens outposts, installations & teams management dialog and supports adding outposts", () => {
    const faction = Factions.add({
      name: "Wayfarers",
      category: "adventuring",
      type: "adventurer_guild",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    openOutpostsDialog(faction.i);

    const dialog = document.querySelector("#factionOutpostsDialog");
    expect(dialog).not.toBeNull();
    expect(dialog?.innerHTML).toContain("Wayfarers");
    expect(dialog?.innerHTML).toContain("HQ &amp; Branches");
    expect(dialog?.querySelector("#pfAddTeamSelect")).toBeTruthy();
    expect(dialog?.innerHTML).toContain("Location");

    // Add a real crew and verify the table updates
    const beforeTeams = faction.hq.teams?.length ?? 0;
    document.querySelector<HTMLSelectElement>("#pfAddTeamSelect")!.value = "soldiers";
    document.querySelector<HTMLSelectElement>("#pfAddTeamNode")!.value = "hq";
    document.querySelector<HTMLButtonElement>(".pfAddTeamBtn")!.click();
    expect(faction.hq.teams?.length).toBe(beforeTeams + 1);

    // Staff and guards have a column each, with the host adjustments after the host impact
    const header = dialog!.querySelector("#outpostsTable .header")!;
    const headers = [...header.children].map(cell => cell.textContent?.trim());
    expect(headers).toEqual(["Burg", "Influence", "Income", "Staff", "Guards", "Host Impact", "Host Adj.", ""]);

    // Clicking the burg name opens its Burg Editor
    dialog!.querySelector<HTMLElement>("#outpostsTable .openBurgBtn[data-burg='1']")!.click();
    expect(Controllers.BurgEditor.open).toHaveBeenCalledWith(1);

    // Add outpost in burg 2
    const burgSelect = document.querySelector<HTMLSelectElement>("#newOutpostBurgSelect")!;
    burgSelect.value = "2";
    const addOutpostBtn = document.querySelector<HTMLButtonElement>("#addOutpostBtn")!;
    addOutpostBtn.click();

    expect(faction.outposts.some(o => o.burgId === 2)).toBe(true);

    // Verify dialog was re-rendered with new outpost in the table
    const outpostRows = document.querySelectorAll("#outpostsTable > .states");
    expect(outpostRows.length).toBe(2);
    expect(document.querySelector("#outpostsTable")?.innerHTML).toContain("Oakhaven");
    expect(document.querySelector("#outpostsTable")?.innerHTML).toContain("Income");
  });

  it("computes the upstream faction yield breakdown and populates the outpost income column", () => {
    const faction = Factions.add({
      name: "Iron Bank",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 },
      treasury: 100
    });
    faction.stash = 1000;

    faction.outposts.push({
      burgId: 2,
      cell: 2,
      tier: 2,
      influence: 40,
      secrecy: 0,
      establishedYear: 1000
    });
    syncFactionState(faction);

    const breakdown = Living.getFactionYieldBreakdown(faction);
    expect(breakdown.nodes.length).toBe(2);
    expect(breakdown.hq).not.toBeNull();
    expect(breakdown.hq?.isHq).toBe(true);
    expect(breakdown.hq?.node).toBe(faction.hq);
    expect(breakdown.outposts.length).toBe(1);
    expect(breakdown.outposts[0].isHq).toBe(false);
    expect(breakdown.outposts[0].node).toBe(faction.outposts[0]);
    expect(breakdown.upstreamGold).toBeGreaterThanOrEqual(0);
    expect(breakdown.charterTithe).toBeGreaterThanOrEqual(0);

    openOutpostsDialog(faction.i);
    const dialog = document.querySelector("#factionOutpostsDialog")!;
    expect(dialog.innerHTML).toContain("Income");
    expect(dialog.innerHTML).toContain("/day");
    expect(dialog.innerHTML).not.toContain("income a season");
    expect(dialog.innerHTML).not.toContain("🪙 100");
    expect(dialog.innerHTML).toContain("Revenue");
    expect(dialog.innerHTML).toContain("Adjustments");
    expect(dialog.innerHTML).toContain("Expenses");
    expect(dialog.innerHTML).toContain("Court and patronage");
    expect(dialog.innerHTML).toContain("Day Balance");
    expect(dialog.innerHTML).toContain("Stash");
    expect(dialog.querySelector(".factionSellStashBtn")).not.toBeNull();
    expect(dialog.innerHTML).toContain("Corruption");
    expect(dialog.innerHTML).not.toContain("Citizens");
    expect(dialog.innerHTML).not.toContain("yields");

    const outpostsHeader = dialog.querySelector("#outpostsTable .header")!;
    expect(outpostsHeader.textContent).not.toContain("Tier");
    expect(outpostsHeader.textContent).not.toContain("Lines");
    expect(outpostsHeader.textContent).toContain("Host Impact");
    expect(dialog.innerHTML).toContain("prosperity");
    expect(dialog.innerHTML).toContain("stability");

    const courtInput = dialog.querySelector<HTMLInputElement>('.factionBudgetInput[data-bucket="court"]')!;
    courtInput.value = "35";
    courtInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(faction.budget?.court).toBe(35);

    // Charter tithe rate is also editable directly in the ledger for chartered factions
    const titheInput = dialog.querySelector<HTMLInputElement>('.factionRevenueInput[data-rate-key="charterTithe"]');
    expect(titheInput).toBeNull(); // autonomous Iron Bank has no charter tithe
    faction.allegiance = "chartered";
    faction.patronStateId = 1;
    openOutpostsDialog(faction.i);
    const charteredDialog = document.querySelector("#factionOutpostsDialog")!;
    const titheRateInput = charteredDialog.querySelector<HTMLInputElement>(
      '.factionRevenueInput[data-rate-key="charterTithe"]'
    )!;
    titheRateInput.value = "25";
    titheRateInput.dispatchEvent(new Event("input", { bubbles: true }));
    expect(faction.revenue?.charterTithe).toBe(25);

    const hqInfInput = charteredDialog.querySelector<HTMLInputElement>('.nodeInfluenceInput[data-node="hq"]')!;
    hqInfInput.value = "85";
    hqInfInput.dispatchEvent(new Event("change"));
    expect(faction.hq.influence).toBe(85);
  });

  it("edits node host adjustments and free-hand notes in the manage dialog", () => {
    const faction = Factions.add({
      name: "Gilded Compass",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });
    faction.outposts.push({
      burgId: 2,
      cell: 2,
      tier: 1,
      influence: 40,
      secrecy: 0,
      establishedYear: 1000
    });
    syncFactionState(faction);

    openOutpostsDialog(faction.i);
    let dialog = document.querySelector("#factionOutpostsDialog")!;

    // Staff and guards are read-only crew totals; crews are edited in the Crews tab.
    expect(dialog.querySelector('.nodeStaffInput[data-node="hq"]')).toBeNull();
    expect(dialog.querySelector('.nodeGuardsInput[data-node="outpost"]')).toBeNull();

    dialog = document.querySelector("#factionOutpostsDialog")!;
    const goldInput = dialog.querySelector<HTMLInputElement>('.nodeHostGoldInput[data-node="hq"]')!;
    goldInput.value = "2.5";
    goldInput.dispatchEvent(new Event("change", { bubbles: true }));
    expect(faction.hq.hostAdjustments?.gold).toBe(2.5);

    dialog = document.querySelector("#factionOutpostsDialog")!;
    const stabInput = dialog.querySelector<HTMLInputElement>('.nodeHostStabInput[data-node="hq"]')!;
    stabInput.value = "-1";
    stabInput.dispatchEvent(new Event("change", { bubbles: true }));
    expect(faction.hq.hostAdjustments?.stability).toBe(-1);

    // The ledger reports the payroll
    expect(dialog.innerHTML).toContain("staff");
    expect(dialog.innerHTML).toContain("guards");

    // Free-hand notes save as you type
    const notes = dialog.querySelector<HTMLTextAreaElement>("#factionNotesInput")!;
    notes.value = "Founded by the salt guilds of Aelor";
    notes.dispatchEvent(new Event("input", { bubbles: true }));
    expect(faction.note).toBe("Founded by the salt guilds of Aelor");
  });

  it("supports tab switching between HQ & Branches and Crews & Buildings", () => {
    const faction = Factions.add({
      name: "Guild of Traders",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    openOutpostsDialog(faction.i);

    const dialog = document.querySelector("#factionOutpostsDialog") as HTMLElement;
    expect(dialog).not.toBeNull();

    const outpostsTabBtn = dialog.querySelector<HTMLButtonElement>('.tabBtn[data-tab="outposts"]')!;
    const crewsTabBtn = dialog.querySelector<HTMLButtonElement>('.tabBtn[data-tab="crews"]')!;
    const outpostsPanel = dialog.querySelector<HTMLElement>('.tabPanel[data-panel="outposts"]')!;
    const crewsPanel = dialog.querySelector<HTMLElement>('.tabPanel[data-panel="crews"]')!;

    expect(dialog.querySelector('.tabBtn[data-tab="assets"]')).toBeNull();
    expect(dialog.querySelector('.tabBtn[data-tab="forces"]')).toBeNull();
    expect(outpostsTabBtn.classList.contains("active")).toBe(true);
    expect(crewsTabBtn.classList.contains("active")).toBe(false);
    expect(outpostsPanel.style.display).toBe("block");
    expect(crewsPanel.style.display).toBe("none");

    crewsTabBtn.click();
    expect(outpostsTabBtn.classList.contains("active")).toBe(false);
    expect(crewsTabBtn.classList.contains("active")).toBe(true);
    expect(outpostsPanel.style.display).toBe("none");
    expect(crewsPanel.style.display).toBe("block");
  });

  it("edits building rooms from the building editor", () => {
    const faction = Factions.add({
      name: "Silver Vault",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    openOutpostsDialog(faction.i, "crews");
    document.querySelector<HTMLButtonElement>('.pfEditBuildingBtn[data-node="hq"]')!.click();

    const before = faction.hq.building?.rooms.length ?? 0;
    const editor = document.querySelector("#factionBuildingEditor")!;
    expect(editor).not.toBeNull();
    expect(editor.querySelector("#pfBldAddRoomSelect")).toBeTruthy();

    const select = editor.querySelector<HTMLSelectElement>("#pfBldAddRoomSelect")!;
    select.value = "workstation";
    editor.querySelector<HTMLButtonElement>(".pfBldAddRoom")!.click();

    expect(faction.hq.building?.rooms.length).toBe(before + 1);
    const added = faction.hq.building!.rooms[before];
    expect(added.roomId).toBe("workstation");

    const removeBtn = document.querySelector<HTMLButtonElement>(
      `#factionBuildingEditor .pfBldRemoveRoom[data-room-id="${added.id}"]`
    )!;
    removeBtn.click();

    expect(faction.hq.building?.rooms.length).toBe(before);
  });

  it("adds martial crews from the installations and teams tab", () => {
    const faction = Factions.add({
      name: "Crimson Legion",
      category: "martial",
      type: "mercenary_company",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    openOutpostsDialog(faction.i, "crews");

    const before = faction.hq.teams?.length ?? 0;
    document.querySelector<HTMLSelectElement>("#pfAddTeamSelect")!.value = "soldiers";
    document.querySelector<HTMLSelectElement>("#pfAddTeamNode")!.value = "hq";
    document.querySelector<HTMLButtonElement>(".pfAddTeamBtn")!.click();

    expect(faction.hq.teams?.length).toBe(before + 1);
    expect(faction.hq.teams?.some(team => team.teamId === "soldiers")).toBe(true);
  });

  it("marks a team Internal and moves it between locations", () => {
    const faction = Factions.add({
      name: "Harbor Compact",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 },
      outposts: [{ burgId: 2, cell: 2, tier: 1, influence: 50, secrecy: 0, establishedYear: 0 }]
    });
    openOutpostsDialog(faction.i, "crews");

    const team = faction.hq.teams![0];
    const output = document.querySelector<HTMLSelectElement>(
      `.pfTeamCapitalSelect[data-node="hq"][data-team-id="${team.id}"]`
    )!;
    output.value = "internal";
    output.dispatchEvent(new Event("change", { bubbles: true }));
    expect(faction.hq.teams!.find(item => item.id === team.id)?.private).toBe(true);

    const location = document.querySelector<HTMLSelectElement>(
      `.pfTeamNodeSelect[data-node="hq"][data-team-id="${team.id}"]`
    )!;
    location.value = "outpost:0";
    location.dispatchEvent(new Event("change", { bubbles: true }));

    expect(faction.hq.teams!.some(item => item.id === team.id)).toBe(false);
    expect(faction.outposts[0].teams?.some(item => item.teamId === team.teamId)).toBe(true);
  });

  it("shows the room count and opens the standard building table", () => {
    const faction = Factions.add({
      name: "Silver Vault",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });
    openOutpostsDialog(faction.i, "crews");

    const roomsButton = document.querySelector<HTMLButtonElement>('.pfEditBuildingBtn[data-node="hq"][data-tip]')!;
    expect(roomsButton.textContent).toBe(String(faction.hq.building?.rooms.length ?? 0));
    roomsButton.click();

    const editor = document.querySelector("#factionBuildingEditor")!;
    expect(editor.querySelector(".table > .header")).toBeTruthy();
    expect(editor.querySelector('[data-col="output"]')).toBeTruthy();

    const columnsButton = editor.querySelector<HTMLButtonElement>("#factionBuildingEditorColumnsButton")!;
    columnsButton.click();
    expect(document.querySelector("#factionBuildingEditorColumnsPicker")).toBeTruthy();

    const room = faction.hq.building!.rooms[0];
    const output = editor.querySelector<HTMLSelectElement>(`.pfBldRoomCapital[data-room-id="${room.id}"]`)!;
    output.value = "internal";
    output.dispatchEvent(new Event("change", { bubbles: true }));
    expect(faction.hq.building!.rooms.find(item => item.id === room.id)?.private).toBe(true);
  });

  it("adapts HQ links and header labels in Astral view", () => {
    setAstralView(true);
    try {
      const faction = Factions.add({
        name: "Stellar Combine",
        category: "commercial",
        type: "merchant_consortium",
        hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
      });

      openOutpostsDialog(faction.i);
      const dialog = document.querySelector("#factionOutpostsDialog")!;
      const header = dialog.querySelector("#outpostsTable .header")!;
      expect(header.firstElementChild?.textContent?.trim()).toBe("System");

      dialog.querySelector<HTMLElement>("#outpostsTable .openBurgBtn[data-burg='1']")!.click();
      expect(Controllers.AstralSystemEditor.open).toHaveBeenCalledWith(1);
      expect(dialog.querySelector<HTMLSelectElement>(".factionScaleSelect")?.value).toBe("1000");
    } finally {
      setAstralView(false);
    }
  });

  it("edits the Pathfinder scale from the overview and the manage dialog", () => {
    const faction = Factions.add({
      name: "Galactic Combine",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    FactionsEditor.open();
    const rowScale = document.querySelector<HTMLSelectElement>('#factionsRows [data-col="scale"]')!;
    expect(rowScale.value).toBe("10");
    rowScale.value = "10000";
    rowScale.dispatchEvent(new Event("change", { bubbles: true }));
    expect(faction.scale).toBe(10000);

    openOutpostsDialog(faction.i);
    const headerScale = document.querySelector<HTMLSelectElement>("#factionOutpostsDialog .factionScaleSelect")!;
    expect(headerScale.value).toBe("10000");
    headerScale.value = "1000";
    headerScale.dispatchEvent(new Event("change", { bubbles: true }));
    expect(faction.scale).toBe(1000);
    expect(document.querySelector<HTMLSelectElement>("#factionOutpostsDialog .factionScaleSelect")?.value).toBe("1000");
  });
});
