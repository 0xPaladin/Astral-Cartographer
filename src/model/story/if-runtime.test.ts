import { describe, expect, it, vi } from "vitest";
import { parseChapter } from "@/model/story/if-parser";
import { StoryRuntime, type StoryRuntimeHost } from "@/model/story/if-runtime";
import { parsePlaySave } from "@/model/story/if-schema";
import type { HeroSheet } from "@/types/character";
import type { LocationRef, StoryBundle, WorldDeltaOp } from "@/types/story";
import type { Rng } from "@/utils/rng";

function makeStory(): StoryBundle {
  const ch1 = `=== intro ===
@title "Orbital Approach"
@pov char:14
@stage system system:12 body:"planet-2" layers:[orbits]
@speaker char:14 (tense)
Approaching [[burg:7]].
* [Land quietly] -> landing
  ! tick +2
  ! pov.give "Keycard"
* @check infiltrate dc:6 [Slip past patrol]
  @success -> landing
    ! pov.xp +2
  @fail -> caught
    ! clock.alert +4
    ! pov.injure "shaken"

=== landing ===
@title "Port Haven"
@stage world2d system:12 body:"planet-2" target:burg:7 zoom:6
! reveal marker:19 for pov
! world.state.diplomacy state:1 state:4 "Enemy"
+ ?pov.inventory has "Keycard" [Use Keycard] -> @roam
* ?var.never (locked: "Missing override") [Locked Option] -> @roam

=== caught ===
@title "Detained"
-> @end "Detained"

=== ambush ===
@title "Blockade Arrives"
@trigger tick >= 6
@once
@stage sector target:burg:12 zoom:4
Fleet drops out of warp!
-> @roam

=== vance_lead ===
@title "Sector Briefing"
@pov char:21
@stage follow_pov
@trigger click burg:12 when tick >= 2
Vance reviews the chart.
-> @end "Briefed"
`;

  return {
    schemaVersion: 1,
    meta: {
      id: "kessel-novel",
      title: "Kessel Novel",
      version: "1.0.0",
      entryScene: "ch1.intro",
      coverStage: { scale: "sector", zoom: 2 },
      playOnly: false,
      compiledOnly: false,
      contentHash: "abc12345"
    },
    clock: {
      unitSingular: "watch",
      unitPlural: "watches",
      startTick: 0,
      ticksPerCycle: 4,
      phases: ["Dawn", "Midday", "Dusk", "Night"],
      travelCosts: { sectorJump: 4 }
    },
    declarations: {
      vars: { never: { type: "boolean", initial: false } },
      clocks: { alert: { label: "Alert", max: 4, initial: 0, visible: true } },
      cast: {
        playablePovIds: [14, 21],
        allowPlayerPovSwitch: true,
        perPovKnowledge: true,
        initialLocations: {
          14: { scale: "system", systemBurgId: 12, bodyId: "planet-2" },
          21: { scale: "sector", target: { kind: "burg", id: 12 }, zoom: 5 }
        }
      },
      spoilerPolicy: { hideRawEntityNotes: true, hiddenMarkers: [19] }
    },
    chapters: [{ id: "ch1", source: ch1, ast: parseChapter("ch1", ch1) }]
  };
}

function makeHost(fixedRoll = 6): {
  host: StoryRuntimeHost;
  applied: WorldDeltaOp[];
  stages: LocationRef[];
} {
  const applied: WorldDeltaOp[] = [];
  const stages: LocationRef[] = [];
  const hero14: HeroSheet = {
    attributes: { might: 0, agility: 2, wits: 1, presence: 0 },
    actions: {
      strike: "d4",
      guard: "d4",
      maneuver: "d6",
      scout: "d6",
      infiltrate: "d8",
      survive: "d4",
      investigate: "d6",
      craft: "d4",
      treat: "d4",
      persuade: "d4",
      deceive: "d4",
      command: "d4"
    },
    xp: 0,
    inventory: [],
    abilities: [],
    condition: { resolve: 4, stamina: 4, maxResolve: 4, maxStamina: 4, injuries: [] }
  };

  const host: StoryRuntimeHost = {
    mapId: "map-1",
    worldScopeKey: () => "Sector-1/astral/system/12|planet-2",
    readEntityField: () => undefined,
    readEntityName: ref =>
      ref.kind === "burg" && ref.id === 7 ? "Port Haven" : ref.kind === "character" && ref.id === 14 ? "Kael" : "Vance",
    readCharacterHero: id => (id === 14 ? hero14 : undefined),
    applyWorldMutation: op => applied.push(op),
    onStageChange: stage => stages.push(stage),
    createRng: () => ({ d: () => fixedRoll }) as unknown as Rng
  };

  return { host, applied, stages };
}

