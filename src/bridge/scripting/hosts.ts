import type { PremiseRules } from "@/data/premises";
import type { SectorVessel, VesselClass } from "@/model/astral/sector-vessels";
import type { Belt } from "@/model/physical/astral-system/system";
import type { CelestialBody } from "@/model/system/solar-system";
import type { SystemRoute } from "@/model/system/system-routes";
import type { SystemSociety } from "@/model/system/system-society";
import type { SystemStructure } from "@/model/system/system-structures";

/** Add payload a host passes to its vessel store; mirrors the shell's `AddVesselInput`. */
export type AddSectorVesselInput = Omit<Partial<SectorVessel>, "vesselClass"> & { vesselClass: VesselClass };

export interface PortalLike {
  id: string;
  fromBodyId: string;
  toBodyId: string;
}

/** The active system model, narrowed to what scripts read. `SystemModel` satisfies it structurally. */
export interface SystemScriptModel {
  bodies: readonly CelestialBody[];
  belts: readonly Belt[];
  structures: readonly SystemStructure[];
  routes?: readonly SystemRoute[];
  portals?: readonly PortalLike[];
  society?: SystemSociety;
}

/** The shell owns sector vessels and the active system; its adapter implements this seam. */
export interface ScriptBridgeHost {
  sector?: {
    listVessels(): readonly SectorVessel[];
    addVessel?(input: AddSectorVesselInput): SectorVessel;
    updateVessel?(vesselId: string, patch: Partial<SectorVessel>): void;
    removeVessel?(vesselId: string): void;
    advanceVessels?(days: number, lyPerMapUnit?: number): void;
    /** Store a premise ruleset for the next sector generation */
    setPremise?(rules: PremiseRules): void;
    /** Regenerate the sector from the stored generation options and premise */
    generateSector?(): Promise<boolean> | boolean;
  };
  system?: {
    getModel(): SystemScriptModel | null;
    updateStructure?(structureId: string, patch: Partial<SystemStructure>): void;
    removeStructure?(structureId: string): void;
  };
}
