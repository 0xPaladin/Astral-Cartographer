import { describe, expect, it } from "vitest";
import { parseChapter, serializeChapterAst } from "@/model/story/if-parser";

const SAMPLE_CHAPTER = `@chapter title:"Act I: Kessel" pov:char:14 tags:[act1,kessel]

// Leading comment should strip without shifting line numbers
=== kessel_arrival ===
@title "Arrival at Kessel"
@pov char:14
@stage system system:12 body:"planet-2" layers:[orbits,labels] transition:jump
@trigger enter system:12 when tick >= 4 & !var.kessel_warned
@trigger click burg:7 when clock.phase == "Night"
@priority 10
@once
@tags [kessel,arrival]

@speaker char:14 (tense) as "Pilot Kael"
The beacon above [[planet:planet-2]] blinks beside [[burg:7|Port Haven]].
Escaped literal: \\[[not_a_chip]].

@narrator
? pov.actions.infiltrate >= d8 & !(var.alarm == true)
  A hidden transponder hums.
  ! reveal marker:19 for pov
  ! pointmap.node marker:19 node:3 reveal
?: tick >= 10
  Patrols sweep the belt.
-
  Static drowns the array.

* ?var.clearance >= 2 (locked: "Requires Clearance 2") [Transmit codes] -> secret_berth
  ! tick +2
  ! pov.take "Nav-Cipher"
  ! world.state.diplomacy state:1 state:4 "Enemy"
+ [Hold orbit] -> @roam
* @check infiltrate dc:6 adv mod:+1 [Slip past dock sensors]
  @success -> bay_interior
    You ghost past the sweep.
  @crit -> bay_interior
    ! set var.clearance += 1
  @fail -> dock_alarm
    ! clock.alert +2
    ! pov.stamina -1
`;

describe("if-parser", () => {
  it("parses chapter metadata, scenes, triggers, conditions, choices, checks, and effects", () => {
    const ast = parseChapter("01_kessel", SAMPLE_CHAPTER);
    expect(ast.diagnostics).toEqual([]);
    expect(ast.title).toBe("Act I: Kessel");
    expect(ast.defaultPov).toEqual({ kind: "character", id: 14 });
    expect(ast.tags).toEqual(["act1", "kessel"]);
    expect(ast.scenes).toHaveLength(1);

    const scene = ast.scenes[0]!;
    expect(scene.id).toBe("kessel_arrival");
    expect(scene.title).toBe("Arrival at Kessel");
    expect(scene.priority).toBe(10);
    expect(scene.once).toBe(true);
    expect(scene.stage).toEqual({
      scale: "system",
      systemBurgId: 12,
      bodyId: "planet-2",
      layers: ["orbits", "labels"],
      transition: "jump"
    });
    expect(scene.triggers).toHaveLength(2);
    expect(scene.triggers[0]?.kind).toBe("enter");
    expect(scene.triggers[1]?.kind).toBe("click");

    expect(scene.choices).toHaveLength(3);
    expect(scene.choices[0]?.sticky).toBe(false);
    expect(scene.choices[0]?.lockedText).toBe("Requires Clearance 2");
    expect(scene.choices[1]?.sticky).toBe(true);
    expect(scene.choices[1]?.target).toEqual({ kind: "roam" });
    expect(scene.choices[2]?.check).toEqual({
      action: "infiltrate",
      dc: 6,
      advantage: true,
      modifier: 1
    });
    expect(scene.choices[2]?.outcomes?.crit?.target).toEqual({ kind: "scene", sceneId: "bay_interior" });
  });

  it("supports all stage scales and tick/clock triggers", () => {
    const src = `=== scales ===
@stage follow_pov zoom:6 layers:[burgIcons]
@trigger tick >= 12 when visited(other)
@trigger clock alert == 4
@trigger journey journey:1 segment:2

! stage world2d system:12 body:"planet-2" target:cell:42 zoom:5
! pov.move pointmap system:12 body:"planet-2" marker:19 node:3
! pov.relation.faction:3 "Friendly"
! pointmap.route marker:19 route:2 open
! journey.advance journey:1 segment:2
-> 02_next.ending
`;
    const ast = parseChapter("01_scales", src);
    expect(ast.diagnostics).toEqual([]);
    const scene = ast.scenes[0]!;
    expect(scene.stage).toEqual({ scale: "follow_pov", zoom: 6, layers: ["burgIcons"] });
    expect(scene.triggers.map(t => t.kind)).toEqual(["tick", "clock", "journey"]);
    expect(scene.body.filter(b => b.kind === "effect")).toHaveLength(5);
    expect(scene.body[scene.body.length - 1]).toMatchObject({
      kind: "jump",
      target: { kind: "scene", chapterId: "02_next", sceneId: "ending" }
    });
  });

  it("round-trips AST back to markup and re-parses cleanly", () => {
    const first = parseChapter("01_kessel", SAMPLE_CHAPTER);
    const serialized = serializeChapterAst(first);
    const reparsed = parseChapter("01_kessel", serialized);

    expect(reparsed.diagnostics).toEqual([]);
    expect(reparsed.scenes).toHaveLength(1);
    expect(reparsed.scenes[0]?.triggers).toHaveLength(2);
    expect(reparsed.scenes[0]?.choices).toHaveLength(3);
    expect(reparsed.scenes[0]?.choices[2]?.outcomes?.crit?.body).toHaveLength(1);
    expect(serializeChapterAst(reparsed)).toBe(serialized);
  });

  it("preserves exact line numbers across multi-line block comments", () => {
    const src = `=== test ===
/* line 2
   line 3 */
! invalid_effect_here
`;
    const ast = parseChapter("01_err", src);
    expect(ast.diagnostics).toHaveLength(1);
    expect(ast.diagnostics[0]?.line).toBe(4);
    expect(ast.diagnostics[0]?.code).toBe("INVALID_EFFECT");
  });
});
