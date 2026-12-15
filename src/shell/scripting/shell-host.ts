import type { ScriptBridgeHost } from "@/bridge/scripting/hosts";
import type { AstralShellController } from "@/shell/shell-state";

/** Adapt the shell's sector vessels and active SystemModel to the script bridge seam. */
export function createShellScriptHost(controller: AstralShellController): ScriptBridgeHost {
  return {
    sector: {
      listVessels: () => controller.listSectorVessels(),
      addVessel: input => controller.addSectorVessel(input),
      updateVessel: (vesselId, patch) => controller.updateSectorVessel(vesselId, patch),
      removeVessel: vesselId => controller.removeSectorVessel(vesselId),
      advanceVessels: (days, lyPerMapUnit) => controller.advanceVesselTransits(days, lyPerMapUnit),
      setPremise: rules => controller.updateCivilizationOptions({ premise: rules }),
      generateSector: () => controller.generateSector()
    },
    system: {
      getModel: () => controller.getState().system,
      updateStructure: (structureId, patch) => controller.updateSystemStructure(structureId, patch),
      removeStructure: structureId => controller.removeSystemStructure(structureId)
    }
  };
}
