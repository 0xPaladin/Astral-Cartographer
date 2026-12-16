# Plan — Astral Fleet Support: Standard Hulls from Population, Paid in Capacity

Updated: 2026-12-16. **Status: Phases 0–4 delivered**; only the deferred items remain. Branch `astral_military`,
fast-forwarded to `origin/dev-001`. Inputs: `src/data/settings/*.ts`,
`src/model/physical/astral-naming.ts`, `src/model/political/military-generator.ts`,
`src/model/economy/polity-economy.ts`, `src/data/space-classes.ts`.

Companions: [astral-military.md](astral-military.md), [astral-system-economy.md](astral-system-economy.md),
[system-population.md](system-population.md), [economy.md](../domain/economy.md),
[Astral-Cartographer.md](../wiki/Astral-Cartographer.md).

---

## 1. Goal

Size Astral fleets by what a polity's **population** can base and its **capacity** can keep, so that
an empire of 100 worlds at a standard wartime footing supports **4,000–6,000 standard hulls**. A
standard hull is a unit of fleet force: a destroyer is 0.86, a cruiser 1.14. A polity that favours
small ships gets more hulls, one that favours big ships fewer, from the same support.

Population comes first. System population is far below where it should be, and capacity is
people-scaled, so every fleet figure depends on it.

---

## 2. What generated sectors show

Four sectors generated headlessly with the app's default sector options (1280×800, Twin Arms, 20
states, 12 cultures), Astral Trek and Verse with two seeds each: 80 states, 938–1,071 systems each.
The temporary probe becomes a calibration suite in Phase 4.

### 2.1 Population

Population points do not depend on the setting. 71–76% of systems roll a habitable world.

| Systems | Share | Points, median | Points, mean | People today, Astral Trek |
|---|---:|---:|---:|---|
| All | 100% | 2.9 | 4.0 | median 8M, mean 36M |
| With a habitable world | 71–76% | 3.1–3.6 | 4.5–4.7 | mean 47M |
| Core (10+ points, forced habitable) | 7% | 12.6–13.7 | 15.3–16.3 | median 160–190M |
| State capital | 2% | 11.6–19.2 | 17–20.5 | median ≈ 0.3B, mean 0.45–0.73B |

An average habitable system has 47 million people; a capital about half a billion.

### 2.2 Fleets

- **Fleets are tiny.** A state of 85–160 systems fields 56 ships (median), 275 at most, drafted
  from port population points and the war alert.
- **The goods equipment gate demotes ships and troops to militia.** `Military.getEquipped` divides
  what the state consumed of a unit's goods by the demand for them. Command systems buy only the
  cheapest good per need, so starship parts and advanced arms are never consumed. Of 6,608 drafted
  ships, 3,976 survive (60%); militia levies are 81% of ground strength (median), 100% in some
  states.
- **The naval cap never binds.** It is `100 + 40 per system + 5 per million people` in regiment
  headcount and counts the army as well as the fleet.
- **Fleet upkeep is priced as army power.** At `power × 20` with the development multiplier a
  standard hull costs 10.5–16.8 capacity a day.

### 2.3 War alert

Alert is `expansionism realized × diplomacy × neighbours`, clamped to 1–20. Nearly every state has
an enemy somewhere, so diplomacy multiplies by 3 and the spread comes from expansionism and
neighbours.

| | Min | p25 | Median | p75 | p90 | Max |
|---|---:|---:|---:|---:|---:|---:|
| Alert, 80 states | 1 | 2.0 | 4.3 | 7.5 | 16.5 | 20 |

- 55% of states sit at or above 4, 42% at or above 6, 20% at or above 9.
- 12.5% sit on the floor of 1 and 10% on the cap of 20.
- **Big empires are calm.** States of 100+ systems have a median alert of 2.0 (9 states, one at or
  above 4); 60–99 systems 3.9; under 60 systems 6. Expansionism is divided by area, so a large
  state reads as less aggressive.
- The military share of the pool is drawn earlier, when state forms are set, from a different alert
  scale: 31–70% of the pool, median about 48%.

What the standard wartime alert does to the footing `√(alert ÷ standard)`, clamped to 0.5–2:

| Standard | 100+ systems | 60–99 systems | Under 60 | All states, median | At the 2× cap | At the 0.5 floor |
|---|---:|---:|---:|---:|---:|---:|
| 2 | 1.00 | 1.40 | 1.73 | 1.46 | 20 | 0 |
| 3 | 0.82 | 1.14 | 1.41 | 1.19 | 12 | 0 |
| **4** | 0.71 | 0.99 | 1.22 | 1.03 | 9 | 10 |
| 6 | 0.58 | 0.81 | 1.00 | 0.84 | 0 | 16 |