describe("if-runtime", () => {
  it("runs scenes, consumes choices, records per-world deltas, and honors per-POV reveals", () => {
    const { host, applied, stages } = makeHost();
    const rt = new StoryRuntime(makeStory(), host);

    const intro = rt.start();
    expect(intro.qualifiedId).toBe("ch1.intro");
    expect(intro.activePov).toBe(14);
    expect(intro.choices).toHaveLength(2);
    expect(stages[0]).toMatchObject({ scale: "system", systemBurgId: 12 });

    const res = rt.choose("ch1.intro#0");
    expect(res.scene.qualifiedId).toBe("ch1.landing");
    expect(rt.getState().tick).toBe(2);
    expect(rt.getEffectiveHero(14).inventory).toContain("Keycard");
    expect(applied).toHaveLength(2);
    expect(rt.getWorldDeltas()).toHaveLength(2);

    // Kael (14) revealed marker 19 for himself; Vance (21) does not see it under perPovKnowledge
    expect(rt.isMarkerRevealed(19)).toBe(true);
    rt.switchPov(21, false);
    expect(rt.isMarkerRevealed(19)).toBe(false);
    expect(rt.getCursor().activeStage).toEqual({ scale: "sector", target: { kind: "burg", id: 12 }, zoom: 5 });

    // Eligible @roam triggers expose cross-scale sector click lead
    const sectorLeads = rt.getEligibleMapTriggers("sector");
    expect(sectorLeads.map(l => l.qualifiedId)).toContain("ch1.vance_lead");

    // Advance travel ticks past 6 -> triggers @trigger tick >= 6 ambush
    const triggered = rt.advanceTravelTicks("sectorJump", 1);
    expect(triggered?.qualifiedId).toBe("ch1.ambush");
    expect(triggered?.mode).toBe("roam");
  });

  it("resolves HeroSheet @check outcomes and fires clock triggers", () => {
    // Roll 1 with agility +2 -> 3 < DC 6 -> fail -> ! clock.alert +4 -> @trigger clock? No clock trigger in sample, jumps to caught
    const { host } = makeHost(1);
    const rt = new StoryRuntime(makeStory(), host);
    rt.start();

    const failRes = rt.choose("ch1.intro#1");
    expect(failRes.checkResult?.success).toBe(false);
    expect(failRes.checkResult?.outcome).toBe("fail");
    expect(failRes.scene.mode).toBe("ended");
    expect(failRes.scene.endingTitle).toBe("Detained");
    expect(rt.getState().clocks.alert).toBe(4);
    expect(rt.getEffectiveHero(14).condition?.injuries).toEqual([{ kind: "shaken" }]);
  });

  it("exports valid .play.json and restores cleanly without losing state or deltas", () => {
    const { host } = makeHost();
    const rt = new StoryRuntime(makeStory(), host);
    rt.start();
    rt.choose("ch1.intro#0");

    const saved = parsePlaySave(JSON.stringify(rt.exportSave("Dockside")));
    const restored = new StoryRuntime(makeStory(), host, saved);
    expect(restored.getState().tick).toBe(2);
    expect(restored.getEffectiveHero(14).inventory).toContain("Keycard");
    expect(restored.getWorldDeltas("Sector-1/astral/system/12|planet-2")).toHaveLength(2);
    const resumed = restored.resume();
    expect(resumed.qualifiedId).toBe("ch1.landing");
    expect(resumed.choices[1]?.locked).toBe(true);
    expect(resumed.choices[1]?.lockedReason).toBe("Missing override");
  });

  it("dispatches @roam map clicks to highest-priority matching scene", () => {
    const { host } = makeHost();
    const onStageChange = vi.fn();
    host.onStageChange = onStageChange;
    const rt = new StoryRuntime(makeStory(), host);
    rt.start();
    rt.choose("ch1.intro#0");

    const clicked = rt.triggerMapClick({ kind: "burg", id: 12 });
    expect(clicked?.qualifiedId).toBe("ch1.vance_lead");
    expect(clicked?.mode).toBe("ended");
  });
});
