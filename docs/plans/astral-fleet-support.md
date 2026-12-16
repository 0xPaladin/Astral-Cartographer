# Plan — Astral Fleet Support: Standard Hulls from Worlds, Paid in Capacity

Updated: 2026-12-16. **Status: proposed, not implemented.** Branch `astral_military`, fast-forwarded
to `origin/dev-001`. Inputs: `src/model/political/military-generator.ts`,
`src/model/economy/polity-economy.ts`, `src/data/space-classes.ts`.

Companions: [astral-military.md](astral-military.md), [astral-system-economy.md](astral-system-economy.md),
[economy.md](../domain/economy.md), [Astral-Cartographer.md](../wiki/Astral-Cartographer.md).

---

## 1. Goal

Size Astral fleets by what a polity's **worlds** can base and its **capacity** can keep, so that a
standard empire of 100 worlds at a standard wartime footing supports **4,000–6,000 standard hulls**
(a destroyer or cruiser). A polity that favours small ships gets more hulls, one that favours big
ships fewer, from the same support.

Today fleet counts come from the pre-capacity model and are not tied to either worlds or capacity.

---

## 2. What the capacity shift did to fleets

Measured on a synthetic reference empire through the real economy and military code: 100 systems,
population points `25 / rank^0.6` (capital 25, sum 353), development 50–85, a shipyard every fourth
system, a command polity with a Monarchy budget.

**Fleets are still drafted from port population points.** Ships scale with the war alert and nothing
else, identically in every setting:

| War alert | 1 | 2 | 4 | 9 | 16 |
|---|---:|---:|---:|---:|---:|
| Ships drafted | 36 | 74 | 146 | 332 | 589 |

**The naval cap never binds.** It is `100 + 40 per system + 5 per million people` in regiment
headcount, it counts the army as well as the fleet, and the reference empire uses 4–48% of it in
Astral Trek at alerts 1–10 and 12% or less in Verse.

**Fleet upkeep is priced as army power.** A fleet of 4,530 standard hulls would need about 45,000
capacity a day, against a military priority of 1,097 (Astral Trek) to 5,533 (Verse) at alert 4.

**The goods equipment gate demotes ships to militia.** `Military.getEquipped` divides what the state
consumed of a unit's goods by the demand for them. Command systems buy only the cheapest good per
need, so starship parts and advanced arms are never consumed and every ship class that needs them is
raised as `militia` levies instead:

| 100-world empire | Ships drafted | Ships after the gate | What survives | Militia levies |
|---|---:|---:|---|---:|
| Reference | 146 | 54 | 51 corvettes, 3 destroyers | 1,154 |
| Capital-heavy | 104 | 41 | 39 corvettes, 2 destroyers | 660 |
| Every world 7 points | 264 | 22–94 | corvettes and destroyers | 2,401–4,980 |

Cruisers, carriers, battleships, dreadnoughts, strike wings and survey ships vanish from every
command polity that has an economy run. Ground units needing advanced goods demote the same way.
This is the likeliest reason fleet counts broke with the shift to capacity; confirm it on a real
sector before Phase 1.

---

## 3. Decisions

Proposed; confirm or strike before Phase 1.

1. **Fleets are sized in standard hulls.** A destroyer is 1, a cruiser 1.25; every ship class has a
   hull weight.
2. **Worlds set the ceiling.** Every system bases 10 standard hulls and 10 more per population
   point. 100 reference worlds come to 4,530.
3. **War alert is the footing.** The square root of alert over 4, clamped to 0.5–2. Alert 4 is the
   standard wartime footing, where the military takes 65% of the pool after starbase upkeep.
4. **Capacity sets the floor.** A standard hull costs 0.2 capacity a day. The fleet is never larger
   than the military priority can keep: a rich empire rests on its ceiling, a poor one fields what it
   can pay.
5. **Doctrine decides composition.** Ship counts follow from spending the standard-hull budget on
   the classes the polity favours and its shipyards can build.
6. **Capacity polities equip from capacity.** Non-market polities no longer pass through the goods
   equipment gate; their readiness is the upkeep ratio, as it already is for funding.
