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
        ├── about
        └── settings
```

Screens are `[data-screen]` sections in `web/index.html`. `showScreen(name)` in
`web/app.js` toggles `hidden`, `is-active`, and `aria-hidden`, updates
`document.body.dataset.screen`, and starts/stops context-specific loops.

## Title

The title screen is a cabinet front with:

- marquee, live attract canvas, menu, records, and control-deck hints;
- five choices: Watch, Play, Library, About, Settings;
- a live autopilot attract loop;
- no web-style hero/card grid.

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

## Focus and keyboard

- `web/input.js` provides menu focus/gamepad navigation.
- Screen changes focus the first useful control.
- Card reader titles are focus targets for announcements.
- Escape on the shell calls `goBack()`; inside the library it delegates to
  `libraryController.back()` first.
- Do not add global Escape handlers that bypass the library stack.

## CSS ownership

- `web/style.css` — shell, title/cabinet, setup/level select, run, pause, results,
  settings, About, global effects.
- `web/library.css` — library collection, card reader, film, document reader,
  library-specific cabinet overrides.
- `web/library.css` is loaded after `style.css`; overrides rely on that order.

Important layout constraint: `.screen-library .library-scroll` is a flex column and
`#library-body` is the flex child, so `.library` fills the viewport instead of
growing to content height.

## Motion

- `prefers-reduced-motion` disables attract motion, preview animation, CSS
  transitions where meaningful, and citation pulses.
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
- Reimplementing maze rules in JavaScript.
- Shipping animated previews without a reduced-motion path.
- Forgetting to bump asset versions after CSS/JS edits.
