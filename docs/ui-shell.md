# UI shell contract

The browser demo is a fixed, viewport-filling game shell. It should feel like a
cabinet, not a web form or a dashboard. Preserve the cabinet chrome, the
screen-level routing, and the library's in-mode back stack.

## Screen graph

```text
boot
  └── title / attract
        ├── watch-setup ──> run ──> pause overlay ──> results
        ├── play-setup  ──> run ──> pause overlay ──> results
        ├── library ──> card ──> document
        │                    └── film
        ├── lab ──> pest
        ├── about
        └── settings
```

Screens are `[data-screen]` sections in `web/index.html`. `showScreen(name)` in
`web/app.js` toggles `hidden`, `is-active`, and `aria-hidden`, updates
`document.body.dataset.screen`, and starts/stops context-specific loops.

## Title

The title screen is a cabinet front with:

- marquee, live attract canvas, menu, records, and control-deck hints;
- six choices: Watch, Play, The Workshop, Library, About, Settings;
- a live autopilot attract loop;
- no web-style hero/card grid.

"The Workshop" is a distinct Lab entry point, not a mode of the historical
run. It carries a small `LAB` tag and never shares controls with the run screen.

## Watch / Play level select

Both setup screens use `buildMazeCards()`. Each card contains:

- a live `<canvas>` preview of the actual historical maze;
- the mouse moving under autopilot, with a visited trail;
- a `LIVE` blinking indicator;
- level number, name, preset key, and description;
- a selected state with an inset brass frame and `SELECTED` tag.

Preview sessions are separate WASM `Session` instances, one per maze. A single
RAF loop updates all visible preview canvases. Previews stop when leaving the
setup screen. `prefers-reduced-motion` renders one static frame instead.

The run mode picker is pill-style; do not regress it to a stack of form rows.
Start buttons are centered and arcade-like.

## Run

The run screen owns the actual `Session`. Keep the X-ray default; the inspector
tabs are Memory, Cutaway, Voice, and Info. The run loop, autopilot/random policy,
manual editing, pause overlay, and results are all in `web/app.js`.

## Library

The library is mounted inside the library screen, not a top-layer page overlay.
`#library-body > .library` fills the viewport. The shell header remains outside the
library's internal view.

Library view stack:

```text
Library collection
  └── Card reader
        ├── Document reader
        └── Film player
```

`libraryController.back()` handles this order. `libraryController.suspend()` stops
voice playback and removes the film iframe when the shell leaves the library.
Escape/back must not skip the card when closing a document or film.

### Card reader

- In-mode `<dialog>` opened with `show()`, not `showModal()`.
- Header/collection are inert while open.
- Left/right paging through the current filtered view, keyboard arrows, swipe,
  rail, related cards.
- Card voice block plays the pre-rendered title/quote/description clip.
- **Play all cards** auto-advances after the selected delay.
- Navigating, opening a document/film, or leaving the library stops audio.

### Document reader

- Header with back, title, download menu.
- TOC + anchored HTML content.
- Deep link: `#library/doc/<id>/<anchor>`.

### Film player

- In-mode 16:9 YouTube `youtube-nocookie.com` iframe.
- Loaded only when opened.
- Five chapter buttons reload the embed at the chapter start.
- YouTube and Archive.org fallbacks.
- Deep link: `#library/film/<card-id>/<seconds>`.
- Remove the iframe on close so playback stops.

## The Workshop (Lab)

The Workshop is a separate destination at `#lab`, never merged into the
historical run. It is a **second cabinet** in the Run screen's grammar: a
`runbar` with HUD pills, a viewport-sized board, a console strip, and a tabbed
inspector — not a centered document page. `web/lab.js` exports
`createLabController({ onLeave })` and returns `{ show(policy?), hide(), back(),
suspend(), setReducedMotion(flag), destroy() }`. `web/app.js` mounts it lazily
and calls `suspend()` when the shell leaves `#lab`.

- Owns a single WASM `LabSession`, recreated on Restart, cartridge change, or
  maze change. All decisions come from Rust; JavaScript only advances and draws.
- Controls mirror the machine, not a form: a policy **cartridge bank**
  (`historical`, `historical-ccw`, `random-open`, `wall-follower-left`), a maze
  **dial** with prev/next readout, and an Auto/Pause, Step, Restart console
  strip. HUD pills show policy, maze, steps, and status; inspector meters show
  moves, bumps, and unique cells.
- There are no native `<select>` elements on the surface. Policy and maze are
  buttons/readouts so the cabinet illusion holds.
- Auto runs on a `setTimeout` cadence (~220 ms), not RAF. Pause and Step clear
  the timer; Step advances exactly one `tick()`. The loop stops on solved.
- Reduced motion (media query or the Settings toggle) disables auto-run; only
  manual Step advances the mouse.
