// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/renderers/layers", () => ({
  Layers: { has: () => false, show: vi.fn(), draw: vi.fn(), hide: vi.fn(), isOn: () => false }
}));
vi.mock("@/ui/map/zoom", () => ({ zoomTo: vi.fn() }));

const { delveOpen } = vi.hoisted(() => ({ delveOpen: vi.fn() }));
vi.mock("@/controllers", () => ({
  Controllers: {
    DelveScreen: { openPartyPickerForCharacter: delveOpen }
  }
}));

import {
  CHARACTER_CSV_COLUMNS,
  CharactersEditor,
  characterCsvRows,
  importCharacterCsv,
  openCharacterDetails
} from "@/controllers/society/characters-editor";
import { HERO_ATTRIBUTE_SPREADS, heroStartingPackage } from "@/data/character-actions";
import { TRAIT_COUNTS } from "@/data/culture-traits";
import { Characters } from "@/model/society/characters";
import { parseHistory, serializeHistory } from "@/services/io/epochs-format";
import type { Faction } from "@/types/factions";
import type { PackedGraph } from "@/types/packed-graph";
import type { Scheme } from "@/types/schemes";
import { dialogState } from "@/ui/dialog/state";

function addFaction(id: number, overrides: Partial<Faction> = {}): Faction {
  return {
    i: id,
    name: `Faction ${id}`,
    removed: false,
    memberIds: [],
    candidateIds: [],
    ...overrides
  } as unknown as Faction;
}

