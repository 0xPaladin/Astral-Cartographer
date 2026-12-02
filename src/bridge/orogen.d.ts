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
}

declare module "@orogen/v2/js/present/world.js" {
  export function presentTerrainMesh(
    genMesh: { numRegions: number; adjOffset: Int32Array; adjList: Int32Array },
    r_xyz: Float32Array
  ): {
    numCells: number;
    xyz: Float32Array;
    adjOffset: Int32Array;
    adjList: Int32Array;
    edgeKm?: number;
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
    surface: {
      heightKm: Float32Array;
      recCell: Int32Array | null;
      cues: Int8Array | null;
      carveIn: Record<string, Float32Array>;
    };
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

declare module "@orogen/*";