**Recommendation: keep 4.** It is the median state, so half the sector is at or above the standard
wartime footing. Great powers sit at about 70% of their establishment unless threatened, which
reads as a peacetime establishment for an established empire. At 2, three quarters of states would
be at or above standard and a quarter at twice their establishment; at 6, nearly three in five
would sit below standard and no state would reach double.

---

## 3. Decisions

Settled with the user:

1. **Ships are compared by force power.** A standard hull is 42 power, between a destroyer (36) and
   a cruiser (48).
2. **Fleet support scales with population.**
3. **Capacity polities are fully equipped.** Non-market polities no longer pass through the goods
   equipment gate.
4. **Rescale system population first.** Delivered: every setting with a system scale was raised
   twenty-fold, so an average habitable system holds about a billion people and a capital about ten
   billion in Astral Trek.
5. **War alert is the footing**, with 4 the standard wartime alert — confirmed against §2.3.

Proposed:

6. **Capacity sets the floor** at 4 capacity a standard hull a day.
7. **Doctrine decides composition.** Ship counts follow from spending standard hulls on the classes
   the polity favours and its shipyards can build.
8. **Everything else stays.** Ground armies, the fantasy military, the order of battle, placement,
   Living World posture and market accounting are unchanged.

---

## 4. The model

### 4.1 Population rescale

```
system people = peopleAtOne × population points²      // exponent and corePoints unchanged
```

| Setting | People per point² | Average habitable system | Capital |
|---|---:|---:|---:|
| Astral Trek | 1M → 20M | 47M → 0.94B | 0.6B → 11.6B |
| Astral Imperium | 2M → 40M | ×2 | ×2 |
| Grimdark | 3M → 60M | ×3 | ×3 |
| Verse | 5M → 100M | ×5 | ×5 |
| Near Future | 1M → 20M | ×1 | ×1 |
| Sword & Planet | 0.4M → 8M | ×0.4 | ×0.4 |

Every pack moved twenty-fold, so per-system regimes stay comparable inside one sector. Under the
new Astral Trek scale:

| | Median | Mean | Largest |
|---|---:|---:|---:|
| Habitable system | 0.23B | 0.94B | |
| Core world | 3.3–3.8B | 5.7–6.7B | 48–107B |
| State capital | 5.6B | 11.6B | |
| A whole sector | | | 680–830B in total |

What it changes:

- **Capacity rises about eighteen-fold.** A 100-system state's pool goes from 4,094 to 78,128.
  Local needs rise with people, so net over gross barely moves; big worlds pay a little more upkeep
  a head.
- **Fixed capacity prices become lighter:** starbase upkeep at 5 a starbase and army power at
  `UPKEEP_COST` 20 do not scale with people.
- **Unrest from size** gains 0.05 per decade of people before the profile multiplier.
- **Star classes and habitability rolls do not move:** `corePoints` stays in points.
- **Star markers:** the size ladder tops out at 10 billion, which under 1% of Trek systems and
  5–7% of Verse systems now pass. `BRIGHT_POP` raised to 100 billion.
- Nothing new is persisted: people are derived from points.

### 4.2 Standard hulls

```
hulls(class) = class power ÷ STANDARD_HULL_POWER          // 42
```

| Fighter | Corvette | Frigate | Destroyer | Cruiser | Carrier | Battleship | Dreadnought | Support |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 0.24 | 0.38 | 0.62 | 0.86 | 1.14 | 1.67 | 2.26 | 2.86 | 0.24 |

The stock doctrine averages 0.77 standard hulls a ship. Development keeps multiplying battle
power, not cost.

### 4.3 Establishment

```
establishment = HULLS_PER_ROOT_BILLION × Σ systems √(people ÷ 1 billion)      // 115
```

Support grows with the square root of people. Linear would let a few core worlds host most of the
fleet, since people grow with the square of a system's points; the root keeps hulls spread across
worlds while a capital still bases three times an average system.

| System, Astral Trek | People | Standard hulls |
|---|---:|---:|
| Outpost | 20M | 16 |
| Colony | 200M | 51 |
| Average habitable | 1B | 115 |
| Capital | 10B | 364 |