- Stats update after each tick and on restart. The `aria-live` status region
  announces transitions (start, pause, step, solved) so screen readers are not
  flooded at every tick.

### Visual language

The Workshop is a **second cabinet**, not a settings page: it inherits the Run
screen's chrome and HUD grammar, with a blueprint board as its material. It is
not a document column and never scrolls the page.

- `#lab-board` is drawn by `web/lab.js` with its own renderer; it does not call
  the historical `drawMaze()` and does not reuse the run canvas. It sizes like
  `#maze` (viewport-relative, square).
- Cool blue board, minor/major drafting grid, pale walls, cyan mouse, dashed
  amber goal crosshair, and a faint relay-memory arrow in each cell.
- Visited cells are inked faintly; the current cell is brighter.
- The Lab's canvas is marked `data-no-nav` so global menu navigation leaves it
  alone.
- `web/lab.css` overrides only the board, the maze dial, the cartridge bank, the
  meters, and the title-menu tag; everything else is inherited Run-screen chrome.

### Routes

```text
#lab
#lab/<policy>
```

`#lab` opens with the last-selected policy; `#lab/<policy>` selects a known
policy on boot and on `hashchange`. Unknown policy names are ignored. Routes
never write Lab results to storage; Lab records stay out of the historical
`localStorage` namespace.

## Pest Control (fault arena)

Pest Control is a bounded extension of the Workshop, not a mode of the historical
run. It is reached from the Workshop runbar with the **PEST CONTROL** button and
uses the same second-cabinet grammar: runbar + HUD, viewport workspace, console
strip, and inspector drawer. `web/pest.js` exports
`createPestController()` and returns
`{ element, show(), hide(), back(), suspend(), setReducedMotion(flag), destroy() }`.

- Owns one WASM `Arena`, recreated on Reset, maze change, fault change, or mode
  change. All fault schedules, policy decisions, outcomes, and points come from
  Rust; JavaScript only advances and draws.
- Four policy boards run in lockstep on the identical maze and fault timeline.
  Each card has a mini-board (`#pest-board-0` …), points, outcome, moves, and
  bumps. The arena grid is `data-no-nav`.
- Console strip: Start/Pause, Step, Reset, Speed, and a maze dial with prev/next
  readout. Start/Pause toggles label and `aria-pressed`; Step advances exactly
  one `Arena.tick()` while paused.
- Inspector: Clean/Shared/Independent fault mode segmented control; nine fault
  cards with ON/OFF and OFF/5%/10%/20% intensity chips; armed count and
  difficulty stars; Clean sky and Recommended loadouts; live solved/looped/
  exhausted counters; last-fault readout.
- **Bestiary tooltips**: each fault card keeps its technical label, and a small
  bug button (and hovering/focusing the card) opens a tooltip with the literal
  pest, its mechanism, and the effect line. The tooltip is presentation only;
  fault ids, engine effects, and predictor features do not change. It opens on
  pointer hover and keyboard focus, pins on click/tap, and closes on Escape,
  inspector scroll, resize, focus loss, or leaving the screen. The icon wiggles
  once on reveal unless reduced motion is requested.
- **Forecast panel** (top of the inspector): header `Forecast` plus the model hint
  from `predictor_info()` (`model pest-1 · 90% top-1`); a `Purse` row with the
  fake-points balance and `Pick the winner · +100`; and `#pest-forecast`, which
  JavaScript fills with one row per policy (short name, estimate bar,
  percentage, and a Pick button). The caveat line reads "linear model ·
  estimate, not a calibrated probability." If `predict_odds` returns an empty
  array the panel says `no forecast`; it never shows uniform odds as a guess.
- **Pick state**: one policy at a time, clicking the same policy toggles it off.
  The selected row is outlined in brass/cyan and its button reads `Picked` with
  `aria-pressed="true"`. Pick buttons are disabled while a run is active,
  including paused mid-run, so the wager cannot change after the seed is
  chosen.
- **Seed discipline**: odds are computed before Start. At Start, a pick
  generates a fresh `u32` seed (crypto with Math.random fallback), stores it in
  memory, and passes it to `Arena.from_preset`. The seed is not shown while the
  run is live. Pause/Resume continues the same arena and seed.
- **Finish and payout**: winner is the highest `points`; an all-zero table has
  no winner. With a pick: `+100` if it is the unique or tied winner, `+20` if it
  solved but did not win, otherwise `+0`. The purse persists as
  `{ points, wins, plays }` under `theseus.lab.purse.v1`, starting at 500, and
  never touches historical records. The result line reveals
  `Seed <n> · Winner: <policy> · +<payout>` and shows **Replay seed**.
- **Replay seed**: recreates the arena with the revealed seed and starts a fresh
  run with **no wager** (the seed is known, so it cannot be staked).
