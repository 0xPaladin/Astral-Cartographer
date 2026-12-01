// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BurgDowntime } from "@/model/political/burg-downtime";
import type { Burg } from "@/model/political/burgs-generator";
import { Dialog } from "@/ui/dialog/dialog";
import { BurgOrganizationsEditor } from "./burg-organizations-editor";

const DIALOG_ID = "burgOrganizationsDialog";

let burg: Burg;
let onChange = vi.fn<() => void>();

function open(): void {
  BurgOrganizationsEditor.open(1, onChange);
}

function dialog(): HTMLElement {
  return document.querySelector<HTMLElement>(`#${DIALOG_ID}`)!;
}

function click(selector: string): void {
  dialog().querySelector<HTMLElement>(selector)!.click();
}

function setValue(selector: string, value: string, event = "change"): void {
  const element = dialog().querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  element.value = value;
  element.dispatchEvent(new Event(event, { bubbles: true }));
}

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = `<div id="dialogs"></div><div id="burgDowntimeSummary"></div>`;
  vi.stubGlobal("options", { app: { mode: null }, map: { units: { money: { unit: "gold" } } } });
  burg = { i: 1, cell: 1, x: 0, y: 0, name: "Aelor" };
  vi.stubGlobal("pack", { burgs: [{ i: 0 }, burg] });
  onChange = vi.fn<() => void>();
});

afterEach(() => {
  if (Dialog.isOpen(DIALOG_ID)) Dialog.close(DIALOG_ID);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("BurgOrganizationsEditor", () => {
  it("opens with the three tabs and empty states", () => {
    open();

    expect(dialog()).not.toBeNull();
    expect(dialog().querySelector<HTMLElement>(".tabBtn.active")?.dataset.tab).toBe("organizations");
    expect(dialog().textContent).toContain("No organizations in this burg");
    expect(dialog().textContent).toContain("No buildings in this burg");
  });

  it("creates an organization from a template with a recommended HQ", () => {
    open();
    setValue("#boNewOrgName", "Dockside Cutpurses", "input");
    setValue("#boNewOrgTemplate", "thieves_guild");
    setValue("#boNewOrgHq", "create:guildhall");
    click('[data-action="create-org"]');

    const organization = burg.downtime!.organizations[0];
    expect(organization.name).toBe("Dockside Cutpurses");
    expect(organization.teams).toHaveLength(5);
    expect(organization.buildingIds).toHaveLength(1);
    expect(burg.downtime!.buildings[0].templateId).toBe("guildhall");
    expect(dialog().textContent).toContain("Full synergy");
    expect(dialog().querySelectorAll(`.boCard[data-org="${organization.id}"] tbody tr`)).toHaveLength(5);
    expect(dialog().querySelector("#boSummary")!.textContent).toContain("1 orgs");
    expect(onChange).toHaveBeenCalled();
  });

  it("links an existing building and removes the halved-team penalty", () => {
    const building = BurgDowntime.addBuilding(1, { templateId: "tavern" });
    const organization = BurgDowntime.addOrganization(1, { templateId: "thieves_guild" });
    open();

    expect(dialog().textContent).toContain("No building — teams halved");

    const select = dialog().querySelector<HTMLSelectElement>(`.boOrgBuildings[data-org="${organization.id}"]`)!;
    for (const option of select.options) option.selected = option.value === building.id;
    select.dispatchEvent(new Event("change", { bubbles: true }));

    expect(organization.buildingIds).toEqual([building.id]);
    expect(dialog().textContent).toContain("Full synergy");
  });

  it("constructs a building from a template and expands its rooms", () => {
    open();
    setValue("#boNewBuildingName", "The Rusty Anchor", "input");
    setValue("#boNewBuildingTemplate", "tavern");
    click('[data-action="create-building"]');

    const building = burg.downtime!.buildings[0];
    expect(building.name).toBe("The Rusty Anchor");
    expect(building.rooms).toHaveLength(5);
    expect(dialog().textContent).toContain("The Rusty Anchor");
    expect(dialog().querySelectorAll(`.boCard[data-building="${building.id}"] tbody tr`)).toHaveLength(5);
  });

  it("upgrades a team and a room from their selects", () => {
    const organization = BurgDowntime.addOrganization(1, { templateId: "thieves_guild" });
    const building = BurgDowntime.addBuilding(1, {});
    const garden = BurgDowntime.addRoom(1, building.id, "garden")[0];
    open();

    const cutpurses = organization.teams.find(team => team.teamId === "cutpurses")!;
    setValue(`.boTeamUpgrade[data-team="${cutpurses.id}"]`, "robbers");
    expect(cutpurses.teamId).toBe("robbers");
    expect(dialog().textContent).toContain("Robbers");

    setValue(`.boRoomUpgrade[data-room="${garden.id}"]`, "greenhouse");
    expect(garden.roomId).toBe("greenhouse");
    expect(dialog().textContent).toContain("Greenhouse");
  });

  it("toggles room Furnishings and changes a team capital output", () => {
    const organization = BurgDowntime.addOrganization(1, {});
    const building = BurgDowntime.addBuilding(1, {});
    const garden = BurgDowntime.addRoom(1, building.id, "garden")[0];
    const acolyte = BurgDowntime.addTeam(1, organization.id, "acolyte")[0];
    open();

    const furnished = dialog().querySelector<HTMLInputElement>(`.boRoomFurnished[data-room="${garden.id}"]`)!;
    furnished.checked = true;
    furnished.dispatchEvent(new Event("change", { bubbles: true }));
    expect(garden.furnished).toBe(true);

    setValue(`.boTeamCapital[data-team="${acolyte.id}"]`, "influence");
    expect(acolyte.targetCapital).toBe("influence");
  });

  it("switches tabs, resolves Take 10 and banks the settlement capital", () => {
    BurgDowntime.addOrganization(1, { templateId: "thieves_guild" });
    open();

    click('.tabBtn[data-tab="income"]');
    expect(dialog().querySelector<HTMLElement>('.tabPanel[data-panel="income"]')!.style.display).toBe("block");
    expect(dialog().querySelector<HTMLElement>('.tabPanel[data-panel="organizations"]')!.style.display).toBe("none");

    click('[data-action="take10"]');
    expect(dialog().querySelector("#boIncomeResults")!.textContent).toContain("Take 10 over 1 days");

    click('[data-action="bank"]');
    expect(burg.downtime?.capital?.gp).toBeGreaterThan(0);
  });

  it("cleans up the dialog and calls the refresh callback on close", () => {
    open();
    expect(dialog()).not.toBeNull();

    Dialog.close(DIALOG_ID);
    expect(document.querySelector(`#${DIALOG_ID}`)).toBeNull();
    expect(onChange).toHaveBeenCalled();
  });
});
