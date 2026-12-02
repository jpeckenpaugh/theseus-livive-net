// Pest Control — the Theseus fault arena.
//
// Every policy plays the identical maze and the identical fault timeline. All
// decisions, fault events, outcomes, and points come from the Rust `Arena`
// WASM class; this module only builds the cabinet controls, advances the
// arena, and draws the four mini-boards.
//
// Controller shape matches the library/lab controllers:
//   const pest = createPestController({ onLeave });
//   pest.show()  pest.hide()  pest.back()  pest.suspend()
//   pest.setReducedMotion(flag)  pest.destroy()
//
// The forecast strip adds a spectator prediction game: the Rust predictor
// returns per-policy win estimates from (maze, mode, faults) only, and a
// fake-points purse is kept in its own `theseus.lab.*` namespace. The run seed
// is generated at Start, after the odds are drawn, and is never fed back to the
// predictor. No real money, no network.

import {
  Arena,
  lab_policy_names,
  lab_policy_label,
  predict_odds,
  predictor_info,
  preset_names,
} from "./pkg/theseus_wasm.js";

const N = 5;
const START = 0;
const GOAL = 24;
const ARENA_SEED = 0x9e3779b9;
const AUTO_BASE = 420;
const AUTO_SCALE = 3;

const PURSE_KEY = "theseus.lab.purse.v1";
const PURSE_START = 500;
const PAYOUT_WIN = 100;
const PAYOUT_SOLVED = 20;

const PRESET_ORDER = ["getty", "trace", "video1", "video2", "video2a"];
const PRESET_LABELS = {
  getty: "Getty",
  trace: "Trace",
  video1: "Film I",
  video2: "Film II",
  video2a: "Film IIa",
};

const FALLBACK_POLICIES = [
  "historical",
  "historical-ccw",
  "random-open",
  "wall-follower-left",
];

const FALLBACK_POLICY_LABELS = {
  historical: "Historical (clockwise)",
  "historical-ccw": "Historical (counterclockwise)",
  "random-open": "Random open exit",
  "wall-follower-left": "Wall follower (left hand)",
};

const SHORT_LABELS = {
  historical: "Relay · CW",
  "historical-ccw": "Relay · CCW",
  "random-open": "Random",
  "wall-follower-left": "Wall · L",
};

// Static presentation table. The intensity is the only thing this module
// sends to Rust; every effect is implemented in `theseus-lab`.
// Visible labels stay technical so the loadout does not get noisy. The literal
// pest and its mechanism live in the hover/focus tooltip (`pest` + `mechanism`).
const FAULTS = [
  {
    id: "sensor-glitch",
    name: "Sensor glitch",
    blurb: "stale readings",
    category: "perception",
    pest: "Spider in the reed",
    mechanism: "A web shorts a reed switch; the gauges freeze for a step.",
    kind: "pest",
  },
  {
    id: "faulty-thruster",
    name: "Faulty thrusters",
    blurb: "dropped command",
    category: "actuation",
    pest: "Bug on a switch",
    mechanism:
      "A beetle holds a contact open; the commanded step never fires.",
    kind: "pest",
  },
  {
    id: "memory-corruption",
    name: "Relay bit flip",
    blurb: "memory changes without a bump",
    category: "memory",
    pest: "Moth in the relay",
    mechanism:
      "A moth bridges a contact; a relay remembers the wrong direction.",
    kind: "pest",
  },
  {
    id: "bent-whisker",
    name: "Bent whisker",
    blurb: "a wall is read wrongly",
    category: "perception",
    pest: "Beetle on the whisker",
    mechanism: "A beetle rests on a feeler; a wall reads wrong for one decision.",
    kind: "pest",
  },
  {
    id: "wind-shear",
    name: "Floor draft",
    blurb: "every mouse is nudged at once",
    category: "world",
    pest: "Draft under the floor",
    mechanism: "A draft pushes every mouse at the same time.",
    kind: "physical",
  },
  {
    id: "gear-fault",
    name: "Gear fault",
    blurb: "carriage lands off-course",
    category: "apparatus",
    pest: "Ants in the gear train",
    mechanism: "Grit and ants jam the lead screw; the carriage lands off-course.",
    kind: "pest",
  },
  {
    id: "magnet-fault",
    name: "Magnet fault",
    blurb: "grip loss or uncommanded pull",
    category: "apparatus",
    pest: "Cricket in the coil",
    mechanism: "A cricket shorts the coil; the magnet grips, slips, or fires late.",
    kind: "pest",
  },
  {
    id: "instability",
    name: "Table shake",
    blurb: "missed step or spurious bump",
    category: "world",
    pest: "Rats under the bench",
    mechanism: "A train, a tremor, or rats shake the table; steps go wrong.",
    kind: "pest",
  },
  {
    id: "solar-flare",
    name: "Solar flare",
    blurb: "relay and sensor faults intensify",
    category: "envelope",
    pest: "Solar flare",
    mechanism: "A geomagnetic storm raises relay and sensor fault rates.",
    kind: "physical",
  },
];

const FAULT_BY_ID = Object.fromEntries(FAULTS.map((fault) => [fault.id, fault]));
const INTENSITIES = [0, 5, 10, 20];
const INTENSITY_LABELS = { 0: "OFF", 5: "5%", 10: "10%", 20: "20%" };

const BUG_SVG =
  '<svg class="pest-fault-info-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><ellipse cx="12" cy="13" rx="5" ry="7"></ellipse><path d="M12 6v14"></path><path d="M7 9 3 6M7 13H2M7 17l-4 3M17 9l4-3M17 13h5M17 17l4 3"></path><circle cx="12" cy="4.6" r="1.6" fill="currentColor" stroke="none"></circle></svg>';
const DEFAULT_LOADOUT = { "sensor-glitch": 10, "faulty-thruster": 10 };
const RECOMMENDED_LOADOUT = { "sensor-glitch": 10, "faulty-thruster": 10 };

const MODE_LABELS = {
  clean: "Clean",
  shared: "Shared",
  independent: "Independent",
};

const OUTCOME_KEYS = ["running", "solved", "looped", "exhausted"];
const OUTCOME_LABELS = ["Running", "Solved", "Looped", "Exhausted"];

const DIR_DX = [0, 1, 0, -1];
const DIR_DY = [-1, 0, 1, 0];

