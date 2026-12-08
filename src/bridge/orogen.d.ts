// Typed module declarations for vendored Orogen V1/V2 JS modules under vendor/orogen/.
declare module "@orogen/js/rng.js" {
  export function makeRng(seed: number): () => number;
}

declare module "@orogen/js/sphere-mesh.js" {
  export function setDelaunator(delaunator: unknown): void;
  export function buildSphere(
    numRegions: number,
    jitter: number,
    rng: () => number
  ): {
    mesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array };
    r_xyz: Float32Array;
  };
}

declare module "@orogen/js/coarse-plates.js" {
  export type CoarsePlateVecMap = Record<number, { pole: [number, number, number]; omega: number }>;
  export interface CoarsePlatesResult {
    coarseMesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array };
    coarse_xyz: Float32Array;
    coarse_r_plate: Int32Array;
    coarsePlateSeeds: Set<number>;
    coarsePlateVec: CoarsePlateVecMap;
    coarsePlateIsOcean: Set<number>;
  }
  export function generateCoarsePlates(
    seed: number,
    numPlates: number,
    numContinents: number,
    continentSizeVariety?: number,
    landCoverage?: number
  ): CoarsePlatesResult;
  export function projectCoarsePlates(
    mesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array },
    r_xyz: Float32Array,
    coarseMesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array },
    coarse_xyz: Float32Array,
    coarse_r_plate: Int32Array,
    seed: number,
    numPlates: number
  ): Int32Array;
}

declare module "@orogen/js/plates.js" {
  export function smoothAndReconnectPlates(
    mesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array },
    r_plate: Int32Array,
    plateSeeds: Set<number>,
    passes?: number
  ): void;
}

declare module "@orogen/js/plate-physics.js" {
  export function applyPlatePhysics(
    plateVec: Record<number, { pole: [number, number, number]; omega: number }>,
    plateSeeds: Set<number>,
    plateIsOcean: Set<number>,
    r_plate: Int32Array,
    mesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array },
    r_xyz: Float32Array,
    seed: number
  ): void;
}

declare module "@orogen/v2/js/core/seed.js" {
  export const SEEDS: number;
  export function seedOf(text: string): number;
}

declare module "@orogen/v2/js/core/sim-mesh.js" {
  export interface OrogenSimMesh {
    numCells: number;
    xyz: Float32Array;
    adjOffset: Int32Array;
    adjList: Int32Array;
    edgeKm?: number;
    index: { nearest(x: number, y: number, z: number): number };
  }
  export function meshFromArrays(arrays: {
    numCells: number;
    xyz: Float32Array;
    adjOffset: Int32Array;
    adjList: Int32Array;
  }): OrogenSimMesh;
}

declare module "@orogen/v2/js/present/layout.js" {
  export function presentLayout(opts: {
    seed: number;
    P: number;
    coarse: {
      coarseMesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array };
      coarse_xyz: Float32Array;
      coarse_r_plate: Int32Array;
      coarsePlateSeeds: Set<number>;
    };
    pieceOcean: Set<number>;
    pieceVec: Record<number, { pole: [number, number, number]; omega: number }>;
  }): {
    mesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array };
    xyz: Float32Array;
    sim: {
      numCells: number;
      xyz: Float32Array;
      adjOffset: Int32Array;
      adjList: Int32Array;
      index: { nearest(x: number, y: number, z: number): number };
    };
    cellPiece: Int32Array;
    pieceIds: number[];
    pieceOcean: Set<number>;
    pieceVec: Record<number, { pole: [number, number, number]; omega: number }>;
    seed: number;
  };
}

declare module "@orogen/v2/js/present/plates.js" {
  export function buildPresentPlates(layout: unknown): {
    plates: Array<{
      index: number;
      key: string;
      continental: boolean;
      share: number;
      landShare: number;
      speedCmYr: number;
      euler: [number, number, number];
      centroid: [number, number, number];
    }>;
    cellPlate: Int16Array;
    piecePlate: Int16Array;
    splitPiece: Uint8Array;
  };
}

declare module "@orogen/v2/js/present/knobs.js" {
  export interface OrogenKnobs {
    nMag: number;
    terrainWarp: number;
    smoothing: number;
    hydraulicErosion: number;
    thermalErosion: number;
    ridgeSharpening: number;
    glacialErosion: number;
  }
  export function finishConfigOf(knobs?: Partial<OrogenKnobs>): Record<string, unknown>;
  export function finishOverrides(knobs?: Partial<OrogenKnobs>): Record<string, unknown>;
  export function reliefShareOf(knobs?: Partial<OrogenKnobs>): number;
}