**Non-habitable systems.** 24–29% of systems roll no habitable world. They keep the same population
points but hold only `VOID_POPULATION_SHARE` (5%) of the people those points give a habitable
system: stations, belts and outposts instead of worlds. The share is applied in `peopleOf` and
inverted in `pointsForPeople`; habitability comes from the seeded `generateSystem` roll (core worlds
and capitals forced), with an optional stored `burg.habitable` override. Settling it dropped
establishments 13–17%, so `HULLS_PER_ROOT_BILLION` moved from 100 to 115 to stay on the §5.1 target.

### 4.4 Footing

```
footing = clamp(√(alert ÷ STANDARD_WARTIME_ALERT), 0.5, 2)      // standard 4
```

Peacetime keeps half the establishment, the standard wartime footing all of it, total war up to
twice. Fielding above the establishment is a surge and pays the existing progressive over-cap
premium.

### 4.5 Capacity

```
affordable = (military priority − army need) ÷ UPKEEP_PER_HULL      // 4; unbounded without a polity ledger
fielded    = affordable < establishment
              ? affordable
              : the largest fleet up to establishment × footing that the priority can pay
fleet upkeep = fielded × UPKEEP_PER_HULL × (1 + NAVAL_OVERCAP_PENALTY × over²)
               over = max(0, fielded ÷ establishment − 1)
```

- The fleet is never larger than the polity can keep. Underfunding appears only when the pool
  shrinks later or ships are added by hand or capture. Market polities and maps without an economy
  run have no ledger, so the establishment alone bounds them.
- One hull costs the same capacity in every setting, so richer settings have slack and poorer
  empires are clamped.

### 4.6 Composition and homeports

- Each homeport (the capital and the shipyards) receives fielded standard hulls in proportion to
  its population, the capital counting 1.5.
- A homeport spends them on the fleet branches its development allows, using today's branch shares,
  state type and regime doctrine, but no longer the alert. Ships of a branch = standard hulls spent
  ÷ hull weight.
- The platoons flow into the existing order of battle unchanged. No shipyard above TL2 means no
  fleet, as today. The allocation uses no randomness.

---

## 5. Calibration on generated sectors

### 5.1 The 100-world empire

Astral Trek under the new scale, states of 85–100 systems, at the standard wartime footing:

| Systems | People | Establishment | Fielded | Ships | Cost at 4 a hull | Military priority | Share |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 85 | 68B | 5,542 | 5,542 | 7,200 | 22,168 | 39,952 | 55% |
| 85 | 54B | 4,419 | 4,419 | 5,700 | 17,676 | 26,062 | 68% |
| 89 | 67B | 4,804 | 4,804 | 6,200 | 19,216 | 28,822 | 67% |
| 93 | 32B | 4,425 | 3,446 | 4,500 | 13,784 | 14,114 | 98% |
| 100 | 69B | 4,819 | 4,819 | 6,300 | 19,276 | 24,966 | 77% |

100 worlds come to 4,400–5,500 standard hulls, about 5,700–7,200 ships in the stock doctrine. The
establishment costs two thirds of the military priority; the poor 32-billion state is clamped to
3,400. Four of the five were generated at alert 1–2.3, where they field 2,400–3,450.

With the void share applied and `HULLS_PER_ROOT_BILLION` at 115, the calibration suite's three
85–100-system states read 4,204, 4,813 and 5,454 standard hulls at 50–66 billion people, all funded
at their standard wartime footing.

The same systems in Verse, with five times the people, base 10,400–12,700 standard hulls for
42–88% of a priority that is also larger.

Fleets today: 16–262 ships for the same states.

### 5.2 Doctrine at 5,000 standard hulls

Regime doctrines, widened in Phase 3:

| Doctrine | Standard hulls a ship | Ships |
|---|---:|---:|
| Post-scarcity (few heavy, automated hulls) | 1.34 | 3,700 |
| Stratified (legacy capitals, subject legions) | 0.83 | 6,000 |
| Standard | 0.77 | 6,500 |
| Alien despotism (escort swarm) | 0.55 | 9,100 |

A polity favouring escorts over capital ships moves its hull count by more than twofold.

### 5.3 Constants

| Constant | Value | Meaning |
|---|---:|---|
| `peopleAtOne` | 20M | Astral Trek people per population point² |
| `STANDARD_HULL_POWER` | 42 | fleet power in a standard hull |
| `HULLS_PER_ROOT_BILLION` | 115 | standard hulls a one-billion system bases |
| `UPKEEP_PER_HULL` | 4 | capacity a day that keeps a standard hull |
| `STANDARD_WARTIME_ALERT` | 4 | the alert where the footing is 1 |
| `FOOTING_MIN` / `FOOTING_MAX` | 0.5 / 2 | peacetime reserve and total-war surge |
| `NAVAL_OVERCAP_PENALTY` | 1.5 | unchanged |

