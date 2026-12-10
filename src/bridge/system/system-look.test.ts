import { afterEach, describe, expect, it, vi } from "vitest";
import type { Planet } from "@/model/physical/astral-system/planet";
import type { CelestialBody } from "@/model/system/solar-system";
import type { PlanetaryArchetype } from "@/types/planetary";
import { gasGiantColorsFor } from "./gas-giant-material";
import {
  archetypeLabel,
  bodySwatchColor,
  gasGiantVariantFor,
  hasRings,
  isGiantBody,
  mixColor,
  paintGasGiantDisc,
  projectEquirectToNaturalEarth1,
  projectEquirectToOrthographic,
  shadeColor,
  skinPalette,
  starColor
} from "./system-look";

function makeBody(archetype: PlanetaryArchetype | "gas_giant", extra: Partial<CelestialBody> = {}): CelestialBody {
  const planet = {
    kind: "planet",
    parentSeed: null,
    seed: "s/0",
    i: 0,
    orbit: 1,
    eccentricity: 0.01,
    minorAxis: 1,
    insolation: 1,
    rmin: 0.9,
    rmax: 1.1,
    type: "rocky",
    radius: 6371,
    density: 5.5,
    hydrographics: 50,
    atmosphere: "Breathable",
    color: "#336699",
    orbits: [],
    moons: [],
    moonHI: [],
    HI: 1,
    description: "earthlike",
    g: "1.00",
    albedo: 0.2,
    tempC: "10.0",
    temp: "temperate"
  } as Planet;
  return {
    id: "planet-0",
    name: "Test I",
    kind: "planet",
    parentId: null,
    archetype,
    astro: planet,
    orbit: { semiMajorAxisAU: 1, eccentricity: 0.01, angleRad: 0, periodDays: 300 },
    colonizable: archetype !== "gas_giant",
    materialized: false,
    ...extra
  };
}

