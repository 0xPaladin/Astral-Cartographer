// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_POLITY_ECONOMY_PROFILES } from "@/data/astral-economy-profiles";
import { getPolityEconomyProfile } from "@/model/economy/polity-profiles";
import { openEmpireSizeProfilesEditor } from "./empire-size-profiles-editor";

beforeEach(() => {
  document.body.innerHTML = '<div id="dialogs"></div>';
  globalThis.options = {
    generation: { setting: "astralTrek" },
    map: { astralEconomy: { profiles: {} } }
  } as unknown as typeof options;
});

describe("Empire Size Profiles editor", () => {
  it("edits a profile value and saves it to the map", () => {
    openEmpireSizeProfilesEditor();
    const input = document.querySelector<HTMLInputElement>(
      '#empireSizeProfiles input[data-profile="imperium"][data-col="adminFriction"]'
    )!;
    expect(input).not.toBeNull();

    input.value = "0.2";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(getPolityEconomyProfile("imperium").adminFriction).toBe(0.2);
  });

  it("resets the profile table to defaults", () => {
    openEmpireSizeProfilesEditor();
    const input = document.querySelector<HTMLInputElement>(
      '#empireSizeProfiles input[data-profile="imperium"][data-col="adminFriction"]'
    )!;
    input.value = "0.2";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    document.querySelector<HTMLButtonElement>("#empireSizeProfilesReset")!.click();
    expect(getPolityEconomyProfile("imperium").adminFriction).toBe(
      DEFAULT_POLITY_ECONOMY_PROFILES.imperium.adminFriction
    );
  });
});
