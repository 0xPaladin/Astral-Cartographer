import { describe, expect, it } from "vitest";
import { MARKER_IMPACTS } from "@/data/markers";
import { SETTING_PACKS, SYSTEM_SETTING_PACKS } from "@/data/settings";
import { Icons } from "@/model/icons";
import { Markers } from "@/model/story/markers-generator";
import {
  ANOMALY_FAMILIES,
  astralLegend,
  MARKER_READINGS,
  readingOf,
  resolveAstralLegend,
  resolveMarkerFamily,
  resolveMarkerReading,
  resolveMarkerTitle
} from "./astral-markers";

describe("astral marker readings", () => {
  // the cold transform of the markers generator can outlast the default budget under load
  it("covers every default marker config type", async () => {
    await import("@/model/story/markers-generator");
    const types = Markers.getConfig().map(entry => entry.type);
    expect(types.length).toBeGreaterThan(30);
    expect(types.filter(type => !MARKER_READINGS[type])).toEqual([]);
  }, 60000);

  it("gives every reading a name and an icon that resolves to a glyph", () => {
    for (const [type, { reading, icon }] of Object.entries(MARKER_READINGS)) {
      expect(reading.trim(), type).not.toBe("");
      expect(Icons.reference(icon), type).toMatch(/^glyph-/);
    }
  });

  it("reads a known type and leaves an unknown one alone", () => {
    expect(readingOf("dungeons")?.reading).toBe("derelicts");
    expect(readingOf("volcano")).toBeUndefined();
    expect(readingOf(undefined)).toBeUndefined();
  });
});

describe("astral marker legends", () => {
  it("has a legend family for every reading", () => {
    expect(Object.keys(MARKER_READINGS).filter(type => !ANOMALY_FAMILIES[type])).toEqual([]);
  });

  it("writes a stable legend from two seeded picks", () => {
    for (const type of Object.keys(MARKER_READINGS)) {
      const legend = astralLegend(type, `${type}|seed`);
      expect(legend, type).toBeTruthy();
      expect(astralLegend(type, `${type}|seed`), type).toBe(legend); // same marker, same legend
    }
    expect(astralLegend("volcano", "seed")).toBeUndefined();
  });

  it("varies across markers within a family", () => {
    const legends = new Set(Array.from({ length: 24 }, (_, i) => astralLegend("ruins", `marker|${i}`)));
    expect(legends.size).toBeGreaterThan(1);
  });

  it("applies SettingPack marker overrides (reading, icon, family, names, and token interpolation)", () => {
    const prevMarkers = SETTING_PACKS.astralTrek.markers;
    SETTING_PACKS.astralTrek.markers = {
      types: {
        dungeons: {
          reading: "Science Hulk",
          icon: "🔭",
          family: "relics",
          names: ["{state} Telemetry Hulk", "{burg} Relay Wreck"],
          leads: ["{state} sensors flagged this derelict near {burg}."],
          codas: ["Survey crews recover {good} samples from the hull."]
        }
      },
      families: {
        relics: {
          leads: ["A precursor vault circles a quiet star."]
        }
      }
    };
    try {
      expect(resolveMarkerReading("dungeons", "astralTrek")).toEqual({ reading: "Science Hulk", icon: "🔭" });
      expect(resolveMarkerFamily("dungeons", "astralTrek")).toBe("relics");
      const title = resolveMarkerTitle("dungeons", "seed-1", "astralTrek", { state: "Vega", burg: "Altair" });
      expect(title).toMatch(/Vega Telemetry Hulk|Altair Relay Wreck/);
      const legend = resolveAstralLegend("dungeons", "seed-1", "astralTrek", {
        state: "Vega",
        burg: "Altair",
        good: "exotic crystals"
      });
      expect(legend).toBe(
        "Vega sensors flagged this derelict near Altair. Survey crews recover exotic crystals samples from the hull."
      );
      // Family-level override applies when type override omits leads/codas
      const ruinsLegend = resolveAstralLegend("ruins", "seed-2", "astralTrek");
      expect(ruinsLegend).toContain("A precursor vault circles a quiet star.");
    } finally {
      SETTING_PACKS.astralTrek.markers = prevMarkers;
    }
  });

  it("includes all six Phase 2 sci-fi marker types across config, readings, impacts, and families", async () => {
    await import("@/model/story/markers-generator");
    const phase2Types = [
      "listening-array",
      "sleeper-ark",
      "quarantine-buoy",
      "dyson-fragment",
      "warp-storm",
      "conduit-anchor"
    ];
    const configByType = new Map(Markers.getConfig().map(entry => [entry.type, entry]));
    for (const type of phase2Types) {
      expect(configByType.get(type)?.multiplier, type).toBe(0);
      expect(MARKER_READINGS[type]?.reading, type).toBeTruthy();
      expect(ANOMALY_FAMILIES[type], type).toBeTruthy();
      expect(MARKER_IMPACTS[type], type).toBeDefined();
    }
  });

  it("validates every sci-fi setting pack marker profile resolves valid icons, titles, and legends", () => {
    const scifiPacks = Object.values({ ...SETTING_PACKS, ...SYSTEM_SETTING_PACKS }).filter(pack => pack.sciFi);
    expect(scifiPacks.length).toBeGreaterThanOrEqual(6);
    const knownFamilies = new Set(Object.values(ANOMALY_FAMILIES));

    for (const pack of scifiPacks) {
      expect(pack.markers, pack.id).toBeDefined();
      for (const familyKey of Object.keys(pack.markers?.families ?? {})) {
        const referencedByType = Object.values(pack.markers?.types ?? {}).some(ov => ov.family === familyKey);
        expect(knownFamilies.has(familyKey) || referencedByType, `${pack.id}:family:${familyKey}`).toBe(true);
      }
      for (const [type, ov] of Object.entries(pack.markers?.types ?? {})) {
        expect(MARKER_READINGS[type], `${pack.id}:${type}`).toBeDefined();
        const reading = resolveMarkerReading(type, pack.id);
        expect(reading?.reading.trim(), `${pack.id}:${type}`).toBeTruthy();
        if (ov.icon) expect(Icons.reference(ov.icon), `${pack.id}:${type}`).toMatch(/^glyph-/);
        if (ov.names?.length) {
          expect(resolveMarkerTitle(type, "seed-check", pack.id, { state: "Alpha", burg: "Beta" })).toBeTruthy();
        }
        if (ov.multiplier !== 0) {
          expect(resolveAstralLegend(type, "seed-check", pack.id, { state: "Alpha", burg: "Beta" })).toBeTruthy();
        }
      }
    }
  });

  it("produces deterministic setting legends and distinct prose across settings", () => {
    const trekA = resolveAstralLegend("warp-storm", "42|Tempest", "astralTrek", { state: "Andoria" });
    const trekB = resolveAstralLegend("warp-storm", "42|Tempest", "astralTrek", { state: "Andoria" });
    expect(trekA).toBeTruthy();
    expect(trekA).toBe(trekB);

    const grimA = resolveAstralLegend("warp-storm", "42|Tempest", "grimdark", { state: "Cadia" });
    const grimB = resolveAstralLegend("warp-storm", "42|Tempest", "grimdark", { state: "Cadia" });
    expect(grimA).toBeTruthy();
    expect(grimA).toBe(grimB);
    expect(grimA).not.toBe(trekA);
  });
});