export function createPestController({ wasm, onLeave } = {}) {
  const api = wasm || {
    Arena,
    lab_policy_names,
    lab_policy_label,
    predict_odds,
    predictor_info,
    preset_names,
  };

  const screen = document.querySelector('[data-screen="pest"]');
  if (!screen) {
    throw new TypeError("createPestController: the pest screen is missing");
  }

  const grid = screen.querySelector("#pest-grid");
  const faultList = screen.querySelector("#pest-faults");
  const modeBank = screen.querySelector("#pest-mode");
  const mazeLabelEl = screen.querySelector("#pest-maze-label");
  const mazePrev = screen.querySelector("#pest-maze-prev");
  const mazeNext = screen.querySelector("#pest-maze-next");
  const autoBtn = screen.querySelector("#pest-auto");
  const stepBtn = screen.querySelector("#pest-step");
  const resetBtn = screen.querySelector("#pest-reset");
  const speedInput = screen.querySelector("#pest-speed");
  const cleanSkyBtn = screen.querySelector("#pest-clean-sky");
  const recommendedBtn = screen.querySelector("#pest-recommended");
  const live = screen.querySelector("#pest-live");
  const hudMode = screen.querySelector("#pest-hud-mode");
  const hudFaults = screen.querySelector("#pest-hud-faults");
  const hudPoints = screen.querySelector("#pest-hud-points");
  const statStatus = screen.querySelector("#pest-stat-status");
  const armedEl = screen.querySelector("#pest-armed");
  const difficultyEl = screen.querySelector("#pest-difficulty");
  const solvedEl = screen.querySelector("#pest-solved");
  const loopedEl = screen.querySelector("#pest-looped");
  const exhaustedEl = screen.querySelector("#pest-exhausted");
  const lastFaultEl = screen.querySelector("#pest-last-fault");
  const panelToggle = screen.querySelector("#pest-panel-toggle");
  const panelClose = screen.querySelector("#pest-panel-close");
  const tip = screen.querySelector("#pest-tip");
  const tipTitle = screen.querySelector("#pest-tip-title");
  const tipKind = screen.querySelector("#pest-tip-kind");
  const tipMech = screen.querySelector("#pest-tip-mech");
  const tipEffect = screen.querySelector("#pest-tip-effect");
  const forecastEl = screen.querySelector("#pest-forecast");
  const forecastModelEl = screen.querySelector("#pest-forecast-model");
  const pursePointsEl = screen.querySelector("#pest-purse-points");
  const predictionResultEl = screen.querySelector("#pest-prediction-result");
  const replaySeedBtn = screen.querySelector("#pest-replay-seed");

  const reduceQuery =
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  const abort = new AbortController();
  const { signal } = abort;

  const mazes = readMazes();
  const policies = readPolicies();

  let arena = null;
  let timer = null;
  let auto = false;
  let tipPinned = false;
  let tipTrigger = null;
  let mix = { ...DEFAULT_LOADOUT };
  let lastNonZero = { ...DEFAULT_LOADOUT };
  let mode = "shared";
  let maze = mazes.includes("video1") ? "video1" : mazes[0] || "video1";
  let reduceOverride = null;
  let arenaBroken = false;
  let cards = [];

  // Forecast / wager state. `seed` is the in-memory run seed; it is never
  // rendered until `revealedSeed` is set at settle time.
  let pick = null;
  let odds = [];
  let seed = ARENA_SEED;
  let revealedSeed = null;
  let runActive = false;
  let wagerActive = false;
  let paid = false;
  let purse = loadPurse();

  function splitList(value) {
    return String(value || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function readMazes() {
    let names = [];
    try {
      names = splitList(api.preset_names());
    } catch {
      names = [];
    }
    const ordered = PRESET_ORDER.filter((id) => names.includes(id));
    return ordered.length > 0
      ? ordered
      : names.length > 0
        ? names
        : [...PRESET_ORDER];
  }

  function readPolicies() {
    try {
      const names = splitList(api.lab_policy_names());
      if (names.length > 0) return names;
    } catch {
      /* wasm not ready; use the four known presets */
    }
    return [...FALLBACK_POLICIES];
  }

  function policyFull(name) {
    try {
      return api.lab_policy_label(name) || name;
    } catch {
      return FALLBACK_POLICY_LABELS[name] || name;
    }
  }

  function policyShort(name) {
    return SHORT_LABELS[name] || policyFull(name);
  }

  function mazeLabel(id) {
    return PRESET_LABELS[id] || id;
  }

  function faultName(id) {
    return FAULT_BY_ID[id]?.name || id;
  }

  /* ── purse and forecast ─────────────────────────────────── */

  function cleanCount(value) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) return 0;
    return Math.floor(number);
  }

  function loadPurse() {
    const fresh = { points: PURSE_START, wins: 0, plays: 0 };
    if (typeof localStorage === "undefined") return fresh;
    let raw = null;
    try {
      raw = localStorage.getItem(PURSE_KEY);
    } catch {
      return fresh;
    }
    if (!raw) return fresh;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return fresh;
      return {
        points: cleanCount(parsed.points),
        wins: cleanCount(parsed.wins),
        plays: cleanCount(parsed.plays),
      };
    } catch {
      return fresh;
    }
  }

  function savePurse() {
    purse.points = cleanCount(purse.points);
    purse.wins = cleanCount(purse.wins);
    purse.plays = cleanCount(purse.plays);
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(
        PURSE_KEY,
        JSON.stringify({
          points: purse.points,
          wins: purse.wins,
          plays: purse.plays,
        }),
      );
    } catch {
      /* storage may be full or blocked; the purse stays in memory */
    }
  }

  function updatePurse() {
    if (!pursePointsEl) return;
    pursePointsEl.textContent = String(cleanCount(purse.points));
    pursePointsEl.title = `${cleanCount(purse.wins)} wins · ${cleanCount(
      purse.plays,
    )} wagers`;
  }

  function randomSeed() {
    try {
      if (typeof crypto !== "undefined" && crypto.getRandomValues) {
        return crypto.getRandomValues(new Uint32Array(1))[0] >>> 0;
      }
    } catch {
      /* fall through to Math.random */
    }
    return Math.floor(Math.random() * 0x100000000) >>> 0;
  }

  function wagerInProgress() {
    return runActive && wagerActive && !paid;
  }

  function clearReveal() {
    revealedSeed = null;
    if (predictionResultEl) {
      predictionResultEl.hidden = true;
      predictionResultEl.textContent = "";
    }
    if (replaySeedBtn) replaySeedBtn.hidden = true;
  }

  function showVoidNotice() {
    if (!predictionResultEl) return;
    predictionResultEl.textContent = "Wager voided — conditions changed.";
    predictionResultEl.hidden = false;
  }

  function updateModelHint() {
    if (!forecastModelEl) return;
    let info = null;
    try {
      if (typeof api.predictor_info === "function") {
        info = JSON.parse(api.predictor_info());
      }
    } catch {
      info = null;
    }
    const version = info && typeof info.version === "string" ? info.version : "";
    const accuracy = info ? Number(info.accuracy) : NaN;
    if (version && Number.isFinite(accuracy)) {
      forecastModelEl.textContent = `model ${version} · ${Math.round(
        accuracy * 100,
      )}% top-1`;
    } else if (version) {
      forecastModelEl.textContent = `model ${version}`;
    } else {
      forecastModelEl.textContent = "model estimate";
    }
  }

  function refreshForecast() {
    updateModelHint();
    odds = [];
    if (typeof api.predict_odds === "function") {
      try {
        const raw = api.predict_odds(
          maze,
          mode,
          faultsCsv(),
          policies.join(","),
        );
        if (raw && raw.length === policies.length) {
          odds = Array.from(raw, (value) => {
            const number = Number(value);
            if (!Number.isFinite(number)) return 0;
            return Math.max(0, Math.min(1, number));
          });
        }
      } catch (error) {
        console.error("[Theseus pest]", error);
        odds = [];
      }
    }
    if (odds.length === 0) pick = null;
    renderForecast();
  }

  function renderForecast() {
    if (!forecastEl) return;
    forecastEl.replaceChildren();
    updatePurse();

    if (odds.length !== policies.length || odds.length === 0) {
      const empty = document.createElement("p");
      empty.className = "pest-forecast-empty";
      empty.textContent = "no forecast";
      forecastEl.append(empty);
      return;
    }

    policies.forEach((name, index) => {
      const value = odds[index];
      const selected = pick === name;

      const row = document.createElement("div");
      row.className = "pest-forecast-row";
      row.dataset.policy = name;
      row.dataset.selected = String(selected);

      const label = document.createElement("span");
      label.className = "pest-forecast-name";
      label.textContent = policyShort(name);

      const bar = document.createElement("span");
      bar.className = "pest-forecast-bar";
      bar.setAttribute("aria-hidden", "true");
      const fill = document.createElement("span");
      fill.className = "pest-forecast-fill";
      fill.style.width = `${Math.max(0, Math.min(100, value * 100)).toFixed(1)}%`;
      bar.append(fill);

      const pct = document.createElement("span");
      pct.className = "pest-forecast-pct";
      pct.textContent = `${Math.round(value * 100)}%`;

      const button = document.createElement("button");
      button.type = "button";
      button.className = "pest-pick";
      button.textContent = selected ? "Picked" : "Pick";
      button.setAttribute("aria-pressed", String(selected));
      button.setAttribute(
        "aria-label",
        `${selected ? "Clear pick for" : "Pick"} ${policyShort(name)}`,
      );
      button.disabled = runActive;
      button.addEventListener("click", () => togglePick(name), { signal });

      row.append(label, bar, pct, button);
      forecastEl.append(row);
    });
  }

  function togglePick(name) {
    if (runActive) {
      announce("Picks are locked while a run is active.");
      return;
    }
    if (!policies.includes(name) || odds.length !== policies.length) return;
    pick = pick === name ? null : name;
    renderForecast();
    announce(pick ? `Pick: ${policyShort(pick)}.` : "Pick cleared.");
  }

  function isReduced() {
    if (reduceOverride !== null) return Boolean(reduceOverride);
    return Boolean(reduceQuery && reduceQuery.matches);
  }

  function announce(message) {
    if (live) live.textContent = message;
  }

  /* ── pest tooltip ───────────────────────────────────────── */

  function positionTip(trigger) {
    if (!tip || tip.hidden || !trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const margin = 8;
    let left;
    let top;

    // Prefer the open space to the left of the inspector so the tooltip does
    // not cover the loadout; fall back to the right, then above/below.
    if (rect.left - width - margin >= margin) {
      left = rect.left - width - margin;
      top = rect.top;
    } else if (rect.right + width + margin <= window.innerWidth) {
      left = rect.right + margin;
      top = rect.top;
    } else {
      left = rect.left + rect.width / 2 - width / 2;
      top = rect.top - height - margin;
      if (top < margin) top = rect.bottom + margin;
    }

    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - height - margin));
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function showTip(fault, trigger) {
    if (!tip) return;
    if (tipTitle) tipTitle.textContent = fault.pest;
    if (tipKind) {
      tipKind.textContent = fault.kind === "physical" ? "physical" : "pest";
    }
    if (tipMech) tipMech.textContent = fault.mechanism;
    if (tipEffect) tipEffect.textContent = `Effect: ${fault.blurb}.`;
    tip.hidden = false;
    tipTrigger = trigger;
    // Restart the little wiggle on every reveal.
    const icon = tip.querySelector(".pest-tip-icon");
    if (icon) {
      icon.classList.remove("is-wiggling");
      void icon.offsetWidth;
      icon.classList.add("is-wiggling");
    }
    positionTip(trigger);
  }

  function hideTip() {
    if (!tip) return;
    tip.hidden = true;
    tipPinned = false;
    tipTrigger = null;
  }

  function closePanel() {
    document.body.classList.remove("panel-open");
  }

  function armedCount() {
    return FAULTS.reduce(
      (count, fault) => count + ((mix[fault.id] || 0) > 0 ? 1 : 0),
      0,
    );
  }

  function totalIntensity() {
    return FAULTS.reduce((sum, fault) => sum + (mix[fault.id] || 0), 0);
  }

  function difficultyStars() {
    const total = totalIntensity();
    if (total <= 0) return "☆☆☆";
    if (total <= 10) return "★☆☆";
    if (total <= 30) return "★★☆";
    return "★★★";
  }

  function faultsCsv() {
    return FAULTS.filter((fault) => (mix[fault.id] || 0) > 0)
      .map((fault) => `${fault.id}:${mix[fault.id]}`)
      .join(",");
  }

  function setLoadout(next) {
    mix = {};
    for (const fault of FAULTS) {
      const value = Number(next[fault.id]) || 0;
      mix[fault.id] = INTENSITIES.includes(value) ? value : 0;
      if (mix[fault.id] > 0) lastNonZero[fault.id] = mix[fault.id];
    }
  }

  /* ── fault loadout UI ───────────────────────────────────── */

  function buildFaultCards() {
    if (!faultList) return;
    faultList.replaceChildren();
    for (const fault of FAULTS) {
      const card = document.createElement("article");
      card.className = "pest-fault";
      card.dataset.fault = fault.id;

      const head = document.createElement("div");
      head.className = "pest-fault-head";

      const copy = document.createElement("div");
      copy.className = "pest-fault-copy";
      const name = document.createElement("strong");
      name.textContent = fault.name;
      const blurb = document.createElement("em");
      blurb.textContent = fault.blurb;
      copy.append(name, blurb);

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "pest-fault-toggle";
      toggle.dataset.toggle = fault.id;
      toggle.setAttribute("aria-label", `Toggle ${fault.name}`);
      toggle.addEventListener(
        "click",
        () => {
          const current = mix[fault.id] || 0;
          const next = current > 0 ? 0 : lastNonZero[fault.id] || 10;
          if (next > 0) lastNonZero[fault.id] = next;
          mix[fault.id] = next;
          afterLoadoutChange(`${fault.name} ${next > 0 ? "on" : "off"}.`);
        },
        { signal },
      );

      const info = document.createElement("button");
      info.type = "button";
      info.className = "pest-fault-info";
      info.dataset.info = fault.id;
      info.setAttribute("aria-label", `About ${fault.name}`);
      info.setAttribute("aria-describedby", "pest-tip");
      info.innerHTML = BUG_SVG;
      info.addEventListener(
        "click",
        (event) => {
          event.stopPropagation();
          if (tipPinned && tipTrigger === info) {
            hideTip();
            return;
          }
          tipPinned = true;
          showTip(fault, info);
        },
        { signal },
      );

      head.append(copy, info, toggle);

      card.addEventListener(
        "pointerenter",
        () => {
          if (!tipPinned) showTip(fault, card);
        },
        { signal },
      );
      card.addEventListener(
        "pointerleave",
        () => {
          if (!tipPinned) hideTip();
        },
        { signal },
      );
      card.addEventListener(
        "focusin",
        () => {
          if (!tipPinned) showTip(fault, card);
        },
        { signal },
      );
      card.addEventListener(
        "focusout",
        (event) => {
          if (tipPinned) return;
          if (!card.contains(event.relatedTarget)) hideTip();
        },
        { signal },
      );

      const chips = document.createElement("div");
      chips.className = "pest-intensity";
      chips.setAttribute("role", "group");
      chips.setAttribute("aria-label", `${fault.name} intensity`);
      for (const level of INTENSITIES) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.dataset.level = String(level);
        chip.textContent = INTENSITY_LABELS[level];
        chip.setAttribute(
          "aria-label",
          level === 0
            ? `${fault.name} off`
            : `${fault.name} ${INTENSITY_LABELS[level]} intensity`,
        );
        chip.addEventListener(
          "click",
          () => {
            if (level > 0) lastNonZero[fault.id] = level;
            mix[fault.id] = level;
            afterLoadoutChange(
              `${fault.name} ${level === 0 ? "off" : `${level} percent`}.`,
            );
          },
          { signal },
        );
        chips.append(chip);
      }

      const category = document.createElement("span");
      category.className = "pest-fault-cat";
      category.textContent = fault.category;

      card.append(head, chips, category);
      faultList.append(card);
    }
    syncFaultCards();
  }

  function syncFaultCards() {
    if (!faultList) return;
    for (const card of faultList.querySelectorAll("[data-fault]")) {
      const id = card.dataset.fault;
      const value = mix[id] || 0;
      card.dataset.armed = value > 0 ? "true" : "false";
      const toggle = card.querySelector("[data-toggle]");
      if (toggle) {
        toggle.textContent = value > 0 ? "ON" : "OFF";
        toggle.setAttribute("aria-pressed", String(value > 0));
      }
      for (const chip of card.querySelectorAll("[data-level]")) {
        const level = Number(chip.dataset.level);
        chip.classList.toggle("active", level === value);
        chip.setAttribute("aria-pressed", String(level === value));
      }
    }
    updateLoadout();
  }

  function updateLoadout() {
    const armed = armedCount();
    if (armedEl) armedEl.textContent = `${armed} ARMED`;
    if (difficultyEl) {
      difficultyEl.textContent = difficultyStars();
      difficultyEl.setAttribute(
        "aria-label",
        `Difficulty ${difficultyStars().replace(/☆/g, "").length} of 3`,
      );
    }
    if (hudFaults) hudFaults.textContent = `${armed} armed`;
  }

  function afterLoadoutChange(message) {
    const voided = wagerInProgress();
    stopAuto();
    syncFaultCards();
    createArena();
    refreshForecast();
    if (voided) showVoidNotice();
    announce(`${message}${voided ? " Wager voided." : ""} ${mixSummary()}`);
  }

  function mixSummary() {
    return `${MODE_LABELS[mode]} mode, ${armedCount()} fault${
      armedCount() === 1 ? "" : "s"
    } armed.`;
  }

  /* ── arena cards ────────────────────────────────────────── */

  function buildArenaCards() {
    if (!grid) return;
    grid.replaceChildren();
    cards = policies.map((name, index) => {
      const card = document.createElement("article");
      card.className = "pest-card";
      card.dataset.board = String(index);
      card.dataset.outcome = "running";

      const head = document.createElement("header");
      head.className = "pest-card-head";

      const tag = document.createElement("span");
      tag.className = "pest-card-tag";
      tag.textContent = String(index + 1).padStart(2, "0");

      const copy = document.createElement("span");
      copy.className = "pest-card-name";
      const short = document.createElement("strong");
      short.textContent = policyShort(name);
      const full = document.createElement("em");
      full.textContent = policyFull(name);
      copy.append(short, full);

      const points = document.createElement("span");
      points.className = "pest-card-points";
      const pointsLabel = document.createElement("em");
      pointsLabel.textContent = "points";
      const pointsValue = document.createElement("strong");
      pointsValue.textContent = "0";
      points.append(pointsLabel, pointsValue);

      head.append(tag, copy, points);

      const canvas = document.createElement("canvas");
      canvas.id = `pest-board-${index}`;
      canvas.className = "pest-board";
      canvas.width = 440;
      canvas.height = 440;
      canvas.setAttribute("aria-label", `${policyFull(name)} mini-board`);

      const foot = document.createElement("footer");
      foot.className = "pest-card-foot";
      const status = document.createElement("span");
      status.className = "pest-card-status";
      status.textContent = "Running";
      const meta = document.createElement("span");
      meta.className = "pest-card-meta";
      const moves = document.createElement("span");
      moves.textContent = "0 moves";
      const bump = document.createElement("span");
      bump.textContent = "0 bumps";
      meta.append(moves, document.createTextNode(" · "), bump);
      const fault = document.createElement("span");
      fault.className = "pest-card-fault";
      fault.textContent = "no faults yet";
      foot.append(status, meta, fault);

      card.append(head, canvas, foot);
      grid.append(card);

      return {
        root: card,
        canvas,
        ctx: canvas.getContext("2d"),
        points: pointsValue,
        status,
        moves,
        bumps: bump,
        fault,
        policy: name,
      };
    });
  }

  /* ── arena lifecycle ────────────────────────────────────── */

  function safeFree() {
    if (!arena) return;
    try {
      arena.free();
    } catch {
      /* already released */
    }
    arena = null;
  }

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function createArena(seedValue) {
    stopAuto();
    safeFree();
    arenaBroken = false;
    runActive = false;
    wagerActive = false;
    paid = false;
    seed = Number.isFinite(seedValue) ? seedValue >>> 0 : ARENA_SEED;
    clearReveal();
    try {
      arena = api.Arena.from_preset(
        maze,
        START,
        GOAL,
        seed,
        mode,
        policies.join(","),
        faultsCsv(),
      );
    } catch (error) {
      console.error("[Theseus pest]", error);
      arena = null;
    }
    syncStartButton();
    renderAll();
    renderForecast();
    return arena;
  }

  // Begin a fresh run. The forecast is refreshed before any seed exists, then a
  // seed is generated only for a declared wager. The seed is never passed to
  // the predictor and is not rendered until the run settles.
  function beginRun() {
    refreshForecast();
    const canWager = Boolean(
      pick && odds.length === policies.length && policies.includes(pick),
    );
    const runSeed = canWager ? randomSeed() : ARENA_SEED;
    createArena(runSeed);
    if (!arena) return false;
    runActive = true;
    wagerActive = canWager;
    paid = false;
    renderForecast();
    return true;
  }

  function arenaCall(method, ...args) {
    if (!arena) return null;
    try {
      return arena[method](...args);
    } catch (error) {
      console.error("[Theseus pest]", error);
      safeFree();
      stopAuto();
      arenaBroken = true;
      return null;
    }
  }

  function boardCount() {
    return arenaCall("count") || 0;
  }

  function allFinished() {
    if (!arena) return false;
    const count = boardCount();
    if (!count) return false;
    for (let i = 0; i < count; i += 1) {
      if (arenaCall("outcome", i) === 0) return false;
    }
    return true;
  }

  function statusText() {
    if (!arena) return "Unavailable";
    if (allFinished()) return "Finished";
    if (auto) return "Running";
    let steps = 0;
    const count = boardCount();
    for (let i = 0; i < count; i += 1) {
      steps = Math.max(steps, arenaCall("steps", i) || 0);
    }
    return steps > 0 ? "Paused" : "Ready";
  }

  function syncStartButton() {
    if (!autoBtn) return;
    autoBtn.textContent = auto ? "Pause" : "Start";
    autoBtn.setAttribute("aria-pressed", String(auto));
  }

  function delayMs() {
    const value = speedInput ? Number(speedInput.value) || 0 : 70;
    return Math.max(110, Math.round(AUTO_BASE - value * AUTO_SCALE));
  }

  function updateHud() {
    if (hudMode) hudMode.textContent = MODE_LABELS[mode];
    updateLoadout();
    if (hudPoints) hudPoints.textContent = String(arenaCall("total_points") ?? 0);
    if (statStatus) {
      const status = statusText();
      statStatus.textContent = status;
      statStatus.dataset.state = allFinished()
        ? "finished"
        : auto
          ? "running"
          : status === "Unavailable"
            ? "idle"
            : "idle";
    }
  }

  function updateScoreboard() {
    if (solvedEl) solvedEl.textContent = String(arenaCall("solved_count") ?? 0);
    if (loopedEl) loopedEl.textContent = String(arenaCall("looped_count") ?? 0);
    if (exhaustedEl) {
      exhaustedEl.textContent = String(arenaCall("exhausted_count") ?? 0);
    }

    if (lastFaultEl) {
      const seen = new Set();
      const count = boardCount();
      for (let i = 0; i < count; i += 1) {
        const id = arenaCall("last_fault", i);
        if (id) seen.add(id);
      }
      lastFaultEl.textContent =
        seen.size > 0
          ? `Last fault: ${[...seen].map(faultName).join(" · ")}`
          : "Last fault: none yet";
    }
  }

  function syncModeBank() {
    if (!modeBank) return;
    for (const button of modeBank.querySelectorAll("[data-mode]")) {
      const active = button.dataset.mode === mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  }

  function updateMazeLabel() {
    if (mazeLabelEl) mazeLabelEl.textContent = mazeLabel(maze);
  }

  /* ── drawing ───────────────────────────────────────────── */

  function headingAngle(dir) {
    return [-Math.PI / 2, 0, Math.PI / 2, Math.PI][dir] ?? Math.PI / 2;
  }

  function drawArrow(g, cx, cy, dir, length, color, width) {
    const dx = DIR_DX[dir];
    const dy = DIR_DY[dir];
    if (dx === undefined) return;
    const x2 = cx + dx * length;
    const y2 = cy + dy * length;
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = width;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx - dx * length * 0.3, cy - dy * length * 0.3);
    g.lineTo(x2, y2);
    g.stroke();

    const angle = Math.atan2(dy, dx);
    g.beginPath();
    g.moveTo(x2, y2);
    g.lineTo(
      x2 - Math.cos(angle - 0.5) * length * 0.55,
      y2 - Math.sin(angle - 0.5) * length * 0.55,
    );
    g.lineTo(
      x2 - Math.cos(angle + 0.5) * length * 0.55,
      y2 - Math.sin(angle + 0.5) * length * 0.55,
    );
    g.closePath();
    g.fill();
  }

  function drawBoard(card, index) {
    const g = card.ctx;
    if (!g) return;

    const w = card.canvas.width;
    const h = card.canvas.height;
    const pad = 26;
    const size = Math.min(w, h) - pad * 2;
    const cell = size / N;

    g.clearRect(0, 0, w, h);

    // Blueprint paper.
    g.fillStyle = "#08131d";
    g.fillRect(0, 0, w, h);

    const minor = cell / 4;
    g.strokeStyle = "rgba(137, 202, 235, 0.055)";
    g.lineWidth = 1;
    for (let i = 0; i <= N * 4; i += 1) {
      const x = pad + i * minor;
      g.beginPath();
      g.moveTo(x, pad);
      g.lineTo(x, pad + size);
      g.stroke();
      const y = pad + i * minor;
      g.beginPath();
      g.moveTo(pad, y);
      g.lineTo(pad + size, y);
      g.stroke();
    }

    g.strokeStyle = "rgba(159, 220, 255, 0.18)";
    for (let i = 0; i <= N; i += 1) {
      const x = pad + i * cell;
      g.beginPath();
      g.moveTo(x, pad);
      g.lineTo(x, pad + size);
      g.stroke();
      const y = pad + i * cell;
      g.beginPath();
      g.moveTo(pad, y);
      g.lineTo(pad + size, y);
      g.stroke();
    }

    g.strokeStyle = "rgba(159, 220, 255, 0.34)";
    g.lineWidth = 1.5;
    g.strokeRect(pad - 8, pad - 8, size + 16, size + 16);

    const outcomeCode = arenaCall("outcome", index);
    const outcome = outcomeCode === null ? 0 : outcomeCode;
    const colors = ["#e8fbff", "#8ef0c0", "#f3c969", "#e47676"];
    const mouseColor = colors[outcome] || colors[0];
    const live = Boolean(arena);

    if (!live) {
      g.fillStyle = "rgba(159, 220, 255, 0.7)";
      g.font = "11px 'SF Mono', Menlo, monospace";
      g.textAlign = "center";
      g.fillText(
        arenaBroken ? "ARENA RESET" : "WASM CORE OFFLINE",
        w / 2,
        h / 2,
      );
      return;
    }

    const position = arenaCall("position", index) ?? START;
    const heading = arenaCall("heading", index) ?? 1;
    const memory = arenaCall("memory", index);

    // Faint relay-memory arrows.
    if (memory && memory.length >= 25) {
      for (let i = 0; i < 25; i += 1) {
        const cx = pad + (i % N) * cell + cell / 2;
        const cy = pad + Math.floor(i / N) * cell + cell / 2;
        drawArrow(
          g,
          cx,
          cy,
          memory[i],
          cell * 0.14,
          i === position
            ? "rgba(184, 233, 255, 0.5)"
            : "rgba(137, 202, 235, 0.16)",
          1.1,
        );
      }
    }

    // Goal crosshair.
    const gx = pad + (GOAL % N) * cell + cell / 2;
    const gy = pad + Math.floor(GOAL / N) * cell + cell / 2;
    const glow = g.createRadialGradient(gx, gy, 1, gx, gy, cell * 0.62);
    glow.addColorStop(0, "rgba(243, 201, 105, 0.3)");
    glow.addColorStop(1, "rgba(243, 201, 105, 0)");
    g.fillStyle = glow;
    g.beginPath();
    g.arc(gx, gy, cell * 0.62, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = "rgba(243, 201, 105, 0.9)";
    g.lineWidth = 1.5;
    g.setLineDash([4, 4]);
    g.beginPath();
    g.arc(gx, gy, cell * 0.22, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.moveTo(gx - cell * 0.3, gy);
    g.lineTo(gx + cell * 0.3, gy);
    g.moveTo(gx, gy - cell * 0.3);
    g.lineTo(gx, gy + cell * 0.3);
    g.stroke();

    // Walls.
    g.strokeStyle = "#b9e6ff";
    g.lineWidth = 1.9;
    g.lineCap = "round";
    g.lineJoin = "round";
    for (let i = 0; i < 25; i += 1) {
      const walls = arenaCall("cell_walls", index, i) || 0;
      const x1 = pad + (i % N) * cell;
      const y1 = pad + Math.floor(i / N) * cell;
      const x2 = x1 + cell;
      const y2 = y1 + cell;
      g.beginPath();
      if (walls & 1) {
        g.moveTo(x1, y1);
        g.lineTo(x2, y1);
      }
      if (walls & 8) {
        g.moveTo(x1, y1);
        g.lineTo(x1, y2);
      }
      if (Math.floor(i / N) === N - 1 && walls & 4) {
        g.moveTo(x1, y2);
        g.lineTo(x2, y2);
      }
      if (i % N === N - 1 && walls & 2) {
        g.moveTo(x2, y1);
        g.lineTo(x2, y2);
      }
      g.stroke();
    }

    // Current cell.
    const cx = pad + (position % N) * cell + cell / 2;
    const cy = pad + Math.floor(position / N) * cell + cell / 2;
    g.fillStyle =
      outcome === 1 ? "rgba(142, 240, 192, 0.12)" : "rgba(116, 224, 230, 0.1)";
    g.fillRect(cx - cell / 2 + 1, cy - cell / 2 + 1, cell - 2, cell - 2);

    // Mouse triangle.
    g.save();
    g.translate(cx, cy);
    g.rotate(headingAngle(heading));
    g.shadowColor =
      outcome === 1
        ? "rgba(142, 240, 192, 0.9)"
        : outcome === 2
          ? "rgba(243, 201, 105, 0.9)"
          : outcome === 3
            ? "rgba(228, 118, 118, 0.9)"
            : "rgba(116, 224, 230, 0.9)";
    g.shadowBlur = 12;
    g.fillStyle = mouseColor;
    g.beginPath();
    g.moveTo(cell * 0.3, 0);
    g.lineTo(-cell * 0.18, cell * 0.17);
    g.lineTo(-cell * 0.1, 0);
    g.lineTo(-cell * 0.18, -cell * 0.17);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(8, 30, 42, 0.8)";
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();

    // Outcome mark.
    if (outcome === 1) {
      g.strokeStyle = "rgba(142, 240, 192, 0.85)";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(gx, gy, cell * 0.36, 0, Math.PI * 2);
      g.stroke();
    } else if (outcome === 2 || outcome === 3) {
      g.strokeStyle =
        outcome === 2 ? "rgba(243, 201, 105, 0.85)" : "rgba(228, 118, 118, 0.9)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(pad + 2, pad - 14);
      g.lineTo(pad + 2 + cell * 0.5, pad - 14);
      g.stroke();
    }
  }

  function renderCards() {
    if (cards.length === 0) return;
    const count = boardCount();
    for (let i = 0; i < cards.length; i += 1) {
      const card = cards[i];
      const active = i < count;
      const outcomeCode = active ? arenaCall("outcome", i) : null;
      const outcome = outcomeCode === null ? 0 : outcomeCode;
      const points = active ? arenaCall("points", i) : null;
      const moves = active ? arenaCall("moves", i) : null;
      const bumps = active ? arenaCall("bumps", i) : null;
      const lastFault = active ? arenaCall("last_fault", i) : "";

      card.root.dataset.outcome = OUTCOME_KEYS[outcome] || "running";
      card.status.textContent = OUTCOME_LABELS[outcome] || "Running";
      card.points.textContent = String(points ?? 0);
      card.moves.textContent = `${moves ?? 0} moves`;
      card.bumps.textContent = `${bumps ?? 0} bumps`;
      card.fault.textContent = lastFault ? faultName(lastFault) : "no faults yet";

      if (card.ctx) drawBoard(card, i);
    }
  }

  function renderAll() {
    updateHud();
    updateScoreboard();
    syncStartButton();
    syncModeBank();
    updateMazeLabel();
    renderCards();
    if (arenaBroken) {
      arenaBroken = false;
      announce("The arena was released after an error. Press Reset to rebuild it.");
    }
  }

  /* ── run loop ───────────────────────────────────────────── */

  function stopAuto() {
    auto = false;
    clearTimer();
    syncStartButton();
  }

  function updateStatusOnly() {
    if (hudPoints) hudPoints.textContent = String(arenaCall("total_points") ?? 0);
    if (statStatus) {
      const status = statusText();
      statStatus.textContent = status;
      statStatus.dataset.state = allFinished()
        ? "finished"
        : auto
          ? "running"
          : "idle";
    }
    syncStartButton();
  }

  // Settle the wager exactly once. The winner is the highest score; a tie
  // shares the win, and an all-zero table has no winner. Picks are scored
  // against the final board points, not the pre-run forecast.
  function settleWager() {
    if (!arena || !wagerActive || paid) {
      runActive = false;
      renderForecast();
      return "";
    }
    paid = true;

    const count = boardCount();
    const points = [];
    for (let i = 0; i < count; i += 1) {
      points.push(arenaCall("points", i) ?? 0);
    }
    const max = points.reduce((best, value) => Math.max(best, value), 0);
    const winnerIndexes = [];
    for (let i = 0; i < points.length; i += 1) {
      if (max > 0 && points[i] === max) winnerIndexes.push(i);
    }
    const hasWinner = winnerIndexes.length > 0;
    const winnerName = hasWinner
      ? winnerIndexes.map((index) => policyShort(policies[index])).join(" / ")
      : "no winner";

    const pickIndex = policies.indexOf(pick);
    const pickPoints = pickIndex >= 0 ? points[pickIndex] ?? 0 : 0;
    const pickOutcome =
      pickIndex >= 0 ? arenaCall("outcome", pickIndex) ?? 0 : 0;
    let payout = 0;
    if (hasWinner && pickPoints === max) payout = PAYOUT_WIN;
    else if (pickOutcome === 1) payout = PAYOUT_SOLVED;

    purse.points = cleanCount(purse.points) + payout;
    purse.plays = cleanCount(purse.plays) + 1;
    if (payout === PAYOUT_WIN) purse.wins = cleanCount(purse.wins) + 1;
    savePurse();
    updatePurse();

    revealedSeed = seed;
    if (predictionResultEl) {
      predictionResultEl.textContent = `Seed ${revealedSeed} · Winner: ${winnerName} · +${payout}`;
      predictionResultEl.hidden = false;
    }
    if (replaySeedBtn) replaySeedBtn.hidden = false;

    runActive = false;
    wagerActive = false;
    renderForecast();

    const pickName = pick ? policyShort(pick) : "no pick";
    return `Seed ${revealedSeed}. Winner: ${winnerName}. ${pickName} plus ${payout} points. Purse ${purse.points}.`;
  }

  function finish(reason) {
    stopAuto();
    const solved = arenaCall("solved_count") ?? 0;
    const looped = arenaCall("looped_count") ?? 0;
    const exhausted = arenaCall("exhausted_count") ?? 0;
    const points = arenaCall("total_points") ?? 0;
    const wagerNote = settleWager();
    renderAll();
    announce(
      `${reason || "Arena finished."} ${solved} solved, ${looped} looped, ${exhausted} exhausted. ${points} points. ${wagerNote}`.trim(),
    );
  }

  function advance() {
    if (!arena) return false;
    let running = false;
    try {
      running = arena.tick();
    } catch (error) {
      console.error("[Theseus pest]", error);
      safeFree();
      arenaBroken = true;
      runActive = false;
      wagerActive = false;
      paid = false;
      seed = null;
      stopAuto();
      renderAll();
      renderForecast();
      announce("The arena was released after an error. Press Reset to rebuild it.");
      return false;
    }
    renderAll();
    if (!running || allFinished()) {
      finish("Arena finished.");
      return false;
    }
    return true;
  }

  function loop() {
    timer = null;
    if (!auto || !arena) return;
    if (!advance()) return;
    timer = setTimeout(loop, delayMs());
  }

  function startAuto(note) {
    if (isReduced()) {
      stopAuto();
      updateStatusOnly();
      announce("Reduced motion: use Step to advance the arena.");
      return;
    }
    if (!arena || !runActive || allFinished()) {
      if (!beginRun()) {
        announce("The arena is unavailable.");
        return;
      }
    }
    auto = true;
    clearTimer();
    syncStartButton();
    updateStatusOnly();
    const wagerNote = wagerActive
      ? ` Wager: ${policyShort(pick)}, ${PAYOUT_WIN} points if it wins.`
      : "";
    announce(
      note ||
        `Started: ${MODE_LABELS[mode]} faults, ${armedCount()} armed. Every policy plays the same maze and fault timeline.${wagerNote}`,
    );
    timer = setTimeout(loop, delayMs());
  }

  function toggleAuto() {
    if (auto) {
      stopAuto();
      updateStatusOnly();
      announce("Paused.");
      return;
    }
    startAuto();
  }

  function step() {
    stopAuto();
    if (arena && allFinished()) {
      announce("The arena is finished. Press Start to run again.");
      return;
    }
    if (!arena || !runActive) {
      if (!beginRun()) {
        announce("The arena is unavailable.");
        return;
      }
    }
    const before = arenaCall("steps", 0) ?? 0;
    const advanced = advance();
    if (advanced) {
      const after = arenaCall("steps", 0) ?? before;
      announce(`Step ${after}. ${statusText()}.`);
    }
  }

  function reset() {
    const voided = wagerInProgress();
    stopAuto();
    createArena();
    refreshForecast();
    if (voided) showVoidNotice();
    if (arena) {
      announce(
        `Reset.${voided ? " Wager voided." : ""} ${mixSummary()} Press Start.`,
      );
    } else {
      announce("Reset failed; the arena is unavailable.");
    }
  }

  function changeMode(next) {
    if (!MODE_LABELS[next] || next === mode) return;
    const voided = wagerInProgress();
    stopAuto();
    mode = next;
    syncModeBank();
    createArena();
    refreshForecast();
    if (voided) showVoidNotice();
    announce(
      `Fault mode: ${MODE_LABELS[mode]}.${voided ? " Wager voided." : ""} ${mixSummary()}`,
    );
  }

  function changeMaze(id) {
    if (!mazes.includes(id) || id === maze) return;
    const voided = wagerInProgress();
    stopAuto();
    maze = id;
    updateMazeLabel();
    createArena();
    refreshForecast();
    if (voided) showVoidNotice();
    announce(
      `Maze: ${mazeLabel(maze)}.${voided ? " Wager voided." : ""} ${mixSummary()}`,
    );
  }

  function cycleMaze(direction) {
    if (mazes.length === 0) return;
    const index = mazes.indexOf(maze);
    const next = mazes[(index + direction + mazes.length) % mazes.length];
    changeMaze(next);
  }

  function setLoadoutAndRebuild(next, message) {
    const voided = wagerInProgress();
    stopAuto();
    setLoadout(next);
    syncFaultCards();
    createArena();
    refreshForecast();
    if (voided) showVoidNotice();
    announce(`${message}${voided ? " Wager voided." : ""} ${mixSummary()}`);
  }

  // Replay the revealed seed. The replayed run is deliberately unwagered: the
  // seed is now known, so paying on it would be trivial. The pick is kept as a
  // forecast preference but is not staked.
  function replaySeed() {
    if (revealedSeed === null) return;
    const replay = revealedSeed;
    stopAuto();
    createArena(replay);
    if (!arena) {
      announce("The arena is unavailable.");
      return;
    }
    runActive = true;
    wagerActive = false;
    paid = false;
    renderForecast();
    startAuto(`Replaying seed ${replay} with no wager.`);
  }

  /* ── public controller ──────────────────────────────────── */

  function show() {
    if (!arena) createArena();
    else renderAll();
    refreshForecast();
    announce(
      `Pest Control. ${MODE_LABELS[mode]} faults, ${armedCount()} armed. Press Start.`,
    );
  }

  function hide() {
    stopAuto();
    hideTip();
    closePanel();
  }

  function suspend() {
    stopAuto();
    hideTip();
    closePanel();
  }

  function back() {
    stopAuto();
    hideTip();
    closePanel();
    return false;
  }

  function setReducedMotion(value) {
    reduceOverride = Boolean(value);
    if (reduceOverride) stopAuto();
  }

  function destroy() {
    stopAuto();
    hideTip();
    closePanel();
    safeFree();
    abort.abort();
  }

  /* ── wiring ────────────────────────────────────────────── */

  buildFaultCards();
  buildArenaCards();
  syncModeBank();
  updateMazeLabel();

  if (autoBtn) autoBtn.addEventListener("click", toggleAuto, { signal });
  if (stepBtn) stepBtn.addEventListener("click", step, { signal });
  if (resetBtn) resetBtn.addEventListener("click", reset, { signal });
  if (replaySeedBtn) {
    replaySeedBtn.addEventListener("click", replaySeed, { signal });
  }
  if (mazePrev) mazePrev.addEventListener("click", () => cycleMaze(-1), { signal });
  if (mazeNext) mazeNext.addEventListener("click", () => cycleMaze(1), { signal });
  if (panelToggle) {
    panelToggle.addEventListener(
      "click",
      () => document.body.classList.toggle("panel-open"),
      { signal },
    );
  }
  if (panelClose) panelClose.addEventListener("click", closePanel, { signal });
  if (speedInput) {
    speedInput.addEventListener(
      "input",
      () => {
        if (auto) {
          clearTimer();
          timer = setTimeout(loop, delayMs());
        }
      },
      { signal },
    );
  }
  if (cleanSkyBtn) {
    cleanSkyBtn.addEventListener(
      "click",
      () => {
        const next = {};
        for (const fault of FAULTS) next[fault.id] = 0;
        setLoadoutAndRebuild(next, "Clean sky: every fault off.");
      },
      { signal },
    );
  }
  if (recommendedBtn) {
    recommendedBtn.addEventListener(
      "click",
      () => {
        setLoadoutAndRebuild(
          { ...RECOMMENDED_LOADOUT },
          "Recommended loadout: sensor glitch and faulty thrusters at 10 percent.",
        );
      },
      { signal },
    );
  }
  if (modeBank) {
    for (const button of modeBank.querySelectorAll("[data-mode]")) {
      button.addEventListener("click", () => changeMode(button.dataset.mode), {
        signal,
      });
    }
  }

  if (reduceQuery && typeof reduceQuery.addEventListener === "function") {
    reduceQuery.addEventListener(
      "change",
      () => {
        if (reduceQuery.matches || reduceOverride === true) stopAuto();
      },
      { signal },
    );
  }

  const inspectorEl = screen.querySelector("#pest-inspector");
  if (inspectorEl) {
    inspectorEl.addEventListener("scroll", hideTip, {
      signal,
      passive: true,
    });
  }
  window.addEventListener("resize", hideTip, { signal });
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!tipPinned) return;
      if (event.target.closest(".pest-fault-info")) return;
      hideTip();
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && tip && !tip.hidden) {
        event.preventDefault();
        event.stopPropagation();
        hideTip();
      }
    },
    { signal, capture: true },
  );

  setLoadout(DEFAULT_LOADOUT);
  syncFaultCards();
  renderAll();
  refreshForecast();

  return {
    element: screen,
    show,
    hide,
    back,
    suspend,
    setReducedMotion,
    destroy,
  };
}
