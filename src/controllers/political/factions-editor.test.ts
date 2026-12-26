// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/renderers/layers", () => ({ Layers: { show: vi.fn(), draw: vi.fn(), hide: vi.fn(), isOn: () => false } }));
vi.mock("@/ui/map/zoom", () => ({ zoomTo: vi.fn() }));
vi.mock("@/controllers", () => ({
  Controllers: {
    AstralSystemEditor: { open: vi.fn() },
    BurgEditor: { open: vi.fn() },
    CharactersEditor: { openDetails: vi.fn() },
    ColorPicker: { open: vi.fn(), close: vi.fn() },
    IconPicker: { open: vi.fn() }
  }
}));

import { Controllers } from "@/controllers";
import { resolveOrganizationArchetypes, SETTING_PACKS } from "@/data/settings";
import { teamName } from "@/data/settings/terms";
import { Living } from "@/model/physical/living-generator";
import { Factions, nodeBuildings, syncFactionState } from "@/model/political/factions-generator";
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

  it("opens the Factions Editor with unified PF1e columns and editable corruption/stability", () => {
    const faction = Factions.add({
      name: "Golden Merchants",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 },
      treasury: 200
    });

    FactionsEditor.open();

    const dialog = document.querySelector("#factionsEditor");
    expect(dialog).not.toBeNull();
    const bodySection = document.querySelector("#factionsBodySection")!;
    expect(bodySection.innerHTML).toContain("Golden Merchants");
    expect(bodySection.querySelector('[data-col="rooms"]')).toBeNull();
    expect(bodySection.querySelector('[data-col="income"]')).toBeNull();
    expect(bodySection.innerHTML).not.toContain("Take 10 / d");
    expect(dialog?.innerHTML).toContain("Avg Take 10 / d");

    const corrInput = document.querySelector<HTMLInputElement>("#factionsRows .factionCorruptionInput")!;
    corrInput.value = "28";
    corrInput.dispatchEvent(new Event("change", { bubbles: true }));
    expect(faction.corruption).toBe(28);

    const stabInput = document.querySelector<HTMLInputElement>("#factionsRows .factionStabilityInput")!;
    stabInput.value = "84";
    stabInput.dispatchEvent(new Event("change", { bubbles: true }));
    expect(faction.stability).toBe(84);
  });

  it("uses pure PF1e gp tabletop rules identically for non-market (command) states", () => {
    pack.states[1].economy = { ...noFinance(), mode: "command" };
    pack.burgs[1].state = 1;
    const faction = Factions.add({
      name: "Command Guild",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 },
      treasury: 100
    });

    FactionsEditor.open();
    const treasury = document.querySelector('#factionsRows [data-col="capitalGp"]');
    expect(treasury?.textContent).not.toContain("⚙");
    expect(document.querySelector("#factionsFooterIncome")?.textContent).not.toContain("⚙");

    openOutpostsDialog(faction.i);
    const dialog = document.querySelector("#factionOutpostsDialog")!;
    expect(dialog.querySelector("#pfDowntimePanel")).not.toBeNull();
    expect(dialog.querySelector(".pfTake10DayBtn")).not.toBeNull();
    expect(dialog.querySelector(".pfRollDayBtn")).not.toBeNull();
  });

  it("resolves Take 10 Day and Roll Day actions and updates capitals pool", () => {
    const faction = Factions.add({
      name: "Day Traders",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 },
      treasury: 100
    });
    syncFactionState(faction);
    const breakdown = Living.getFactionYieldBreakdown(faction);

    openOutpostsDialog(faction.i);
    const gpBefore = faction.capital?.gp ?? 0;
    document.querySelector<HTMLButtonElement>(".pfTake10DayBtn")!.click();
    expect(faction.capital?.gp).not.toBeUndefined();
    expect(document.querySelector("#pfDayLog")?.textContent).toContain("Take 10 Day");
    expect(faction.capital!.gp).toBeCloseTo(gpBefore + breakdown.downtime.netTake10GpPerDay, 2);

    document.querySelector<HTMLButtonElement>(".pfRollDayBtn")!.click();
    expect(document.querySelector("#pfDayLog")?.textContent).toContain("Roll Day");
  });

  it("supports unlimited buildings at a site and room editing", () => {
    const faction = Factions.add({
      name: "Silver Vault",
      category: "commercial",
      type: "merchant_consortium",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    openOutpostsDialog(faction.i, "crews");
    const beforeBlds = nodeBuildings(faction.hq).length;
    expect(beforeBlds).toBeGreaterThanOrEqual(1);

    document.querySelector<HTMLSelectElement>("#pfAddBuildingTemplateSelect")!.value = "guildhall";
    document.querySelector<HTMLSelectElement>("#pfAddBuildingNode")!.value = "hq";
    document.querySelector<HTMLButtonElement>(".pfAddBuildingBtn")!.click();

    expect(nodeBuildings(faction.hq).length).toBe(beforeBlds + 1);
    const secondBld = nodeBuildings(faction.hq)[beforeBlds]!;

    document
      .querySelector<HTMLButtonElement>(`.pfEditBuildingBtn[data-node="hq"][data-building-id="${secondBld.id}"]`)!
      .click();

    const beforeRooms = secondBld.rooms.length;
    const editor = document.querySelector("#factionBuildingEditor")!;
    editor.querySelector<HTMLSelectElement>("#pfBldAddRoomSelect")!.value = "workstation";
    editor.querySelector<HTMLButtonElement>(".pfBldAddRoom")!.click();

    expect(secondBld.rooms.length).toBe(beforeRooms + 1);

    document
      .querySelector<HTMLButtonElement>(`.pfRemoveBuildingBtn[data-node="hq"][data-building-id="${secondBld.id}"]`)!
      .click();
    expect(nodeBuildings(faction.hq).length).toBe(beforeBlds);
  });

  it("creates an organization from the inline add form", () => {
    FactionsEditor.open();

    document.querySelector<HTMLInputElement>("#newFactionName")!.value = "Ashen Company";
    document.querySelector<HTMLSelectElement>("#newFactionType")!.value = "mercenary_company";
    document.querySelector<HTMLSelectElement>("#newFactionHq")!.value = "2";
    document.querySelector<HTMLButtonElement>("#createFactionButton")!.click();

    const created = Factions.active().find(faction => faction.name === "Ashen Company")!;
    expect(created).toBeDefined();
    expect(created.type).toBe("mercenary_company");
    expect(created.category).toBe("martial");
    expect(created.hq.burgId).toBe(2);
  });

  it("shows the leader line under header badges and opens the character sheet", () => {
    pack.cultures = [
      { i: 0, name: "Wildlands" },
      { i: 1, name: "Aeloran" }
    ] as never;
    const faction = Factions.add({
      name: "Led Guild",
      category: "commercial",
      type: "merchant_consortium",
      culture: 1,
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });
    openOutpostsDialog(faction.i);

    const line = document.querySelector<HTMLElement>("#factionOutpostsDialog .factionLeaderLine")!;
    expect(line).toBeTruthy();
    expect(line.textContent).toContain("•");
    line.click();
    expect(Controllers.CharactersEditor.openDetails).toHaveBeenCalledWith(faction.leaderId);
  });

  it("seeds the selected archetype package and falls back to a name pattern", () => {
    (options as unknown as { generation?: { setting?: string } }).generation = { setting: "astralTrek" };
    FactionsEditor.open();

    document.querySelector<HTMLInputElement>("#newFactionName")!.value = "";
    const typeSelect = document.querySelector<HTMLSelectElement>("#newFactionType")!;
    typeSelect.value = "megacorp";
    typeSelect.dispatchEvent(new Event("change", { bubbles: true }));
    const note = document.querySelector("#factionCatalogNote")!;
    expect(note.textContent).toContain("corporate combine");
    expect(
      document.querySelector<HTMLOptionElement>('#newFactionType option[value="megacorp"]')?.textContent
    ).toContain("Commercial Combine");
    document.querySelector<HTMLSelectElement>("#newFactionHq")!.value = "1";
    document.querySelector<HTMLButtonElement>("#createFactionButton")!.click();

    const created = Factions.active().find(faction => faction.type === "megacorp")!;
    expect(created).toBeDefined();
    expect(created.category).toBe("commercial");
    expect(created.name).toMatch(/Aelor Combine|United Aelor/);
    expect(created.pfTemplateId).toBe("megacorp");
    expect(created.hq.teams?.some(team => team.teamId === "bureaucrats")).toBe(true);
    expect(created.hq.buildings?.some(building => building.templateId === "guildhall")).toBe(true);
    expect(created.hq.buildings?.[0]?.rooms.length).toBeGreaterThan(0);
  });

  it("hides sci-fi archetypes in Fantasy and keeps custom creation available", () => {
    (options as unknown as { generation?: { setting?: string } }).generation = { setting: "fantasy" };
    FactionsEditor.open();

    expect(document.querySelector('#newFactionType option[value="megacorp"]')).toBeNull();
    expect(document.querySelector('#newFactionType option[value="merchant_consortium"]')).toBeTruthy();
    expect(document.querySelector("#factionCatalogNote")?.textContent).toContain("Fantasy");

    document.querySelector<HTMLInputElement>("#newFactionName")!.value = "Custom Org";
    document.querySelector<HTMLSelectElement>("#newFactionType")!.value = "";
    document.querySelector<HTMLSelectElement>("#newFactionHq")!.value = "1";
    document.querySelector<HTMLButtonElement>("#createFactionButton")!.click();
    expect(Factions.active().some(faction => faction.name === "Custom Org")).toBe(true);
  });

  it("shows fallback archetype labels for hidden existing organizations", () => {
    (options as unknown as { generation?: { setting?: string } }).generation = { setting: "fantasy" };
    const faction = Factions.add({
      name: "Hidden Combine",
      category: "commercial",
      type: "megacorp",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    openOutpostsDialog(faction.i);
    expect(document.querySelector("#factionHeaderBadges")?.textContent).toContain("Megacorporation");
  });

  it("shows the empty-catalog note when a setting hides every archetype", () => {
    const settingId = "__emptyOrgUi";
    const hidden = Object.fromEntries(
      resolveOrganizationArchetypes("astralTrek").map(archetype => [archetype.id, { hidden: true }])
    );
    SETTING_PACKS[settingId] = {
      ...SETTING_PACKS.fantasy,
      id: settingId,
      label: "Empty Setting",
      organizations: { archetypes: hidden }
    };
    try {
      (options as unknown as { generation?: { setting?: string } }).generation = { setting: settingId };
      FactionsEditor.open();

      const typeSelect = document.querySelector<HTMLSelectElement>("#newFactionType")!;
      expect(typeSelect.querySelectorAll("optgroup")).toHaveLength(0);
      expect(typeSelect.querySelectorAll("option")).toHaveLength(1);
      expect(document.querySelector("#factionCatalogNote")?.textContent).toContain("No archetypes");
      expect(document.querySelectorAll("#factionsCategoryFilter option")).toHaveLength(1);

      document.querySelector<HTMLInputElement>("#newFactionName")!.value = "Solo Org";
      document.querySelector<HTMLSelectElement>("#newFactionHq")!.value = "1";
      document.querySelector<HTMLButtonElement>("#createFactionButton")!.click();
      expect(Factions.active().some(faction => faction.name === "Solo Org")).toBe(true);
    } finally {
      delete SETTING_PACKS[settingId];
    }
  });

  it("applies setting vocabulary and archetype labels in Manage Organization", () => {
    const faction = Factions.add({
      name: "Great House",
      category: "political",
      type: "noble_league",
      scale: 100,
      hq: {
        cell: 1,
        burgId: 1,
        fortified: false,
        secrecy: 0,
        teams: [{ id: "t1", teamId: "guards", targetCapital: "gp", count: 1 }]
      }
    });

    openOutpostsDialog(faction.i, "crews", "astralImperium");
    const dialog = document.querySelector("#factionOutpostsDialog")!;
    expect(dialog.querySelector("#factionHeaderBadges")?.textContent).toContain("Great House");
    expect(dialog.querySelector("#factionHeaderBadges")?.textContent).toContain("Great House League");
    const teamOption = dialog.querySelector<HTMLOptionElement>('#pfAddTeamSelect option[value="guards"]')!;
    expect(teamOption.textContent).toContain(teamName("guards", "", "astralImperium"));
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

    const catSelect = document.querySelector<HTMLSelectElement>("#factionsCategoryFilter")!;
    catSelect.value = "underworld";
    catSelect.dispatchEvent(new Event("change"));

    let bodySection = document.querySelector("#factionsBodySection")!;
    expect(bodySection.innerHTML).toContain("Night Syndicate");
    expect(bodySection.innerHTML).not.toContain("Golden Merchants");

    catSelect.value = "all";
    catSelect.dispatchEvent(new Event("change"));

    const searchInput = document.querySelector<HTMLInputElement>("input#factionsSearch")!;
    searchInput.value = "gold";
    searchInput.dispatchEvent(new Event("input"));

    bodySection = document.querySelector("#factionsBodySection")!;
    expect(bodySection.innerHTML).toContain("Golden Merchants");
    expect(bodySection.innerHTML).not.toContain("Night Syndicate");
  });

  it("manages branches, teams, managers, notes, and astral view", () => {
    const faction = Factions.add({
      name: "Wayfarers",
      category: "adventuring",
      type: "adventurer_guild",
      hq: { cell: 1, burgId: 1, fortified: false, secrecy: 0 }
    });

    openOutpostsDialog(faction.i);
    const dialog = document.querySelector("#factionOutpostsDialog")!;
    expect(dialog.innerHTML).toContain("HQ &amp; Branches");

    dialog.querySelector<HTMLElement>("#outpostsTable .openBurgBtn[data-burg='1']")!.click();
    expect(Controllers.BurgEditor.open).toHaveBeenCalledWith(1);

    document.querySelector<HTMLSelectElement>("#newOutpostBurgSelect")!.value = "2";
    document.querySelector<HTMLButtonElement>("#addOutpostBtn")!.click();
    expect(faction.outposts.some(o => o.burgId === 2)).toBe(true);
    expect(document.querySelectorAll("#outpostsTable > .states").length).toBe(2);

    const beforeTeams = faction.hq.teams?.length ?? 0;
    document.querySelector<HTMLSelectElement>("#pfAddTeamSelect")!.value = "soldiers";
    document.querySelector<HTMLSelectElement>("#pfAddTeamNode")!.value = "hq";
    document.querySelector<HTMLButtonElement>(".pfAddTeamBtn")!.click();
    expect(faction.hq.teams?.length).toBe(beforeTeams + 1);

    const notes = document.querySelector<HTMLTextAreaElement>("#factionNotesInput")!;
    notes.value = "Founded by explorers";
    notes.dispatchEvent(new Event("input", { bubbles: true }));
    expect(faction.note).toBe("Founded by explorers");

    setAstralView(true);
    try {
      openOutpostsDialog(faction.i);
      const astralDialog = document.querySelector("#factionOutpostsDialog")!;
      expect(astralDialog.querySelector("#outpostsTable .header")?.firstElementChild?.textContent?.trim()).toBe(
        "System"
      );
      astralDialog.querySelector<HTMLElement>("#outpostsTable .openBurgBtn[data-burg='1']")!.click();
      expect(Controllers.AstralSystemEditor.open).toHaveBeenCalledWith(1);
    } finally {
      setAstralView(false);
    }
  });

  it("edits Pathfinder scale from the overview and manage dialog", () => {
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
  });

  it("uses equal-width data columns in org tables and keeps base team size in parentheses", () => {
    const faction = Factions.add({
      name: "Equalized Order",
      category: "martial",
      type: "mercenary_company",
      scale: 100,
      hq: {
        cell: 1,
        burgId: 1,
        fortified: false,
        secrecy: 0,
        teams: [{ id: "t1", teamId: "guards", targetCapital: "gp", count: 1 }]
      }
    });

    openOutpostsDialog(faction.i, "crews");
    expect(document.querySelector<HTMLElement>("#outpostsTable")?.style.getPropertyValue("--table-columns")).toContain(
      "repeat(5, minmax(8em, 1fr))"
    );
    expect(document.querySelector<HTMLElement>("#pfTeamsTable")?.style.getPropertyValue("--table-columns")).toContain(
      "repeat(6, minmax(7.5em, 1fr))"
    );
    expect(
      document.querySelector<HTMLElement>("#pfBuildingsTable")?.style.getPropertyValue("--table-columns")
    ).toContain("repeat(5, minmax(8em, 1fr))");

    const guardsOption = document.querySelector<HTMLOptionElement>('.pfTeamTypeSelect option[value="guards"]')!;
    expect(guardsOption.textContent).toContain("(5)");
    expect(guardsOption.textContent).not.toContain("(500)");

    const addOption = document.querySelector<HTMLOptionElement>('#pfAddTeamSelect option[value="guards"]')!;
    expect(addOption.textContent).toContain("(5)");

    const staffCell = document.querySelector<HTMLElement>('#pfTeamsTable [data-team-id="t1"] [data-col="size"]')!;
    expect(staffCell.textContent?.trim()).toBe("500");
  });
});
