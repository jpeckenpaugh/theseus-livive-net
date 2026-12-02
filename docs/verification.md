# Verification

Run these before handing off or committing UI/content changes.

## Static checks

```sh
cd /Users/jarad/git/theseus

node --check web/app.js
node --check web/library.js
node --check web/lab.js
node --check web/pest.js

python3 -m json.tool web/data/library.json >/dev/null
python3 -m json.tool web/data/documents.json >/dev/null
python3 -m py_compile scripts/build_card_voice.py

git diff --check
```

Rust changes:

```sh
cargo test
cargo run --example demo
cargo run --example compare
```

Lab changes:

```sh
cargo test                  # default members include crates/theseus-lab
cargo test -p theseus-lab
cargo run --example lab     # video1 preset table
```

`cargo test` covers `theseus-sm` and `theseus-lab`. `crates/theseus-wasm` stays
out of the default set and is still built with
`cargo build --release -p theseus-wasm` through `build-wasm.sh`.

## Local server

```sh
./scripts/serve.sh
# http://localhost:8765/
```

If port 8765 is occupied:

```sh
lsof -nP -iTCP:8765 -sTCP:LISTEN
```

## Browser pass

Use a hard refresh after asset-version changes.

### Boot and title

- Boot log completes or skips with Enter.
- Title shows cabinet, marquee, live attract maze, five menu choices.
- About opens and returns.
- Settings toggles persist after reload.

### Watch / Play

- Five level cards show animated maze previews with moving mice.
- Selecting a card updates the brass frame and `SELECTED` tag.
- Both autopilot pills work.
- Start enters the run screen with the selected maze.
- Leaving setup stops preview animation.
- Reduced-motion mode shows static previews.

### Run

- Pause/Resume, Restart, Finish run, Results, Library, Settings, title return.
- X-ray/Top, Historical/Random, CW/CCW, Explore/Goal/Step/Auto controls.
- No console errors.

### Library collection

- All 28 cards show images; no broken thumbnails.
- Search/section filters work.
- Card reader opens with image, credit, title, quote, body, source, tags.
- Paging, rail, related cards, and deep links work.
- Every card has a voice clip and a plausible duration.
- **Hear this card** plays the full title/quote/description clip.
- **Play all cards** auto-advances after the selected pause and stops on
  navigation/close.
- Leaving the library stops playback.

### Film

Route: `#library/film/bell-labs-film`

- Primary Watch action opens the in-cabinet player.
- Chapter buttons jump to the right timestamps.
- Escape/back returns to the card.
- Closing or leaving removes the iframe.
- YouTube/Archive.org fallbacks open externally.

### Documents

Routes:

```text
#library/doc/apparatus
#library/doc/shannon-1951
#library/doc/shannon-1951/page-9-printed-page-179
```

- TOC scrolls to anchors.
- Markdown/PDF/original-scan downloads exist.
- Back returns to the card when opened from one, otherwise to the library.
- No console errors.

### The Workshop (Lab)

Route: `#lab` (and `#lab/<policy>`).

- Sixth title item "The Workshop" opens the Lab; the other five items are
  unchanged.
- Deep links `#lab`, `#lab/historical`, `#lab/historical-ccw`,
  `#lab/random-open`, and `#lab/wall-follower-left` select the policy on boot
  and on `hashchange`.
- The screen is a second cabinet: runbar + HUD, viewport board, console strip,
  inspector. It must not scroll like a document.
- Cycle all five maze presets with the maze dial; the board and HUD redraw.
- Click each policy cartridge; the cartridge, HUD, board, and meters reset.
- Auto runs at a readable cadence; Pause stops it; Step advances exactly one
  decision while paused; Restart resets stats and the board.
- A solved run stops the loop and shows "Solved".
- On a narrow viewport, the `☰` control opens the inspector drawer and `×`
  closes it.
- Escape/back returns to the title screen, stops the timer, and clears the hash.
- Reduced motion (media query or Settings toggle): Auto does not start; Step
  still advances one decision.
- No console errors; Lab results are not written to `localStorage`.
- Historical run screen controls, records, and the library are unchanged.

### Pest Control (fault arena)

Route: `#lab/pest` (entry: **PEST CONTROL** in the Workshop runbar).

- The entry button opens the screen; `#lab/pest` also works as a direct deep
  link on boot and `hashchange`, and is not mistaken for a Lab policy.
- The screen is a second cabinet: runbar + HUD, four blueprint mini-boards
  across on wide screens, console strip, and inspector. On narrow screens the
  grid is one column and the inspector opens as a `☰` drawer.