7. **Everything else stays.** Ground armies, the fantasy military, the order of battle, placement,
   Living World posture and market accounting are unchanged.

Why population points and not people: capacity grows with people, and people grow with the square
of a world's points, so a fleet proportional to people would let a few core worlds host most of it.
Linear in points spreads hulls across worlds and leaves capacity to decide what is affordable.

Why the ceiling is the same in every setting: the anchor is worlds, so the same 100 worlds field
about the same fleet in Astral Trek and Verse. Richer settings have capacity to spare, poorer
empires are clamped by it.

---

## 4. The model

```
establishment = HULLS_PER_SYSTEM × systems + HULLS_PER_POINT × Σ population points
footing       = clamp(√(alert / STANDARD_WARTIME_ALERT), FOOTING_MIN, FOOTING_MAX)
affordable    = (military priority − army need) / UPKEEP_PER_HULL      // unbounded before an economy run
fielded       = affordable < establishment
                 ? affordable
                 : the largest fleet up to establishment × footing that the priority can pay
fleet upkeep  = fielded × UPKEEP_PER_HULL × (1 + NAVAL_OVERCAP_PENALTY × over²)
                 over = max(0, fielded / establishment − 1)
```

- `establishment` is what the worlds can base at the standard wartime footing.
- `fielded` above the establishment is a surge; it pays the existing progressive over-cap premium.
- A drafted fleet always fits its priority. Underfunding appears only when the pool shrinks later or
  ships are added by hand or capture.

### 4.1 Hull weight

`hulls` joins `SpaceClassStats`: the class already supplies the cost identity.

| Class | Fighter | Corvette | Frigate | Destroyer | Cruiser | Carrier | Battleship | Dreadnought | Support |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Hulls | 0.2 | 0.33 | 0.67 | 1 | 1.25 | 2 | 3 | 4 | 0.5 |

### 4.2 Footing

| War alert | 1 | 2 | 4 | 6 | 9 | 16+ |
|---|---:|---:|---:|---:|---:|---:|
| Footing | 0.50 | 0.71 | 1.00 | 1.22 | 1.50 | 2.00 |
| Military share of the pool | 45% | 53% | 65% | 74% | 85% | 100% |

Peacetime keeps half the establishment, the standard wartime footing all of it, total war up to
twice.

### 4.3 Composition and homeports

- Each homeport (the capital and the shipyards) receives fielded hulls in proportion to its
  population, the capital counting 1.5.
- A homeport spends them on the fleet branches its development allows, using today's branch shares,
  state type and regime doctrine, but no longer the alert. Ships of a branch = hulls spent ÷ hull
  weight.
- The platoons then flow into the existing order of battle unchanged: reserve, theaters, numbered
  fleets, task forces. No shipyard above TL2 means no fleet, as today.
- The allocation uses no randomness, so the same seed raises the same fleet.

### 4.4 Upkeep

`Military.getUpkeepNeed` becomes `army power × UPKEEP_COST + fielded hulls × UPKEEP_PER_HULL ×
premium` for Astral fleets. Fantasy navies and ground armies keep `UPKEEP_COST`.

---

## 5. Calibration

Reference empire as in §2, at the standard wartime footing: **4,530 standard hulls, 5,120 ships**
in the stock doctrine (1,280 strike wings, 960 corvettes, 800 frigates, 640 destroyers, 560
cruisers, 320 carriers, 240 battleships, 160 dreadnoughts, 160 survey ships).

Fielded standard hulls by setting and alert. Every fleet is fully funded:

| Setting | People | Pool | Priority at alert 4 | Affordable | Alert 1 | 4 | 9 | 16 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Astral Trek | 2.3B | 2,070 | 1,097 | 4,844 | 2,265 | 4,530 | 4,721 | 4,002 |
| Astral Imperium | 4.6B | 4,066 | 2,225 | 10,484 | 2,265 | 4,530 | 6,795 | ≈7,100 |
| Verse | 11.4B | 9,919 | 5,533 | 27,025 | 2,265 | 4,530 | 6,795 | 9,060 |