Tune the constants, never the formula.

---

## 6. Phases

### Phase 0 — Rescale system population (delivered)

- `peopleAtOne` ×20 in every pack with a system scale: Astral Trek 20M, Astral Imperium 40M,
  Grimdark 60M, Verse 100M, Near Future 20M, Sword & Planet 8M. Exponent and `corePoints`
  unchanged.
- The star marker ladder's `BRIGHT_POP` raised to 100 billion.
- Tests that pin the scale and the people-scaled economy figures updated; the faction-access delta
  test relaxed to two decimals, where comfort moves with the scale.
- [system-population.md](system-population.md), the wiki (Astral Cartographer, Setting Packs)
  updated.
- **Exit:** an average habitable system reads about a billion in Astral Trek; the suite passes.

### Phase 1 — Capacity polities equip from capacity (delivered)

- `Military.getEquipped` returns full equipment for every unit of a non-market polity. The gate
  stays for market polities.
- On generated sectors the gate had been cutting the drafted fleet to corvettes and destroyers
  (6,608 ships drafted, 3,976 kept) and turning a median 81% of ground strength into militia
  levies; a command polity now drafts everything.
- Tests: a command polity equips in full while a market polity keeps the gate (partial equipment
  from munitions, none for ships needing parts).
- **Exit:** a command polity drafts its ships and troops; no platoon becomes militia.

### Phase 2 — Standard hulls and fleet support (delivered)

- `hulls` on `SpaceClassStats`, from class power ÷ 42.
- `src/model/political/fleet-support.ts`: the constants, `footingOf`, `rootBillions` and
  `establishmentOf`, `fleetPremium`, `fleetUpkeep`, `fleetFielded` and `fleetHulls`. Pure numbers in,
  numbers out.
- `PolityEconomy.ofState(state, { armyNeed })` takes the army's need as an optional context, so
  affordability nets it without the economy importing the military (which imports the economy).
  `forces` now reports establishment, fielded, affordable, footing and the surge multiplier;
  `NAVAL_CAP_BASE`, `NAVAL_CAP_PER_SYSTEM` and `NAVAL_CAP_PER_MILLION` are gone, and the cap no
  longer counts the army.
- `Military.getUpkeepNeed` is `army power × UPKEEP_COST + fleetUpkeep(fielded, establishment)`: the
  surge premium prices the fleet only. A market-mode Astral fleet, with no priority to pay it, is
  bounded by its worlds alone. Fleet regiments whose unit types carry no space class (legacy
  roster-keyed fleets) keep the old power pricing until Phase 3 redrafts them.
- The Forces card shows `fielded / establishment`, the footing, affordable and the surge; the state
  CSV carries establishment and fielded.
- `fleet-support.test.ts` pins the weights, the root-billion establishment, the footing clamp, the
  clamp-to-priority and paid-surge behaviour, and the ship/hull count over a military list. The
  over-cap polity test became a surge test.
- Verified on a generated sector: Aftenia (85 systems) bases 5,542, Dunia (100) 4,819 and fields
  2,410 at its peacetime alert, Wickia (135) is clamped to the 3,388 its priority keeps.
- **Exit:** the Forces card shows standard hulls; the 100-system states of §5.1 are funded.

### Phase 3 — Draft, squadrons and alert (delivered)

- Astral fleets are drafted per state from the hulls the polity fields: the ledger's fielded hulls
  at the army need its ground platoons already raise (development multiplier included), or
  establishment × footing for a market polity with no ledger. The capital and the shipyards (TL3
  and up) take shares by population, the capital ×1.5; each spends on the branches its development
  allows by today's branch shares, state type and regime doctrine, at class weight. Survey
  flotillas now draft too; they had no state-modifier entry before. No random numbers.
- `formAstral` aggregates each fleet/army's forces by type directly on the top-level formation (no
  task forces, divisions, garrisons or squadrons); its component's blocks carry the whole strength
  without the old 20-block split. Player-created CAG/AG groups become the battle units.
- `Military.setAlert` scales fleets by the footing ratio and armies by the alert ratio; the rebuilt
  blocks keep the scaled strength (their cap grows with the ratio instead of truncating).
- Regime doctrines widened: for 5,000 standard hulls, post-scarcity fields 3,700 ships, stratified
  6,000, standard 6,500, alien despotism 9,100.
