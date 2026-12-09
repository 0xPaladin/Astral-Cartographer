import { worldScopeKey } from "@/bridge/story-world-bridge";
import { type LayerId, Layers } from "@/renderers/layers";
import type { AstralShellController } from "@/shell/shell-state";
import type { LocationRef } from "@/types/story";
import { focusMapCell, focusMapCoords, focusMapEntity } from "@/ui/map/story-navigation";

export interface StageNavigationCallbacks {
  onScopeReady?: (scopeKey: string) => void;
  onPointmapFocus?: (markerId: number, nodeId?: number) => void;
}

function applyLayers(layerIds?: readonly string[]): void {
  if (
    !layerIds?.length ||
    typeof Layers === "undefined" ||
    typeof document === "undefined" ||
    !document.getElementById("map")
  ) {
    return;
  }
  const valid = layerIds.filter(id => Layers.has(id)) as LayerId[];
  if (!valid.length) return;
  Layers.show(...valid);
  Layers.draw(...valid);
}

function focusWorldTarget(target: Extract<LocationRef, { scale: "world2d" | "sector" }>["target"], zoom = 6): void {
  if (!target || typeof document === "undefined" || !document.getElementById("map")) return;
  if (Array.isArray(target)) {
    focusMapCoords(target[0], target[1], zoom);
  } else if ("cell" in target) {
    focusMapCell(target.cell, zoom);
  } else {
    focusMapEntity(target, zoom);
  }
}

async function ensureWorldContext(
  controller: AstralShellController,
  systemBurgId: number | undefined,
  bodyId: string | undefined,
  callbacks: StageNavigationCallbacks
): Promise<void> {
  const cur = controller.getState();
  if (systemBurgId !== undefined && cur.activeSystemBurgId !== systemBurgId) {
    if (cur.viewLevel !== "sector") await controller.returnToSector();
    await controller.enterSystemFromSector(systemBurgId, { mode: "globe3d" });
  }
  const afterSys = controller.getState();
  if (bodyId && afterSys.activeBodyId !== bodyId) {
    await controller.openBody(bodyId);
  } else if (afterSys.viewLevel === "system" && afterSys.world) {
    controller.returnToPlanet();
  }
  const finalState = controller.getState();
  const scope = worldScopeKey(finalState.system?.systemSeed, finalState.activeBodyId ?? undefined);
  callbacks.onScopeReady?.(scope);
}

export async function applyStageLocation(
  stage: LocationRef,
  controller: AstralShellController,
  callbacks: StageNavigationCallbacks = {}
): Promise<void> {
  const state = controller.getState();

  if (stage.scale === "sector") {
    if (state.viewLevel !== "sector") {
      await controller.returnToSector();
    }
    callbacks.onScopeReady?.(worldScopeKey());
    applyLayers(stage.layers);
    focusWorldTarget(stage.target, stage.zoom ?? 4);
    return;
  }

  if (stage.scale === "system") {
    if (state.viewLevel !== "system" || state.activeSystemBurgId !== stage.systemBurgId) {
      if (state.activeSystemBurgId === stage.systemBurgId && state.viewLevel === "planet") {
        await controller.zoomToSystem();
      } else {
        if (state.viewLevel !== "sector") await controller.returnToSector();
        await controller.enterSystemFromSector(stage.systemBurgId, { mode: "globe3d" });
      }
    }
    const focusId = stage.focusBodyId ?? stage.bodyId;
    if (focusId) controller.focusBody(focusId);
    return;
  }

  if (stage.scale === "world2d" || stage.scale === "globe3d") {
    await ensureWorldContext(controller, stage.systemBurgId, stage.bodyId, callbacks);
    const desiredMode = stage.scale === "globe3d" ? "globe3d" : "map2d";
    if (controller.getState().mode !== desiredMode) {
      await controller.setMode(desiredMode);
    }
    if (stage.scale === "world2d") {
      applyLayers(stage.layers);
      focusWorldTarget(stage.target, stage.zoom ?? 6);
    } else if (stage.target && "kind" in stage.target) {
      focusMapEntity(stage.target, 5);
    }
    return;
  }

  if (stage.scale === "pointmap") {
    await ensureWorldContext(controller, stage.systemBurgId, stage.bodyId, callbacks);
    if (controller.getState().mode !== "map2d") await controller.setMode("map2d");
    focusMapEntity({ kind: "marker", id: stage.markerId }, 7);
    callbacks.onPointmapFocus?.(stage.markerId, stage.nodeId);
  }
}
