# Faults, temperament, and the oracle

Status: **fault, arena, corpus/predictor, and fake-points prediction layer
implemented; temperament and calibration remain deferred.** The deterministic
fault primitives, lockstep `Arena`, outcome taxonomy, scoring, the `#lab/pest`
Pest Control screen, the committed linear predictor, and the forecast/wager
strip exist in `theseus-lab` and the browser. The predictor never receives the
run seed; the seed is generated at Start and revealed only at finish. This does
not change `lib.rs`, the historical Watch flow, or the current single-board
Workshop.

Working name for the mode: **Pest Control**.

## Why this direction

The Lab currently compares policies under clean conditions. That answers "which
algorithm is faster?" but not "which algorithm survives the machine?" Theseus is
an *electromechanical* artifact, so faults are not arbitrary game modifiers —
they are the kinds of things that actually happened to relay machines: dirty
contacts, slipping drives, a bumped table, a geomagnetic storm.

Two references frame it:

- [`mines.livive.net`](https://mines.livive.net/) **Concurrent**: N models play
  the *identical* seeded board in lockstep, with per-model points and aggregate
  `cleared / detonated / stuck` counters. That is the arena we already planned.
- [`lunar.livive.net`](https://lunar.livive.net/) **Tournament Edition**:
  a hazard loadout (`Sensor Glitch`, `Faulty Thrusters`, `Wind Shear`,
  `Gravity Adjust`, `Meteor Shower`) with intensity levels and the explicit
  contract: *"Every pilot flies the identical course and the identical hazard
  timeline."* That is the fault model to adopt.

The step beyond both: an **oracle** that projects winners and losers from the
configuration, so visitors can predict, and wager points on, outcomes that are
genuinely uncertain.

## The fairness contract

Every comparison in Pest Control holds these fixed across tables:

- maze layout, start cell, goal, turn direction, memory initialization;
- step budget and timeout rules;
- the **fault schedule** (which faults fire, on which tick, with what intensity);
- the seed that generated that schedule.

Only the **policy** (and, optionally, its temperament) varies.

Three fault distributions are legitimate, and they answer different questions:

| Distribution | Applies to | Question | Fairness |
|---|---|---|---|
| **Shared / common-mode** | every table at the same tick | who handles the same surprise best? | fair in a single run |
| **Independent / per-table** | each table separately | who is robust to bad luck? | fair only across many seeds |
| **Adversarial** | the current leader | who survives being targeted? | dramatic, not neutral |

Always offer a **clean run** ("clean sky — no faults") as the baseline, and label
the distribution on the board. A shared schedule with per-table realization is
the default: same events, same timing, each mouse reacts on its own.

Reproducibility rule: the fault schedule seed belongs in the URL and the replay
log. A run that cannot be replayed cannot be audited or bet on.

## Fault taxonomy

Two axes: **which subsystem** fails, and **how the failure is distributed**.

### Existing physical faults (from the earlier proposal)

| Fault | Subsystem | Distribution | Effect | Diegetic name |
|---|---|---|---|---|
| Sensor glitch | perception | per-mouse | `View` serves a stale snapshot for one decision | Dust on the whiskers |
| Faulty thrusters | actuation | per-mouse | a commanded move is dropped, or a coasting mouse drifts | Cockroach on the rails |
| Memory corruption | memory | per-mouse | one relay bit flips: `memory[cell]` changes without a bump | Moth in the relay bank |
| Bent whisker | perception | per-mouse | phantom wall or missed wall in the `View` | Bent whisker |
| Wind shear | world | shared | the same nudge moves every mouse one cell | Draft under the floor |
| Gravity adjust | world | global parameter | turn direction, decay rate, or step budget changes | Sagging floor |
| Meteor shower | topology | shared | a partition drops or a wall appears mid-run | Collapsing partition |

### Mechanical faults (the apparatus under the table)

Theseus is a passive bar-magnet mouse dragged by an electromagnet carriage on two
servo-driven axes, with a relay bank underneath. The new cases come from that
hardware, not from the maze.

| Fault | Subsystem | Distribution | Effect | Notes |
|---|---|---|---|---|
| **Gear fault** | actuation / positioning | per-table (independent) | the lead screw or servo gear slips: the magnet lands short, overshoots, or stalls for a tick | the mouse may be pulled off-cell, or a commanded step may not resolve; distinct from relay logic |
| **Magnet fault** | actuation / coupling | per-table | the carriage magnet loses grip (mouse stays put), fails to close/fire (no pull), or fires uncommanded (a free move) | grip loss and a dropped command are different failures and should be separate flags |
| **Solar flare** | world / EM envelope | shared, correlated | geomagnetic disturbance raises relay bit-flip and misread rates for a window; all tables are affected, not identically | slow envelope, not a single event; period-appropriate for 1950 |
| **Instability** | world / mechanical | shared (vibration) or per-table (one bench) | earthquake, passing train, or a boat's roll shakes the table: missed steps, spurious bumps, partitions drifting | can be periodic (train) or sustained (boat) |

Two of these need a distinction the earlier taxonomy did not have:

- **Gear vs magnet.** A gear fault is the *carriage* mispositioning; a magnet
  fault is the *coupling* between carriage and mouse failing. They produce
  similar visible symptoms (the mouse does not go where commanded) but different
  memory side effects and different fixes. Keep them separate in the UI and the
  log.
- **Solar flare vs sensor glitch.** A sensor glitch is one stale read on one
  mouse. A solar flare is a *global, correlated* elevation of fault probability
  for a window. It multiplies the other faults rather than replacing them.

### Where faults attach

This matters because `lib.rs` is frozen and `Theseus::apply` is authoritative for
movement and memory. Most faults can be modeled **around** it without touching
the core:

- **Action-stream faults** — drop a tick (no `apply`), substitute a direction,
  or emit an extra move after the commanded one. Gear, magnet, and instability
  faults live here. Each `apply` still writes memory exactly as the hardware
  would, which is usually the physically honest result.
- **Perception faults** — the Lab builds the `View`, so it can lie about the
  current cell without touching the maze. A phantom wall makes the policy avoid
  an open edge; if it tries anyway, `apply` still moves. A missed wall makes it
  try; `apply` bumps. The world stays truthful; the sensors do not.
- **Memory faults** — `Theseus::set_memory` is public, so a relay bit flip is a
  clean Lab-side mutation.
- **World faults** — shared nudges and topology changes are extra `apply` calls
  and `set_wall` edits, both public.
- **Envelope faults** — solar flare and sustained instability scale the
  per-tick probability of the above; they are a scheduler concern.

The one thing to avoid is teaching `lib.rs` about faults. If a fault cannot be
expressed around `apply`, it belongs in a future Lab-owned movement layer, and
that should be an explicit decision, not an accident.

### Bestiary (tooltips)

The loadout keeps technical labels so the inspector stays compact. The literal
pest and its mechanism live in a hover/focus tooltip on each fault card. This is
presentation only: fault ids, engine effects, predictor features, and the model
are unchanged.

| Fault id | Tooltip pest | Mechanism | Kind |
|---|---|---|---|
| `sensor-glitch` | Spider in the reed | A web shorts a reed switch; the gauges freeze for a step. | pest |
| `faulty-thruster` | **Bug on a switch** | A beetle holds a contact open; the commanded step never fires. | pest |
| `memory-corruption` | Moth in the relay | A moth bridges a contact; a relay remembers the wrong direction. | pest |
| `bent-whisker` | Beetle on the whisker | A beetle rests on a feeler; a wall reads wrong for one decision. | pest |
| `wind-shear` | Draft under the floor | A draft pushes every mouse at the same time. | physical |
| `gear-fault` | Ants in the gear train | Grit and ants jam the lead screw; the carriage lands off-course. | pest |
| `magnet-fault` | Cricket in the coil | A cricket shorts the coil; the magnet grips, slips, or fires late. | pest |
| `instability` | Rats under the bench | A train, a tremor, or rats shake the table; steps go wrong. | pest |
| `solar-flare` | Solar flare | A geomagnetic storm raises relay and sensor fault rates. | physical |

The tooltip opens on pointer hover and on keyboard focus, pins on click/tap, and
closes on Escape, scroll, or focus loss. The icon wiggles once on reveal unless
reduced motion is requested.

## Temperament: nervous, steady, bold

Faults are the environment. Temperament is the *policy's disposition*. They are
different axes and should not be conflated.

| Trait | Nervous | Steady (historical) | Bold |
|---|---|---|---|
| Bump response | re-check, back off | rotate and continue | push through, accept bumps |
| Memory trust | distrust stale memory | follow memory | override memory toward the goal |
| Glitch response | re-read before committing | ignore one stale read | commit on stale data |
| Goal timeout | long, cautious | 24 (artifact) | short, impatient |
| Explore / exploit | explore-heavy | relay default | goal-greedy |

The interaction is the interesting part: a nervous mouse may be **more robust**
to sensor glitches but slower; a bold mouse is faster on clean boards but more
likely to act on a stale reading or a phantom wall. That trade-off is exactly
what a predictor can learn and what a visitor can bet on.

Temperament is Lab-only. The historical relay is the "steady" baseline and is
never adjusted in Watch.

## The oracle

There is a trap: Theseus is deterministic, so anything that has the board and the
policy can simply *run* the machine and know the answer. That is a **simulator**,
not a classifier. Calling it an oracle would be dishonest.

Faults fix this. Once the fault schedule is seeded, and (for prediction) hidden,
the outcome becomes a distribution, and a predictor is genuinely useful:

- **Ground truth** — the simulator: `LabSession` plus fault schedule. Exact,
  cheap, deterministic.
- **Predictor** — trained on a corpus of runs: *(maze features, policy id, tier
  and knobs, start/goal, fault loadout, intensity) → P(solved / looped /
  exhausted), E[steps], P(win), expected margin*.

Useful features for Theseus: open-cell count, dead-ends, cycle rank, wall count,
start-to-goal distance, degree histogram, and the policy's information tier.

Implementation ladder, cheapest first:

1. a lookup table over maze fingerprints × policy × fault level;
2. logistic regression or a small gradient-boosted tree with exported
   coefficients;
3. a tiny MLP (there is precedent for shipping ONNX in the browser).

Keep inference in Rust (rules live in Rust) and ship a small JSON or ONNX
artifact. The predictor is a **spectator tool**, never a competitor. The
simulator generates labels; the predictor is judged on how well it anticipates
them.

### What the oracle unlocks

- **Odds from priors, not prophecy.** The predictor must not see the hidden fault
  seed; it predicts from the condition and loadout, and the seed is revealed at
  START.
- **Upset detection**: flag races where the favorite is only ~55%, which are the
  ones worth watching.
- **Adaptive difficulty**: pick fault levels that make the projected race close.
- **Surprise score**: how badly the result beat the odds.

## Prediction and betting

Status: **implemented as a fake-points prediction game.** This is not gambling:
there is no money, no real-world value, and no implication of wagering. The
house is a quizmaster. Copy says "prediction" and "pick the winner"; never
"betting for money."

- **Fake points only.** The purse lives in `localStorage` under
  `theseus.lab.purse.v1` with `{ points, wins, plays }`, starting at 500. It is a
  separate Lab namespace and is never merged with historical run records.
- **Hidden information.** The predictor never receives the run seed. Odds are
  computed from `(maze, mode, faults)` before Start; only then is a fresh `u32`
  seed generated for a declared pick. The seed stays in memory and is not
  rendered until all boards finish.
- **Implemented pick type**: pick the winner of the four-policy table. Picking
  one policy toggles it; picking the same policy again clears it.
- **Fixed payout**: pick is the unique winner or among tied winners, `+100`;
  pick solved but did not win, `+20`; otherwise `+0`. A table where every board
  scores 0 has no winner, so no `+100` is paid.
- **Reveal**: at finish the strip shows `Seed <n> · Winner: <policy> · +<payout>`
  and a **Replay seed** button. Replaying uses the revealed seed with no wager,
  so a known seed cannot be staked.
- **Void rule**: Reset, or changing maze/mode/faults while a paid run is in
  progress, voids the wager with no payout, announces "Wager voided," and clears
  the in-memory seed. A settled run is guarded by a paid flag and cannot pay
  twice.
- **Locked picks**: Pick buttons are disabled while a run is active, including
  while paused mid-run, so the stake cannot change after the seed exists.

Without hidden information the deterministic engine makes every pick trivial.
That is the single most important design constraint in this layer.

### The committed model

`theseus-lab` ships a multinomial logistic regression (`predict_odds` as a free
function in the WASM ABI, `predictor_info` for metadata):

- **Model**: linear, `pest-1`, 18 fixed features and four weight vectors of 18
  coefficients (one per policy), followed by a softmax over the requested
  policies.
- **Features**: intercept; five-cell maze one-hot (`getty`, `trace`, `video1`,
  `video2`, `video2a`); three-cell mode one-hot (`clean`, `shared`,
  `independent`); nine fault intensities in canonical `FaultKind::ALL` order,
  scaled to `min(intensity / 20, 1)`. Clean mode zeroes the fault block.
- **Corpus**: 17,950 arena examples; **89.9% held-out top-1 accuracy**. The
  model captures per-maze, per-mode, and per-intensity trends, not interactions
  between faults.
- **Honesty rule**: the seed is not an input. Two runs of the same condition
  with different seeds are indistinguishable to the model.
- **Calibration caveat**: percentages are model estimates, not calibrated
  probabilities. The panel says "linear model · estimate, not a calibrated
  probability." The simulator remains ground truth.

## Mode shape: Pest Control

Reuse the Workshop's second-cabinet grammar:

- **Condition strip** — maze preset, start, goal, turn, memory init, step budget.
- **Fault loadout** — cards with name, category, one-line explanation, and
  `OFF / 5% / 10% / 20%` or `SHARED / INDEPENDENT / ADVERSARIAL`.
- **Loadout summary** — `FAULTS ARMED: 2 · DIFFICULTY ★★☆`.
- **Tables** — N policies in lockstep, each a mini-board with header (id, label,
  tier), live moves/bumps, and status.
- **Outcome taxonomy** — `SOLVED / LOOPED / EXHAUSTED`, mapping to lunar's
  `cleared / detonated / stuck`. "Looped" makes the known deterministic-cycle
  limitation a first-class result.
- **Scoreboard** — total points and `SOLVED / LOOPED / EXHAUSTED` counters.
- **Console** — START/PAUSE, RESET, SPEED.
- **Prediction strip** — pre-run pick and optional wager, odds from the
  predictor, reveal at finish.
- **Fairness caption** — *"Every policy plays the identical maze and the
  identical fault timeline."*

URL shape:

```text
#lab/pest/<maze>?start=0&goal=24&turn=cw&seed=…&faults=sensor:10,thruster:10&shared=1
```

The implemented slice mounts `#lab/pest` and keeps the loadout, mode, and maze
in memory. The fully parameterized query-string form above remains future work.

## What exists, what must be built

| Piece | Status |
|---|---|
| Deterministic `LabSession`, restricted `View`, four presets | exists |
| Per-board renderer and cabinet grammar | exists |
| `set_memory` / `set_wall` / `apply` as fault attach points | exists in the frozen core |
| Fault primitives, schedules, and action-stream wrapping | **implemented** in `theseus-lab` |
| Arena scheduler (N tables, lockstep) | **implemented** in `theseus-lab` and the `Arena` WASM ABI |
| Loop detection (`state_key` repetition) | **implemented** |
| Temperament knobs | to build |
| Scoring and aggregate counters | **implemented** |
| Pest Control fault-loadout and arena UI | **implemented** at `#lab/pest` |
| Corpus generator and predictor | **implemented**: offline corpus, linear `pest-1` artifact, `predict_odds` / `predictor_info` WASM ABI |
| Prediction/forecast UI | **implemented**: forecast strip, pick buttons, model hint, caveat |
| Fake-points wager and purse | **implemented**: `+100` / `+20`, hidden seed, reveal, replay, void rule, `theseus.lab.purse.v1` |
| Calibrated probabilities / temperament | to build |

## Phasing

1. ~~**Fault primitives** in `theseus-lab`: deterministic schedules, per-mouse
   and shared modes, action-stream wrapping, tests. No UI.~~ **Done.**
2. ~~**Fault loadout UI**: cards, intensity, difficulty stars, clean-sky
   baseline, fairness caption.~~ **Done in Pest Control**, not the Workshop.
3. ~~**Arena**: N policies, lockstep, outcomes, counters.~~ **Done.**
4. **Temperament**: nervous / steady / bold dispositions. *Still to build.*
5. ~~**Corpus + predictor**: offline generation, small model, odds.~~
   **Done:** linear `pest-1` model, 18 features, 4×18 weights, 89.9% held-out
   top-1.
6. ~~**Prediction/betting**: hidden seed, pre-run picks, fake points.~~
   **Done in Pest Control:** forecast strip, winner pick, hidden seed at Start,
   `+100`/`+20` fake-points purse, reveal, and replay. Calibration and richer
   pick types remain.
7. **Envelope faults**: solar flare and sustained instability as global,
   time-windowed multipliers. *The fault kinds and intensity envelope exist;
   the full UI treatment is part of the current loadout.*

## Open questions

- Default distribution: shared schedule, independent realization, or both
  selectable?
- Are gear and magnet faults per-table (each bench has its own carriage) or
  common (one shared gantry)? The answer depends on the physical model we
  commit to.
- Should a solar flare multiply all fault rates, or specifically the relay and
  sensor faults?
- Does instability move the mouse, the partitions, or both?
- How much hidden information does the prediction game need before it is fun
  rather than random?
- How should the linear predictor be calibrated, and should calibrated
  probabilities replace raw softmax estimates in the panel?
- How do faults interact with the known conditioned-relearning cycle? A fault
  may break a cycle or create one; the outcome taxonomy must capture both.
- Naming and public copy. "Pest Control" is a working title; the public framing
  must stay educational, not gambling.

## Provenance and inspiration

- `mines.livive.net` Concurrent: identical board, lockstep, per-model scores,
  aggregate outcome counters.
- `lunar.livive.net` Tournament Edition: hazard loadout, intensity levels,
  identical hazard timeline, clean-sky baseline.
- The apparatus described in [`apparatus.md`](apparatus.md): passive magnet
  mouse, carriage, relay bank.
- The widely repeated origin story of the word "bug" (a moth in a relay at
  Harvard Mark II) is period-adjacent and thematically apt; verify any specific
  claim before it goes into public copy.
