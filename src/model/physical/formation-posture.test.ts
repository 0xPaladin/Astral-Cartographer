import { describe, expect, it } from "vitest";
import { DEPLOY_SEASONS, decayFor, nextFormationPosture, REFIT_SEASONS, recoveryFor } from "./formation-posture";

const base = {
  role: "frontier" as const,
  readiness: 1,
  since: 0,
  supply: 1,
  stationSystem: 2,
  homeSystem: 1,
  deploySystem: 2,
  engaged: false
};

describe("formation posture", () => {
  it("rotates a deployed formation home after its deployment tour", () => {
    const result = nextFormationPosture({ ...base, posture: "deployed", tick: DEPLOY_SEASONS });
    expect(result.posture).toBe("home");
    expect(result.stationSystem).toBe(1);
    expect(result.since).toBe(DEPLOY_SEASONS);
  });

  it("refits at home and redeploys to the forward station", () => {
    const result = nextFormationPosture({
      ...base,
      posture: "home",
      readiness: 0.8,
      tick: REFIT_SEASONS
    });
    expect(result.readiness).toBeGreaterThanOrEqual(0.9);
    expect(result.posture).toBe("deployed");
    expect(result.stationSystem).toBe(2);
    expect(result.since).toBe(REFIT_SEASONS);
  });

  it("keeps a picket's patrol wording when it redeploys", () => {
    const result = nextFormationPosture({
      ...base,
      role: "picket",
      posture: "home",
      readiness: 0.9,
      tick: REFIT_SEASONS
    });
    expect(result.posture).toBe("patrol");
    expect(result.stationSystem).toBe(2);
  });

  it("decays faster when supply is cut and does not rotate while engaged", () => {
    const highSupply = nextFormationPosture({ ...base, posture: "deployed", tick: 1, supply: 1 });
    const lowSupply = nextFormationPosture({ ...base, posture: "deployed", tick: 1, supply: 0.5 });
    expect(lowSupply.readiness).toBeLessThan(highSupply.readiness);

    const engaged = nextFormationPosture({
      ...base,
      posture: "deployed",
      tick: DEPLOY_SEASONS + 3,
      engaged: true
    });
    expect(engaged.posture).toBe("deployed");
    expect(engaged.stationSystem).toBe(2);
  });

  it("keeps a reserve at home", () => {
    const result = nextFormationPosture({
      ...base,
      role: "reserve",
      posture: "reserve",
      readiness: 0.4,
      stationSystem: 1,
      deploySystem: undefined,
      tick: 1
    });
    expect(result.posture).toBe("reserve");
    expect(result.stationSystem).toBe(1);
    expect(result.readiness).toBeGreaterThan(0.4);
  });

  it("lets post-scarcity formations decay more slowly and recover faster", () => {
    expect(decayFor("postScarcity")).toBeLessThan(decayFor("standardSciFi"));
    expect(recoveryFor("postScarcity")).toBeGreaterThan(recoveryFor("standardSciFi"));
    expect(decayFor("ancientBimodal")).toBeGreaterThan(decayFor("standardSciFi"));
  });
});