describe("CharactersEditor", () => {
  beforeEach(() => {
    for (const key of ["filters", "sorting", "columns"] as const) dialogState.remove("charactersEditor", key);
    document.body.innerHTML = /* html */ `<div id="dialogs"></div><svg id="viewbox"></svg>`;
    globalThis.options = {
      map: { lore: { calendar: { year: 1000 } } }
    } as unknown as typeof globalThis.options;
    globalThis.pack = {
      cultures: [
        { i: 0, name: "Wildlands", base: "german" },
        { i: 1, name: "Aeloran", base: "german" }
      ],
      states: [
        { i: 0, name: "Neutrals" },
        { i: 1, name: "Aeloria" }
      ],
      burgs: [{}, { i: 1, name: "Aelor" }],
      factions: [addFaction(1, { name: "Wayfarers" })],
      cells: {
        p: [
          [0, 0],
          [20, 20]
        ]
      },
      history: { events: [], realms: [], eras: [], figures: [] }
    } as unknown as PackedGraph;
  });

  function showAllStatuses(): void {
    const select = document.querySelector<HTMLSelectElement>("#charactersStatusFilter")!;
    select.value = "all";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  it("renders background characters and heroes", () => {
    Characters.add({ name: "Bran", culture: 1, birth: 950, manual: true });
    Characters.add({ name: "Mara", culture: 1, birth: 940, hero: true, archetype: "warden", manual: true });

    CharactersEditor.open();
    showAllStatuses();

    const body = document.querySelector("#charactersBodySection")!;
    expect(body.innerHTML).toContain("Bran");
    expect(body.innerHTML).toContain("Mara");
    expect(body.innerHTML).toContain("Hero");
    expect(document.querySelector("#charactersFooterCount")?.textContent).toBe("2");
    expect(document.querySelector("#charactersFooterHeroes")?.textContent).toBe("1");
  });

  it("marks villains and opens their scheme", () => {
    const villain = Characters.add({ name: "Nerath", culture: 1, birth: 900, manual: true });
    Characters.add({ name: "Bran", culture: 1, birth: 950, manual: true });
    pack.history!.schemes = [
      {
        i: 3,
        goal: "divine_ascension",
        mastermind: { kind: "religion", id: 1 },
        villainFigure: villain.i,
        template: "holy_crusade",
        secrecy: 40,
        steps: [],
        status: "active",
        startedYear: 990
      }
    ] satisfies Scheme[];

    CharactersEditor.open();
    showAllStatuses();

    const header = document.querySelector('#charactersEditorHeader [data-col="villain"]');
    expect(header?.textContent).toContain("Villain");

    const row = document.querySelector(`#characterRow-${villain.i}`)!;
    expect(row.querySelector('[data-col="villain"]')?.textContent).toContain("Yes");
    (row.querySelector('[data-action="villain"]') as HTMLButtonElement).click();

    const dialog = document.querySelector("#characterDetailsDialog")!;
    expect(dialog.querySelector('[data-char-tab="villain"]')?.classList.contains("astral-tabs__tab--active")).toBe(
      true
    );
    expect(dialog.querySelector('[data-char-panel="villain"]')?.hasAttribute("hidden")).toBe(false);
  });

  it("promotes a character to villain from the sheet and opens the villain tab", () => {
    const character = Characters.add({ name: "Morgath", culture: 1, birth: 950, manual: true });
    CharactersEditor.open();
    showAllStatuses();
    openCharacterDetails(character.i);

    const button = document.querySelector<HTMLButtonElement>("#makeVillainCharacterButton");
    expect(button).not.toBeNull();
    button!.click();

    const dialog = document.querySelector("#characterDetailsDialog")!;
    expect(dialog.querySelector('[data-char-tab="villain"]')?.classList.contains("astral-tabs__tab--active")).toBe(
      true
    );
    expect(dialog.querySelector('[data-char-panel="villain"]')?.hasAttribute("hidden")).toBe(false);
    expect(dialog.querySelector('[data-char-panel="villain"] .schemeCard')).not.toBeNull();
    expect(dialog.querySelector("#makeVillainCharacterButton")).toBeNull();
    expect(document.querySelector(`#characterRow-${character.i} [data-col="villain"]`)?.textContent).toContain("Yes");
  });

  it("orders the columns and names each role's target", () => {
    const character = Characters.add({
      name: "Bran",
      culture: 1,
      birth: 950,
      manual: true,
      roles: [{ type: "ruler", target: { kind: "state", id: 1 }, from: 900 }]
    });

    CharactersEditor.open();

    const headers = [...document.querySelectorAll("#charactersEditorHeader [data-col]")].map(header =>
      header.getAttribute("data-col")
    );
    expect(headers.slice(1, 5)).toEqual(["name", "status", "age", "culture"]);

    const row = document.querySelector(`#characterRow-${character.i}`)!;
    expect(row.querySelector('[data-col="role"]')?.textContent).toBe("Ruler Aeloria");
  });

  it("derives the faction column from faction membership", () => {
    const character = Characters.add({ name: "Bran", culture: 1, birth: 950 });
    pack.factions = [addFaction(1, { name: "Wayfarers", memberIds: [character.i] })];

    CharactersEditor.open();

    expect(document.querySelector("#charactersBodySection")?.innerHTML).toContain("Wayfarers");
    expect(Characters.get(character.i)).not.toHaveProperty("factionId");
  });

  it("removes a character from the table and restores it", () => {
    const character = Characters.add({ name: "Bran", culture: 1, birth: 950 });
    CharactersEditor.open();
    showAllStatuses();

    document.querySelector<HTMLElement>(`#characterRow-${character.i} [data-action="remove"]`)?.click();
    document.querySelector<HTMLButtonElement>(".dialog-buttonset > button")?.click();
    expect(Characters.get(character.i)?.removed).toBe(true);

    CharactersEditor.open();
    showAllStatuses();
    const row = document.querySelector<HTMLElement>(`#characterRow-${character.i}`)!;
    expect(row.classList.contains("removed")).toBe(true);
    row.querySelector<HTMLElement>('[data-action="restore"]')?.click();

    expect(Characters.get(character.i)?.removed).toBe(false);
  });

  it("promotes a character, edits dice and attributes, and adds a relation", () => {
    const character = Characters.add({ name: "Bran", culture: 1, birth: 950, manual: true });
    openCharacterDetails(character.i);

    document.querySelector<HTMLElement>("#promoteCharacterButton")?.click();
    expect(Characters.get(character.i)?.hero).toBeDefined();

    const dialog = document.querySelector("#characterDetailsDialog")!;
    expect(dialog.querySelector('[data-char-tab="hero"]')?.classList.contains("astral-tabs__tab--active")).toBe(true);
    expect(dialog.querySelector('[data-char-panel="hero"]')?.hasAttribute("hidden")).toBe(false);
    expect(dialog.querySelector("#promoteCharacterButton")).toBeNull();

    const might = document.querySelector<HTMLInputElement>('[data-attr="might"]')!;
    might.value = "2";
    const strike = document.querySelector<HTMLSelectElement>('[data-action="strike"]')!;
    strike.value = "d12";

    document.querySelector<HTMLSelectElement>("#newRelationKind")!.value = "factions";
    document.querySelector<HTMLSelectElement>("#newRelationTarget")!.value = "1";
    document.querySelector<HTMLSelectElement>("#newRelationTier")!.value = "Ally";
    document.querySelector<HTMLElement>("#addRelationButton")?.click();
    document.querySelector<HTMLElement>("#saveCharacterButton")?.click();

    const saved = Characters.get(character.i)!;
    expect(saved.hero?.attributes.might).toBe(2);
    expect(saved.hero?.actions.strike).toBe("d12");
    expect(saved.relations?.factions?.[1]).toBe("Ally");

    const { json, snapshotRecords } = serializeHistory(pack.history, 0);
    const loaded = parseHistory(json, snapshotRecords, 0);
    expect(loaded.figures?.[0]?.hero?.attributes.might).toBe(2);
    expect(loaded.figures?.[0]?.hero?.actions.strike).toBe("d12");
  });

  it("selects an archetype and rerolls the hero's stats from it", () => {
    const character = Characters.add({
      name: "Mara",
      culture: 1,
      birth: 940,
      hero: true,
      archetype: "freeblade",
      manual: true
    });
    openCharacterDetails(character.i);

    const select = document.querySelector<HTMLSelectElement>("#characterArchetype")!;
    expect(select.value).toBe("freeblade");
    select.value = "warden";
    document.querySelector<HTMLElement>("#rerollHeroButton")!.click();

    const hero = Characters.get(character.i)!.hero!;
    const start = heroStartingPackage("warden");
    expect(hero.archetype).toBe("warden");
    const allowed = HERO_ATTRIBUTE_SPREADS.map(spread => [...spread].sort((a, b) => a - b));
    const values = Object.values(hero.attributes).sort((a, b) => a - b);
    expect(allowed.some(spread => spread.every((value, index) => value === values[index]))).toBe(true);
    expect(hero.actions).toEqual(start.actions);
    expect(hero.abilities).toEqual([start.ability]);
  });

  it("gives a new hero full Resolve and Stamina from its archetype", () => {
    const character = Characters.add({
      name: "Mara",
      culture: 1,
      birth: 940,
      hero: true,
      archetype: "warden",
      manual: true
    });
    expect(character.hero?.condition?.resolve).toBeGreaterThan(0);
    expect(character.hero?.condition?.stamina).toBeGreaterThan(0);

    openCharacterDetails(character.i);
    const resolve = document.querySelector<HTMLInputElement>("#heroResolve")!;
    const stamina = document.querySelector<HTMLInputElement>("#heroStamina")!;
    expect(Number(resolve.value)).toBeGreaterThan(0);
    expect(Number(stamina.value)).toBeGreaterThan(0);
  });

  it("edits a character's location as a burg or marker pairing", () => {
    pack.burgs = [{ i: 0 }, { i: 1, name: "Aelor", cell: 12 }] as unknown as typeof pack.burgs;
    pack.markers = [
      { i: 0, type: "ruins", icon: "ruins", x: 0, y: 0, cell: 33, name: "Old Barrow" }
    ] as unknown as typeof pack.markers;

    const character = Characters.add({ name: "Mara", culture: 1, birth: 940, manual: true });
    openCharacterDetails(character.i);

    const kind = document.querySelector<HTMLSelectElement>("#characterLocationKind")!;
    const target = document.querySelector<HTMLSelectElement>("#characterLocationTarget")!;
    expect(kind.value).toBe("none");
    expect(target.disabled).toBe(true);

    kind.value = "marker";
    kind.dispatchEvent(new Event("change"));
    expect(target.disabled).toBe(false);
    expect([...target.options].map(option => option.textContent)).toContain("Old Barrow");

    target.value = "33";
    document.querySelector<HTMLElement>("#saveCharacterButton")!.click();
    expect(Characters.get(character.i)?.cell).toBe(33);

    openCharacterDetails(character.i);
    expect(document.querySelector<HTMLSelectElement>("#characterLocationKind")!.value).toBe("marker");
    expect(document.querySelector<HTMLSelectElement>("#characterLocationTarget")!.value).toBe("33");

    const burgKind = document.querySelector<HTMLSelectElement>("#characterLocationKind")!;
    const burgTarget = document.querySelector<HTMLSelectElement>("#characterLocationTarget")!;
    burgKind.value = "burg";
    burgKind.dispatchEvent(new Event("change"));
    burgTarget.value = "12";
    document.querySelector<HTMLElement>("#saveCharacterButton")!.click();

    expect(Characters.get(character.i)?.cell).toBe(12);
  });

  it("strips delve and uses native checkboxes and table-wrapped header for AC styling", () => {
    const character = Characters.add({ name: "Mara", culture: 1, birth: 940, hero: true, manual: true });
    openCharacterDetails(character.i);

    expect(document.querySelector("#delveCharacterButton")).toBeNull();
    expect(document.querySelector("#characterManual")?.classList.contains("native")).toBe(true);
    expect(document.querySelector("#characterLock")?.classList.contains("native")).toBe(true);

    CharactersEditor.open();
    expect(document.querySelector("#charactersBodySection.table #charactersEditorHeader")).not.toBeNull();
  });

  it("lays the hero stats out in rows without Push or progression fields", () => {
    const character = Characters.add({ name: "Mara", culture: 1, birth: 940, hero: true, manual: true });
    openCharacterDetails(character.i);

    const dialog = document.querySelector("#characterDetailsDialog")!;
    for (const id of ["heroPush", "heroAppliedLevel", "heroPendingChoices", "heroPicks"])
      expect(dialog.querySelector(`#${id}`)).toBeNull();

    const at = (markup: string) => dialog.innerHTML.indexOf(markup);
    expect(at('id="characterArchetype"')).toBeLessThan(at('id="heroXp"'));
    expect(at('id="heroXp"')).toBeLessThan(at('data-attr="might"'));
    expect(at('data-attr="might"')).toBeLessThan(at('data-action="strike"'));
    expect(at('data-action="survive"')).toBeLessThan(at('data-action="investigate"'));
  });

  it("imports CSV rows and round-trips the exported shape", () => {
    const character = Characters.add({ name: "Bran", culture: 1, birth: 950, manual: true });
    const header = CHARACTER_CSV_COLUMNS.join(",");
    const row = [character.i, "Bran the Bold", 1, 950, "", "", "", "active", "", "", "", "brave", "note"];

    expect(importCharacterCsv(`${header}\n${row.join(",")}`)).toEqual({ updated: 1, added: 0, skipped: 0 });
    expect(Characters.get(character.i)?.name).toBe("Bran the Bold");

    const rows = characterCsvRows(Characters.all());
    expect(rows[0]).toHaveLength(CHARACTER_CSV_COLUMNS.length);
    expect(rows[0]?.[1]).toBe("Bran the Bold");
  });

  it("selects alignment and rerolls the combined virtues and vices from the row", () => {
    const character = Characters.add({
      name: "Bran",
      culture: 1,
      birth: 950,
      alignment: "lawful",
      virtues: ["just"],
      vices: ["proud"],
      manual: true
    });
    CharactersEditor.open();
    showAllStatuses();

    const row = document.querySelector(`#characterRow-${character.i}`)!;
    const select = row.querySelector<HTMLSelectElement>('[data-action="alignment"]')!;
    expect(select.value).toBe("lawful");
    expect(row.querySelector('[data-col="traits"]')?.textContent).toContain("just, proud");

    select.value = "good";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    expect(Characters.get(character.i)?.alignment).toBe("good");

    row.querySelector('[data-action="reroll-traits"]')!.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const updated = Characters.get(character.i)!;
    expect(updated.alignment).toBe("good");
    const counts = TRAIT_COUNTS.good;
    expect(updated.virtues).toHaveLength(counts.virtues);
    expect(updated.vices).toHaveLength(counts.vices);
  });

  it("shows power tiers in the table and edits them on the sheet under a powers pack", () => {
    const plain = Characters.add({ name: "Bran", culture: 1, birth: 950, manual: true });
    openCharacterDetails(plain.i);
    expect(document.querySelector("#characterPowerTier")).toBeNull();

    (globalThis.options as { generation?: { setting?: string } }).generation = { setting: "cosmicSupers" };
    const tiered = Characters.add({ name: "Vex", culture: 1, birth: 980, manual: true, powerTier: 4 });

    CharactersEditor.open();
    showAllStatuses();
    const row = document.querySelector(`#characterRow-${tiered.i}`)!;
    expect(row.querySelector('[data-col="tier"]')?.textContent).toContain("Galactic");
    expect(document.querySelector(`#characterRow-${plain.i} [data-col="tier"]`)?.textContent).toContain("—");

    openCharacterDetails(tiered.i);
    const select = document.querySelector<HTMLSelectElement>("#characterPowerTier")!;
    expect(select.value).toBe("4");
    expect(document.querySelector("#characterPowerReadsAs")?.textContent).toContain("a fleet");
    expect(document.querySelector("[data-sheet-tier]")?.textContent).toContain("Galactic");

    select.value = "5";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.querySelector("#characterPowerReadsAs")?.textContent).toContain("outweighs a fleet");
    expect(document.querySelector("[data-sheet-tier]")?.textContent).toContain("Cosmic");
    document.querySelector<HTMLButtonElement>("#saveCharacterButton")!.click();
    expect(Characters.get(tiered.i)?.powerTier).toBe(5);

    openCharacterDetails(tiered.i);
    const cleared = document.querySelector<HTMLSelectElement>("#characterPowerTier")!;
    cleared.value = "0";
    cleared.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.querySelector("[data-sheet-tier]")?.hasAttribute("hidden")).toBe(true);
    document.querySelector<HTMLButtonElement>("#saveCharacterButton")!.click();
    expect(Characters.get(tiered.i)?.powerTier).toBeUndefined();
  });

  it("lists the granting relics a character wields on the sheet", () => {
    (globalThis.options as any).generation = { setting: "cosmicSupers" };
    const character = Characters.add({ name: "Nerath", culture: 1, birth: 950, manual: true, powerTier: 1 });
    pack.history!.relics = [
      {
        i: 1,
        name: "The Crown of Dawn",
        kind: "crown",
        at: { cell: 0 },
        grantsTier: 4,
        holder: { kind: "figure", id: character.i }
      },
      { i: 2, name: "The Quiet Orb", kind: "orb", at: { cell: 0 }, grantsTier: 5, holder: { kind: "state", id: 1 } },
      { i: 3, name: "A Plain Ledger", kind: "ledger", at: { cell: 0 }, holder: { kind: "figure", id: character.i } }
    ];
    openCharacterDetails(character.i);
    const wields = document.querySelector("#characterWieldedRelics")?.textContent ?? "";
    expect(wields).toContain("The Crown of Dawn (Galactic)");
    expect(wields).not.toContain("Quiet Orb");
    expect(wields).not.toContain("Plain Ledger");
  });

  it("renders tabbed Profile and Roles & Ties, shows alignment traits, and omits Hero/Villain tabs for background characters", () => {
    const character = Characters.add({
      name: "Bran",
      culture: 1,
      birth: 950,
      alignment: "lawful",
      virtues: ["just"],
      vices: ["proud"],
      manual: true,
      roles: [{ type: "ruler", target: { kind: "state", id: 1 }, from: 900 }],
      relations: { factions: { 1: "Ally" } }
    });
    openCharacterDetails(character.i);

    const dialog = document.querySelector("#characterDetailsDialog")!;
    const tabs = [...dialog.querySelectorAll<HTMLButtonElement>("[data-char-tab]")].map(btn => btn.dataset.charTab);
    expect(tabs).toEqual(["profile", "relations"]);
    expect(dialog.querySelector('[data-char-panel="profile"]')?.hasAttribute("hidden")).toBe(false);
    expect(dialog.querySelector('[data-char-panel="relations"]')?.hasAttribute("hidden")).toBe(true);

    expect(dialog.querySelector<HTMLSelectElement>("#characterAlignment")?.value).toBe("lawful");
    expect(dialog.querySelector("#characterTraitsBox")?.textContent).toContain("just");
    expect(dialog.querySelector("#characterTraitsBox")?.textContent).toContain("proud");

    dialog.querySelector<HTMLButtonElement>('[data-char-tab="relations"]')?.click();
    expect(dialog.querySelector('[data-char-panel="profile"]')?.hasAttribute("hidden")).toBe(true);
    expect(dialog.querySelector('[data-char-panel="relations"]')?.hasAttribute("hidden")).toBe(false);

    expect(dialog.querySelector("#characterRolesRows")?.tagName).toBe("TBODY");
    expect(dialog.querySelector("#characterRelationsRows")?.tagName).toBe("TBODY");
    expect(dialog.querySelector("#characterRolesRows tr")).not.toBeNull();
    expect(dialog.querySelector("#characterRelationsRows")?.textContent).toContain("Wayfarers");

    const promote = dialog.querySelector("#promoteCharacterButton")!;
    expect(promote.nextElementSibling?.id).toBe("saveCharacterButton");
    expect(dialog.querySelector('label[for="newRelationKind"]')).toBeNull();

    const captions = [...dialog.querySelectorAll('[data-char-panel="relations"] .astral-caption')].map(
      el => el.textContent
    );
    expect(captions.indexOf("Roles")).toBeLessThan(captions.indexOf("Relations"));

    // Editing name before promoting preserves the unsaved name across in-place re-render
    const nameInput = dialog.querySelector<HTMLInputElement>("#characterName")!;
    nameInput.value = "Bran Updated";
    dialog.querySelector<HTMLButtonElement>("#rerollCharacterTraitsButton")?.click();
    const rolledAlignment = dialog.querySelector<HTMLSelectElement>("#characterAlignment")!.value as
      | "good"
      | "lawful"
      | "neutral"
      | "chaotic"
      | "evil";
    expect(rolledAlignment).toBe("lawful");

    document.querySelector<HTMLElement>("#saveCharacterButton")?.click();
    const saved = Characters.get(character.i)!;
    expect(saved.name).toBe("Bran Updated");
    expect(saved.alignment).toBe("lawful");
    expect(saved.virtues).toHaveLength(TRAIT_COUNTS.lawful.virtues);
    expect(saved.vices).toHaveLength(TRAIT_COUNTS.lawful.vices);
  });

  it("preserves unsaved profile edits when promoting to hero in-place", () => {
    const character = Characters.add({ name: "Bran", culture: 1, birth: 950, manual: true });
    openCharacterDetails(character.i);

    const dialog = document.querySelector("#characterDetailsDialog")!;
    dialog.querySelector<HTMLInputElement>("#characterName")!.value = "Ser Bran";
    dialog.querySelector<HTMLElement>("#promoteCharacterButton")?.click();

    expect(dialog.querySelector<HTMLInputElement>("#characterName")?.value).toBe("Ser Bran");
    expect(dialog.querySelector('[data-char-tab="hero"]')?.classList.contains("astral-tabs__tab--active")).toBe(true);
    dialog.querySelector<HTMLElement>("#saveCharacterButton")?.click();
    expect(Characters.get(character.i)?.name).toBe("Ser Bran");
    expect(Characters.get(character.i)?.hero).toBeDefined();
  });

  it("switches a hero sheet between Astral and FATE without losing either sheet", () => {
    const character = Characters.add({
      name: "Kaelen",
      culture: 1,
      birth: 940,
      hero: true,
      archetype: "warden",
      manual: true
    });
    openCharacterDetails(character.i);

    const dialog = document.querySelector("#characterDetailsDialog")!;
    dialog.querySelector<HTMLInputElement>('[data-attr="might"]')!.value = "2";
    const pill = dialog.querySelector<HTMLButtonElement>(".ruleSystemPill")!;
    expect(pill.textContent).toContain("Astral");
    expect(pill.classList.contains("ruleSystem--astral")).toBe(true);

    dialog.querySelector<HTMLButtonElement>('[data-action="toggle-rule-menu"]')!.click();
    dialog.querySelector<HTMLButtonElement>('[data-rule-system="fate"]')!.click();

    expect(options.map.ruleSystem).toBe("fate");
    expect(dialog.querySelector(".ruleSystemPill")?.textContent).toContain("FATE");
    expect(dialog.querySelector("[data-sheet-level]")?.textContent).toContain("FATE");
    expect(dialog.querySelector(".fateBody")).not.toBeNull();

    dialog.querySelector<HTMLButtonElement>('[data-fate-action="add-aspect"]')!.click();
    const aspectInput = dialog.querySelector<HTMLInputElement>(".fateAspectInput")!;
    aspectInput.value = "Oathbound Void Knight";
    aspectInput.dispatchEvent(new Event("change", { bubbles: true }));

    dialog.querySelector<HTMLButtonElement>('[data-fate-action="toggle-stress"][data-index="0"]')!.click();

    // Switch back to Astral and confirm both edits remain intact
    dialog.querySelector<HTMLButtonElement>('[data-action="toggle-rule-menu"]')!.click();
    dialog.querySelector<HTMLButtonElement>('[data-rule-system="pathfinder"]')!.click();
    expect(dialog.querySelector<HTMLInputElement>('[data-attr="might"]')?.value).toBe("2");

    dialog.querySelector<HTMLElement>("#saveCharacterButton")?.click();
    const saved = Characters.get(character.i)!;
    expect(saved.hero?.attributes.might).toBe(2);
    expect(saved.fateHero?.aspects).toEqual(["Oathbound Void Knight"]);
    expect(saved.fateHero?.stress.filled[0]).toBe(true);

    const { json, snapshotRecords } = serializeHistory(pack.history, 0);
    const loaded = parseHistory(json, snapshotRecords, 0);
    expect(loaded.figures?.[0]?.fateHero?.aspects).toEqual(["Oathbound Void Knight"]);
  });

  it("renders a Villain tab with scheme card and actions when the character leads a scheme", () => {
    const villain = Characters.add({ name: "Nerath", culture: 1, birth: 900, manual: true });
    pack.history!.schemes = [
      {
        i: 7,
        goal: "divine_ascension",
        mastermind: { kind: "faction", id: 1 },
        villainFigure: villain.i,
        template: "holy_crusade",
        secrecy: 45,
        steps: [
          { verb: "research_lore", targets: [{ kind: "burg", id: 1 }], status: "active", progress: 2, attempts: 1 }
        ],
        status: "active",
        startedYear: 990
      }
    ] satisfies Scheme[];

    openCharacterDetails(villain.i);
    const dialog = document.querySelector("#characterDetailsDialog")!;
    expect(dialog.querySelector("[data-sheet-villain]")?.textContent).toContain("Villain");
    const villainTab = dialog.querySelector<HTMLButtonElement>('[data-char-tab="villain"]')!;
    expect(villainTab).not.toBeNull();

    villainTab.click();
    const panel = dialog.querySelector<HTMLElement>('[data-char-panel="villain"]')!;
    expect(panel.hidden).toBe(false);
    expect(panel.textContent).toContain("Divine Ascension");
    expect(panel.textContent).toContain("Holy Crusade");
    expect(panel.textContent).toContain("Research lore");

    panel.querySelector<HTMLButtonElement>('[data-god="scheme-expose"]')!.click();
    expect(pack.history!.schemes![0]!.exposed).toBe(true);
    expect(panel.textContent).toContain("Exposed");

    panel.querySelector<HTMLButtonElement>('[data-god="scheme-abort"]')!.click();
    expect(pack.history!.schemes![0]!.status).toBe("collapsed");
  });
});