declare module "@orogen/v2/js/present/world.js" {
  import type { OrogenSimMesh } from "@orogen/v2/js/core/sim-mesh.js";
  export function presentTerrainMesh(
    genMesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array },
    r_xyz: Float32Array
  ): {
    numCells: number;
    xyz: Float32Array;
    adjOffset: Int32Array;
    adjList: Int32Array;
    edgeKm?: number;
    index: { nearest(x: number, y: number, z: number): number };
  };
  export function presentTerrainOverrides(o?: { knobs?: Record<string, unknown> }): Record<string, unknown>;
  export function presentWorld(
    present: unknown,
    pieceLand: Uint8Array,
    genMesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array },
    r_xyz: Float32Array,
    opts: Record<string, unknown>
  ): {
    frame: Record<string, unknown>;
    belts: { record: Record<string, unknown> };
    heightKm: Float32Array;
    mask: Record<string, unknown>;
    frontKm: Float32Array;
    surface: {
      heightKm: Float32Array;
      recCell: Int32Array | null;
      cues: Int8Array | null;
      carveIn: Record<string, Float32Array>;
    };
  };
  export function presentGroundOf(
    frame: Record<string, unknown>,
    sim: OrogenSimMesh,
    genMesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array },
    r_xyz: Float32Array,
    o: Record<string, unknown>
  ): {
    heightKm: Float32Array;
    surface: {
      heightKm: Float32Array;
      recCell: Int32Array | null;
      cues: Int8Array | null;
      carveIn: Record<string, Float32Array>;
    } | null;
  };
}

declare module "@orogen/v2/js/present/layers.js" {
  export function finishFrame(
    frame: Record<string, unknown>,
    record?: Record<string, unknown> | null
  ): Record<string, unknown>;
}

declare module "@orogen/v2/js/view/terrain-shade.js" {
  export function hillshade(
    tMesh: { numCells: number; xyz: Float32Array; adjOffset: Int32Array; adjList: Int32Array },
    heightKm: Float32Array
  ): Float32Array;
}

declare module "@orogen/v2/js/terrain/terrain-config.js" {
  export function terrainConfig(overrides?: Record<string, unknown>): Record<string, unknown>;
}

declare module "@orogen/v2/js/terrain/terrain-mesh.js" {
  import type { OrogenSimMesh } from "@orogen/v2/js/core/sim-mesh.js";
  export function terrainMesh(numCells: number): OrogenSimMesh;
  export function terrainMeshAsync(numCells: number): Promise<OrogenSimMesh>;
}

declare module "@orogen/v2/js/finish/fine-detail.js" {
  export interface OrogenDetailWindow {
    W: number;
    x0: number;
    y0: number;
    w: number;
    h: number;
  }
  export interface OrogenDetailPixels {
    h: Float32Array;
    sea: Uint8Array;
    wat: Uint8Array;
  }
  export function detailSource(fin: unknown, seed: number): unknown;
  export function cropSource(src: unknown, win: OrogenDetailWindow): unknown;
  export function fineWindow(src: unknown, win: OrogenDetailWindow): OrogenDetailPixels;
}

declare module "@orogen/v2/js/finish/finish-config.js" {
  export const FINISH: Record<string, unknown>;
}

declare module "@orogen/v2/js/finish/finish-drivers.js" {
  export const DRIVER_FIELDS: string[];
  export function driverWidth(width: number): number;
}

declare module "@orogen/v2/js/evolution/climate-fields.js" {
  export function climateTransfers(climate: unknown): ArrayBuffer[];
}

