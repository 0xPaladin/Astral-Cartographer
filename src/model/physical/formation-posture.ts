// Living World strategic posture for Astral formations: readiness, refit and rotation between the
// homeport and the forward station. Pure so the seasonal step and tests share the same rules.

import type { FormationPosture, FormationRole } from "@/model/political/astral-forces";
import { minmax } from "@/utils";

export const DEPLOY_SEASONS = 6;
export const REFIT_SEASONS = 2;
export const READINESS_FLOOR = 0.2;
export const REDEPLOY_READINESS = 0.9;
export const RECALL_READINESS = 0.45;

export interface FormationPostureInput {
  role: FormationRole;
  posture?: FormationPosture;
  readiness?: number;
  since?: number;
  supply: number;
  stationSystem: number;
  homeSystem: number;
  deploySystem?: number;
  tick: number;
  engaged: boolean;
  regime?: string | null;
}

export interface FormationPostureResult {
  posture: FormationPosture;
  readiness: number;
  stationSystem: number;
  deploySystem?: number;
  since: number;
}

/** Advance one formation a season: decay, recover, refit or rotate to its forward station. */
export function nextFormationPosture(input: FormationPostureInput): FormationPostureResult {
  const posture =
    input.posture ??
    (input.role === "reserve"
      ? "reserve"
      : input.stationSystem === input.homeSystem
        ? "home"
        : input.role === "picket" || input.role === "patrol"
          ? "patrol"
          : "deployed");
  const deploySystem =
    input.deploySystem ?? (input.stationSystem !== input.homeSystem ? input.stationSystem : undefined);
  const since = input.since ?? input.tick;
  const readiness = input.readiness ?? 1;
  const decay = decayFor(input.regime);
  const recovery = recoveryFor(input.regime);

  if (input.engaged) {
    return {
      posture,
      readiness: minmax(readiness - decay * 2, READINESS_FLOOR, 1),
      stationSystem: input.stationSystem,
      deploySystem,
      since
    };
  }

  if (posture === "home" || posture === "reserve") {
    const recovered = minmax(readiness + recovery * input.supply, READINESS_FLOOR, 1);
    if (posture === "home" && deploySystem && recovered >= REDEPLOY_READINESS && input.tick - since >= REFIT_SEASONS) {
      return {
        posture: patrolPosture(input.role),
        readiness: recovered,
        stationSystem: deploySystem,
        deploySystem,
        since: input.tick
      };
    }
    return { posture, readiness: recovered, stationSystem: input.stationSystem, deploySystem, since };
  }

  const worn = minmax(readiness - decay * (1.4 - input.supply), READINESS_FLOOR, 1);
  if (worn <= RECALL_READINESS || input.tick - since >= DEPLOY_SEASONS) {
    return {
      posture: "home",
      readiness: worn,
      stationSystem: input.homeSystem,
      deploySystem,
      since: input.tick
    };
  }
  return { posture, readiness: worn, stationSystem: input.stationSystem, deploySystem, since };
}

/** A returning formation keeps its picket/patrol wording when it redeploys. */
export function patrolPosture(role: FormationRole): FormationPosture {
  if (role === "reserve") return "reserve";
  if (role === "picket" || role === "patrol") return "patrol";
  return "deployed";
}

/** How fast readiness falls while deployed or engaged. */
export function decayFor(regime?: string | null): number {
  if (regime === "postScarcity") return 0.015;
  if (regime === "ancientBimodal") return 0.03;
  if (regime === "xothianScourge") return 0.02;
  return 0.025;
}

/** How fast readiness recovers at home, per point of supply. */
export function recoveryFor(regime?: string | null): number {
  if (regime === "postScarcity") return 0.15;
  if (regime === "ancientBimodal") return 0.1;
  if (regime === "xothianScourge") return 0.12;
  return 0.12;
}