Astral Trek is the leanest setting, so it is the one that cannot surge: capacity binds it from
alert 9. Every richer setting rests on the ceiling until total war.

100 worlds at alert 4 by population shape:

| Shape | Σ points | Establishment | Astral Trek | Astral Imperium | Verse |
|---|---:|---:|---:|---:|---:|
| Capital 30, others 2 | 228 | 3,280 | 3,280 | 3,280 | 3,280 |
| Reference | 353 | 4,530 | 4,530 | 4,530 | 4,530 |
| Every world 7 | 700 | 8,000 | 8,000 | 8,000 | 8,000 |
| Every world 2 | 200 | 3,000 | 240 | 921 | 2,882 |

An empire of a hundred two-point outposts has the ceiling but not the capacity, so it fields what
its pool keeps.

Doctrine at 4,530 standard hulls:

| Doctrine | Hulls per ship | Ships |
|---|---:|---:|
| Escort-heavy (escorts ×2, capitals ×0.5) | 0.70 | 6,460 |
| Stock | 0.88 | 5,120 |
| Battleline (capitals ×3, escorts ×0.5) | 1.60 | 2,830 |

The shipped regime multipliers (×0.7–×1.35) move hull counts by under 10%. For "favouring smaller
or bigger ships" to show, Phase 3 widens them.

### 5.1 Constants

| Constant | Value | Meaning |
|---|---:|---|
| `HULLS_PER_SYSTEM` | 10 | standard hulls every system bases |
| `HULLS_PER_POINT` | 10 | and per population point |
| `UPKEEP_PER_HULL` | 0.2 | capacity a day that keeps a standard hull |
| `STANDARD_WARTIME_ALERT` | 4 | the alert where the footing is 1 |
| `FOOTING_MIN` / `FOOTING_MAX` | 0.5 / 2 | peacetime reserve and total-war surge |
| `NAVAL_OVERCAP_PENALTY` | 1.5 | unchanged |

Tune the constants, never the formula.

---

## 6. Phases

### Phase 0 — Measure real sectors

- Run the reference probe on generated Astral Trek, Imperium, Grimdark and Verse sectors.
- Record per state: systems, Σ population points, shipyards, alert, pool, and the fleet before and
  after the equipment gate.
- **Exit:** Σ points for a 100-system state lands near 300–500 and the median alert near 2–4, or the
  constants in §5.1 are moved to match.

### Phase 1 — Capacity polities equip from capacity

- `Military.getEquipped` returns full equipment for every unit of a non-market polity. The gate
  stays for market polities.
- **Exit:** a command polity drafts its ships and troops; no fleet platoon becomes militia.

### Phase 2 — Standard hulls and fleet support

- `hulls` on `SpaceClassStats`.
- New `src/model/political/fleet-support.ts`: the constants, `footingOf`, `fleetHulls` (ships and
  standard hulls of a regiment list) and `fleetFielded`. Pure, taking unit types as a parameter so
  the economy can import it.
- `PolityEconomy.forcesOf` reports the establishment, fielded and affordable hulls and the footing,
  counting only fleet regiments. `NAVAL_CAP_BASE`, `NAVAL_CAP_PER_SYSTEM` and
  `NAVAL_CAP_PER_MILLION` go.
- `Military.getUpkeepNeed` prices Astral fleets by the hull as in §4.4.
- **Exit:** the Forces card shows standard hulls; the reference empire's fleet need fits its
  priority.

### Phase 3 — Draft, squadrons and alert

- Fleet platoons come from `fleetFielded` and the homeport rule in §4.3, replacing the port
  population draft for Astral fleets.
- `createRegiment` splits a task force into numbered squadrons of at most 20 blocks. Today a
  regiment keeps 20 blocks of 10 ships while `u` and `a` report the whole strength, so a large task
  force would fight at a fraction of its listed ships.
- `Military.setAlert` scales fleets by the footing ratio and armies by the alert ratio, as now.
- Widen the regime doctrine multipliers so doctrines span roughly 3,000–6,500 hulls.
- Battle scale check: run headless space battles at 200, 1,000 and 4,600 ships a side. The tactical
  field was tuned for 1–30 ships a battalion; raise the space battalion count or mark size if
  battalions run past that.