declare module "@orogen/v2/js/finish/finish.js" {
  export const STAGES: Array<[string, number]>;
  export const FARM_KEYS: string[];
  export function finishPlanet(opts: Record<string, unknown> & { onStage?: (stage: string) => void }): Promise<{
    mesh: { numCells: number; xyz: Float32Array; adjOffset: Int32Array; adjList: Int32Array };
    z: Float32Array;
    ocean: Uint8Array;
    lake: Uint8Array | null;
    lakeLevel: Float32Array | null;
    climate: {
      cell: Record<string, unknown>;
      page: Record<string, unknown>;
    };
    geology: Record<string, unknown> | null;
    farming: Record<string, unknown> | null;
    rivers: Record<string, unknown>;
    drivers: Record<string, Float32Array>;
    stats: Record<string, unknown>;
    ms: Record<string, number>;
  }>;
  export function oceanMask(
    mesh: { numCells: number; adjOffset: Int32Array; adjList: Int32Array },
    z: Float32Array,
    seaSeedKm2?: number,
    deepKm?: number
  ): Uint8Array;
  export function finishRaster(
    mesh: unknown,
    z: Float32Array,
    ocean: Uint8Array,
    width: number,
    onRow?: ((share: number) => void) | null,
    lake?: Uint8Array | null,
    lakeLevel?: Float32Array | null,
    climate?: Record<string, unknown> | null,
    geology?: Record<string, unknown> | null,
    farming?: Record<string, unknown> | null
  ): Record<string, unknown>;
}

declare module "@orogen/v2/js/climate/koppen.js" {
  export const KOPPEN_CLASSES: Array<{
    code: string;
    name: string;
    color: [number, number, number];
  }>;
  export const KOPPEN_ID: Record<string, number>;
}

declare module "@orogen/v2/js/geology/rocks.js" {
  export const ROCK_INFO: Array<{
    name: string;
    rgb: [number, number, number];
    family: string | null;
    words?: string;
  }>;
}

declare module "@orogen/v2/js/geology/deposits.js" {
  export const DEPOSITS: Array<{
    id: string;
    name: string;
    yields: string;
    group: string;
    rgb: [number, number, number];
    words: string;
  }>;
}

declare module "@orogen/v2/js/farming/farming.js" {
  export const SOIL_WORDS: string[];
  export const MOD_WORDS: string[];
}

declare module "@orogen/v2/js/evolution/looks.js" {
  export const PALETTES: Record<string, unknown>;
  export function heightLutOf(id: string): {
    rgb: Float32Array;
    minM: number;
    stepM: number;
    zero: number;
    n: number;
    shaded?: boolean;
  };
}

declare module "@orogen/v2/js/evolution/finish-view.js" {
  export function paintWindow(
    pixels: { h: Float32Array; sea: Uint8Array; wat: Uint8Array },
    win: { W: number; x0: number; y0: number; w: number; h: number },
    out: Uint8ClampedArray,
    lut: unknown,
    opts?: {
      exaggeration?: number;
      lakes?: boolean;
      shaded?: boolean;
      colorAt?:
        | ((
            out: Uint8ClampedArray,
            o: number,
            x: number,
            y: number,
            wet: number,
            kk: number,
            k3: number,
            v: number,
            lake: number
          ) => void)
        | null;
    }
  ): void;
  export function drawRiversWindow(
    ctx: CanvasRenderingContext2D,
    fin: unknown,
    q0: number,
    byRegime: boolean,
    W: number,
    x0: number,
    y0: number,
    w: number,
    h: number,
    widthScale?: number
  ): void;
  export function paintFinished(
    raster: unknown,
    target: { width: number; image: ImageData },
    lut: unknown,
    opts?: {
      seaImage?: Uint8ClampedArray | null;
      seaWidth?: number;
      exaggeration?: number;
      lakes?: boolean;
      colorAt?:
        | ((
            out: Uint8ClampedArray,
            o: number,
            x: number,
            y: number,
            wet: number,
            kk: number,
            k3: number,
            v: number,
            lake: number
          ) => void)
        | null;
      shaded?: boolean;
      keep?: boolean;
    }
  ): void;
  export function riverPaths(fin: unknown, q0: number): Array<{ path: Path2D }>;
  export function drawRivers(
    ctx: CanvasRenderingContext2D,
    paths: Array<{ path: Path2D }>,
    byRegime?: boolean,
    widthScale?: number
  ): void;
}

declare module "@orogen/v2/js/evolution/climate-view.js" {
  export const CLIMATE_LAYERS: Set<string>;
  export const ARROW_LAYERS: Record<string, string>;
  export function finishedClimateColor(
    layer: string,
    season: "year" | "jan" | "jul",
    climate: unknown,
    width: number,
    lut: unknown,
    fin?: unknown
  ): (
    out: Uint8ClampedArray,
    o: number,
    x: number,
    y: number,
    wet: number,
    kk: number,
    k3: number,
    v: number,
    lake: number
  ) => void;
  export function drawArrows(
    ctx: CanvasRenderingContext2D,
    width: number,
    layer: string,
    season: "year" | "jan" | "jul",
    climate: unknown
  ): void;
  export function drawItcz(
    ctx: CanvasRenderingContext2D,
    width: number,
    season: "year" | "jan" | "jul",
    climate: unknown
  ): void;
}