describe("system-look", () => {
  it("maps an archetype to its painter palette", () => {
    expect(skinPalette("lunar")).toBe("grey");
    expect(skinPalette("martian")).toBe("arid");
    expect(skinPalette("icy_moon")).toBe("frozen");
    expect(skinPalette("titan")).toBe("alien");
    expect(skinPalette("volcanic")).toBe("volcanic");
  });

  it("gives every body a distinct placeholder colour", () => {
    expect(bodySwatchColor(makeBody("terran"))).toBe("#336699");
    expect(bodySwatchColor(makeBody("lunar"))).not.toBe(bodySwatchColor(makeBody("martian")));
    expect(bodySwatchColor(makeBody("gas_giant"))).toBe("#7f9fc4");

    const arrayColor = makeBody("terran");
    (arrayColor.astro as Planet).color = ["#112233", "#445566"];
    expect(bodySwatchColor(arrayColor)).toBe("#3a75a4");
  });

  it("rings giants, Saturn, and every second planet", () => {
    expect(hasRings(makeBody("gas_giant", { id: "planet-1" }))).toBe(true);
    expect(hasRings(makeBody("lunar", { id: "planet-2" }))).toBe(false);
    expect(hasRings(makeBody("lunar", { id: "planet-3" }))).toBe(true);
    expect(hasRings(makeBody("lunar", { id: "saturn" }))).toBe(true);
    expect(hasRings(makeBody("lunar", { id: "planet-0", kind: "moon" }))).toBe(false);
  });

  it("shades and blends hex colours for disc art", () => {
    expect(shadeColor("#808080", 0.5)).toBe("#c0c0c0"); // halfway to white
    expect(shadeColor("#808080", -0.5)).toBe("#404040"); // halfway to black
    expect(shadeColor("#f00", 1)).toBe("#ffffff"); // short form expands
    expect(shadeColor("not-a-color", 0.5)).toBe("not-a-color"); // passthrough
    expect(mixColor("#000000", "#ffffff", 0.25)).toBe("#404040");
    expect(mixColor("#112233", "#ffffff", 0)).toBe("#112233");
  });

  it("labels a Neptune-like body as an ice giant", () => {
    const neptune = makeBody("martian");
    (neptune.astro as Planet).subtype = "Neptune-like";
    expect(archetypeLabel(neptune)).toBe("Ice giant");
    expect(archetypeLabel(makeBody("lunar"))).toBe("Lunar");
  });

  it("takes the star's colour from its spectral class", () => {
    expect(starColor("M")).toBe("rgb(255,64,0)");
    expect(starColor(undefined)).toBe(starColor("G"));
  });

  describe("orthographic & gas-giant disc painting", () => {
    const origDocument = globalThis.document;
    afterEach(() => {
      if (origDocument) {
        (globalThis as { document?: unknown }).document = origDocument;
      } else {
        delete (globalThis as { document?: unknown }).document;
      }
      vi.restoreAllMocks();
    });

    function installSoftwareCanvas() {
      const makeCanvas = () => {
        let w = 0;
        let h = 0;
        let store = new Uint8ClampedArray(new ArrayBuffer(0));
        const ctx = {
          createImageData: (cw: number, ch: number) => ({
            width: cw,
            height: ch,
            data: new Uint8ClampedArray(new ArrayBuffer(cw * ch * 4))
          }),
          getImageData: () => ({ width: w, height: h, data: store }),
          putImageData: (img: { data: Uint8ClampedArray<ArrayBuffer> }) => {
            store = img.data;
          }
        };
        return {
          get width() {
            return w;
          },
          set width(v: number) {
            w = v;
            store = new Uint8ClampedArray(new ArrayBuffer(Math.max(0, w * h * 4)));
          },
          get height() {
            return h;
          },
          set height(v: number) {
            h = v;
            store = new Uint8ClampedArray(new ArrayBuffer(Math.max(0, w * h * 4)));
          },
          getContext: () => ctx,
          _pixels: () => store
        } as unknown as HTMLCanvasElement & { _pixels: () => Uint8ClampedArray };
      };
      (globalThis as { document?: unknown }).document = { createElement: () => makeCanvas() };
      return makeCanvas;
    }

    it("projects a 2:1 equirectangular canvas onto an orthographic hemisphere with transparent corners", () => {
      const makeCanvas = installSoftwareCanvas();
      const src = makeCanvas();
      src.width = 64;
      src.height = 32;
      const srcCtx = src.getContext("2d")!;
      const img = srcCtx.createImageData(64, 32);
      // Paint west hemisphere (lon < 0) red and east hemisphere (lon >= 0) blue.
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 64; x++) {
          const o = 4 * (y * 64 + x);
          img.data[o] = x < 32 ? 220 : 20;
          img.data[o + 1] = 40;
          img.data[o + 2] = x < 32 ? 20 : 220;
          img.data[o + 3] = 255;
        }
      }
      srcCtx.putImageData(img, 0, 0);

      const disc = projectEquirectToOrthographic(src, 32, { centerLonDeg: 0, tiltDeg: 0 }) as HTMLCanvasElement & {
        _pixels: () => Uint8ClampedArray;
      };
      const px = disc._pixels();
      expect(disc.width).toBe(32);
      expect(disc.height).toBe(32);
      // Corner is outside the sphere.
      expect(px[3]).toBe(0);
      // Left-of-center faces west (red); right-of-center faces east (blue).
      const leftIdx = 4 * (16 * 32 + 10);
      const rightIdx = 4 * (16 * 32 + 21);
      expect(px[leftIdx + 3]).toBe(255);
      expect(px[leftIdx]!).toBeGreaterThan(px[leftIdx + 2]!);
      expect(px[rightIdx + 3]).toBe(255);
      expect(px[rightIdx + 2]!).toBeGreaterThan(px[rightIdx]!);
    });

    it("projects a 2:1 equirectangular canvas onto a Natural Earth 1 oval with transparent corners", () => {
      const makeCanvas = installSoftwareCanvas();
      const src = makeCanvas();
      src.width = 64;
      src.height = 32;
      const srcCtx = src.getContext("2d")!;
      const img = srcCtx.createImageData(64, 32);
      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 64; x++) {
          const o = 4 * (y * 64 + x);
          img.data[o] = x < 32 ? 220 : 20;
          img.data[o + 1] = 40;
          img.data[o + 2] = x < 32 ? 20 : 220;
          img.data[o + 3] = 255;
        }
      }
      srcCtx.putImageData(img, 0, 0);

      const ne = projectEquirectToNaturalEarth1(src, 124, 64, { centerLonDeg: 0 }) as HTMLCanvasElement & {
        _pixels: () => Uint8ClampedArray;
      };
      const px = ne._pixels();
      expect(ne.width).toBe(124);
      expect(ne.height).toBe(64);
      // Corner is outside the Natural Earth oval.
      expect(px[3]).toBe(0);
      // Left of center is west (red); right of center is east (blue).
      const leftIdx = 4 * (32 * 124 + 40);
      const rightIdx = 4 * (32 * 124 + 84);
      expect(px[leftIdx + 3]).toBe(255);
      expect(px[leftIdx]!).toBeGreaterThan(px[leftIdx + 2]!);
      expect(px[rightIdx + 3]).toBe(255);
      expect(px[rightIdx + 2]!).toBeGreaterThan(px[rightIdx]!);
    });

    it("paints deterministic turbulent-band discs matching the 3D gas-giant shader palette", () => {
      installSoftwareCanvas();
      const giant = makeBody("gas_giant", { id: "planet-4" });
      expect(isGiantBody(giant)).toBe(true);
      expect(gasGiantVariantFor(giant)).toBe("giant");

      const neptune = makeBody("martian", { id: "planet-5" });
      (neptune.astro as Planet).subtype = "Neptune-like";
      expect(isGiantBody(neptune)).toBe(true);
      expect(gasGiantVariantFor(neptune)).toBe("ice");

      const first = paintGasGiantDisc("planet-4", "giant", 32) as HTMLCanvasElement & {
        _pixels: () => Uint8ClampedArray;
      };
      const second = paintGasGiantDisc("planet-4", "giant", 32) as HTMLCanvasElement & {
        _pixels: () => Uint8ClampedArray;
      };
      const px1 = first._pixels();
      const px2 = second._pixels();
      expect(px1).toEqual(px2);
      expect(px1[3]).toBe(0); // transparent corner
      const center = 4 * (16 * 32 + 16);
      expect(px1[center + 3]).toBe(255);

      // Center pixel RGB lies inside the bounding box of the 3 palette colors.
      const palette = gasGiantColorsFor("planet-4", "giant");
      const rgb = [palette.mainColor1, palette.mainColor2, palette.darkColor].map(h => {
        const n = Number.parseInt(h.slice(1), 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      });
      for (let ch = 0; ch < 3; ch++) {
        const minC = Math.min(...rgb.map(c => c[ch]!));
        const maxC = Math.max(...rgb.map(c => c[ch]!));
        expect(px1[center + ch]!).toBeGreaterThanOrEqual(minC);
        expect(px1[center + ch]!).toBeLessThanOrEqual(maxC);
      }
    });
  });
});
