import { describe, expect, it } from "vitest";
import { resolveOrganizationArchetype } from "@/data/settings";
import type { Faction, FactionYieldBreakdown } from "@/types/factions";
import { organizationOverviewColumns, renderOrganizationOverviewRow } from "./organization-overview";

const breakdown = {
  mode: "market",
  scale: 10,
  downtime: {},
  dailyIncome: 0,
  headcount: 0,
  buildingCount: 0,
  roomCount: 0,
  corruption: 0,
  stability: 0.5
} as unknown as FactionYieldBreakdown;

function faction(overrides: Partial<Faction> = {}): Faction {
  return {
    i: 1,
    name: "Test Org",
    category: "commercial",
    type: "megacorp",
    allegiance: "autonomous",
    alignment: "neutral",
    color: "#ffaa00",
    icon: "★",
    culture: 1,
    foundedYear: 1000,
    memberIds: [],
    values: [],
    expansionism: 1,
    expansionScope: "state",
    sovereignAmbition: false,
    hq: { cell: 1, fortified: false, secrecy: 0 },
    outposts: [],
    treasury: 0,
    influence: 50,
    stateRelations: {},
    factionRelations: {},
    agenda: null,
    seasonsActive: 0,
    ...overrides
  } as Faction;
}

describe("shared organization overview table", () => {
  it("renders the same column cells as the shared column definitions", () => {
    globalThis.pack = { burgs: [] } as never;
    for (const includeParent of [false, true]) {
      const columns = organizationOverviewColumns(includeParent);
      const html = renderOrganizationOverviewRow(faction(), breakdown, {
        parentHtml: includeParent ? "Parent Org" : undefined
      });
      const dataCols = [...html.matchAll(/data-col="([^"]+)"/g)].map(match => match[1]);
      expect(dataCols).toEqual(columns.map(column => column.key));
    }
  });

  it("omits rooms and Take 10 columns and keeps branches read-only", () => {
    globalThis.pack = { burgs: [] } as never;
    const keys = organizationOverviewColumns().map(column => column.key);
    expect(keys).not.toContain("rooms");
    expect(keys).not.toContain("income");
    const html = renderOrganizationOverviewRow(faction({ outposts: [{ burgId: 2 }] as never }), breakdown);
    const branches = html.match(/<span[^>]*data-col="outposts"[^>]*>/)?.[0] ?? "";
    expect(branches).toContain("badge");
    expect(branches).not.toContain("data-action");
    expect(branches).not.toContain("pointer");
  });

  it("uses the active setting's category labels in row selects", () => {
    globalThis.pack = { burgs: [] } as never;
    const html = renderOrganizationOverviewRow(faction({ category: "political" }), breakdown, {
      settingId: "astralImperium"
    });
    expect(html).toContain("Great House");
  });

  it("falls back to the resolved archetype icon and label for existing rows", () => {
    globalThis.pack = { burgs: [] } as never;
    const archetype = resolveOrganizationArchetype("megacorp", "verse")!;
    const html = renderOrganizationOverviewRow(faction({ type: "megacorp", icon: "" }), breakdown, {
      settingId: "verse"
    });
    expect(html).toContain(archetype.icon);
    expect(html).toContain(archetype.name);
  });

  it("keeps the current category selectable even when a setting hides every archetype", () => {
    globalThis.pack = { burgs: [] } as never;
    const html = renderOrganizationOverviewRow(faction({ category: "commercial" }), breakdown, {
      categoryOptions: []
    });
    expect(html).toContain('<option value="commercial" selected>Commercial</option>');
  });
});