- **Exit:** the reference empire fields 4,000–6,000 standard hulls at alert 4 in every setting,
  fully funded, with no regiment over 20 blocks.

### Phase 4 — UI, docs and calibration suite

- State dialog Forces card: fleet `fielded / establishment` in standard hulls, the footing, ships,
  and the over-cap premium only during a surge.
- Armed Forces overview, Formation Inspector, the map token and the globe pin show ships for
  fleets. The state CSV adds establishment and fielded hulls.
- `docs/domain/economy.md`, the wiki and [astral-military.md](astral-military.md) decision 8 (the
  hull pool it deferred).
- `fleet-support.test.ts` pins §5 on the reference fixture.
- **Exit:** docs match; the calibration suite passes.

### Deferred

- Living World replacement: shipyards rebuilding losses from the capacity stockpile. Fleets are not
  mustered in Living World today.
- Market-mode Astral polities (Near Future, Sword & Planet, frontier states) get the same hull model
  at one credit per capacity, uncalibrated against their credit income.
- Army refits and musters still price in credits.

---

## 7. Tests

- Hull weight per class; the stock doctrine averages under one standard hull per ship.
- Establishment: the reference empire lands in 4,000–6,000 at footing 1; a world of P points bases
  `10 + 10P`.
- Footing: alert 1 → 0.5, 4 → 1, 16 → 2, clamped.
- Capacity: Astral Trek reference at alert 4 is funded at ratio 1; the sparse empire is clamped to
  what its priority keeps and still funded; a richer setting rests on the ceiling.
- Surge: alert 9 in Verse fields 1.5× the establishment with the premium paid; Astral Trek cannot
  surge past its priority.
- Doctrine: an escort-heavy table yields more hulls than a battleline table at equal standard hulls.
- Tech gating: a TL3 shipyard fields only strike wings and corvettes.
- Squadrons: no regiment above 20 blocks; blocks sum to `u`.
- `setAlert` scales fleets by the footing ratio and armies by the alert ratio.
- Equipment: a command polity drafts no militia from fleet platoons; a market polity keeps the gate.
- Fantasy navies, `UPKEEP_COST` for armies and market ledgers are unchanged.
- Same seed replays the same fleet.

---

## 8. Risks and open questions

- **Synthetic reference.** §2 and §5 use a fixture, not a generated sector. Phase 0 measures before
  any constant is locked.
- **Is alert 4 the standard wartime footing?** It assumes a typical embattled state sits at alert
  2–4. If the median is lower, lower `STANDARD_WARTIME_ALERT`.
- **Hull ladder.** Proposed weights follow tonnage. Power-derived weights (`power ÷ 42`) flatten
  capitals to 2.5 destroyers and make doctrine matter less.
- **Setting-invariant hulls.** Alternatively size hulls by √people so one hull costs the same capacity
  in every setting: Astral Trek would then field 0.45× the Verse fleet for the same worlds.
- **Fleet and army scale.** Capacity buys about 40× more battle power in ships than in troops (100
  destroyers: 36 power for 20 capacity; 1,000 infantry: 1 power for 20). The reference fleet's
  nominal power is about 2,000 against single digits for its army. Armies keep the population draft
  and `UPKEEP_COST`; a matching army establishment is the natural follow-up.
- **Equipment in capacity polities.** Full (proposed), or scaled down where the raising system is
  in shortage.
- **Battle scale.** Fleet-level engagements reach 4,600 ships a side.
- **Old saves** keep their small fleets until Astral is re-entered or the military is regenerated.
  Nothing new is persisted.
- **Performance.** A 100-world empire carries about 50 fleet regiments instead of about 45; the map
  still draws one token a fleet.

To measure a live sector from the browser console:

```js
FMG.pack.states.filter(s => s.i && !s.removed).map(s => {
  const systems = FMG.pack.burgs.filter(b => b.i && !b.removed && b.state === s.i);
  const points = systems.reduce((total, b) => total + (b.population || 0), 0);
  return [s.name, s.alert, systems.length, points, 10 * systems.length + 10 * points];
});
```