- Battle scale check, headless corvette battles at equal strength: 30 ships a side gave 2 ships a
  battalion over 43 rounds; 200 → 10 over 40; 1,000 → 50 over 96; 7,000 → 350 over 137. The 40
  battalion cap holds (20 a side) and every battle resolved under a second with live battalions on
  both sides. No engine change: at fleet scale a battalion is a squadron of the line, and
  task-force fights (200–1,000 ships) stay near the old range. The `SPACE_POPULATION_SCALE` comment
  now reads ten ships to a point, the space block.
- Tests: the hundred-system draft (4,000–6,000 hulls at alert 4, funded, no generated
  sub-formations) and alert footing scaling; existing suites pass.
- **Exit:** a 100-system state fields 4,000–6,000 standard hulls at alert 4 in Astral Trek, fully
  funded, without generated breakouts.

### Phase 4 — UI, docs and calibration suite (delivered)

- State dialog Forces card: `fielded / establishment` in standard hulls, ships, footing, affordable
  and the surge premium only when fielding above the establishment.
- Map tokens, the globe pins and the regiment labels count ships for Astral fleets
  (`Military.getTotal`); the Armed Forces overview adds a Ships column (screen and CSV), and the
  Formation Inspector shows ships for fleets and troops for armies in the summary, the tree and
  the engage list.
- Docs: the economy domain page, the wiki (Astral Cartographer military section, Military Forces
  equipment note, Economy CSVs), [astral-military.md](astral-military.md) (fleet support shipped,
  decision 8 resolved).
- `fleet-support.test.ts` pins the model and `fleet-support.scenarios.test.ts` generates a sector
  and pins §2 and §5: average habitable system and capital people, the alert range, and the
  hundred-system states drafting 4,000–6,000 standard hulls at alert 4, funded, within the block
  cap.
- **Exit:** docs match; both suites pass.

### Deferred

- Living World replacement: shipyards rebuilding losses from the capacity stockpile. Fleets are not
  mustered in Living World today.
- Market-mode Astral polities (Near Future, Sword & Planet, frontier states) get the same hull model
  at one credit per capacity, uncalibrated against their credit income.
- Army refits and musters still price in credits.

---

## 7. Tests

- Population: 20M per point² in Astral Trek and the ratios in the other packs; a 7.1-point system
  reads a billion.
- Hull weight from class power; the stock doctrine averages 0.77 standard hulls a ship.
- Establishment: `115 × Σ √(people ÷ 1 billion)`; the states of §5.1 land in 4,000–6,000 at footing 1.
- Footing: alert 1 → 0.5, 4 → 1, 16 → 2, clamped.
- Capacity: the §5.1 states are funded at ratio 1; the 32-billion state is clamped to what its
  priority keeps; Verse rests on its ceiling.
- Surge: alert 9 in Verse fields 1.5× the establishment with the premium paid; a poor empire cannot
  surge past its priority.
- Doctrine: an escort-heavy table yields more ships than a battleline table at equal standard hulls.
- Tech gating: a TL3 shipyard fields only strike wings and corvettes.
- Fleets/armies: generated formations have no sub-formations; blocks sum to `u`.
- `setAlert` scales fleets by the footing ratio and armies by the alert ratio.
- Equipment: a command polity drafts no militia from fleet platoons; a market polity keeps the gate.
- Fantasy navies, `UPKEEP_COST` for armies and market ledgers are unchanged.
- Same seed replays the same fleet.

---

## 8. Risks and open questions

- **The standard wartime alert is yours to call.** §2.3 has the evidence; 4 is recommended.
- **Capital points vary from 2.5 to 73.** The rescale gives a mean capital of 11.6 billion, but the
  median is 5.6 billion because a state's capital is not always its largest system. Raising the
  median means larger capital points in the burgs generator, not a different scale.
- **Non-habitable systems** keep only the 5% void share of their points' people; they average about
  10 million instead of 200 million under the new scale.
- **Fleet and army power are not on one cost scale.** Capacity buys about 200× more battle power in
  ships than in troops at the new hull price. Armies stay on `UPKEEP_COST`; a matching army
  establishment is the natural follow-up.
- **Battle scale.** Fleet-level engagements reach 7,000 ships a side in Astral Trek and 20,000 in
  Verse.
- **Old saves** keep their small fleets and old people until Astral is re-entered or the military is
  regenerated.
- **Performance.** A 100-world empire carries about 50–70 fleet regiments instead of about 45; the
  map still draws one token a fleet.