declare module "@orogen/v2/js/evolution/sat-style.js" {
  export function satelliteReady(climateRaster: unknown, season: string): boolean;
  export function prepareSatellite(
    climateRaster: unknown,
    season: string,
    heightM: Int16Array,
    rasterWidth: number,
    rivers: unknown,
    water: Uint8Array,
    raster: unknown,
    budgetMs?: number
  ): boolean;
}

declare module "@orogen/v2/js/evolution/geology-view.js" {
  export const GEOLOGY_LAYERS: Set<string>;
  export function finishedGeologyColor(
    layer: string,
    width: number,
    fin: unknown,
    pick?: string,
    age?: string,
    agePick?: string
  ): (
    out: Uint8ClampedArray,
    o: number,
    x: number,
    y: number,
    wet: number,
    kk: number,
    k3: number,
    v: number,
    lake: number
  ) => void;
}

declare module "@orogen/v2/js/evolution/farming-view.js" {
  export const FARMING_LAYERS: Set<string>;
  export function finishedFarmingColor(
    layer: string,
    fin: unknown,
    width: number
  ): (
    out: Uint8ClampedArray,
    o: number,
    x: number,
    y: number,
    wet: number,
    kk: number,
    k3: number,
    v: number,
    lake: number
  ) => void;
}

declare module "@orogen/v2/js/app/overlays.js" {
  export function drawGraticule(ctx: CanvasRenderingContext2D, width: number, height: number, stepDeg?: number): void;
}

declare module "@orogen/v2/js/view/clouds.js" {
  export function cloudFields(climate: unknown, season: string): unknown;
  export function cloudStorms(seed: number, climate: unknown, season: string): unknown;
}

declare module "@orogen/v2/js/climate/insolation.js" {
  export const SOLAR_CONSTANT: number;
  export const EQUINOX_MONTH: number;
  export function dailyInsolation(phi: number, delta: number, S0?: number): number;
  export function declination(t: number, tiltDeg: number): number;
  export function insolationTable(latDeg: ArrayLike<number>, tiltDeg: number, NT?: number, S0?: number): Float64Array;
}

declare module "@orogen/v2/js/app/globe-view.js" {
  import type * as THREE from "three";
  export class GlobeView {
    canvas: HTMLCanvasElement;
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    globe: THREE.Mesh;
    stars: THREE.Points;
    air: { mesh: THREE.Mesh; update(): void };
    zoomTo: number;
    controls: {
      enabled: boolean;
      enableDamping: boolean;
      autoRotate: boolean;
      autoRotateSpeed: number;
      minDistance: number;
      maxDistance: number;
      target: THREE.Vector3;
      update(): boolean;
    };
    constructor(glCanvas: HTMLCanvasElement, mapCanvas: HTMLCanvasElement, opts?: { space?: boolean });
    resize(force?: boolean): void;
    fitCamera(): void;
    lookAt(latDeg: number, lonDeg: number): void;
    textureChanged(): void;
    setSmooth(on: boolean): void;
    setSeaMask(src: HTMLCanvasElement | THREE.Texture | null): void;
    seaMaskChanged(): void;
    setSource(src: HTMLCanvasElement | THREE.Texture): void;
    setClouds(opts: {
      on: boolean;
      fields?: unknown;
      storms?: unknown;
      drift?: boolean;
      lit?: boolean;
      shadow?: boolean;
    }): void;
    setMap(
      frame: HTMLElement | null,
      centerLon?: number,
      projection?: string,
      projOpts?: Record<string, unknown>
    ): void;
    render(): void;
    renderIfNeeded(): boolean;
    uvAt(clientX: number, clientY: number, rect?: DOMRect): THREE.Vector2 | null;
    zoomBy(k: number): void;
    mapUvAt(clientX: number, clientY: number): [number, number] | null;
    sizePatchLayer(k: number, cols: number, rows: number, slot: number): boolean;
    putPatchTile(k: number, sx: number, sy: number, tx: number, ty: number, image: HTMLCanvasElement): void;
    showPatchLayer(k: number, range: { n: number; tx0: number; ty0: number; nx: number; ny: number } | null): void;
    emptyPatchLayer(k: number): void;
    swapPatchLayers(): void;
  }
}

declare module "@orogen/*";
