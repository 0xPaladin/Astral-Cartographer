# Premises

**Premises** are optional generation rules that shape the political situation of a sector: how many peoples each state holds, which states are at war, which one dominates, and whether an unclaimed buffer separates them. They sit on top of the ordinary counts — **Species / Cultures**, **States**, **Independent Systems**, **Size Variety** — and work with any [setting pack](Setting-Packs.md). The setting decides the peoples and the words; the premise decides what those peoples are doing to each other.

Open **Create → Sector Civilizations → Premise** to pick a preset or toggle the rules yourself. Editing any control turns the preset into **Custom rules**; the chips only fill the controls. The rules ride the generation request (`options.generation.premise`), so browser options, world recipes and `.map` envelopes keep them and a rebuilt world keeps its premise. Premise rules compose with the sector expansion model (expansionism-driven culture and state expansion and the optional **Hyperspace Currents** toggle).

## Rules

| Rule | What it does |
| :--- | :--- |
| **One culture per empire** | An empire claims only cells of its own culture, so its land is one people. Free systems and the neutral lands keep their own culture rule. |
| **One empire per culture** | Every living culture seats exactly one surface state — never two, never none. The most populous capital of each culture is kept and the rest become ordinary systems; a culture with no capital promotes its most populous system, and a culture with no system at all is skipped with a logged warning. This rule sets the roster: the **States** slider does not cap it. |
| **At war** | The chosen share of living empires is at war (0–100%). The two largest draw first blood, then each new belligerent attacks its largest free neighbour; an odd last empire joins the largest belligerent. A share of `0` means no wars, and random war declarations are skipped while the rule is on. Each war opens a campaign and sets **Enemy** relations both ways. |
| **Dominant power** | The empire on the largest land gets a land quota (20–50%): its frontier is cheaper, its normal growth limit is lifted, and it stops at the quota. The other empires grow naturally, so one large block sits among a spread of smaller powers. If it runs out of accessible land first, it takes what it can. |
| **Neutral zone** | A band of 1–5 cells is cut from the chosen sides' shared borders and released to the neutral lands: **the largest power and its neighbours**, **the two largest powers**, or **every border**. Capitals keep their seats. The band becomes a **Neutral Zone** zone; states and free systems cannot claim it, and disease, famine and other trouble zones flow around it. Systems inside stay independent. Its development follows the bordering powers (`border`), a fixed level, or the wildlands roll (`feral`). |

The neutral zone is cut once, after the empires have grown and before they are named. A later recalculation reads the zone and leaves it unclaimed, so the corridor is stable.

## Presets

The preset chips are data combinations of the rules; the saved state is always the ruleset, so a preset can be tweaked into a custom mix.

| Preset | Rules | Reads as |
| :--- | :--- | :--- |
| **Neutral Zone** | One culture per empire, One empire per culture, At war 0%, Neutral zone 2 cells between the largest power and its neighbours, border development | Every people seats one empire, no wars, and an unclaimed corridor separates the largest power from its neighbours. In Astral Trek that is the human power and its wary neighbours; in any setting it is the same rule with that setting's peoples. |
| **Besieged Sector** | One empire per culture, Dominant power 35%, At war 67% | One large block, two thirds of the empires at war, the largest pair first, and the smaller powers caught around them. The Imperial flavour comes from the setting, not the rules. |

The Besieged Sector leaves **One culture per empire** off: a power that may claim only its own people cannot grow to a third of the sector. Its roster is still unique — one empire per culture — but the besieger crosses peoples. Turn the culture rule on as well for homogeneous empires, and expect the dominant block to be smaller.

## Blending with the counts

| Existing option | With premises |
| :--- | :--- |
| **States** | Still the maximum number of capitals, except **One empire per culture**, which seats exactly one state for every living culture and may seat more than the slider asks. **One culture per empire** can leave a state smaller; **Dominant power** gives one a larger quota, up to its culture's room. |
| **Species / Cultures** | Still the number of peoples. **One culture per empire** makes borders follow the culture map; **One empire per culture** gives each people exactly one empire, with none left out. |
| **Independent Systems** | Sets the share of land left unclaimed: cultures and systems still fill the map, but states stop short, so the systems in the unclaimed land stay independent. A neutral zone is never claimed. |
| **Size Variety** | Still spreads the empires that are not the dominant one. |
| **Galactic Sectors %, Star Systems** | Unchanged. |
| **Setting** | Unchanged: cultures, name bases, vocabulary, technology band and era ladder still come from the pack. |

No rule adds a culture, a free system or a star system. **One empire per culture** may seat more empires than the slider asks so that every living culture has its one empire.

## Scripting

A [script](Scripting.md) can apply a premise by preset id or by a JSON ruleset, then regenerate:

```text
! sector.setPremise "besieged"
! sector.setPremise '{"oneEmpirePerCulture":true,"atWar":{"share":0.5}}'
! sector.generate
```

`sector.setPremise` stores the rules; `sector.generate` starts the regeneration from the stored options and premise (the script returns before generation finishes).

Pinned scripts also receive `@on sector:generated` after a chart finishes, with `seed`, `systems`, `empires` and `zones` in the payload. The state primitives work at any map scale:

```text
@on sector:generated when payload.zones == 0
  ! world.state.carveZone state:1 state:2 2 "Buffer"

! world.state.setForm state:1 "Kingdom"
! world.state.declareWar state:1 state:2
```

`world.state.carveZone` takes the two states, the band width (1–5) and an optional zone name. Dry Run records the effects without applying them, so a premise script can be inspected before it regenerates the sector.

## Persistence

- Recipes and `.map` envelopes store the full ruleset beside the generation options.
- A plain `.map` keeps the **Neutral Zone** as an ordinary zone (by its type), but not the rules that cut it; regenerate from a recipe or envelope to keep the premise itself.

See also: [Setting packs](Setting-Packs.md) · [Astral Cartographer](Astral-Cartographer.md) · [Culture sets](Culture-sets.md) · [Development](Development.md) · [Scripting](Scripting.md)
