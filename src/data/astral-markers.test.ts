import { describe, expect, it } from "vitest";
import { SETTING_PACKS } from "@/data/settings";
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
});