- The default loadout is sensor glitch 10% + faulty thrusters 10% in shared
  mode; HUD shows 2 armed.
- Toggle each of the nine fault cards off/on and click each intensity chip
  (OFF/5%/10%/20%); the arena resets after a loadout change. Clean sky clears
  every fault; Recommended restores sensor 10 + thruster 10.
- Hovering a fault card (or focusing it) opens a bestiary tooltip with the
  literal pest (e.g. "Bug on a switch", "Moth in the relay"), its mechanism, and
  the effect line. The bug button pins it on click/tap. Escape, inspector scroll,
  resize, focus loss, or leaving the screen closes it. The tooltip is
  presentation only; fault ids, effects, and forecast values do not change.
- Switch fault mode Clean/Shared/Independent; the segmented control and HUD
  update and the arena resets.
- Start runs the lockstep loop at a readable cadence; the button changes to
  Pause with `aria-pressed="true"`; Pause stops it.
- Step advances exactly one tick while paused; Reset clears the run and the
  boards; the maze dial cycles the five presets and resets the arena.
- Mini-boards show walls, goal crosshair, heading, and faint memory arrows;
  cards update outcome, points, moves, and bumps each tick.
- Outcome colors are neutral (running), green/cyan (solved), amber (looped),
  red (exhausted). The scoreboard and total points match the cards.
- The live region announces mode/start/pause/finish without flooding every
  tick. Last-fault text updates when faults fire.
- Back/Escape returns to the Workshop (`#lab`), not the title screen.
- Reduced motion (media query or Settings toggle): Start does not enter the auto
  loop; Step still advances one tick.
- No native `<select>` appears on the Pest Control surface.
- No console errors; only the purse is written to `localStorage` (historical
  records and the Workshop stay untouched).

### Pest Control forecast and wager

Route: `#lab/pest`.

- The Forecast panel shows `model pest-1 · 90% top-1` (from
  `predictor_info()`), a Purse starting at 500, `Pick the winner · +100`, and
  one row per policy with a bar, percentage, and Pick button.
- Change maze, fault mode, and loadout: the estimate bars and percentages
  redraw. On a forced empty `predict_odds` result the panel reads `no forecast`;
  it never shows uniform odds.
- Click a Pick button: that row gets the selected outline and the button reads
  `Picked`; click it again to clear. Only one policy is selected at a time.
- With a pick, press Start: the seed is not shown anywhere during the run. Pick
  buttons are disabled while running and while paused; Pause/Resume continues
  the same boards and seed.
- Let the arena finish: the result line reveals `Seed <n> · Winner: <policy> ·
  +<payout>`, **Replay seed** appears, and the purse updates by the fixed
  `+100`/`+20`/`+0` rule. Reload the page: the purse persists under
  `theseus.lab.purse.v1`. Finish cannot pay twice (paid flag).
- Click **Replay seed**: the arena restarts on the revealed seed with no wager;
  no payout is attached to the replay.
- Start a paid run, then Reset or change maze/mode/faults mid-run: the live
  region announces "Wager voided," no payout occurs, and the seed is cleared.
- Start and finish a run with no pick: it runs normally and no wager is scored.
- No network requests are made for odds; no console errors.

### Visual checks

- Library card images and the new diagrams fit without clipping.
- Image credits are readable under figures.
- Level select still reads as a game level select, not a form.
- Mobile/narrow viewport: level cards wrap, library remains usable, reader
  actions remain reachable.
- Reduced motion: no attract/preview animation or citation pulse.

## Data consistency checks

```sh
python3 - <<'PY'
import json, os, subprocess
d = json.load(open('web/data/library.json'))
missing = []
for c in d['cards']:
    if not c.get('image') or not os.path.exists('web/' + c['image']):
        missing.append((c['id'], 'image'))
    v = c.get('voice')
    if not v or not os.path.exists('web/' + v['audio']):
        missing.append((c['id'], 'voice'))
    else:
        dur = float(subprocess.check_output([
            'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
            '-of', 'default=nk=1:nw=1', 'web/' + v['audio']
        ]).strip())
        if abs(dur - v['duration']) > 0.2:
            missing.append((c['id'], 'duration'))
print('problems:', missing)
PY
```

Expected: no missing images/audio and no duration mismatches.

## Deployment

Push to `main`; `.github/workflows/pages.yml` uploads `web/`.

Public site: <https://theseus.livive.net/>

If GitHub Pages appears stale, verify the workflow completed and do a hard
refresh. Data requests use `cache: "no-cache"`; shell files use the asset version.