- **Void rule**: Reset or a maze/mode/fault change during a paid run voids the
  wager, announces "Wager voided," clears the in-memory seed, and pays nothing.
  A settled run has a paid flag and cannot pay twice.
- **Storage**: localStorage is used only for the purse. Historical records and
  the Workshop remain untouched. No network requests are made for the forecast.
- Fault ids: `sensor-glitch`, `faulty-thruster`, `memory-corruption`,
  `bent-whisker`, `wind-shear`, `gear-fault`, `magnet-fault`, `instability`,
  `solar-flare`. The default loadout is sensor glitch + faulty thrusters at 10%
  in shared mode. Solar flare is an amplifier over the relay/sensor faults.
- Outcome taxonomy is `running / solved / looped / exhausted`, rendered neutral,
  green/cyan, amber, and red. The scoreboard counts solved, looped, and
  exhausted across boards.
- The fairness caption lives in the board hint: every policy plays the same maze
  and the same fault timeline.

### Pest routes

```text
#lab/pest
```

`#lab/pest` mounts the Pest Control screen on boot and `hashchange`. It is
never interpreted as a Lab policy named `pest`. Back/Escape returns to the
Workshop (`#lab`), not the title screen. The forecast and fake-points wager live
inside the inspector; they are a prediction game, not real-money gambling.

## Focus and keyboard

- `web/input.js` provides menu focus/gamepad navigation.
- Screen changes focus the first useful control.
- Card reader titles are focus targets for announcements.
- Escape on the shell calls `goBack()`; inside the library it delegates to
  `libraryController.back()` first. `#lab` returns to the title screen and
  `#lab/pest` returns to the Workshop (`#lab`).
- Do not add global Escape handlers that bypass the library stack.
- On entering `#lab`, the first useful control (the Back button or the policy
  cartridge) receives focus; the cartridge buttons and maze dial are ordinary
  buttons, so they keep normal focus behavior.
- On entering `#lab/pest`, focus lands on the screen's first usable control
  (the panel toggle when the inspector is a drawer, otherwise the Back button).
  The arena mini-boards are marked `data-no-nav` so menu navigation skips them.
- On narrow screens the Workshop and Pest Control inspectors become the same
  drawer as the Run inspector, opened from `☰` and closed with `×`.

## CSS ownership

- `web/style.css` — shell, title/cabinet, setup/level select, run, pause, results,
  settings, About, global effects.
- `web/library.css` — library collection, card reader, film, document reader,
  library-specific cabinet overrides.
- `web/lab.css` — Workshop cabinet overrides: blueprint board, maze dial,
  policy cartridge bank, meters, and the `LAB` title-menu tag.
- `web/pest.css` — Pest Control overrides: arena grid, mini-board cards,
  fault loadout cards, intensity chips, mode control, scoreboard, the
  forecast/purse strip, and the bestiary tooltip. Scoped to `.screen-pest` and
  the Workshop's Pest Control entry button.
- `web/library.css`, `web/lab.css`, and `web/pest.css` are loaded after
  `style.css`; overrides rely on that order. `lab.css` styles are scoped to
  `.screen-lab` and `.menu-btn-lab`; `pest.css` styles are scoped to
  `.screen-pest` and `.pest-entry` so the other title items are untouched.

Important layout constraint: `.screen-library .library-scroll` is a flex column and
`#library-body` is the flex child, so `.library` fills the viewport instead of
growing to content height.

## Motion

- `prefers-reduced-motion` disables attract motion, preview animation, CSS
  transitions where meaningful, and citation pulses.
- In the Workshop, reduced motion also disables the auto loop; Step remains
  available.
- In Pest Control, reduced motion disables the auto arena loop; Step advances
  exactly one tick. Mini-boards still redraw after each manual step. The
  bestiary tooltip icon's reveal wiggle is also disabled.
- Keep the synthetic voice controllable; no autoplay on page load.
- Film autoplay is allowed only after the user opens the film.

## Asset versioning

Bump the shared `?v=YYYY-MM-DD.N` query string in `web/index.html` and the module
imports in `web/app.js` whenever CSS/JS changes. The current scheme is a daily
date plus an increment.

## Common regressions to avoid

- Turning the library into a full-page fixed overlay.
- Making the level select look like a radio-card form.
- Letting card audio or the YouTube iframe continue after leaving the library.
- Losing the document/film → card → library back stack.
- Reimplementing maze rules in JavaScript (including Lab policy decisions).
- Reimplementing fault schedules, outcomes, or scoring in JavaScript; Pest
  Control must render only what the Rust `Arena` reports.
- Reimplementing the predictor, odds, or payout in JavaScript; they come from
  the Rust predictor/`Arena` and the fixed local purse rules.
- Merging Lab or Pest Control controls into the historical run, or writing
  their results into the historical records namespace.
- Shipping animated previews without a reduced-motion path.
- Forgetting to bump asset versions after CSS/JS edits.
